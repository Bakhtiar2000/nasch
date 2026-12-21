import { errorMessage } from './errors';

describe('errorMessage', () => {
  it('reads the message off an Error', () => {
    expect(errorMessage(new Error('upload timed out'))).toBe(
      'upload timed out',
    );
  });

  it('accepts a thrown string, because anything can be thrown', () => {
    expect(errorMessage('plain string failure')).toBe('plain string failure');
  });

  it('falls back for a thrown object with no message', () => {
    expect(errorMessage({ weird: true }, 'Upload timeout')).toBe(
      'Upload timeout',
    );
  });

  it('falls back for null and undefined', () => {
    expect(errorMessage(null, 'fallback')).toBe('fallback');
    expect(errorMessage(undefined, 'fallback')).toBe('fallback');
  });

  it('falls back for an Error with an empty message', () => {
    expect(errorMessage(new Error(''), 'fallback')).toBe('fallback');
  });
});
