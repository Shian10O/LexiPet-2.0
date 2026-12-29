// Reproducible compact index. JSONL mode streams a Wiktextract dump/subset;
// words mode downloads Kaikki's structured per-word exports, never page prose.
import fs from "node:fs";
import readline from "node:readline";
import {
  compactStructuredRecords,
  structuredWordUrl,
} from "../services/structuredLexical.ts";
import type { StructuredLexicalRecord } from "../services/lexical.ts";

const args = process.argv.slice(2);
const value = (name: string) => args[args.indexOf(name) + 1];
const output = args.includes("--output")
  ? value("--output")
  : "public/lexical-index.json";
const index: Record<string, StructuredLexicalRecord> = {};
let requested = 0,
  fetched = 0,
  failed = 0;
if (args.includes("--jsonl")) {
  const records = new Map<string, any[]>();
  const allow = new Set(
    JSON.parse(fs.readFileSync("public/dictionary.json", "utf8")).map(
      (row: string[]) => row[0],
    ),
  );
  for await (const line of readline.createInterface({
    input: fs.createReadStream(value("--jsonl")),
    crlfDelay: Infinity,
  })) {
    if (!line.trim()) continue;
    const record = JSON.parse(line);
    if (record.lang_code !== "en" || !allow.has(record.word)) continue;
    const group = records.get(record.word) || [];
    group.push(record);
    records.set(record.word, group);
  }
  for (const [word, recordsForWord] of records)
    index[word] = compactStructuredRecords(recordsForWord, word);
  requested = fetched = records.size;
} else {
  const extras =
    "abate deteriorate deterioration gather quietly quiet bankruptcy resilient resilience mitigate alleviation alleviate integrate integration assimilate assimilation encode encoding decode decoding rewrite repeat review companion dictionary pronunciation etymology morphology prefix suffix root unhappiness unhappy hopeful hopeless careful careless kindness unkind unhelpful helpful beautiful beauty responsibility responsible irresponsible feasible feasibility sustainable sustainability ecosystem photosynthesis autobiography contradict contradiction introspection retrospective unprecedented notwithstanding ambiguous ambiguity coherent coherence substantial substantially inevitable inevitably perceive perception deceive deception receive reception conceive conception comprehend comprehension comprehendable understand misunderstood undermine undertake underlie underlying circumstance circumstances consequence consequently perspective prospective retrospective postpone anticipate anticipation benevolent benevolence malevolent malicious meticulous conscientious connotation denotation illuminate illumination fluctuate fluctuation emerge emergence immersion immerse artificial intelligence autonomy autonomous articulate articulation vocabulary archive cherish nourish digestion fullness lexical insight provenance trust reliable reliability origin originate meaning memory remember forget muscle mistake achieve achievement evident evidence communicate communication communicative communicate transform transformation absorb absorption evolve evolution derive derivation decide decision educate education expect expectation explain explanation public private privacy valid invalid uncertain uncertainty restore restoration delete deletion technical acronym unfamiliar familiar friendship reduction reduce reusable reuse evaluate evaluation clarify clarification distinguish distinction synonym antonym collocation grammatical grammar exercise practice equitable inequitable prejudge preview preface precondition misunderstanding beautifully disconnect reconnect impossible possible improve improvement incredible credible credibility prescribe prescription describe description transcribe transcription subscribe subscription inscribe inscription heat weaken intense intensity intensity compassionate compassion depletion deplete constitute constitution diminish diminish diminishing subside ambition ambitious concentration concentrate distraction distract".split(
      " ",
    );
  const rows: string[][] = JSON.parse(
    fs.readFileSync("public/dictionary.json", "utf8"),
  );
  const words: string[] = args.includes("--words")
    ? JSON.parse(fs.readFileSync(value("--words"), "utf8"))
    : [...new Set([...rows.slice(0, 350).map((row) => row[0]), ...extras])];
  requested = words.length;
  fs.mkdirSync(".local/lexical-import/raw", { recursive: true });
  let cursor = 0;
  const worker = async () => {
    while (cursor < words.length) {
      const word = words[cursor++];
      const rawFile = `.local/lexical-import/raw/${encodeURIComponent(word)}.jsonl`;
      try {
        let text = fs.existsSync(rawFile)
          ? fs.readFileSync(rawFile, "utf8")
          : "";
        if (!text) {
          const response = await fetch(structuredWordUrl(word), {
            signal: AbortSignal.timeout(12000),
            headers: {
              "User-Agent": "LexiPet lexical index builder (personal learning)",
            },
          });
          if (!response.ok) throw new Error(String(response.status));
          text = await response.text();
          if (text.length > 8_000_000)
            throw new Error("Entry exceeds import budget");
          fs.writeFileSync(rawFile, text);
        }
        const records = text
          .split(/\r?\n/)
          .filter(Boolean)
          .map((line) => JSON.parse(line));
        const compact = compactStructuredRecords(records, word);
        if (!compact.senses.length && !compact.origins.length)
          throw new Error("No English lexical data");
        index[word] = compact;
        fetched++;
      } catch {
        failed++;
      }
      if ((fetched + failed) % 50 === 0)
        console.log(
          `Imported ${fetched}; unavailable ${failed}; requested ${requested}`,
        );
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
}
const sorted = Object.fromEntries(
  Object.entries(index).sort(([a], [b]) => a.localeCompare(b)),
);
fs.writeFileSync(output, JSON.stringify(sorted));
const report = {
  format: 1,
  source: "Wiktionary via Kaikki structured English JSONL",
  dataUrl: "https://kaikki.org/dictionary/English/",
  importedAt: new Date().toISOString(),
  license: "CC BY-SA 4.0 / GFDL",
  requested,
  fetched,
  failed,
  entries: Object.keys(index).length,
  withOrigin: Object.values(index).filter((record) => record.origins.length)
    .length,
  withStructure: Object.values(index).filter((record) =>
    record.origins.some((origin) => origin.structures.length),
  ).length,
  bytes: fs.statSync(output).size,
};
fs.writeFileSync(
  output.replace(/\.json$/, ".meta.json"),
  JSON.stringify(report, null, 2),
);
console.log(report);
