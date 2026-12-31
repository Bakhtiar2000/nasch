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

describe('question answered message (D-90)', () => {
  it('names the product and links to the answer', () => {
    const m = renderMessage('QUESTION_ANSWERED', {
      name: 'Nadia',
      product: 'Hazelnut Truffles',
      link: 'https://nasch.example/product/truffles#questions',
    });
    expect(m.subject).toBe('Your question about Hazelnut Truffles is answered');
    expect(m.text).toContain('Nadia');
    expect(m.text).toContain(
      'https://nasch.example/product/truffles#questions',
    );
  });
});

describe('occasion reminder message (D-100)', () => {
  const d = {
    name: 'Nadia',
    label: "Amma's birthday",
    date: 'Saturday 2 January',
    link: 'https://nasch.example/shop',
    manage: 'https://nasch.example/account/occasions',
  };
  it('says when, links to the shop and to the way to stop it', () => {
    const m = renderMessage('OCCASION_REMINDER', { ...d, daysLeft: 4 });
    expect(m.subject).toBe("Amma's birthday is in 4 days");
    expect(m.text).toContain('Saturday 2 January');
    expect(m.text).toContain(d.link);
    expect(m.text).toContain(d.manage);
  });
  it('says tomorrow for one day', () => {
    expect(
      renderMessage('OCCASION_REMINDER', { ...d, daysLeft: 1 }).subject,
    ).toBe("Amma's birthday is tomorrow");
  });
});

describe('referral reward message (D-105)', () => {
  const d = {
    name: 'Rina',
    amount: '৳200',
    code: 'RW-ABC234',
    until: 'Sunday 29 March',
    minimum: '৳1,000',
    link: 'https://x/shop',
  };
  it('gives the code, its end and its minimum', () => {
    const m = renderMessage('REFERRAL_REWARD', d);
    expect(m.subject).toBe('You earned ৳200 off');
    expect(m.text).toContain('RW-ABC234 by Sunday 29 March');
    expect(m.text).toContain('of ৳1,000 or more');
  });
  it('leaves out a minimum there is not', () => {
    expect(
      renderMessage('REFERRAL_REWARD', { ...d, minimum: null }).text,
    ).not.toContain('or more');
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
