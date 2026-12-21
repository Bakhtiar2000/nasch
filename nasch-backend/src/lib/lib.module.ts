import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { PasswordService } from './password.service';
import { SmsService } from './sms.service';
import { SecretBox } from './secret-box';
import { StorageService } from './storage.service';

@Global()
@Module({
  providers: [
    PasswordService,
    MailService,
    SmsService,
    SecretBox,
    StorageService,
  ],
  exports: [
    PasswordService,
    MailService,
    SmsService,
    SecretBox,
    StorageService,
  ],
})
export class LibModule {}
