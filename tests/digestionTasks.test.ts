import { test } from "node:test";
import assert from "node:assert/strict";
import {
  reconcileDigestionTasks,
  pendingDigestionTasks,
  completeDigestionTask,
  digestionTrainingSchema,
} from "../services/digestionTasks";
import { parseBackup } from "../services/backup";
const now = Date.now(),
  errors: any[] = Array.from({ length: 3 }, (_, i) => ({
    id: "e" + i,
    targetWord: "resilient",
    targetChar: "e",
    userTyped: "r",
    timestamp: now - i,
  }));
let n = 0;
const id = () => "task-" + ++n;
test("Each current root is independent even when they train the same letter; history and health facts stay untouched", () => {
  const before = structuredClone(errors);
  let s = reconcileDigestionTasks(undefined, errors, [], [], now, id);
  const count = s.batch!.tasks.length;
  assert.ok(count > 1);
  s = completeDigestionTask(s, s.batch!.tasks[0].id, "real-practice", now + 1);
  assert.equal(pendingDigestionTasks(s).length, count - 1);
  const resumed = reconcileDigestionTasks(
    s,
    errors,
    [],
    errors.map((e) => e.id),
    now + 2,
    id,
  );
  assert.equal(resumed, s);
  assert.deepEqual(errors, before);
  for (const t of pendingDigestionTasks(s))
    s = completeDigestionTask(s, t.id, "real-" + t.id, now + 3);
  assert.equal(pendingDigestionTasks(s).length, 0);
  assert.equal(reconcileDigestionTasks(s, errors, [], [], now + 4, id), s);
  assert.equal(completeDigestionTask(s, s.batch!.tasks[0].id, "duplicate"), s);
  const next = reconcileDigestionTasks(
    s,
    [...errors, { ...errors[0], id: "new", timestamp: now + 5 }],
    [],
    [],
    now + 6,
    id,
  );
  assert.ok(pendingDigestionTasks(next).length > 0);
  assert.notEqual(next.batch!.id, s.batch!.id);
});
test("Current task receipts round-trip in existing standard backup without Bond, reward or error changes", () => {
  let training = reconcileDigestionTasks(undefined, errors, [], [], now, id);
  training = completeDigestionTask(
    training,
    training.batch!.tasks[0].id,
    "practice",
    now + 1,
  );
  const stats: any = {
    name: "Lexi",
    level: 1,
    exp: 0,
    nextLevelExp: 200,
    hunger: 70,
    happiness: 80,
    digestion: 0,
    vitality: 100,
    lastFedAt: now,
    lastInteractionAt: now,
    lastDetoxAt: 0,
    state: "HAPPY",
    errorRecords: errors,
    focusWords: [],
    digestionTraining: training,
  };
  const b = parseBackup(
    JSON.stringify({
      version: 2,
      words: [],
      passages: [],
      petStats: stats,
      learningEvents: [],
      reviewEvents: [],
    }),
  );
  assert.deepEqual(b.petStats, stats);
  assert.equal(b.learningEvents.length, 0);
  assert.equal(b.petStats.petFacts, undefined);
});

test("ordinary digestion completion has a 1.2s manager cue and no full-set completion cue", async () => {
  const { createCompanionManager } =
    await import("../services/companionInteraction");
  let now = 10000;
  const m = createCompanionManager(() => now);
  m.dispatch({ type: "scene", scene: "digestion" });
  m.dispatch({ type: "digestion_completed", id: "one-group" });
  assert.equal(m.getSnapshot().cue?.event, "digestion_completed");
  assert.ok(m.getSnapshot().cue!.until - now <= 1200);
  now += 1300;
  m.tick();
  assert.notEqual(m.getSnapshot().cue?.event, "digestion_completed");
});

