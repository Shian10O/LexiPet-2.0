// Community never transmits product analytics or background telemetry.
export function trackProductEvent(_type: string, _detail: Record<string, unknown> = {}) {}
export function installProductAnalytics() {}
export function surfaceForMode(mode: string): string {
  switch (mode) {
    case "READER":
      return "forage";
    case "FEEDING":
      return "feeding";
    case "DAILY_REVIEW":
      return "companion";
    case "EXERCISE":
      return "exercise";
    case "WRITING_CLINIC":
      return "writing-clinic";
    case "ARCHIVE":
      return "archive";
    default:
      return "app";
  }
}