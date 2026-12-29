/** Technical and notification policies; none of these are FSRS intervals. */
export const companionConfig = {
  firstReview: { localDayOffset: 1 },
  remix: {
    maxItems: 60,
    maxContextChars: 18000,
    maxEstimatedTokens: 6500,
    maxSegmentWords: 70,
    maxOutputChars: 20000,
  },
  keywords: { shortSentenceWords: 8, short: [2, 3], normal: [3, 4] } as const,
  backlogHintThreshold: 15,
  notifications: {
    enabled: true,
    morning: [8, 11],
    evening: [21, 22],
    quiet: [22, 8],
  } as const,
};