test("drill typos stay with the current finite task instead of re-creating completed roots", async () => {
  const { attachDigestionPracticeErrors } =
    await import("../services/digestionTasks");
  const original: any[] = "BMWYE"
    .split("")
    .map((targetChar, i) => ({
      id: "original-" + i,
      targetWord: "synthetic",
      targetChar,
      userTyped: "x",
      timestamp: now - 100 - i,
    }));
  let state = reconcileDigestionTasks(undefined, original, [], [], now, id);
  const roots = pendingDigestionTasks(state).map((t) => t.root);
  assert.ok(
    roots.includes("sub-") &&
      roots.includes("mis-") &&
      roots.includes("ject") &&
      roots.includes("-ward"),
  );
  for (const root of ["sub-", "mis-", "ject"]) {
    for (const task of pendingDigestionTasks(state).filter(
      (t) => t.root === root,
    ))
      state = completeDigestionTask(state, task.id, "done-" + root, now);
  }
  const ward = pendingDigestionTasks(state).find((t) => t.root === "-ward")!;
  const slip: any = {
    id: "slip-during-ward",
    targetWord: "homeward",
    targetChar: "e",
    userTyped: "r",
    timestamp: now + 1,
    practiceId: "ward-session",
  };
  const before = structuredClone(state),
    history = [...original, slip];
  // The previous implementation demonstrably re-created ject for this same drill typo.
  const oldBehaviour = reconcileDigestionTasks(
    state,
    history,
    [],
    [],
    now + 2,
    id,
  );
  assert.ok(pendingDigestionTasks(oldBehaviour).some((t) => t.root === "ject"));
  state = attachDigestionPracticeErrors(state, [ward.id], "ward-session", [
    slip,
  ]);
  assert.deepEqual(before.batch!.completed, state.batch!.completed);
  assert.deepEqual(state.settledErrorKeys, before.settledErrorKeys);
  assert.equal(
    attachDigestionPracticeErrors(state, [ward.id], "ward-session", [slip]),
    state,
  );
  // Exiting early and restoring a backup must retain the task and its attached errors.
  const resumed = digestionTrainingSchema.parse(
    JSON.parse(JSON.stringify(state)),
  );
  assert.deepEqual(
    pendingDigestionTasks(
      reconcileDigestionTasks(resumed as typeof state, history, [], [], now + 3, id),
    ).map((t) => t.root),
    pendingDigestionTasks(before).map((t) => t.root),
  );
  state = completeDigestionTask(state, ward.id, "ward-session", now + 4);
  state = reconcileDigestionTasks(state, history, [], [], now + 5, id);
  assert.deepEqual(
    pendingDigestionTasks(state).map((t) => t.root),
    roots.filter((r) => !["sub-", "mis-", "ject", "-ward"].includes(r)),
  );
  for (const task of pendingDigestionTasks(state))
    state = completeDigestionTask(state, task.id, "done-" + task.id, now + 6);
  assert.equal(pendingDigestionTasks(state).length, 0);
  assert.equal(
    reconcileDigestionTasks(state, history, [], [], now + 7, id),
    state,
  );
  assert.deepEqual(history, [...original, slip]);
  // Truly new independent learning errors remain eligible for training.
  const independent = {
    ...slip,
    id: "new-learning-error",
    practiceId: "other-learning",
    timestamp: now + 8,
  };
  const newBatch = reconcileDigestionTasks(
    state,
    [...history, independent],
    [],
    [],
    now + 9,
    id,
  );
  assert.ok(pendingDigestionTasks(newBatch).length > 0);
  assert.notEqual(newBatch.batch!.id, state.batch!.id);
});

test("association is limited to the active practice and never silently settles another task", async () => {
  const { attachDigestionPracticeErrors } =
    await import("../services/digestionTasks");
  let state = reconcileDigestionTasks(undefined, errors, [], [], now, id);
  const task = state.batch!.tasks[0],
    slip: any = { ...errors[0], id: "owned-slip", practiceId: "owned" };
  assert.equal(
    attachDigestionPracticeErrors(state, [task.id], "other", [slip]),
    state,
  );
  assert.equal(
    attachDigestionPracticeErrors(state, [], "owned", [slip]),
    state,
  );
  assert.equal(
    attachDigestionPracticeErrors(state, ["missing"], "owned", [slip]),
    state,
  );
  state = completeDigestionTask(state, task.id, "owned", now + 1);
  assert.equal(
    attachDigestionPracticeErrors(state, [task.id], "owned", [slip]),
    state,
  );
});
