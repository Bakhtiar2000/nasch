import type { Response } from 'express';
import sendResponse from './sendResponse';

function capture() {
  const sent: { status?: number; body?: string } = {};
  const res = {
    status(code: number) {
      sent.status = code;
      return this;
    },
    json(body: unknown) {
      sent.body = JSON.stringify(body);
      return this;
    },
  } as unknown as Response;
  return { res, sent };
}

describe('sendResponse', () => {
  it.each([
    [null, null],
    [undefined, null],
    [0, 0],
    [false, false],
    ['', ''],
    [{ id: 1 }, { id: 1 }],
  ])('sends data %p as %p, never dropping the key', (data, expected) => {
    const { res, sent } = capture();
    sendResponse(res, { statusCode: 200, success: true, message: 'ok', data });
    const body = JSON.parse(sent.body!) as Record<string, unknown>;
    expect(sent.status).toBe(200);
    expect(body).toHaveProperty('data');
    expect(body.data).toEqual(expected);
  });

  it('sends meta only when there is some', () => {
    const { res, sent } = capture();
    sendResponse(res, {
      statusCode: 200,
      success: true,
      message: 'ok',
      data: [],
    });
    expect(JSON.parse(sent.body!)).not.toHaveProperty('meta');
    const meta = { pageNumber: 1, pageSize: 10, totalPages: 1, totalCount: 0 };
    const second = capture();
    sendResponse(second.res, {
      statusCode: 200,
      success: true,
      message: 'ok',
      meta,
      data: [],
    });
    expect(JSON.parse(second.sent.body!).meta).toEqual(meta);
  });
});
