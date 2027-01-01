import { HttpException, HttpStatus } from '@nestjs/common';
import { bulkMessage, eachId, type BulkResult } from './bulk';

describe('eachId', () => {
  it('runs each id once, in order, and keeps going past a failure', async () => {
    const seen: string[] = [];
    const out = await eachId(['a', 'b', 'a', 'c'], (id) => {
      seen.push(id);
      if (id === 'b')
        return Promise.reject(
          new HttpException('Already hidden', HttpStatus.CONFLICT),
        );
      return Promise.resolve();
    });
    expect(seen).toEqual(['a', 'b', 'c']);
    expect(out.updated).toBe(2);
    expect(out.failed).toBe(1);
    expect(out.results[1]).toEqual({
      id: 'b',
      ok: false,
      message: 'Already hidden',
    });
  });

  it('never repeats an unexpected error to the console', async () => {
    const out = await eachId(['x'], () => Promise.reject(new Error('db down')));
    expect(out.results[0].message).toBe('Could not update');
  });
});

describe('bulkMessage', () => {
  const r = (ok: number, bad: string[]): BulkResult => ({
    updated: ok,
    failed: bad.length,
    results: [
      ...Array.from({ length: ok }, (_, i) => ({ id: `ok${i}`, ok: true })),
      ...bad.map((message, i) => ({ id: `bad${i}`, ok: false, message })),
    ],
  });
  const noun = ['product', 'products'] as const;

  it('counts what changed', () => {
    expect(bulkMessage(r(3, []), noun, 'archived')).toBe('3 products archived');
    expect(bulkMessage(r(1, []), noun, 'archived')).toBe('1 product archived');
  });

  it('says what was left alone, and the first reason why', () => {
    expect(bulkMessage(r(2, ['Already archived']), noun, 'archived')).toBe(
      '2 products archived. 1 not changed: Already archived',
    );
    expect(
      bulkMessage(
        r(0, ['Already archived', 'Not found', 'Not found']),
        noun,
        'archived',
      ),
    ).toBe(
      'No products archived. 3 not changed: Already archived (and 1 other reason)',
    );
  });
});
