import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

/**
 * The transport only. Product code never calls this directly: mail goes through
 * `NotificationService.notify` (Module 28), which owns the outbox, retries and
 * records. Until then auth uses it for the few transactional mails it must send.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private readonly config: ConfigService) {}

  private get transport() {
    return (this.transporter ??= nodemailer.createTransport({
      host: this.config.get<string>('SMTP_HOST') ?? 'localhost',
      port: Number(this.config.get('SMTP_PORT') ?? 1025),
      secure: Number(this.config.get('SMTP_PORT')) === 465,
      auth: this.config.get('SMTP_USER')
        ? {
            user: this.config.get<string>('SMTP_USER'),
            pass: this.config.get<string>('SMTP_PASSWORD'),
          }
        : undefined,
    }));
  }

  async send(to: string, subject: string, text: string, html?: string) {
    await this.transport.sendMail({
      from:
        this.config.get<string>('MAIL_FROM') ?? 'NASCH <no-reply@nasch.local>',
      to,
      subject,
      text,
      html,
    });
    this.logger.log(`Mail "${subject}" sent`);
  }
}
