import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';

/**
 * Mail Module
 * 
 * Global module for sending emails.
 * Inject MailService anywhere in the app.
 */
@Global()
@Module({
  providers: [MailService],
  exports: [MailService],
})
export class MailModule {}
