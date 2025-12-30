import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { AppConfigService } from '../../config';

export interface SendMailOptions {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

/**
 * Mail Service
 * 
 * Handles all email sending via Nodemailer.
 * Supports SMTP transport (works with Gmail, SendGrid, Mailgun, etc.)
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter;

  constructor(private readonly config: AppConfigService) {
    this.initializeTransporter();
  }

  private initializeTransporter(): void {
    const mailConfig = this.config.mail;

    if (!mailConfig.enabled) {
      this.logger.warn('Mail service is disabled. Emails will be logged only.');
      return;
    }

    this.transporter = nodemailer.createTransport({
      host: mailConfig.host,
      port: mailConfig.port,
      secure: mailConfig.secure, // true for 465, false for other ports
      auth: {
        user: mailConfig.user,
        pass: mailConfig.password,
      },
    });

    // Verify connection
    this.transporter.verify((error) => {
      if (error) {
        this.logger.error('Mail transporter verification failed:', error.message);
      } else {
        this.logger.log('Mail transporter is ready');
      }
    });
  }

  /**
   * Send an email
   */
  async send(options: SendMailOptions): Promise<boolean> {
    const mailConfig = this.config.mail;

    // If mail is disabled, just log it
    if (!mailConfig.enabled || !this.transporter) {
      this.logger.log(`[DEV] Email to ${options.to}: ${options.subject}`);
      this.logger.debug(`[DEV] Email content: ${options.text || options.html}`);
      return true;
    }

    try {
      const result = await this.transporter.sendMail({
        from: `"${this.config.app.name}" <${mailConfig.from}>`,
        to: options.to,
        subject: options.subject,
        html: options.html,
        text: options.text,
      });

      this.logger.log(`Email sent to ${options.to}: ${result.messageId}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to send email to ${options.to}:`, error);
      return false;
    }
  }

  // ============================================================
  // AUTH EMAILS
  // ============================================================

