import { registerAs } from '@nestjs/config';

/**
 * Mail Configuration Interface
 */
export interface MailConfig {
  host: string;
  port: number;
  user: string;
  password: string;
  from: string;
  secure: boolean;
  enabled: boolean;
}

/**
 * Mail Configuration
 * 
 * Email service settings.
 * Access via: configService.get('mail')
 */
export default registerAs(
  'mail',
  (): MailConfig => {
    const host = process.env.MAIL_HOST || '';
    const user = process.env.MAIL_USER || '';

    return {
      host,
      port: parseInt(process.env.MAIL_PORT || '587', 10),
      user,
      password: process.env.MAIL_PASSWORD || '',
      from: process.env.MAIL_FROM || 'noreply@example.com',
      secure: parseInt(process.env.MAIL_PORT || '587', 10) === 465,
      // Only enabled if host and user are configured
      enabled: !!(host && user),
    };
  },
);
