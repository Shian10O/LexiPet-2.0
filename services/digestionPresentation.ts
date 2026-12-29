import type { DigestionTraining } from "./digestionTasks";
type Task = NonNullable<DigestionTraining["batch"]>["tasks"][number];
export function digestionGroups(tasks: Task[]) {
  const groups = new Map<string, Task & { taskIds: string[] }>();
  for (const task of tasks) {
    const key = task.root.trim().toLowerCase(),
      old = groups.get(key);
    if (old) {
      old.taskIds.push(task.id);
      old.words = [
        ...old.words,
        ...task.words.filter(
          (word) =>
            !old.words.some(
              (existing) =>
                existing.word.trim().toLowerCase() ===
                word.word.trim().toLowerCase(),
            ),
        ),
      ];
      old.letters = [...new Set([...old.letters, ...task.letters])];
      old.errorKeys = [...new Set([...old.errorKeys, ...task.errorKeys])];
    } else
      groups.set(key, {
        ...task,
        taskIds: [task.id],
        words: [
          ...new Map(
            task.words.map((word) => [word.word.trim().toLowerCase(), word]),
          ).values(),
        ],
      });
  }
  return [...groups.values()];
}
