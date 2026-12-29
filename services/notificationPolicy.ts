import { companionConfig } from "./companionConfig";

export interface ReminderState {
  day: string;
  morningDelivered: boolean;
  eveningDelivered: boolean;
  activity: boolean;
  fedToday?: boolean;
}
export interface NotificationPolicy {
  enabled: boolean;
  morning: readonly [number, number];
  evening: readonly [number, number];
  quiet: readonly [number, number];
}
export function localClock(now: number, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(now));
  const get = (name: string) => parts.find((part) => part.type === name)!.value;
  return {
    day: `${get("year")}-${get("month")}-${get("day")}`,
    hour: Number(get("hour")),
  };
}
export function reminderStatus(
  contentReady: boolean,
  state: ReminderState | undefined,
  now: number,
  timeZone: string,
  policy: NotificationPolicy = companionConfig.notifications,
) {
  const { day, hour } = localClock(now, timeZone);
  const current: ReminderState =
    state?.day === day
      ? state
      : {
          day,
          morningDelivered: false,
          eveningDelivered: false,
          activity: false,
        };
  const between = (range: readonly [number, number]) =>
    range[0] < range[1]
      ? hour >= range[0] && hour < range[1]
      : hour >= range[0] || hour < range[1];
  const window: "morning" | "evening" | undefined = between(policy.morning)
    ? "morning"
    : between(policy.evening)
      ? "evening"
      : undefined;
  const notificationAllowed =
    contentReady &&
    policy.enabled &&
    !current.activity &&
    !current.fedToday &&
    !between(policy.quiet) &&
    !!window &&
    !(window === "morning"
      ? current.morningDelivered
      : current.eveningDelivered);
  return { contentReady, notificationAllowed, window, state: current };
}
export function dismissReminder(
  state: ReminderState,
  window: "morning" | "evening",
): ReminderState {
  return {
    ...state,
    ...(window === "morning"
      ? { morningDelivered: true }
      : { eveningDelivered: true }),
  };
}
