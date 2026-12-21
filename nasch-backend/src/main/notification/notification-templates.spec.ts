import {
  MAX_ATTEMPTS,
  TEMPLATES,
  nextAttempt,
  renderMessage,
  templateForStatus,
} from './notification-templates';

const data = { name: 'Ayesha', orderNumber: 'NSC-1001', total: '1250.5' };

describe('renderMessage', () => {
  it.each(TEMPLATES)(
    '%s renders in both languages with the order number',
    (t) => {
      for (const lang of ['en', 'bn'] as const) {
        const m = renderMessage(t, lang, data);
        expect(m.text).toContain('NSC-1001');
        expect(m.subject).toContain('NSC-1001');
      }
    },
  );
  it('formats money for the language', () => {
    expect(renderMessage('ORDER_PLACED', 'en', data).text).toContain(
      '৳1,250.5',
    );
    expect(renderMessage('ORDER_PLACED', 'bn', data).text).toContain('১,২৫০');
  });
  it('includes a cancellation reason only when there is one', () => {
    expect(renderMessage('ORDER_CANCELLED', 'en', data).text).not.toContain(
      'Reason',
    );
    expect(
      renderMessage('ORDER_CANCELLED', 'en', {
        ...data,
        reason: 'Out of cream',
      }).text,
    ).toContain('Out of cream');
  });
  it('refuses an unknown template', () => {
    expect(() => renderMessage('NOPE', 'en', data)).toThrow();
  });
});

describe('templateForStatus', () => {
  it('maps customer-facing statuses and ignores internal ones', () => {
    expect(templateForStatus('CONFIRMED')).toBe('ORDER_CONFIRMED');
    expect(templateForStatus('PROCESSING')).toBeNull();
    expect(templateForStatus('RETURNED')).toBeNull();
  });
});

describe('retry schedule', () => {
  const now = new Date('2026-12-22T00:00:00Z');
  it('backs off, then gives up', () => {
    expect(nextAttempt(1, now)?.getTime()).toBe(now.getTime() + 60_000);
    expect(nextAttempt(4, now)?.getTime()).toBe(now.getTime() + 2 * 3_600_000);
    expect(nextAttempt(MAX_ATTEMPTS, now)).toBeNull();
  });
});
