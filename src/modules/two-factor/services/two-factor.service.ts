import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { authenticator } from 'otplib';
import { Types } from 'mongoose';
import { UserRepository, AuditLogRepository } from '../../../database';
import { AppConfigService } from '../../../config';
import {
  encrypt,
  decrypt,
  verifyPassword,
  generateBackupCodes,
  hashValue,
} from '../../../common';
import type { AuthenticatedUser, RequestDeviceInfo } from '../../../common';
import { Setup2FAResponse, TwoFactorStatusResponse } from '../dto';

/**
 * Two-Factor Authentication Service
 * 
 * Provides TOTP-based 2FA:
 * - Generate and verify TOTP codes
 * - Manage backup codes
 * - Enable/disable 2FA
 * 
 * Uses otplib for TOTP generation/verification
 */
@Injectable()
export class TwoFactorService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly auditLogRepository: AuditLogRepository,
    private readonly configService: AppConfigService,
  ) {
    // Configure authenticator
    authenticator.options = {
      digits: 6,
      step: 30, // 30 second window
      window: 1, // Allow 1 step before/after for clock drift
    };
  }

  // ============================================================
  // SETUP 2FA
  // ============================================================

  /**
   * Generate 2FA secret and QR code URL
   * Does NOT enable 2FA yet - user must verify first
   */
  async setup2FA(
    user: AuthenticatedUser,
    deviceInfo: RequestDeviceInfo,
  ): Promise<Setup2FAResponse> {
    // Check if already enabled
    const userDoc = await this.userRepository.findActiveById(user.userId);
    if (!userDoc) {
      throw new NotFoundException('User not found');
    }

    if (userDoc.twoFactorAuth?.enabled) {
      throw new BadRequestException('2FA is already enabled');
    }

    // Generate new secret
    const secret = authenticator.generateSecret();

    // Generate QR code URL (otpauth://)
    const appName = this.configService.app.name;
    const qrCodeUrl = authenticator.keyuri(userDoc.email, appName, secret);

    // Generate backup codes
    const backupCodes = generateBackupCodes(10);

    // Log audit event
    await this.auditLogRepository.logEvent({
      userId: new Types.ObjectId(user.userId),
      action: '2fa_setup_initiated',
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
      },
      riskScore: 10,
    });

    return {
      secret,
      qrCodeUrl,
      backupCodes,
      message: 'Scan the QR code with your authenticator app, then verify with a code.',
    };
  }

  /**
   * Verify and enable 2FA
   * Called after user scans QR and enters first code
   */
  async verify2FASetup(
    user: AuthenticatedUser,
    secret: string,
    code: string,
    backupCodes: string[],
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    // Verify the code
    const isValid = authenticator.verify({ token: code, secret });

    if (!isValid) {
      throw new BadRequestException('Invalid verification code');
    }

    // Encrypt the secret for storage
    const encryptionKey = this.configService.security.encryptionKey;
    if (!encryptionKey) {
      throw new BadRequestException(
        'Encryption key not configured. Cannot enable 2FA.',
      );
    }

    const encryptedSecret = encrypt(secret, encryptionKey);

    // Hash backup codes for storage
    const hashedBackupCodes = backupCodes.map((code) => hashValue(code));

    // Enable 2FA
    await this.userRepository.enable2FA(user.userId, encryptedSecret);
    await this.userRepository.setBackupCodes(user.userId, hashedBackupCodes);

    // Log audit event
    await this.auditLogRepository.logEvent({
      userId: new Types.ObjectId(user.userId),
      action: '2fa_enabled',
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
      },
      riskScore: 30,
    });
  }

  // ============================================================
  // VERIFY 2FA
  // ============================================================

  /**
   * Verify a TOTP code (for login)
   */
  async verifyCode(
    userId: string | Types.ObjectId,
    code: string,
  ): Promise<boolean> {
    const user = await this.userRepository.findWithTwoFactorSecret(userId);

    if (!user || !user.twoFactorAuth?.enabled || !user.twoFactorAuth?.secret) {
      return false;
    }

    // Decrypt the secret
    const encryptionKey = this.configService.security.encryptionKey;
    if (!encryptionKey) {
      return false;
    }

    try {
      const secret = decrypt(user.twoFactorAuth.secret, encryptionKey);
      return authenticator.verify({ token: code, secret });
    } catch {
      return false;
    }
  }

  /**
   * Verify a backup code (for login when TOTP unavailable)
   */
  async verifyBackupCode(
    userId: string | Types.ObjectId,
    backupCode: string,
  ): Promise<boolean> {
    const user = await this.userRepository.findWithTwoFactorSecret(userId);

    if (!user || !user.twoFactorAuth?.enabled || !user.twoFactorAuth?.backupCodes) {
      return false;
    }

    // Hash the provided code
    const hashedCode = hashValue(backupCode.toUpperCase());

    // Find matching backup code
    const codeIndex = user.twoFactorAuth.backupCodes.findIndex(
      (stored) => stored === hashedCode,
    );

    if (codeIndex === -1) {
      return false;
    }

    // Remove the used backup code
    const updatedCodes = [...user.twoFactorAuth.backupCodes];
    updatedCodes.splice(codeIndex, 1);
    await this.userRepository.setBackupCodes(userId, updatedCodes);

    return true;
  }

  // ============================================================
  // DISABLE 2FA
  // ============================================================

  /**
   * Disable 2FA
   * Requires password and optionally a 2FA code
   */
  async disable2FA(
    user: AuthenticatedUser,
    password: string,
    code: string | undefined,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    // Get user with password
    const userDoc = await this.userRepository.findByEmailWithPassword(user.email);
    if (!userDoc) {
      throw new NotFoundException('User not found');
    }

    if (!userDoc.twoFactorAuth?.enabled) {
      throw new BadRequestException('2FA is not enabled');
    }

    // Verify password
    const isPasswordValid = await verifyPassword(userDoc.password, password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid password');
    }

    // Verify 2FA code if provided
    if (code) {
      const isCodeValid = await this.verifyCode(user.userId, code);
      if (!isCodeValid) {
        throw new UnauthorizedException('Invalid 2FA code');
      }
    }

    // Disable 2FA
    await this.userRepository.disable2FA(user.userId);

    // Log audit event (high risk action!)
    await this.auditLogRepository.logEvent({
      userId: new Types.ObjectId(user.userId),
      action: '2fa_disabled',
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
      },
      riskScore: 50,
      riskFactors: ['security_downgrade'],
    });
  }

  // ============================================================
  // BACKUP CODES
  // ============================================================

  /**
   * Regenerate backup codes
   * Requires password and current 2FA code
   */
  async regenerateBackupCodes(
    user: AuthenticatedUser,
    password: string,
    code: string,
    deviceInfo: RequestDeviceInfo,
  ): Promise<string[]> {
    // Get user with password
    const userDoc = await this.userRepository.findByEmailWithPassword(user.email);
    if (!userDoc) {
      throw new NotFoundException('User not found');
    }

    if (!userDoc.twoFactorAuth?.enabled) {
      throw new BadRequestException('2FA is not enabled');
    }

    // Verify password
    const isPasswordValid = await verifyPassword(userDoc.password, password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid password');
    }

    // Verify 2FA code
    const isCodeValid = await this.verifyCode(user.userId, code);
    if (!isCodeValid) {
      throw new UnauthorizedException('Invalid 2FA code');
    }

    // Generate new backup codes
    const newBackupCodes = generateBackupCodes(10);
    const hashedBackupCodes = newBackupCodes.map((code) => hashValue(code));

    // Update in database
    await this.userRepository.setBackupCodes(user.userId, hashedBackupCodes);

    // Log audit event
    await this.auditLogRepository.logEvent({
      userId: new Types.ObjectId(user.userId),
      action: '2fa_backup_codes_regenerated',
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
      },
      riskScore: 20,
    });

    return newBackupCodes;
  }

  /**
   * Get remaining backup codes count
   */
  async getBackupCodesCount(userId: string | Types.ObjectId): Promise<number> {
    const user = await this.userRepository.findWithTwoFactorSecret(userId);
    return user?.twoFactorAuth?.backupCodes?.length || 0;
  }

  // ============================================================
  // STATUS
  // ============================================================

  /**
   * Get 2FA status for user
   */
  async get2FAStatus(user: AuthenticatedUser): Promise<TwoFactorStatusResponse> {
    const userDoc = await this.userRepository.findActiveById(user.userId);
    if (!userDoc) {
      throw new NotFoundException('User not found');
    }

    const enabled = userDoc.twoFactorAuth?.enabled || false;

    return {
      enabled,
      verifiedAt: enabled ? userDoc.twoFactorAuth?.verifiedAt : undefined,
      backupCodesRemaining: enabled
        ? await this.getBackupCodesCount(user.userId)
        : undefined,
    };
  }
}
