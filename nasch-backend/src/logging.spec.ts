import { useJsonLogs } from './logging';

describe('useJsonLogs', () => {
  it('is JSON in production, so logs can be shipped and queried', () => {
    expect(useJsonLogs({ NODE_ENV: 'production' })).toBe(true);
  });

  it('is human-readable everywhere else', () => {
    expect(useJsonLogs({ NODE_ENV: 'development' })).toBe(false);
    expect(useJsonLogs({})).toBe(false);
  });

  describe('LOG_FORMAT overrides in both directions', () => {
    it('forces JSON locally, to check the shipped shape', () => {
      expect(useJsonLogs({ NODE_ENV: 'development', LOG_FORMAT: 'json' })).toBe(
        true,
      );
    });

    it('forces readable output in production, for reading by eye', () => {
      expect(
        useJsonLogs({ NODE_ENV: 'production', LOG_FORMAT: 'pretty' }),
      ).toBe(false);
    });

    it('ignores anything it does not recognise', () => {
      expect(useJsonLogs({ NODE_ENV: 'production', LOG_FORMAT: 'yaml' })).toBe(
        true,
      );
    });
  });
});
