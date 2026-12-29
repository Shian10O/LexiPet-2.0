/** Word positions stay stable across choosing anchors and masking the original. */
export function sentenceTokens(sentence: string) {
  return [...sentence.matchAll(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)].map(
    (match, id) => ({
      id,
      text: match[0],
      position: match.index!,
    }),
  );
}

export function anchorSuggestion(wordCount: number): [number, number] {
  const range = wordCount < 8 ? [1, 2] : wordCount <= 12 ? [2, 3] : wordCount <= 24 ? [3, 5] : [5, 8];
  return [Math.min(wordCount, range[0]), Math.min(wordCount, range[1])];
}
export interface KeywordHints {
  nouns?: ReadonlySet<string>;
  properNouns?: ReadonlySet<string>;
}
const functionWords = new Set("a an the this that these those i you he she it we they me him her us them my your his its our their is am are was were be been being have has had do does did to of in on at for from with by and or but as than then very also more most much many some any every each all both another other such so too into over under through upon about can could should would will shall must may might".split(" "));
const ordinaryVerbs = new Set("said says say make makes made get gets got take takes took see sees saw go goes went come comes came become becomes became use uses used provide provides provided show shows showed remain remains remained need needs needed know knows knew allow allows allowed".split(" "));
const logical = new Set("no not never neither nor without unless if only except although however despite before after until because therefore whereas while instead otherwise".split(" "));
const namedPlaces = new Set("Paris London Tokyo Beijing Shanghai Rome China Japan Spain France Germany Italy Europe Asia Africa Australia Canada India Google Microsoft OpenAI NASA WHO UNICEF UNESCO".split(" "));
const knownEntities = ["New York", "United States", "United Kingdom", "European Union", "United Nations", "World Health Organization", "European Central Bank"];
const isUnit = (s: string) => /^(?:percent|percentage|million|billion|trillion|dollars?|euros?|pounds?|USD|EUR|GBP|kg|km|cm|mm|mg|ml|hours?|minutes?|seconds?|years?|months?|days?|degrees?|tons?|tonnes?|litres?|liters?|kilometres?|kilometers?)$/i.test(s);
const isMonth = (s: string) => /^(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)$/i.test(s);

/** Deterministic V2. POS comes only from already loaded lexical facts; structural cues are not semantic parsing.
 * Targets are deliberately NOT excluded: callers must keep all anchors off-screen until recall has finished. */
export function suggestKeywordAnchors(sentence: string, _targets: string[] = [], hints: KeywordHints = {}): number[] {
  const tokens = sentenceTokens(sentence);
  const groups: { ids: number[]; priority: number }[] = [];
  const facts = new Set<number>();
  const add = (ids: number[], priority: number) => {
    const safe = ids.filter(id => tokens[id]);
    if (safe.length) groups.push({ids: safe, priority});
    if (priority >= 90) safe.forEach(id => facts.add(id));
  };
  for (const t of tokens) {
    if (!/\d/.test(t.text)) continue;
    const ids = [t.id];
    let next = t.id + 1;
    while (next < tokens.length && /\d/.test(tokens[next].text) &&
      /^[.,:/\-]+\s*$/.test(sentence.slice(tokens[next-1].position + tokens[next-1].text.length, tokens[next].position))) ids.push(next++);
    if (t.id && isMonth(tokens[t.id-1].text)) ids.unshift(t.id-1);
    if (tokens[next] && isUnit(tokens[next].text)) ids.push(next);
    add(ids, 100);
  }
  for (const entity of knownEntities) {
    const parts = entity.toLowerCase().split(" ");
    for (let i=0; i<tokens.length; i++) {
      if (parts.every((part,j)=>tokens[i+j]?.text.toLowerCase()===part))
        add(parts.map((_,j)=>i+j),95);
    }
  }
  for (const t of tokens) {
    if (facts.has(t.id)) continue;
    if (namedPlaces.has(t.text) || hints.properNouns?.has(t.text.toLowerCase()) ||
      (/^[A-Z]{2,}[A-Z\d]*$/.test(t.text) && t.text.length <= 8)) add([t.id],90);
  }
  // Negation/condition/contrast are useful logical anchors, not guessed named entities.
  tokens.filter(t=>logical.has(t.text.toLowerCase())).slice(0,2).forEach(t=>add([t.id],75));
  for (const t of tokens) {
    const value=t.text.toLowerCase();
    if (facts.has(t.id) || functionWords.has(value) || logical.has(value) || ordinaryVerbs.has(value) || value.length<3) continue;
    const noun=hints.nouns?.has(value) === true;
    const nounShape=/(?:tion|sion|ment|ness|ity|ship|ance|ence|ism|ists?|research|data|evidence|policy|policies|results?|study|studies|costs?|energy|water|climate|patients?|students?|children|funds?|government|technology|language|health)$/i.test(value);
    const previous=tokens[t.id-1]?.text.toLowerCase();
    const determiner=!!previous && /^(?:the|a|an|this|that|these|those|my|your|his|her|our|their)$/.test(previous);
    // Position/determiner signals are deliberately low-confidence content cues.
    // Capitalisation alone never establishes a proper noun.
    const subject=t.id <= 2 && !tokens.slice(0,t.id).some(x=>ordinaryVerbs.has(x.text.toLowerCase()));
    if (noun || nounShape || determiner || subject)
      add([t.id], (noun ? 64 : nounShape ? 52 : determiner ? 40 : 32) + (subject ? 3 : 0));
  }
  const [,budget]=anchorSuggestion(tokens.length);
  const selected = new Set<number>();
  // Reliable numeric/entity facts are not arbitrarily split to satisfy a soft budget.
  for(const g of groups.filter(g=>g.priority>=90)) g.ids.forEach(id=>selected.add(id));
  for(const g of groups.filter(g=>g.priority<90).sort((a,b)=>b.priority-a.priority || a.ids[0]-b.ids[0])) {
    if(selected.size>=budget)break;
    g.ids.forEach(id=>selected.add(id));
  }
  return [...selected].sort((a,b)=>a-b);
}

export function advanceInlineTyping(text: string, value: string, input: string) {
  let next=value;
  const mistakes: {actual:string;position:number}[]=[];
  for(const char of input) {
    if(next.length>=text.length)break;
    const expected=text[next.length];
    if(!sameTypingChar(char,expected))mistakes.push({actual:char,position:next.length});
    next+=sameTypingChar(char,expected)?expected:char;
  }
  return {value:next,mistakes,complete:next===text};
}

export function sameTypingChar(actual: string, expected: string) {
  const plain = (value: string) =>
    value
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/\u00a0/g, " ")
      .replace(/[–—]/g, "-");
  return plain(actual) === plain(expected);
}
