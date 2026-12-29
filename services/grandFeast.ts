import { z } from "zod";
export const feastProgressSchema = z.object({
  version: z.literal(1),
  practiceId: z.string().min(1),
  sourceKey: z.string(),
  segment: z.number().int().nonnegative(),
  typed: z.string(),
  startedAt: z.number().finite(),
  updatedAt: z.number().finite(),
  completedAt: z.number().finite().optional(),
  elapsedTypingMs: z.number().finite().nonnegative().optional(),
  finishedAt: z.number().finite().optional(),
  skips: z.array(z.object({segment:z.number().int().nonnegative(),start:z.number().int().nonnegative(),end:z.number().int().positive(),kind:z.enum(['character','paragraph']),at:z.number().finite()})).optional(),
});
export type FeastProgress = z.infer<typeof feastProgressSchema>;
/** The original source is never rewritten. Only platform line endings are equivalent in physical input. */
export function feastSegments(content: string) {
  const parts = content.split(/(\r?\n[ \t]*\r?\n+)/);
  return parts.flatMap((text, i) =>
    i % 2 === 0 && text.length
      ? [
          {
            text: text.replace(/\r\n?/g, "\n"),
            original: text,
            separator: parts[i + 1] || "",
          },
        ]
      : [],
  );
}
export function feastSourceKey(content: string) {
  let h = 2166136261;
  for (let i = 0; i < content.length; i++) {
    h ^= content.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return content.length + ":" + (h >>> 0).toString(16);
}
export function startFeast(
  content: string,
  now = Date.now(),
  id: string = crypto.randomUUID(),
): FeastProgress {
  return {
    version: 1,
    practiceId: id,
    sourceKey: feastSourceKey(content),
    segment: 0,
    typed: "",
    startedAt: now,
    updatedAt: now,
  };
}
export function validFeastProgress(
  content: string,
  value: unknown,
): FeastProgress | undefined {
  const parsed = feastProgressSchema.safeParse(value);
  if (!parsed.success) return;
  const p = parsed.data,
    segments = feastSegments(content);
  if (
    p.sourceKey !== feastSourceKey(content) ||
    p.segment > segments.length ||
    p.updatedAt < p.startedAt ||
    (p.completedAt !== undefined &&
      (p.segment !== segments.length ||
        p.typed !== "" ||
        p.completedAt < p.startedAt)) ||
    (p.segment === segments.length && !p.completedAt && !p.finishedAt) ||
    (!!p.completedAt && !!p.skips?.length) ||
    (p.skips||[]).some(s=>s.segment>=segments.length||s.end<=s.start||s.end>segments[s.segment].text.length)
  )
    return;
  return p;
}
export function advanceFeast(
  content: string,
  p: FeastProgress,
  now = Date.now(),
): FeastProgress {
  const chunks = feastSegments(content);
  if (
    p.completedAt ||
    !validFeastProgress(content, p) ||
    p.typed !== chunks[p.segment]?.text
  )
    return p;
  const segment = p.segment + 1;
  return {
    ...p,
    segment,
    typed: "",
    updatedAt: now,
    ...(segment === chunks.length ? {finishedAt:now,...(!p.skips?.length?{completedAt:now}:{})} : {}),
  };
}
export function skipFeast(content:string,p:FeastProgress,kind:'character'|'paragraph',now=Date.now()):FeastProgress{
 if(p.completedAt||p.finishedAt||!validFeastProgress(content,p))return p;
 const target=feastSegments(content)[p.segment]?.text;if(!target)return p;
 let start=0;while(start<p.typed.length&&p.typed[start]===target[start])start++;
 if(start>=target.length)return p;
 const end=kind==='paragraph'?target.length:Math.min(target.length,start+(target.codePointAt(start)!>65535?2:1));
 const next={...p,typed:kind==='paragraph'?target:p.typed.slice(0,start)+target.slice(start,end)+p.typed.slice(end),updatedAt:now,skips:[...(p.skips||[]),{segment:p.segment,start,end,kind,at:now}]};
 return kind==='paragraph'?advanceFeast(content,next,now):next;
}
