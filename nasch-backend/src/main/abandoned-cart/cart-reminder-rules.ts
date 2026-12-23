export interface ReminderRule {
  firstAfterHours: number;
  repeatAfterHours: number;
  maxReminders: number;
  stopAfterDays: number;
}

const HOUR = 3_600_000;

/**
 * Which reminder, if any, is due now for a basket last touched at
 * `lastActivity`, given the reminders already sent for that same activity.
 * Changing the basket is new activity, so the count starts again.
 */
export function dueReminder(
  lastActivity: Date,
  sent: { sequence: number; sentAt: Date }[],
  now: Date,
  rule: ReminderRule,
): number | null {
  const idle = now.getTime() - lastActivity.getTime();
  if (idle < rule.firstAfterHours * HOUR) return null;
  if (idle > rule.stopAfterDays * 24 * HOUR) return null;
  if (sent.length >= rule.maxReminders) return null;
  const last = sent.reduce<Date | null>(
    (a, r) => (!a || r.sentAt > a ? r.sentAt : a),
    null,
  );
  if (last && now.getTime() - last.getTime() < rule.repeatAfterHours * HOUR)
    return null;
  return sent.length + 1;
}

/** The window of last-activity times that can have a reminder due. */
export function activityWindow(now: Date, rule: ReminderRule) {
  return {
    from: new Date(now.getTime() - rule.stopAfterDays * 24 * HOUR),
    to: new Date(now.getTime() - rule.firstAfterHours * HOUR),
  };
}

/** A reminder "worked" if the customer ordered within this long after it. */
export const RECOVERY_WINDOW_MS = 7 * 24 * HOUR;
