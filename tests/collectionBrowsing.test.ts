import { test } from "node:test";
import assert from "node:assert/strict";
import {
  collectionGroups,
  selectCollectionWords,
} from "../services/collectionBrowsing";
import { summarizePatterns } from "../services/typingEvidence";
import { markFed } from "../services/domain";
import { reviewScheduler } from "../services/reviewScheduler";
test("date selection deduplicates Word IDs; notes/search preserve all contexts; missing sentence explicit", () => {
  const now = Date.now();
  const words: any[] = [
    {
      id: "a",
      word: "Apple",
      definition: "fruit",
      capturedAt: now,
      contexts: [
        { id: "c1", sentence: "An apple.", collectedAt: now, notes: "pie" },
        { id: "c2", sentence: "Apple trees.", collectedAt: now - 86400000 },
      ],
    },
    {
      id: "b",
      word: "Banana",
      definition: "fruit",
      capturedAt: now,
      contexts: [{ id: "c3", sentence: "", collectedAt: now }],
    },
  ];
  assert.equal(
    collectionGroups(words, "pie", true)[0][1][0].contexts.length,
    2,
  );
  assert.equal(collectionGroups(words, "", false, "date").length, 2);
  const selected = selectCollectionWords(words, ["a", "a", "b"]);
  assert.equal(selected.ready.length, 1);
  assert.equal(selected.missing.length, 1);
  assert.deepEqual(
    collectionGroups(words, "", false, "letter").map(([k]) => k),
    ["A", "B"],
  );
});
test("re-feeding preserves FSRS, first fed and reviewed dates", () => {
  const w: any = {
    id: "a",
    word: "apple",
    isReviewed: true,
    capturedAt: 1,
    fedAt: 100,
    reviewedAt: 100,
    learningState: "reviewing",
  };
  const scheduled = reviewScheduler.initializeItem(w, 100);
  const replay = markFed(scheduled, 9000);
  assert.deepEqual(replay.scheduler, scheduled.scheduler);
  assert.equal(replay.fedAt, 100);
  assert.equal(replay.reviewedAt, 100);
});
test("all-time Patterns retain old errors without changing default 30-day engine calculation", () => {
  const now = Date.now();
  const errors: any[] = [
    {
      id: "old",
      timestamp: now - 60 * 86400000,
      targetWord: "apple",
      targetChar: "p",
      userTyped: "b",
    },
  ];
  assert.equal(summarizePatterns(errors, [], now).length, 0);
  assert.equal(summarizePatterns(errors, [], now, true)[0].count, 1);
});

test("legacy reviewed timestamp protects known original context but never later collections", async()=>{
 const {contextWasFed}=await import("../services/contextFeeding");
 const word:any={id:"legacy",isReviewed:true,reviewedAt:200,contexts:[{id:"old",sentence:"An apple.",collectedAt:100}]};
 assert.equal(contextWasFed(word,word.contexts[0]),true);
 assert.equal(contextWasFed({...word,contexts:[...word.contexts,{id:"new",sentence:"New apple.",collectedAt:300}]},{id:"new",sentence:"New apple.",collectedAt:300}),false);
});


test("Pattern evidence deduplicates imported IDs but retains distinct positions and independent practices",()=>{
 const now=Date.now(),make=(id:string,practiceId:string,position:number)=>({id,practiceId,position,timestamp:now,targetWord:"resilient",targetChar:"e",userTyped:"r",inputCondition:"copy",operation:"substitution"} as any);
 const first=make("one","p1",1),second=make("two","p1",6),third=make("three","p2",1);
 const rows=summarizePatterns([first,{...first},second,third],[],now,true);
 assert.equal(rows[0].count,3);assert.equal(rows[0].practices,2);assert.deepEqual(rows[0].sampleWords,["resilient"]);assert.equal(rows[0].status,"Practice Candidate");assert.equal(summarizePatterns([first],[],now)[0].status,"Observed");
});
