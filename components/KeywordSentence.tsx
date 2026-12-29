import {tUi} from "../services/interfaceLanguage";
import React, { useEffect, useState } from "react";
import { sentenceTokens } from "../services/sentencePractice";

/** Shared positional anchors and one-click reference. Hidden recall never renders this surface. */
export default function KeywordSentence({
  sentence, anchors, mode, onToggle, onReveal, targetIds=[], onInspect,
}: {
  sentence: string; anchors: number[]; mode: "select" | "masked" | "compare";
  onToggle?: (id: number) => void; onReveal?: () => void;
  targetIds?:number[]; onInspect?:(id:number)=>void;
}) {
  const [revealed, setRevealed] = useState<number[]>([]);
  useEffect(()=>setRevealed([]),[sentence]);
  const nodes: React.ReactNode[]=[];
  let position=0;
  for(const token of sentenceTokens(sentence)) {
    nodes.push(<span key={"gap-"+token.id}>{sentence.slice(position,token.position)}</span>);
    const kept=anchors.includes(token.id), visible=kept || mode==="compare" || revealed.includes(token.id);
    const target=targetIds.includes(token.id);
    if(mode==="select" && target && onInspect) nodes.push(<span key={token.id} className="inline-flex items-center rounded-lg bg-sky-50">
      <input type="checkbox" aria-label={tUi("Keep keyword")+" "+token.text+" "+(token.id+1)} checked={kept} onChange={()=>onToggle?.(token.id)}/>
      <button type="button" className="underline decoration-sky-300 underline-offset-4 px-1" onClick={()=>onInspect(token.id)}>{token.text}</button>
    </span>);
    else if(mode==="select") nodes.push(
      <button key={token.id} type="button" aria-pressed={kept}
        aria-label={tUi("Keep keyword")+" "+token.text+" "+(token.id+1)}
        data-anchor={kept?"kept":"available"} onClick={()=>onToggle?.(token.id)}
        className={kept?"rounded-lg px-1.5 py-0.5 my-1 bg-indigo-100 text-indigo-900":"rounded-lg px-1.5 py-0.5 my-1 text-slate-400 hover:bg-indigo-50"}>
        {token.text}
      </button>);
    else if(!visible) nodes.push(
      <button key={token.id} type="button" aria-label={tUi("Reveal original word")+" "+(token.id+1)}
        data-anchor="hidden" className="inline-block rounded focus-visible:ring-2 focus-visible:ring-indigo-300"
        onClick={()=>{setRevealed(previous=>[...previous,token.id]);onReveal?.();}}>
        <span aria-hidden="true" style={{filter:"blur(5px)",userSelect:"none"}}>{token.text}</span>
      </button>);
    else if(target && onInspect) nodes.push(<button key={token.id} type="button" data-anchor={kept?"kept":"revealed"} className="underline decoration-sky-300 underline-offset-4 rounded px-1" onClick={()=>onInspect(token.id)}>{token.text}</button>);
    else nodes.push(
      <span key={token.id} data-anchor={kept?"kept":"revealed"}
        className={kept?"text-indigo-900 bg-indigo-100 rounded px-1":"text-indigo-900"}>{token.text}</span>);
    position=token.position+token.text.length;
  }
  nodes.push(<span key="tail">{sentence.slice(position)}</span>);
  return <>{nodes}</>;
}
