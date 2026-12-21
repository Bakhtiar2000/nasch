import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { isLocalEnvironment } from 'src/common/environment';

/**
 * The SMS channel (Q-02: provider not chosen yet). In development and test the
 * message is logged so a developer can read the OTP; anywhere else an
 * unconfigured provider fails loudly rather than pretending a text was sent.
 * A provider adapter replaces `deliver` when one is chosen.
 */
@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(private readonly config: ConfigService) {}

  get configured() {
    return Boolean(this.config.get('SMS_PROVIDER'));
  }

  // eslint-disable-next-line @typescript-eslint/require-await -- adapters will be async
  async send(phone: string, text: string): Promise<void> {
    if (this.configured) {
      throw new Error(
        `SMS provider "${this.config.get('SMS_PROVIDER')}" has no adapter yet`,
      );
    }
    if (!isLocalEnvironment(this.config.get<string>('NODE_ENV'))) {
      throw new Error(
        'SMS is not configured: set SMS_PROVIDER and add its adapter',
      );
    }
    this.logger.warn(`[dev SMS to ${phone}] ${text}`);
  }
}
