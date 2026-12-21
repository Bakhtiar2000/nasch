import { ConfigService } from '@nestjs/config';
import { createCipheriv, createHash, randomBytes } from 'crypto';
import { SecretBox } from './secret-box';

const KEY_A = 'a-perfectly-random-key-of-forty-chars!!';
const KEY_B = 'another-perfectly-random-key-of-forty!!';

const boxWith = (key: string | undefined, previous?: string) =>
  new SecretBox({
    get: (name: string) =>
      name === 'SETTINGS_ENCRYPTION_KEY_PREVIOUS' ? previous : key,
  } as unknown as ConfigService);

/** An envelope as the code before rotation wrote it: `v1.<iv>.<tag>.<ct>`. */
const v1Envelope = (key: string, plaintext: string) => {
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    'aes-256-gcm',
    createHash('sha256').update(key, 'utf8').digest(),
    iv,
  );
  const ct = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return [
    'v1',
    iv.toString('base64url'),
    cipher.getAuthTag().toString('base64url'),
    ct.toString('base64url'),
  ].join('.');
};

describe('SecretBox', () => {
  const box = boxWith(KEY_A);

  it('round-trips a secret', () => {
    expect(box.decrypt(box.encrypt('s3cret pässword'))).toBe('s3cret pässword');
  });

  it('never stores the plaintext, and never the same envelope twice', () => {
    const a = box.encrypt('s3cret');
    const b = box.encrypt('s3cret');
    expect(a).not.toContain('s3cret');
    expect(a).not.toBe(b);
    expect(a.startsWith('v2.')).toBe(true);
  });

  it('names the key in the envelope without revealing it', () => {
    const keyId = box.encrypt('s3cret').split('.')[1];
    expect(keyId).toHaveLength(10);
    expect(KEY_A).not.toContain(keyId);
    expect(boxWith(KEY_B).encrypt('s3cret').split('.')[1]).not.toBe(keyId);
  });

  it('refuses a tampered envelope rather than decrypting it to something else', () => {
    const [v, id, iv, tag, ct] = box.encrypt('s3cret').split('.');
    const flipped = Buffer.from(ct, 'base64url');
    flipped[0] ^= 1;
    expect(() =>
      box.decrypt([v, id, iv, tag, flipped.toString('base64url')].join('.')),
    ).toThrow();
  });

  it('refuses an envelope made with another key', () => {
    const other = boxWith(KEY_B);
    expect(() => box.decrypt(other.encrypt('s3cret'))).toThrow();
  });

  it('refuses a value that is not an envelope, such as a plaintext password', () => {
    expect(() => box.decrypt('hunter2')).toThrow();
  });

  it.each([undefined, '', 'too-short-to-be-a-key'])(
    'is unavailable, and encrypts nothing, without a long enough key (%p)',
    (key) => {
      const none = boxWith(key);
      expect(none.available).toBe(false);
      expect(() => none.encrypt('s3cret')).toThrow(/SETTINGS_ENCRYPTION_KEY/);
    },
  );

  describe('rotation (Module 19)', () => {
    it('still opens an envelope written before key ids existed', () => {
      expect(box.decrypt(v1Envelope(KEY_A, 'old'))).toBe('old');
      expect(box.needsReseal(v1Envelope(KEY_A, 'old'))).toBe(true);
    });

    it('opens what the previous key sealed, and seals only with the new one', () => {
      const old = boxWith(KEY_A).encrypt('s3cret');
      const rotated = boxWith(KEY_B, KEY_A);

      expect(rotated.rotating).toBe(true);
      expect(rotated.decrypt(old)).toBe('s3cret');
      expect(rotated.decrypt(v1Envelope(KEY_A, 's3cret'))).toBe('s3cret');
      expect(rotated.needsReseal(old)).toBe(true);

      const resealed = rotated.reseal(old);
      expect(rotated.needsReseal(resealed)).toBe(false);
      // The old key alone can no longer read it: the rotation took.
      expect(() => boxWith(KEY_A).decrypt(resealed)).toThrow();
      expect(boxWith(KEY_B).decrypt(resealed)).toBe('s3cret');
    });

    it('accepts several previous keys, comma-separated', () => {
      const third = 'a-third-perfectly-random-key-of-forty!!';
      const rotated = boxWith(third, `${KEY_A}, ${KEY_B}`);
      expect(rotated.decrypt(boxWith(KEY_A).encrypt('a'))).toBe('a');
      expect(rotated.decrypt(boxWith(KEY_B).encrypt('b'))).toBe('b');
    });

    it('is not rotating when the previous key is the current one, or absent', () => {
      expect(boxWith(KEY_A).rotating).toBe(false);
      expect(boxWith(KEY_A, KEY_A).rotating).toBe(false);
    });

    it('cannot reseal what no configured key opens', () => {
      const foreign = boxWith(KEY_B).encrypt('s3cret');
      expect(box.needsReseal(foreign)).toBe(true);
      expect(() => box.reseal(foreign)).toThrow();
    });
  });
});
