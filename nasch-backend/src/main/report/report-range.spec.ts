import { rate, reportRange } from './report-range';

const now = new Date('2026-12-23T20:00:00Z'); // 24 Dec 02:00 in Dhaka

describe('reportRange', () => {
  it('defaults to the last 30 Dhaka days up to today', () => {
    const r = reportRange({}, now);
    if ('problem' in r) throw new Error(r.problem);
    expect(r.to).toBe('2026-12-24');
    expect(r.from).toBe('2026-11-25');
    expect(r.days).toHaveLength(30);
  });

  it('turns Dhaka days into UTC instants, end exclusive', () => {
    const r = reportRange({ from: '2026-12-01', to: '2026-12-01' }, now);
    if ('problem' in r) throw new Error(r.problem);
    expect(r.start.toISOString()).toBe('2026-11-30T18:00:00.000Z');
    expect(r.end.toISOString()).toBe('2026-12-01T18:00:00.000Z');
    expect(r.days).toEqual(['2026-12-01']);
  });

  it('refuses bad, reversed and over-long ranges', () => {
    expect(reportRange({ from: '2026-13-01' }, now)).toHaveProperty('problem');
    expect(
      reportRange({ from: '2026-12-10', to: '2026-12-01' }, now),
    ).toHaveProperty('problem');
    expect(
      reportRange({ from: '2025-01-01', to: '2026-12-01' }, now),
    ).toHaveProperty('problem');
    expect(
      reportRange({ from: '2025-12-01', to: '2026-12-01' }, now),
    ).not.toHaveProperty('problem');
  });
});

describe('rate', () => {
  it('is a percentage with one decimal, or null without a base', () => {
    expect(rate(1, 3)).toBe(33.3);
    expect(rate(0, 0)).toBeNull();
  });
});
