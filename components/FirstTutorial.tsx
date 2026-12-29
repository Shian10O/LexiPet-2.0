import MainNavigation from "./MainNavigation";
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useInterfaceLanguage, tUi } from "../services/interfaceLanguage";
import { sampleSentence, sampleRewrite, sampleInsight, tutorialSteps, type TutorialStage } from "../services/tutorial";
import { TutorialReading, TutorialFeeding, emptyTutorialPractice, type TutorialPracticeState } from "./TutorialPractice";
import { TutorialStorage, createTutorialStorage } from "../services/tutorialSandbox";
import StudioNavigation, { type StudioTab } from "./StudioNavigation";
import DigestionPractice from "./DigestionPractice";
import CompanionTime from "./CompanionTime";
import Exercise from "./Exercise";
import WritingClinic from "./WritingClinic";
import SoftPet from "./SoftPet";
import {LearningPetAppearance} from "./LearningPetStage";
import {derivePetState,migratePetFacts} from "../services/petStateEngine";
import { PetState, type PetStats } from "../types";
import type { CompanionPresentation } from "../services/companionInteraction";
import "./tutorial.css";
export { readTutorial, persistTutorial, tutorialKey } from "../services/tutorial";
const noop = () => {};
const empty: [] = [];
const sampleStats: PetStats = {name:"Lexi",level:1,exp:0,nextLevelExp:200,hunger:50,happiness:80,digestion:0,vitality:100,lastFedAt:0,lastInteractionAt:0,lastDetoxAt:0,lastUpdatedAt:0,state:PetState.HAPPY,errorRecords:[],focusWords:[]};
const samplePet=derivePetState(migratePetFacts(sampleStats,[],Date.now(),[]),{words:[],errors:[],now:Date.now(),timeZone:"UTC"});
const basePet: CompanionPresentation = {scene:"forage",mood:"happy",reaction:"idle_content",origin:"ambient",intensity:"calm",version:0,typing:false};
export default function FirstTutorial({onExit}:{onExit:(result:"completed"|"skipped")=>void}) {
  const en = useInterfaceLanguage() === "en";
  const [index,setIndex] = useState(0), [state,setState] = useState(emptyTutorialPractice);
  const [busy,setBusy] = useState(false), [celebrating,setCelebrating] = useState(false);
  const [studioTab,setStudioTab] = useState<StudioTab>("WORD");
  const [storage] = useState(createTutorialStorage);
  const generation = useRef(0), advancing = useRef(false), bubble = useRef<HTMLElement>(null), root = useRef<HTMLDivElement>(null);
  const [geometry,setGeometry] = useState<{x:number;y:number;w:number;h:number;bx:number;by:number;side:string;arrow:number}>();
  const row=tutorialSteps[index],stage:TutorialStage=row[0];
  const feeding=["words","sentence","keywords","rewrite","feedback","feedback-result","save"].includes(stage);
  const forage=["connection","read","insight","insight-result","separate"].includes(stage);
  const scene=forage?"Forage":feeding?"Feeding":stage==="digestion"?"Digestion":stage==="companion"?"Companion Time":"Studio";
  const actionStep=["read","insight","feedback","save"].includes(stage);
  const update=(patch:Partial<TutorialPracticeState>)=>setState(p=>({...p,...patch}));
  const move=(next:number)=>{generation.current++;advancing.current=false;setBusy(false);setIndex(next);};
  const advance=()=>move(Math.min(index+1,tutorialSteps.length-1));
  const exit=()=>{generation.current++;onExit("skipped");};
  useEffect(()=>()=>{generation.current++;},[]);
  // No pagehide handler: opening a reference or closing a tab must not change learning state.
  const stream=async(field:"word"|"typed"|"example"|"insight",text:string,start="")=>{
    const ticket=generation.current;
    for(let n=start.length;n<=text.length;n++){
      if(ticket!==generation.current)return false;
      update({[field]:text.slice(0,n)});
      await new Promise(r=>setTimeout(r,field==="word"?65:field==="insight"?8:12));
    }
    return ticket===generation.current;
  };
  const showInsight=async()=>{
    if(busy||stage!=="insight")return;
    setBusy(true);
    const okay=await stream("insight",en?sampleInsight:"在这个句子中，lingered 表示 Maya 为了继续看鸟而多停留了一会儿，带有从容、舍不得离开的意味，并非因为无法离开。");
    if(okay)advance();
  };
  const next=async()=>{
    if(busy||advancing.current)return;
    advancing.current=true;setBusy(true);
    const ticket=generation.current;
    if(stage==="words"&&state.word!=="lingered")await stream("word","lingered","lingered".startsWith(state.word)?state.word:"");
    if(stage==="sentence"&&state.typed!==sampleSentence)await stream("typed",sampleSentence,sampleSentence.startsWith(state.typed)?state.typed:"");
    if(stage==="keywords"&&!state.anchors.length){
      for(const id of [5,6,9,13]){if(ticket!==generation.current)return;setState(p=>({...p,anchors:[...p.anchors,id]}));await new Promise(r=>setTimeout(r,180));}
    }
    if(stage==="rewrite"&&!state.example)await stream("example",sampleRewrite);
    if(ticket!==generation.current)return;
    if(stage==="studio"&&studioTab!=="RECALL"){
      setStudioTab(studioTab==="WORD"?"SENTENCE":"RECALL");advancing.current=false;setBusy(false);return;
    }
    if(stage==="clinic"){setCelebrating(true);advancing.current=false;setBusy(false);return;}
    advance();
  };
  const target=()=>{
    if(stage==="read")return root.current?.querySelector<HTMLElement>('[data-tutorial-reading] button:nth-child(7)');
    if(stage==="separate")return root.current?.querySelector<HTMLElement>('nav[data-ui-role="Main navigation"] button');
    if(stage==="studio"||stage==="clinic")return root.current?.querySelector<HTMLElement>('nav[data-ui-studio] button[aria-pressed="true"]');
    return root.current?.querySelector<HTMLElement>('[data-tutorial-target="'+stage+'"]') || document.querySelector<HTMLElement>('[data-tutorial-modal] [data-tutorial-target="'+stage+'"]');
  };
  useLayoutEffect(()=>{
    if(celebrating){setGeometry(undefined);return;}
    let frame=0,disposed=false,revealPending=true;
    const locate=(reveal=false)=>{
      const node=target();if(!node)return;
      const raw=node.getBoundingClientRect();
      if(reveal&&(raw.top<8||raw.bottom>innerHeight-20))node.scrollIntoView({block:"nearest",behavior:"instant"});
      const a=node.getBoundingClientRect(),bw=Math.min(344,innerWidth-(innerWidth<768?112:24)),bh=bubble.current?.offsetHeight||230,m=12,gap=16;
      const x=Math.max(4,a.left-5),y=Math.max(4,a.top-5),w=Math.min(a.width+10,innerWidth-x-4),h=Math.min(a.height+10,innerHeight-y-4);
      const clamp=(v:number,max:number)=>Math.max(m,Math.min(v,max));
      const align=clamp(a.left+(a.width-bw)/2,innerWidth-bw-m);
      const candidates=[
        {bx:align,by:y-bh-gap,side:"below"},
        {bx:align,by:y+h+gap,side:"above"},
        {bx:x+w+gap,by:clamp(y,innerHeight-bh-m),side:"left"},
        {bx:x-bw-gap,by:clamp(y,innerHeight-bh-m),side:"right"},
      ];
      const fit=candidates.find(p=>p.bx>=m&&p.by>=m&&p.bx+bw<=innerWidth-m&&p.by+bh<=innerHeight-m);
      const position=fit||{bx:clamp(innerWidth-bw-m,innerWidth-bw-m),by:innerHeight-bh-m,side:"above"};
      const arrow=position.side==="left"||position.side==="right"?clamp(a.top+a.height/2-position.by,bh-18):clamp(a.left+a.width/2-position.bx,bw-18);
      if(!disposed)setGeometry({x,y,w,h,...position,arrow});
    };
    const schedule=(reveal=false)=>{revealPending ||= reveal;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{locate(revealPending);revealPending=false;});};
    const scrolled=()=>schedule(),resized=()=>schedule(true);
    schedule(true);
    const observer=new ResizeObserver(resized);if(root.current)observer.observe(root.current);if(bubble.current)observer.observe(bubble.current);
    window.addEventListener("scroll",scrolled,true);window.addEventListener("resize",resized);
    const observer2=new MutationObserver(scrolled);observer2.observe(document.getElementById("root")||document.body,{childList:true,subtree:true});
    return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();observer2.disconnect();window.removeEventListener("scroll",scrolled,true);window.removeEventListener("resize",resized);};
  },[stage,studioTab,celebrating,state.wordOpened,state.feedback]);
  const allowed=(node:EventTarget|null)=>node instanceof Element&&!!node.closest('[data-tutorial-controls],[data-tutorial-bubble],[data-tutorial-celebration]');
  const block=(event:React.SyntheticEvent)=>{if(!allowed(event.target)||(busy&&!(event.target as Element).closest('[data-tutorial-bubble]'))){event.preventDefault();event.stopPropagation();}};
  const sampleChange=(patch:Partial<TutorialPracticeState>)=>{
    update(patch);
    if(stage==="read"&&patch.wordOpened)advance();
    else if(["insight","insight-result"].includes(stage)&&patch.wordOpened===false)move(tutorialSteps.findIndex(r=>r[0]==="read"));
  };
  return <TutorialStorage.Provider value={storage}><LearningPetAppearance.Provider value={{name:"Lexi",state:samplePet,pat:noop}}>
    <div ref={root} data-ui-scene={scene} data-tutorial-stage={stage} className="tutorial-app min-h-screen flex flex-col md:flex-row bg-slate-50 text-slate-900" onClickCapture={block} onPointerDownCapture={block}
      onKeyDownCapture={e=>{if(e.key==="Tab"){
        const nodes=Array.from(document.querySelectorAll<HTMLElement>('[data-tutorial-controls] button:not(:disabled),[data-tutorial-controls] input:not(:disabled),[data-tutorial-controls] textarea,[data-tutorial-bubble] button:not(:disabled),[data-tutorial-celebration] button')).filter(n=>n.getClientRects().length>0&&!n.closest('[inert]'));
        if(nodes.length){const at=nodes.indexOf(document.activeElement as HTMLElement);e.preventDefault();nodes[(at+(e.shiftKey?-1:1)+nodes.length)%nodes.length]?.focus();}return;
      }if(e.key==="Escape"){e.preventDefault();exit();}else if(!allowed(e.target)){e.preventDefault();e.stopPropagation();}}}>
      <aside className="app-sidebar w-full md:w-80 bg-white border-b md:border-r border-slate-200 p-6 flex flex-col gap-6 shrink-0">
        <div className="flex items-center gap-3"><div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg"><i className="fas fa-paw text-xl"/></div><h1 className="text-2xl font-bold text-indigo-900 tracking-tight">LexiPet</h1></div>
        <div className="tutorial-sidebar-pet"><SoftPet view={basePet} bond={15} name="Lexi" onPat={noop} surface="stage"/></div>
        <MainNavigation mode={forage?"READER":feeding||stage==="digestion"?"FEEDING":stage==="companion"?"DAILY_REVIEW":stage==="clinic"?"WRITING_CLINIC":"EXERCISE"} feedingScene={stage==="digestion"?"digestion":"feeding"} onNavigate={{forage:noop,feeding:noop,digestion:noop,companion:noop,studio:noop}}/>
        <nav aria-label={tUi("Tools")} className="sidebar-tools"><button type="button"><i className="fas fa-gear"/> {tUi("Settings")}</button></nav>
      </aside>
      <main className="flex-1 min-w-0 p-4 md:p-8 tutorial-workspace"><div className="mx-auto max-w-5xl space-y-5">
        {forage&&<>
          {stage==="connection"&&<section className="candy-card space-y-3" data-tutorial-controls><h2 className="text-xl font-semibold">{tUi("Browser Extension")}</h2><img data-tutorial-target="connection" className="tutorial-extension-shot" src="/tutorial/community-connection.svg" alt={en?"Illustration of the local LexiPet extension word card":"LexiPet 本机取词卡示意"}/><p className="text-sm">{en?"This illustration uses sample text. Install and connect later; Connected appears only after a verified connection.":"此图仅为合成示例。可以稍后安装与连接；只有真实验证成功后才会显示已连接。"}</p></section>}
          {stage!=="connection"&&<TutorialReading state={state} stage={stage} onChange={sampleChange} onInsight={()=>void showInsight()}/>}
        </>}
        {feeding&&<TutorialFeeding state={state} stage={stage} onChange={patch=>{update(patch);if(stage==="words"&&patch.word==="lingered")move(tutorialSteps.findIndex(r=>r[0]==="sentence"));}} onSkipTyping={()=>move(tutorialSteps.findIndex(r=>r[0]==="keywords"))} onFeedback={()=>{update({feedback:true});move(tutorialSteps.findIndex(r=>r[0]==="feedback-result"));}} onSave={()=>{update({saved:true});advance();}}/>}
        {stage==="digestion"&&<div inert><DigestionPractice errors={empty} words={empty} onComplete={noop}/></div>}
        {stage==="companion"&&<div inert><CompanionTime words={empty} reviewEvents={empty} learningEvents={empty} petName="Lexi" onRecordBatch={noop} onReward={noop} onOpenFreePractice={noop} onLearningErrors={noop} onSaveInsight={noop}/></div>}
        {(stage==="studio"||stage==="clinic")&&<><StudioNavigation active={stage==="clinic"?"CLINIC":studioTab} onSelect={noop}/><div inert>{stage==="clinic"?<WritingClinic passages={empty} onComplete={noop}/>:<Exercise words={empty} petStats={sampleStats} initialTab={studioTab==="CLINIC"?"WORD":studioTab} onRecordReview={noop} onSaveInsight={noop} onLearningErrors={noop} onKeyboardVisibility={noop} onComplete={noop}/>}</div></>}
      </div></main>
      {!celebrating&&<>
        <div className="tutorial-main-dim" aria-hidden="true"/>
        {geometry&&<div className="tutorial-spotlight" aria-hidden="true" style={{left:geometry.x,top:geometry.y,width:geometry.w,height:geometry.h}}/>}
        <aside ref={bubble} data-tutorial-bubble role="dialog" aria-modal="true" aria-label={en?"Interactive tutorial":"交互式教程"} className="tutorial-bubble" data-arrow={geometry?.side} style={{left:geometry?.bx??12,top:geometry?.by??12,visibility:geometry?"visible":"hidden","--tutorial-arrow":(geometry?.arrow??30)+"px"} as React.CSSProperties}>
          <p className="text-xs text-slate-500">{en?"Let’s get to know Lexi!":"一起认识 Lexi 吧！"} · {index+1}/{tutorialSteps.length}</p>
          <h2 className="mt-2 text-base font-semibold">{en?row[2]:row[4]}</h2><p className="mt-2 text-sm leading-relaxed">{en?row[3]:row[5]}</p>
          {stage==="studio"&&<p className="mt-2 text-xs font-semibold">{tUi(studioTab==="WORD"?"Words":studioTab==="SENTENCE"?"Sentence Typing":"Rewrite")}</p>}
          <div className="mt-4 flex items-center gap-3 text-sm"><button type="button" onClick={()=>move(Math.max(0,index-1))} disabled={index===0} className="tutorial-secondary disabled:opacity-30">{tUi("Back")}</button><button type="button" onClick={exit} className="tutorial-secondary">{tUi("Skip tutorial")}</button>
            {!actionStep&&<button type="button" onClick={()=>void next()} disabled={busy} className="tutorial-next ml-auto">{busy?(en?"Showing…":"演示中…"):stage==="clinic"?(en?"All done":"全部完成"):tUi("Next")}</button>}
          </div>
          {stage==="feedback"&&<button className="tutorial-secondary mt-2 underline" onClick={()=>move(tutorialSteps.findIndex(r=>r[0]==="save"))}>{en?"Continue without AI feedback":"不使用 AI 反馈，直接继续"}</button>}
        </aside>
      </>}
      {celebrating&&<section role="dialog" aria-modal="true" aria-label={en?"All set!":"准备好啦！"} data-tutorial-celebration className="tutorial-celebration">
        <div className="tutorial-confetti" aria-hidden="true">{Array.from({length:32},(_,i)=><i key={i} style={{left:(i*37%100)+"%",animationDelay:(i%7)*.09+"s",background:["#e6a4bf","#b9a5e7","#f3d895","#a6d8c5"][i%4],transform:`rotate(${i*31}deg)`}}/>)}</div>
        <div className="tutorial-celebration-card"><div className="tutorial-happy-pet"><SoftPet view={{...basePet,mood:"excited",reaction:"excited",version:1}} bond={15} name="Lexi" onPat={noop} surface="stage"/><span className="tutorial-heart" aria-hidden="true">♥</span></div><h1>{en?"All set!":"准备好啦！"}</h1><p>{en?"I'm so happy to meet you!":"很高兴认识你！"}</p><button className="tutorial-next tutorial-explore" onClick={()=>{generation.current++;onExit("completed");}}>{en?"Let's explore!":"开始探索！"}</button></div>
      </section>}
    </div>
  </LearningPetAppearance.Provider></TutorialStorage.Provider>;
}
