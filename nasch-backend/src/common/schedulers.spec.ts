import type { ConfigService } from '@nestjs/config';
import { runsSchedulers } from './schedulers';

const config = (v?: string) => ({ get: () => v }) as unknown as ConfigService;

describe('runsSchedulers', () => {
  it('is on unless switched off explicitly', () => {
    expect(runsSchedulers(config(undefined))).toBe(true);
    expect(runsSchedulers(config('true'))).toBe(true);
    expect(runsSchedulers(config(' FALSE '))).toBe(false);
  });
});
