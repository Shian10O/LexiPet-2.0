export const GOOGLE_CONTEXT_LIMIT = 240;
/** Shared by Web Insight and the isolated extension content script. */
export function isGoogleSearchKey(event: {
  key: string;
  shiftKey?: boolean;
  isComposing?: boolean;
  repeat?: boolean;
  keyCode?: number;
}) {
  return (
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.isComposing &&
    event.keyCode !== 229 &&
    !event.repeat
  );
}

const clean = (value: string, limit: number) =>
  value
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
export function googleContext(selection: string, sentence: string) {
  const source = clean(sentence, 5000),
    target = clean(selection, 160);
  if (source.length <= GOOGLE_CONTEXT_LIMIT) return source;
  const position = source.toLowerCase().indexOf(target.toLowerCase());
  const start = Math.max(0, position < 0 ? 0 : position - 70);
  return source.slice(start, start + GOOGLE_CONTEXT_LIMIT);
}
export function googleSearchUrl(_selection:string,_question="",_context=""):never{throw Error("External search is unavailable in Community.")}
