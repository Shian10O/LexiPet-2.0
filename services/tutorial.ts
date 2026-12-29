export const tutorialKey = "lexipet_interactive_tutorial_v2";
export const sampleSentence =
  "Although the morning was cold, Maya lingered by the river to watch the birds.";
export const sampleRewrite =
  "Drawn by the birds, Maya chose to stay beside the river despite the morning chill.";
export const sampleInsight =
  "Here, lingered means stayed longer because Maya wanted to keep watching the birds. It suggests an unhurried choice to remain, rather than simply being unable to leave.";
export const tutorialSteps = [
  [
    "connection",
    "Forage",
    "Connect your reading",
    "Connected turns green only after a real connection. After installation, refresh/check the status; you can finish this tutorial without connecting.",
    "连接你的阅读",
    "真实连接成功后，已连接状态才会变绿。安装后可刷新或检查状态；没有连接插件也能完成本教程。",
  ],
  [
    "read",
    "Forage",
    "Read at your own pace",
    "Click lingered in this sample to see its meaning in context.",
    "自由阅读",
    "点击示例中的 lingered，看看它在这句话中的含义。",
  ],
  [
    "insight",
    "Forage",
    "Explore an Insight",
    "Try Explain this context. This prepared sample uses no AI quota.",
    "体验语境分析",
    "试着点击解释此语境。这是预设教学示例，不使用 AI 额度。",
  ],
  ["insight-result", "Forage", "A little context makes a difference", "This is a fixed example for lingered in this sentence, not a live AI response.", "放回语境，更容易理解", "这是针对 lingered 和当前句子的预设示例，不会调用真实 AI。"],
  [
    "separate",
    "Forage",
    "Read whenever you like. Learn when you're ready.",
    "Collect words while reading, then carry on with your day. Feeding is ready whenever you have time to learn.",
    "随时阅读，准备好时再学习。",
    "阅读时可以自由收集词语，然后继续自己的事情。有时间学习时，再打开投喂。",
  ],
  [
    "words",
    "Feeding",
    "Complete the word",
    "Type lingered into the letter boxes, or choose Next to watch it fill in.",
    "补全目标词",
    "在字母格里输入 lingered，也可以点击下一步观看自动输入。",
  ],
  [
    "sentence",
    "Feeding",
    "Type on the original sentence",
    "Sentence typing is optional: start typing on the pale text, or click a word to select keywords and move straight to Rewrite.",
    "在原句上打字",
    "原句打字可选：可以直接输入，让浅灰文字逐渐变深；也可以用鼠标点击原句词块，直接选择关键词并改写。",
  ],
  [
    "keywords",
    "Feeding",
    "Keep a few clues",
    "Choose keywords to help recall the sentence. Next can demonstrate a useful selection.",
    "留几个记忆线索",
    "点击词块选择关键词，帮助回想原句。下一步也可以演示一组合适的线索。",
  ],
  [
    "rewrite",
    "Feeding",
    "Make the meaning your own",
    "Keep the meaning and reorganise the sentence in your own words. Next shows one possible rewrite separately from your draft.",
    "用自己的话表达",
    "保留原意，尝试重新组织句子。下一步会单独展示一种改写范例，保留你的教学输入。",
  ],
  [
    "feedback",
    "Feeding",
    "AI feedback is optional",
    "Try Optional AI Feedback to view a prepared example about our sample rewrite. Your own tutorial writing is not evaluated.",
    "AI 反馈由你选择",
    "点击可选 AI 反馈，查看针对预设改写的教学案例。你自己的教学输入不会被评价。",
  ],
  ["feedback-result", "Feeding", "Make the next version a little clearer", "The prepared sample includes meaning, structure and specific expression suggestions. In real practice AI feedback is optional.", "让下一次表达更清楚", "预设反馈包含原意、结构和具体表达建议。正式练习中的 AI 反馈始终可选。"],
  [
    "save",
    "Feeding",
    "Save when you're ready",
    "In ordinary practice, Save & Continue saves your work with or without AI. Here it only completes the sample.",
    "准备好后保存",
    "正常练习中，保存并继续会保存练习，无需等待 AI。这里仅演示完成效果。",
  ],
  [
    "digestion",
    "Digestion",
    "Strengthen difficult points",
    "Return to spelling, typing and other difficulties that appeared in practice.",
    "巩固困难点",
    "针对练习中暴露的拼写、打字等困难进行巩固。",
  ],
  [
    "companion",
    "Companion Time",
    "Return for a little company",
    "Learned material can appear again in later reviews, with Lexi keeping you company.",
    "回来复习，也有陪伴",
    "学过的内容会在后续复习中再次出现，Lexi 会陪着你。",
  ],
  [
    "studio",
    "Studio",
    "Practise whenever you choose",
    "Choose your own practice without waiting for a scheduled review.",
    "自主练习",
    "不必等待复习安排，随时选择自己想练的内容。",
  ],
  [
    "clinic",
    "Studio",
    "Explore Writing Clinic",
    "Analyse a reference with AI, rewrite sentence by sentence, reconstruct a whole passage, then apply its topic words, structure and expressions to a new task.",
    "认识写作诊所",
    "可用 AI 分析参考篇章、逐句复写、整段重构，再通过新题目练习学到的主题词、写作结构和语言表达。",
  ],
] as const;
export type TutorialStage = (typeof tutorialSteps)[number][0];
export function readTutorial():
  "active" | "completed" | "skipped" | "existing" {
  try {
    const stored = localStorage.getItem(tutorialKey);
    if (stored === "completed" || stored === "skipped" || stored === "existing")
      return stored;
    if (stored === "active") return "skipped";
    // V1 completion remains respected. An interrupted old banner is not resumed.
    if (localStorage.getItem("lexipet_first_tutorial_v1") !== null)
      return "existing";
    for (const key of [
      "lexipet_words",
      "lexipet_passages",
      "lexipet_reviews",
      "lexipet_events",
    ]) {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(value) && value.length) return "existing";
    }
    if (localStorage.getItem("lexipet_stats")) return "existing";
  } catch {
    return "existing";
  }
  return "active";
}
export function persistTutorial(state: string) {
  try {
    localStorage.setItem(tutorialKey, state);
  } catch {}
}
