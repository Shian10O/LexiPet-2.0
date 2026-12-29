import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {createCommunityDemo} from "../server/communityDemo";
import {CommunityVault} from "../server/communityVault";
import {prepareCommunityTask,validateCommunityOutput} from "../server/communityTasks";
import {taskMetricIds} from "../services/clinicContract";
const passage="The committee must take into account the cost of repairs.";
const writing="Repair expenses need careful consideration.";
const sourceResult={paragraphType:"claim",sentences:[{original:passage,role:"claim",explanation:"States a cost concern.",keywords:["take into account"]}],logicSummary:"Cost is central.",weaknesses:[]};
const task={schemaVersion:"clinic-transfer-task-v1",prompt:"Write a proposal to improve a neighborhood library and explain visitor needs.",taskRequirements:[{id:"r1",text:"Recommend a change and justify it."}],targetExpressions:[{expression:"take into account",sourceQuote:"take into account",variants:[],required:true,fitnessBasis:"This expression naturally emphasizes considering visitor needs."}],logicalStructure:[{role:"Recommendation and reason"}],referenceExpressions:[]};
function feedback(type:"sentence"|"reconstruction"|"transfer"){
  return {schemaVersion:"clinic-feedback-v2",rubricVersion:"clinic-rubric-v2",taskType:type,language:"en",metrics:taskMetricIds[type].map(id=>({id,score:70,status:"assessed",evidence:"Synthetic evidence."})),corrections:[],improvements:[],referenceRewrite:"Repair costs merit consideration.",transferTip:null};
}
const fixtures:Array<{featureId:string,entry:string,input:unknown,output:unknown,expected:string}>= [
 {featureId:"writing.source-analysis",entry:"writing-clinic",input:{passage,language:"en"},output:sourceResult,expected:"source-analysis-v2"},
 {featureId:"writing.reconstruct",entry:"writing-clinic",input:{passage,writing},output:{score:70,feedback:"Synthetic feedback."},expected:'"score":70'},
 {featureId:"writing.application",entry:"writing-clinic",input:{writingPrompt:"Write a short proposal.",structure:"Reason and suggestion",writing},output:"Synthetic qualitative feedback.",expected:"Synthetic qualitative feedback."},
 {featureId:"remix.generate",entry:"companion.remix",input:{vocabularyBlock:"lantern; evening; careful"},output:"A careful student lit a lantern in the evening.",expected:"A careful student"},
 {featureId:"clinic.sentence",entry:"writing-clinic",input:{original:passage,writing,anchors:[],language:"en"},output:feedback("sentence"),expected:"clinic-feedback-v2"},
 {featureId:"clinic.reconstruct",entry:"writing-clinic",input:{original:passage,writing,language:"en"},output:feedback("reconstruction"),expected:"clinic-feedback-v2"},
 {featureId:"clinic.transfer.evaluate",entry:"writing-clinic",input:{prompt:"Write a short proposal.",writing,targetExpressions:["take into account"],language:"en"},output:feedback("transfer"),expected:"clinic-feedback-v2"},
 {featureId:"clinic.transfer.generate",entry:"writing-clinic",input:{passage,selectedExpressions:["take into account"],language:"en"},output:task,expected:"clinic-transfer-generation-v1"},
];
let at=0;const vault=new CommunityVault({memoryOnly:true});
const server=await createCommunityDemo({vault,lookup:()=>({}),adapter:async(config,plan)=>{
  assert.equal(config.key,"synthetic-fake-key-not-real");
  // Never send optional sourceArticle or metadata to model.
  assert.ok(!plan.prompt.includes("ignored-sourceArticle"));
  const fixture=fixtures[at++]; assert.equal(plan.featureId,fixture.featureId);
  return typeof fixture.output==="string"?fixture.output:JSON.stringify(fixture.output);
}});
await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
const address=server.address();assert.ok(address&&typeof address==="object");const origin="http://127.0.0.1:"+address.port;
try{
  const response=await fetch(origin+"/api/community/session",{headers:{Origin:origin,"Sec-Fetch-Site":"same-origin"}});
  const session=await response.json(),cookie=response.headers.get("set-cookie")!.split(";")[0];
  const headers={Cookie:cookie,Origin:origin,"X-Lexi-CSRF":session.csrf,"Sec-Fetch-Site":"same-origin","Content-Type":"application/json"};
  const cfg=await fetch(origin+"/api/community/settings",{method:"POST",headers,body:JSON.stringify({provider:"zhipu",model:"glm-fixture",key:"synthetic-fake-key-not-real",remember:false})});
  assert.equal(cfg.status,200);
  for(const f of fixtures){
    const response=await fetch(origin+"/api/ai/task",{method:"POST",headers,body:JSON.stringify({featureId:f.featureId,entry:f.entry,input:f.input,requestId:randomUUID(),sourceArticle:"ignored-sourceArticle"})});
    const text=await response.text();assert.equal(response.status,200,f.featureId);assert.ok(text.includes('"type":"result"')&&text.includes('"type":"complete"')&&text.includes(f.expected),f.featureId);
    console.log("PASS HTTP "+f.featureId);
  }
  assert.equal(at,fixtures.length);
}finally{await new Promise<void>(r=>server.close(()=>r()));}
function make(f:typeof fixtures[number],input:unknown=f.input){return prepareCommunityTask({featureId:f.featureId,entry:f.entry,input,requestId:randomUUID()},"task",false)!;}
const source=make(fixtures[0]);
assert.throws(()=>validateCommunityOutput(source,JSON.stringify({...sourceResult,sentences:[{...sourceResult.sentences[0],original:"Altered."}]})));
assert.throws(()=>validateCommunityOutput(source,JSON.stringify({...sourceResult,sentences:[{...sourceResult.sentences[0],original:passage.split(" ").slice(0,2).join(" ")},{...sourceResult.sentences[0],original:passage.split(" ").slice(2).join(" ")}]})));
const decoded:any=validateCommunityOutput(source,JSON.stringify({...sourceResult,sentences:[{...sourceResult.sentences[0],keywords:["not in source"]}]}));
assert.equal(decoded.sentences[0].keywords.length,0);
const exact=make(fixtures[4],{original:passage,writing:passage,language:"en"});
assert.throws(()=>validateCommunityOutput(exact,JSON.stringify(feedback("sentence"))));
assert.throws(()=>validateCommunityOutput(make(fixtures[4]),JSON.stringify({...feedback("sentence"),corrections:[{original:"Invented unrelated quote",correction:"Different quote",reason:"Synthetic",category:"grammar"}]})));
assert.throws(()=>validateCommunityOutput(make(fixtures[7]),JSON.stringify({...task,prompt:"Write: "+passage})));
assert.throws(()=>validateCommunityOutput(make(fixtures[1]),JSON.stringify({score:200,feedback:"Synthetic"})));
const invalid=prepareCommunityTask({featureId:"clinic.sentence",entry:"extension.insight",requestId:randomUUID(),input:fixtures[4].input},"task",true);
assert.equal(invalid,null);
const multi=make(fixtures[0],{passage:passage+"\n\nThe library needs renewal.",wholeArticle:true,language:"en"});
const multiResult:any=validateCommunityOutput(multi,JSON.stringify({paragraphs:[sourceResult,{...sourceResult,sentences:[{original:"The library needs renewal.",role:"claim",explanation:"A need.",keywords:["renewal"]}]}]}));
assert.equal(multiResult.paragraphs.length,2);
console.log("PASS 9 additional deterministic contract safeguards; 8 loopback task calls, no real API.");
