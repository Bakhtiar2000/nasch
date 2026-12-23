import { activityWindow, dueReminder } from './cart-reminder-rules';

const rule = {
  firstAfterHours: 3,
  repeatAfterHours: 24,
  maxReminders: 2,
  stopAfterDays: 7,
};
const t0 = new Date('2026-12-20T00:00:00Z');
const at = (hours: number) => new Date(t0.getTime() + hours * 3_600_000);

describe('dueReminder', () => {
  it('waits for the first delay', () => {
    expect(dueReminder(t0, [], at(2), rule)).toBeNull();
    expect(dueReminder(t0, [], at(3), rule)).toBe(1);
  });
  it('spaces reminders and caps them', () => {
    const one = [{ sequence: 1, sentAt: at(3) }];
    expect(dueReminder(t0, one, at(10), rule)).toBeNull();
    expect(dueReminder(t0, one, at(27), rule)).toBe(2);
    const two = [...one, { sequence: 2, sentAt: at(27) }];
    expect(dueReminder(t0, two, at(80), rule)).toBeNull();
  });
  it('leaves an old basket alone', () => {
    expect(dueReminder(t0, [], at(7 * 24 + 1), rule)).toBeNull();
  });
});

describe('activityWindow', () => {
  it('spans from the stop age to the first delay', () => {
    const w = activityWindow(at(200), rule);
    expect(w.to).toEqual(at(197));
    expect(w.from).toEqual(at(200 - 168));
  });
});
