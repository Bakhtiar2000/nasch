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

describe('back-in-stock message', () => {
  const d = {
    name: 'Nadia',
    product: 'Hazelnut Truffles',
    link: 'https://nasch.example/en/product/truffles',
  };
  it('names the product and links to it, in both languages', () => {
    for (const lang of ['en', 'bn'] as const) {
      const m = renderMessage('BACK_IN_STOCK', lang, d);
      expect(m.subject).toContain('Hazelnut Truffles');
      expect(m.text).toContain(d.link);
    }
  });
});

describe('newsletter confirmation message', () => {
  it('carries the link in both languages', () => {
    for (const lang of ['en', 'bn'] as const)
      expect(
        renderMessage('NEWSLETTER_CONFIRM', lang, {
          link: 'https://x/confirm?t=1',
        }).text,
      ).toContain('https://x/confirm?t=1');
  });
});

describe('basket reminder message', () => {
  it('links to the basket and carries the unsubscribe link when given', () => {
    const d = {
      name: 'Nadia',
      items: 2,
      link: 'https://x/cart',
      unsubscribe: 'https://x/u',
    };
    for (const lang of ['en', 'bn'] as const) {
      const m = renderMessage('CART_REMINDER', lang, d);
      expect(m.text).toContain('https://x/cart');
      expect(m.text).toContain('https://x/u');
    }
    expect(
      renderMessage('CART_REMINDER', 'en', { ...d, unsubscribe: undefined })
        .text,
    ).not.toContain('No more');
  });
});
