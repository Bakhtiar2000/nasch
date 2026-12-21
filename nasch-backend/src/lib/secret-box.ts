import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // the GCM standard nonce size

/** Shorter than this cannot be a random key; it is a password someone typed. */
export const MIN_KEY_LENGTH = 32;

interface Key {
  /** Names the key in an envelope without revealing anything about it. */
  id: string;
  bytes: Buffer;
}

const keyFrom = (raw: string): Key => {
  const bytes = createHash('sha256').update(raw, 'utf8').digest();
  const id = createHash('sha256')
    .update('nasch-secret-box-key-id:')
    .update(bytes)
    .digest('base64url')
    .slice(0, 10);
  return { id, bytes };
};

/**
 * Encryption at rest for the credentials an admin types into the console —
 * the SSLCommerz store password and the SMTP password (D-25), and the
 * platform's gateway secrets (D-27). The same scheme as HexSchool's
 * `SettingsCryptoService`: AES-256-GCM, whose auth tag makes a tampered row
 * fail to decrypt rather than decrypt to something else.
 *
 * Envelope: `v2.<key id>.<iv>.<tag>.<ciphertext>`, base64url segments. The key
 * id says which key sealed it, so rotation can tell old rows from new. `v1.`
 * envelopes (no key id, written before rotation existed) still open: every
 * known key is tried, and GCM's tag tells the right one from the wrong.
 *
 * The key is `SETTINGS_ENCRYPTION_KEY`, at least 32 characters, hashed to
 * 32 bytes, so any sufficiently long random string works and no one has to
 * produce exactly 32 bytes by hand. **Without it, nothing is encrypted and
 * nothing is stored**: `encrypt` throws, and the console refuses to save a
 * password. There is deliberately no fallback key. A key in the source is a
 * key in every clone of the repository.
 *
 * **Rotation** (Module 19): set the new key as `SETTINGS_ENCRYPTION_KEY` and
 * the old one in `SETTINGS_ENCRYPTION_KEY_PREVIOUS` (comma-separated if there
 * are several). Everything still decrypts; `SecretRotationService`
 * re-encrypts every stored secret under the new key when the application
 * starts; once its log says nothing is left, drop the previous key.
 *
 * Losing the key does not lose money: the stored passwords stop decrypting,
 * `IntegrationConfigService` reports that and falls back to the environment,
 * and the admin re-enters them.
 */
@Injectable()
export class SecretBox {
  private readonly key: Key | null;
  private readonly previous: Key[];

  constructor(config: ConfigService) {
    const raw = config.get<string>('SETTINGS_ENCRYPTION_KEY')?.trim() ?? '';
    this.key = raw.length >= MIN_KEY_LENGTH ? keyFrom(raw) : null;
    this.previous = (
      config.get<string>('SETTINGS_ENCRYPTION_KEY_PREVIOUS') ?? ''
    )
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value.length >= MIN_KEY_LENGTH)
      .map(keyFrom)
      .filter((key) => key.id !== this.key?.id);
  }

  /** Whether secrets can be saved at all in this deployment. */
  get available(): boolean {
    return this.key !== null;
  }

  /** Whether an old key is configured, so stored secrets may need re-sealing. */
  get rotating(): boolean {
    return this.key !== null && this.previous.length > 0;
  }

  encrypt(plaintext: string): string {
    const key = this.requireKey();
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, key.bytes, iv);
    const ciphertext = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);
    return [
      'v2',
      key.id,
      iv.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
      ciphertext.toString('base64url'),
    ].join('.');
  }

  /** Throws on a missing key, a foreign format, a wrong key or a tampered row. */
  decrypt(envelope: string): string {
    this.requireKey();
    const parts = envelope.split('.');
    if (parts[0] === 'v2' && parts.length === 5) {
      const [, keyId, iv, tag, ciphertext] = parts;
      const key = this.keys().find((candidate) => candidate.id === keyId);
      if (!key) throw new Error('Sealed with a key this server does not have');
      return open(key, iv, tag, ciphertext);
    }
    if (parts[0] === 'v1' && parts.length === 4) {
      const [, iv, tag, ciphertext] = parts;
      for (const key of this.keys()) {
        try {
          return open(key, iv, tag, ciphertext);
        } catch {
          // GCM refuses the wrong key; try the next.
        }
      }
      throw new Error('No configured key opens this secret');
    }
    throw new Error('Not a recognised secret envelope');
  }

  /**
   * Whether an envelope should be re-sealed: it is old-format, or sealed with
   * a key other than the current one. Says nothing about whether it opens.
   */
  needsReseal(envelope: string): boolean {
    if (!this.key) return false;
    const parts = envelope.split('.');
    return !(parts[0] === 'v2' && parts[1] === this.key.id);
  }

  /** The envelope opened and sealed again under the current key. */
  reseal(envelope: string): string {
    return this.encrypt(this.decrypt(envelope));
  }

  private keys(): Key[] {
    return this.key ? [this.key, ...this.previous] : [];
  }

  private requireKey(): Key {
    if (!this.key) {
      throw new Error(
        `SETTINGS_ENCRYPTION_KEY is not set (or shorter than ${MIN_KEY_LENGTH} characters)`,
      );
    }
    return this.key;
  }
}

function open(key: Key, iv: string, tag: string, ciphertext: string): string {
  if (!iv || !tag || ciphertext === undefined) {
    throw new Error('Not a recognised secret envelope');
  }
  const decipher = createDecipheriv(
    ALGORITHM,
    key.bytes,
    Buffer.from(iv, 'base64url'),
  );
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}
