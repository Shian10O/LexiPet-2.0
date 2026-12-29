import fs from "node:fs";
import path from "node:path";
import { TargetLanguageValidator } from "../services/targetLanguageValidator";
import { WordAnalysis } from "../types";
import { lexicalCore, lexicalView } from "../services/lexical";
import { createStructuredLexicon } from "./structuredLexicon";

type DictionaryRow = [string, string, string, string];

export interface ExtensionCapture {
  id: string;
  word: string;
  originalForm?: string;
  definition: string;
  phonetic: string;
  contextSentence: string;
  notes?: string;
  wordNotes?:string;
  wordNotesUpdatedAt?:number;
  sourceKind?: "web" | "manual" | "word-only" | "generated";
  sourceTitle: string;
  sourceUrl: string;
  capturedAt: number;
  firstCollectedAt?: number;
  lastEncounteredAt?: number;
  encounterCount?: number;
  active: boolean;
  updatedAt: number;
  analysis?: WordAnalysis;
}

const normalizeWord = (value: string) =>
  value
    .normalize("NFKC")
    .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "")
    .toLowerCase();
const normalizeContext = (value: string) =>
  value
    .normalize("NFKC")
    .replace(/[‘’]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
const captureKey = (
  capture: Pick<ExtensionCapture, "word" | "contextSentence">,
) =>
  `${normalizeWord(capture.word)}\u0000${normalizeContext(capture.contextSentence)}`;

const candidates = (value: string) => {
  const word = normalizeWord(value);
  const forms = [word];
  if (word.endsWith("ies")) forms.push(word.slice(0, -3) + "y");
  if (word.endsWith("es")) forms.push(word.slice(0, -2));
  if (word.endsWith("s")) forms.push(word.slice(0, -1));
  for (const suffix of ["ing", "ed"])
    if (word.endsWith(suffix)) {
      const base = word.slice(0, -suffix.length);
      forms.push(base, base + "e");
      if (base.at(-1) === base.at(-2)) forms.push(base.slice(0, -1));
      if (suffix === "ed" && base.endsWith("i"))
        forms.push(base.slice(0, -1) + "y");
    }
  const irregular: Record<string, string> = {
    went: "go",
    gone: "go",
    was: "be",
    were: "be",
    been: "be",
    had: "have",
    did: "do",
    done: "do",
    saw: "see",
    seen: "see",
    took: "take",
    taken: "take",
    wrote: "write",
    written: "write",
    children: "child",
    men: "man",
    women: "woman",
  };
  if (irregular[word]) forms.push(irregular[word]);
  return [...new Set(forms)];
};

export function createExtensionBridge(
  options: {
    dictionaryPath?: string;
    googleAiWordOnly?: boolean;
    memoryOnly?: boolean;
    captureStorePath?: string;
    structured?: ReturnType<typeof createStructuredLexicon>;
  } = {},
) {
  const dictionaryPath =
    options.dictionaryPath || path.resolve("public/dictionary.json");
  const captureStorePath =
    options.captureStorePath || path.resolve(".local/extension-captures.json");
  let dictionary: Map<string, DictionaryRow> | undefined;
  const structured = options.structured || createStructuredLexicon({memoryOnly:options.memoryOnly});

  const loadDictionary = () => {
    if (!dictionary) {
      const rows = JSON.parse(
        fs.readFileSync(dictionaryPath, "utf8"),
      ) as DictionaryRow[];
      dictionary = new Map(rows.map((row) => [row[0], row]));
    }
    return dictionary;
  };

  const lookup = (input: string) => {
    const word = normalizeWord(input);
    let row = candidates(word)
      .map((candidate) => loadDictionary().get(candidate))
      .find(Boolean);
    // Only follow an explicit inflection annotation when the dictionary has an exact entry.
    // This avoids turning unrelated nouns ending in s/ing into guessed base words.
    const annotated = row?.[1]
      .match(
        /([a-z][a-z'-]+)(?:的)?(?:过去式|过去分词|现在分词|复数|第三人称)/i,
      )?.[1]
      ?.toLowerCase();
    if (annotated && loadDictionary().has(annotated))
      row = loadDictionary().get(annotated);
    const lexical = lexicalCore(word, row, structured.local(row?.[0] || word));
    return {
      word,
      lemma: row?.[0] || word,
      definition:
        row?.[1] ||
        row?.[3] ||
        "Not found in the local dictionary. It can still be collected.",
      phonetic: row?.[2] || "",
      found: !!row,
      englishDefinition: row?.[3]?.replace(/\\n/g, "\n") || "",
      lexical,
      card: lexicalView(lexical),
    };
  };

  const readRaw = (): ExtensionCapture[] => {
    if(options.memoryOnly)return [];
    try {
      const value = JSON.parse(fs.readFileSync(captureStorePath, "utf8"));
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  };

  const write = (captures: ExtensionCapture[]) => {
    if(options.memoryOnly)return;
    fs.mkdirSync(path.dirname(captureStorePath), { recursive: true });
    const temporary = `${captureStorePath}.tmp`;
    fs.writeFileSync(
      temporary,
      JSON.stringify(captures.slice(-5000), null, 2),
      "utf8",
    );
    fs.renameSync(temporary, captureStorePath);
  };

  const compact = (captures: ExtensionCapture[]) => {
    const unique = new Map<string, ExtensionCapture>();
    for (const capture of captures) {
      capture.word = lookup(capture.word).lemma;
      const key = captureKey(capture);
      const existing = unique.get(key);
      if (!existing || capture.updatedAt > existing.updatedAt)
        unique.set(key, capture);
    }
    return [...unique.values()];
  };

  const read = (): ExtensionCapture[] => {
    const captures = readRaw();
    const unique = compact(captures);
    if (
      unique.length !== captures.length ||
      JSON.stringify(unique) !== JSON.stringify(readRaw())
    )
      write(unique);
    return unique;
  };

  const save = (
    input: Omit<ExtensionCapture, "active" | "updatedAt">,
    restore = false,
  ) => {
    // Compatibility with already-installed Personal clients: only future auto-generated captures.
    // Explicit manual context remains permitted; read() never migrates old saved sentences.
    if(options.googleAiWordOnly && input.sourceKind === "generated") input={...input,contextSentence:"",sourceKind:"word-only",sourceTitle:"",sourceUrl:""};
    const captures = read();
    const key = captureKey({ ...input, word: lookup(input.word).lemma });
    const existing = captures.find((item) => captureKey(item) === key);
    const next: ExtensionCapture = {
      ...input,
      notes: input.notes ?? existing?.notes,
      wordNotes: captures.filter(c=>c.word===lookup(input.word).lemma).sort((a,b)=>(b.wordNotesUpdatedAt||0)-(a.wordNotesUpdatedAt||0))[0]?.wordNotes,
      wordNotesUpdatedAt: captures.filter(c=>c.word===lookup(input.word).lemma).sort((a,b)=>(b.wordNotesUpdatedAt||0)-(a.wordNotesUpdatedAt||0))[0]?.wordNotesUpdatedAt,
      id: existing?.id || input.id,
      word: lookup(input.word).lemma,
      capturedAt: existing?.capturedAt || input.capturedAt,
      firstCollectedAt:
        existing?.firstCollectedAt || existing?.capturedAt || input.capturedAt,
      lastEncounteredAt: existing?.lastEncounteredAt || input.capturedAt,
      encounterCount: existing?.encounterCount || 1,
      analysis: existing?.analysis || input.analysis,
      active: existing ? existing.active || restore : true,
      updatedAt: Date.now(),
    };
    const index = captures.findIndex((item) => item.id === next.id);
    if (index >= 0) captures[index] = next;
    else captures.push(next);
    write(captures);
    return next;
  };

  const remove = (id: string) => {
    const captures = read();
    const item = captures.find((entry) => entry.id === id);
    if (!item) return false;
    item.active = false;
    item.updatedAt = Date.now();
    write(captures);
    return true;
  };

  const saveAnalysis = (id: string, analysis: WordAnalysis) => {
    const captures = read();
    const item = captures.find((entry) => entry.id === id);
    if (!item || !item.active) return false;
    item.analysis = analysis;
    item.updatedAt = Date.now();
    write(captures);
    return true;
  };
  const saveWordNotes=(word:string,notes:string)=>{
    const all=read();const lemma=lookup(word).lemma;const matching=all.filter(c=>c.word===lemma);
    if(!matching.length)return undefined;
    const updatedAt=Date.now();for(const c of matching){c.wordNotes=notes;c.wordNotesUpdatedAt=updatedAt;}
    write(all);return {notes,updatedAt};
  };
  const validator = new TargetLanguageValidator({
    en: { label: "English", compatibleLetter: /\p{Script=Latin}/u, lookup },
  });
  // Queries may inspect existing contexts without triggering legacy compaction
  // writes. Validation and lookup must not be a collection operation.
  const readSnapshot = () => compact(readRaw());
  return { lookup, read, readSnapshot, save, remove, saveAnalysis, saveWordNotes, validator };
}
