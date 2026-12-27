import {
  MAX_ATTEMPTS,
  TEMPLATES,
  nextAttempt,
  renderMessage,
  templateForStatus,
} from './notification-templates';

const data = { name: 'Ayesha', orderNumber: 'NSC-1001', total: '1250.5' };

describe('renderMessage', () => {
  it.each(TEMPLATES)('%s renders with the order number', (t) => {
    const m = renderMessage(t, data);
    expect(m.text).toContain('NSC-1001');
    expect(m.subject).toContain('NSC-1001');
  });
  it('formats money in taka', () => {
    expect(renderMessage('ORDER_PLACED', data).text).toContain('৳1,250.5');
  });
  it('is English only (D-72): no Bengali letters, only the taka sign', () => {
    for (const t of TEMPLATES)
      expect(renderMessage(t, data).text.replace(/৳/g, '')).not.toMatch(
        /[\u0980-\u09FF]/,
      );
  });
  it('includes a cancellation reason only when there is one', () => {
    expect(renderMessage('ORDER_CANCELLED', data).text).not.toContain('Reason');
    expect(
      renderMessage('ORDER_CANCELLED', {
        ...data,
        reason: 'Out of cream',
      }).text,
    ).toContain('Out of cream');
  });
  it('refuses an unknown template', () => {
    expect(() => renderMessage('NOPE', data)).toThrow();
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
    link: 'https://nasch.example/product/truffles',
  };
  it('names the product and links to it', () => {
    const m = renderMessage('BACK_IN_STOCK', d);
    expect(m.subject).toContain('Hazelnut Truffles');
    expect(m.text).toContain(d.link);
  });
});

describe('newsletter confirmation message', () => {
  it('carries the link', () => {
    expect(
      renderMessage('NEWSLETTER_CONFIRM', { link: 'https://x/confirm?t=1' })
        .text,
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
    const m = renderMessage('CART_REMINDER', d);
    expect(m.text).toContain('https://x/cart');
    expect(m.text).toContain('https://x/u');
    expect(
      renderMessage('CART_REMINDER', { ...d, unsubscribe: undefined }).text,
    ).not.toContain('No more');
  });
});