  /**
   * Send email verification
   */
  async sendVerificationEmail(email: string, token: string): Promise<boolean> {
    const verifyUrl = `${this.config.app.url}/api/v1/auth/verify-email?token=${token}`;

    return this.send({
      to: email,
      subject: `Verify your email - ${this.config.app.name}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .button { display: inline-block; padding: 12px 24px; background: #4F46E5; color: white; text-decoration: none; border-radius: 6px; margin: 20px 0; }
            .footer { margin-top: 30px; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>Verify your email</h1>
            <p>Thanks for signing up! Please verify your email address by clicking the button below:</p>
            <a href="${verifyUrl}" class="button">Verify Email</a>
            <p>Or copy and paste this link:</p>
            <p><a href="${verifyUrl}">${verifyUrl}</a></p>
            <p>This link expires in 24 hours.</p>
            <div class="footer">
              <p>If you didn't create an account, you can safely ignore this email.</p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `Verify your email\n\nThanks for signing up! Please verify your email by visiting: ${verifyUrl}\n\nThis link expires in 24 hours.`,
    });
  }

  /**
   * Send password reset email
   */
  async sendPasswordResetEmail(email: string, token: string): Promise<boolean> {
    const resetUrl = `${this.config.app.url}/auth/reset-password?token=${token}`;

    return this.send({
      to: email,
      subject: `Reset your password - ${this.config.app.name}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .button { display: inline-block; padding: 12px 24px; background: #4F46E5; color: white; text-decoration: none; border-radius: 6px; margin: 20px 0; }
            .warning { background: #FEF3C7; border-left: 4px solid #F59E0B; padding: 12px; margin: 20px 0; }
            .footer { margin-top: 30px; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>Reset your password</h1>
            <p>We received a request to reset your password. Click the button below to choose a new password:</p>
            <a href="${resetUrl}" class="button">Reset Password</a>
            <p>Or copy and paste this link:</p>
            <p><a href="${resetUrl}">${resetUrl}</a></p>
            <div class="warning">
              <strong>This link expires in 1 hour.</strong>
            </div>
            <div class="footer">
              <p>If you didn't request a password reset, please ignore this email or contact support if you have concerns.</p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `Reset your password\n\nWe received a request to reset your password. Visit this link to choose a new password: ${resetUrl}\n\nThis link expires in 1 hour.\n\nIf you didn't request this, please ignore this email.`,
    });
  }

  /**
   * Send email change verification
   */
  async sendEmailChangeVerification(newEmail: string, token: string): Promise<boolean> {
    const confirmUrl = `${this.config.app.url}/users/email/confirm/${token}`;

    return this.send({
      to: newEmail,
      subject: `Confirm your new email - ${this.config.app.name}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .button { display: inline-block; padding: 12px 24px; background: #4F46E5; color: white; text-decoration: none; border-radius: 6px; margin: 20px 0; }
            .footer { margin-top: 30px; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>Confirm your new email</h1>
            <p>You requested to change your email address to this one. Click below to confirm:</p>
            <a href="${confirmUrl}" class="button">Confirm Email Change</a>
            <p>Or copy and paste this link:</p>
            <p><a href="${confirmUrl}">${confirmUrl}</a></p>
            <p>This link expires in 24 hours.</p>
            <div class="footer">
              <p>If you didn't request this change, please ignore this email.</p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `Confirm your new email\n\nYou requested to change your email address. Visit this link to confirm: ${confirmUrl}\n\nThis link expires in 24 hours.`,
    });
  }

  /**
   * Send magic link email
   */
  async sendMagicLinkEmail(email: string, token: string): Promise<boolean> {
    const loginUrl = `${this.config.app.url}/auth/magic-link?token=${token}`;

    return this.send({
      to: email,
      subject: `Your login link - ${this.config.app.name}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .button { display: inline-block; padding: 12px 24px; background: #4F46E5; color: white; text-decoration: none; border-radius: 6px; margin: 20px 0; }
            .warning { background: #FEF3C7; border-left: 4px solid #F59E0B; padding: 12px; margin: 20px 0; }
            .footer { margin-top: 30px; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>Your login link</h1>
            <p>Click the button below to log in to your account:</p>
            <a href="${loginUrl}" class="button">Log In</a>
            <p>Or copy and paste this link:</p>
            <p><a href="${loginUrl}">${loginUrl}</a></p>
            <div class="warning">
              <strong>This link expires in 15 minutes.</strong>
            </div>
            <div class="footer">
              <p>If you didn't request this login link, you can safely ignore this email.</p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `Your login link\n\nClick this link to log in: ${loginUrl}\n\nThis link expires in 15 minutes.`,
    });
  }

  /**
   * Send security alert (new login, password changed, etc.)
   */
  async sendSecurityAlert(
    email: string,
    alertType: 'new_login' | 'password_changed' | '2fa_disabled' | 'account_locked',
    details: { device?: string; ip?: string; location?: string; time?: Date },
  ): Promise<boolean> {
    const titles = {
      new_login: 'New login to your account',
      password_changed: 'Your password was changed',
      '2fa_disabled': 'Two-factor authentication was disabled',
      account_locked: 'Your account has been locked',
    };

    const messages = {
      new_login: 'A new device just signed in to your account.',
      password_changed: 'Your account password was just changed.',
      '2fa_disabled': 'Two-factor authentication was disabled on your account.',
      account_locked: 'Your account has been temporarily locked due to too many failed login attempts.',
    };

    const time = details.time || new Date();

    return this.send({
      to: email,
      subject: `Security Alert: ${titles[alertType]} - ${this.config.app.name}`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .alert { background: #FEE2E2; border-left: 4px solid #EF4444; padding: 16px; margin: 20px 0; }
            .details { background: #F3F4F6; padding: 16px; border-radius: 6px; margin: 20px 0; }
            .details p { margin: 8px 0; }
            .footer { margin-top: 30px; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>🔒 Security Alert</h1>
            <div class="alert">
              <strong>${titles[alertType]}</strong>
              <p>${messages[alertType]}</p>
            </div>
            <div class="details">
              <p><strong>Time:</strong> ${time.toUTCString()}</p>
              ${details.device ? `<p><strong>Device:</strong> ${details.device}</p>` : ''}
              ${details.ip ? `<p><strong>IP Address:</strong> ${details.ip}</p>` : ''}
              ${details.location ? `<p><strong>Location:</strong> ${details.location}</p>` : ''}
            </div>
            <p>If this was you, no action is needed.</p>
            <p><strong>If this wasn't you</strong>, please secure your account immediately by changing your password and enabling two-factor authentication.</p>
            <div class="footer">
              <p>This is an automated security notification from ${this.config.app.name}.</p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `Security Alert: ${titles[alertType]}\n\n${messages[alertType]}\n\nTime: ${time.toUTCString()}\n${details.device ? `Device: ${details.device}\n` : ''}${details.ip ? `IP: ${details.ip}\n` : ''}\n\nIf this wasn't you, please secure your account immediately.`,
    });
  }

  /**
   * Send welcome email after registration
   */
  async sendWelcomeEmail(email: string, name?: string): Promise<boolean> {
    return this.send({
      to: email,
      subject: `Welcome to ${this.config.app.name}!`,
      html: `
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
            .container { max-width: 600px; margin: 0 auto; padding: 20px; }
            .button { display: inline-block; padding: 12px 24px; background: #4F46E5; color: white; text-decoration: none; border-radius: 6px; margin: 20px 0; }
            .footer { margin-top: 30px; font-size: 12px; color: #666; }
          </style>
        </head>
        <body>
          <div class="container">
            <h1>Welcome${name ? `, ${name}` : ''}! 🎉</h1>
            <p>Thanks for joining ${this.config.app.name}. We're excited to have you!</p>
            <p>Here are a few things you can do to get started:</p>
            <ul>
              <li>Complete your profile</li>
              <li>Enable two-factor authentication for extra security</li>
              <li>Explore our features</li>
            </ul>
            <a href="${this.config.app.url}" class="button">Get Started</a>
            <div class="footer">
              <p>If you have any questions, feel free to reach out to our support team.</p>
            </div>
          </div>
        </body>
        </html>
      `,
      text: `Welcome${name ? `, ${name}` : ''}!\n\nThanks for joining ${this.config.app.name}. We're excited to have you!\n\nGet started at: ${this.config.app.url}`,
    });
  }
}
