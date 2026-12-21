import { HttpException, HttpStatus } from '@nestjs/common';
import { uploadFailure } from './upload-failure';

/**
 * Every upload failure used to be answered 408 "try a smaller file or check
 * your connection" (QA Q53). Content checks now happen before the store is
 * called and arrive here as HttpExceptions; what is left is the store failing.
 */
describe('uploadFailure', () => {
  it('reports a real timeout as 504', () => {
    const aborted = Object.assign(new Error('The operation was aborted'), {
      name: 'TimeoutError',
    });
    expect(uploadFailure(aborted).getStatus()).toBe(HttpStatus.GATEWAY_TIMEOUT);
    expect(uploadFailure(new Error('Socket timed out')).getStatus()).toBe(
      HttpStatus.GATEWAY_TIMEOUT,
    );
  });

  it('reports anything else from the store as 502, never the old 408', () => {
    const e = uploadFailure(
      Object.assign(new Error('Access Denied'), { name: 'AccessDenied' }),
    );
    expect(e.getStatus()).toBe(HttpStatus.BAD_GATEWAY);
    expect(e.message).not.toMatch(/connection|smaller|Access Denied/);
  });

  it('passes an HttpException through untouched', () => {
    const original = new HttpException('already decided', 415);
    expect(uploadFailure(original)).toBe(original);
  });
});
