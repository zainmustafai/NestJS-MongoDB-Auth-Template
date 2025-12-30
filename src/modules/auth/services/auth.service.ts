import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import {
  UserRepository,
  AuthTokenRepository,
  AuditLogRepository,
  LoginAttemptRepository,
  UserDeviceRepository,
} from '../../../database';
import { AppConfigService } from '../../../config';
import {
  hashPassword,
  verifyPassword,
  generateTokenPair,
  verifyToken,
  generateDeviceFingerprint,
  addMinutes,
  addHours,
  addDays,
} from '../../../common';
import type { RequestDeviceInfo, AuthenticatedUser } from '../../../common';
import { TokenService } from './token.service';
import { MailService } from '../../mail';
import {
  RegisterDto,
  LoginDto,
  ChangePasswordDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  LoginResponse,
  RegisterResponse,
  AuthTokens,
  UserResponse,
} from '../dto';

/**
 * Auth Service
 * 
 * Core authentication logic:
 * - User registration
 * - Login with password
 * - Password reset flow
 * - Email verification
 * - Logout
 */
@Injectable()
export class AuthService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly authTokenRepository: AuthTokenRepository,
    private readonly auditLogRepository: AuditLogRepository,
    private readonly loginAttemptRepository: LoginAttemptRepository,
    private readonly userDeviceRepository: UserDeviceRepository,
    private readonly tokenService: TokenService,
    private readonly configService: AppConfigService,
    private readonly mailService: MailService,
  ) { }

  // ============================================================
  // REGISTRATION
  // ============================================================

  /**
   * Register a new user
   */
  async register(
    dto: RegisterDto,
    deviceInfo: RequestDeviceInfo,
  ): Promise<RegisterResponse> {
    const { email, password, firstName, lastName } = dto;

    // Check if email is taken
    const existingUser = await this.userRepository.findByEmail(email);
    if (existingUser) {
      throw new ConflictException('Email is already registered');
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Create user
    const user = await this.userRepository.create({
      email: email.toLowerCase(),
      password: passwordHash,
      firstName,
      lastName,
      role: 'user',
      status: 'pending', // Until email is verified
      emailVerified: false,
    } as any);

    // Generate email verification token
    const { raw: verificationToken, hashed } = generateTokenPair();
    await this.authTokenRepository.createToken({
      userId: user._id,
      token: hashed,
      type: 'email_verification',
      expiresAt: addHours(24),
    });

    // Send verification email
    await this.mailService.sendVerificationEmail(user.email, verificationToken);

    // Log audit event
    await this.auditLogRepository.logEvent({
      userId: user._id,
      action: 'register',
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
        device: deviceInfo.device,
        browser: deviceInfo.browser,
        os: deviceInfo.os,
      },
      success: true,
      riskScore: 0,
    });

    return {
      user: this.toUserResponse(user),
      message: 'Registration successful. Please check your email to verify your account.',
    };
  }

  // ============================================================
  // LOGIN
  // ============================================================

  /**
   * Login with email and password
   */
  async login(
    dto: LoginDto,
    deviceInfo: RequestDeviceInfo,
  ): Promise<LoginResponse> {
    const { email, password, twoFactorCode, backupCode, rememberDevice } = dto;

    // Check rate limiting
    const isRateLimited = await this.checkRateLimits(email, deviceInfo.ip);
    if (isRateLimited) {
      await this.recordLoginAttempt(email, null, 'rate_limited', deviceInfo);
      throw new UnauthorizedException(
        'Too many login attempts. Please try again later.',
      );
    }

    // Find user
    const user = await this.userRepository.findByEmailWithPassword(email);

    if (!user) {
      await this.recordLoginAttempt(email, null, 'account_not_found', deviceInfo);
      throw new UnauthorizedException('Invalid email or password');
    }

    // Check if account is locked
    if (this.isAccountLocked(user)) {
      await this.recordLoginAttempt(email, user._id, 'account_locked', deviceInfo);
      throw new UnauthorizedException(
        'Account is locked. Please try again later or reset your password.',
      );
    }

    // Verify password
    const isPasswordValid = await verifyPassword(user.password, password);

    if (!isPasswordValid) {
      // Increment failed attempts
      const attempts = await this.userRepository.incrementFailedAttempts(user._id);
      await this.recordLoginAttempt(email, user._id, 'failed_password', deviceInfo);

      // Check if should lock
      const maxAttempts = this.configService.security.lockout.maxAttempts;
      if (attempts >= maxAttempts) {
        await this.userRepository.lockAccount(
          user._id,
          'too_many_attempts',
          addMinutes(this.configService.security.lockout.durationMinutes),
        );

        await this.auditLogRepository.logEvent({
          userId: user._id,
          action: 'account_locked',
          deviceInfo: {
            userAgent: deviceInfo.userAgent,
            ip: deviceInfo.ip,
          },
          riskScore: 60,
          details: { reason: 'too_many_failed_attempts', attempts },
        });
      }

      throw new UnauthorizedException('Invalid email or password');
    }

    // Check if 2FA is required
    if (user.twoFactorAuth?.enabled) {
      // Check if device is trusted (skip 2FA)
      const fingerprint = generateDeviceFingerprint(deviceInfo);
      const isTrusted = await this.userDeviceRepository.isDeviceTrusted(
        user._id,
        fingerprint,
      );

      if (!isTrusted) {
        // Require 2FA code
        if (!twoFactorCode && !backupCode) {
          return {
            user: this.toUserResponse(user),
            tokens: null as any,
            requiresTwoFactor: true,
          };
        }

        // Verify 2FA (to be implemented in 2FA module)
        // const is2FAValid = await this.twoFactorService.verify(user, twoFactorCode, backupCode);
        // if (!is2FAValid) {
        //   await this.recordLoginAttempt(email, user._id, 'failed_2fa', deviceInfo);
        //   throw new UnauthorizedException('Invalid 2FA code');
        // }
      }
    }

    // Reset failed attempts
    await this.userRepository.resetFailedAttempts(user._id);

    // Update last login
    await this.userRepository.updateLastLogin(user._id);

    // Generate tokens
    const tokens = await this.tokenService.generateTokens(user, deviceInfo);

    // Record successful login
    await this.recordLoginAttempt(email, user._id, 'success', deviceInfo);

    // Register/update device
    const fingerprint = generateDeviceFingerprint(deviceInfo);
    await this.userDeviceRepository.upsertDevice({
      userId: user._id,
      fingerprint,
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
        device: deviceInfo.device,
        browser: deviceInfo.browser,
        os: deviceInfo.os,
      },
      ip: deviceInfo.ip,
    });

    // Trust device if requested
    if (rememberDevice) {
      await this.userDeviceRepository.trustDevice(
        user._id,
        fingerprint,
        addDays(30),
      );
    }

    // Log audit event
    await this.auditLogRepository.logEvent({
      userId: user._id,
      action: 'login_success',
      sessionId: tokens.sessionId,
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
      },
      riskScore: 0,
    });

    return {
      user: this.toUserResponse(user),
      tokens: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
        tokenType: tokens.tokenType,
      },
    };
  }// END OF LOGIN

  // ============================================================
  // LOGOUT
  // ============================================================

  /**
   * Logout - revoke refresh token
   */
  async logout(
    refreshToken: string,
    user: AuthenticatedUser,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    await this.tokenService.revokeToken(refreshToken);

    await this.auditLogRepository.logEvent({
      userId: new Types.ObjectId(user.userId),
      action: 'logout',
      sessionId: user.sessionId,
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
      },
      riskScore: 0,
    });
  }

  /**
   * Logout from all devices
   */
  async logoutAll(
    user: AuthenticatedUser,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    await this.tokenService.revokeAllUserTokens(user.userId, 'logout');

    await this.auditLogRepository.logEvent({
      userId: new Types.ObjectId(user.userId),
      action: 'logout_all_devices',
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
      },
      riskScore: 10,
    });
  }

  // ============================================================
  // TOKEN REFRESH
  // ============================================================

  /**
   * Refresh access token
   */
  async refreshTokens(
    refreshToken: string,
    deviceInfo: RequestDeviceInfo,
  ): Promise<AuthTokens> {
    return this.tokenService.refreshTokens(refreshToken, deviceInfo);
  }

  // ============================================================
  // PASSWORD MANAGEMENT
  // ============================================================

  /**
   * Request password reset email
   */
  async forgotPassword(
    dto: ForgotPasswordDto,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    const { email } = dto;

    // Always return success to prevent email enumeration
    const user = await this.userRepository.findByEmail(email);

    if (user) {
      // Check for recent token (prevent spam)
      const hasRecent = await this.authTokenRepository.hasRecentToken(
        user._id,
        'password_reset',
        5, // 5 minutes
      );

      if (!hasRecent) {
        // Invalidate old tokens
        await this.authTokenRepository.invalidateUserTokens(user._id, 'password_reset');

        // Generate new token
        const { raw: resetToken, hashed } = generateTokenPair();
        await this.authTokenRepository.createToken({
          userId: user._id,
          token: hashed,
          type: 'password_reset',
          expiresAt: addHours(1), // 1 hour expiry
        });

        // Send password reset email
        await this.mailService.sendPasswordResetEmail(user.email, resetToken);

        await this.auditLogRepository.logEvent({
          userId: user._id,
          action: 'password_reset_requested',
          deviceInfo: {
            userAgent: deviceInfo.userAgent,
            ip: deviceInfo.ip,
          },
          riskScore: 20,
        });
      }
    }
  }

  /**
   * Reset password with token
   */
  async resetPassword(
    dto: ResetPasswordDto,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    const { token, newPassword } = dto;

    // Find and consume token
    const storedToken = await this.authTokenRepository.findAndConsumeToken(
      token,
      'password_reset',
    );

    if (!storedToken) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    // Get user
    const user = await this.userRepository.findActiveById(storedToken.userId);
    if (!user) {
      throw new BadRequestException('User not found');
    }

    // Check if new password was used before
    const userWithHistory = await this.userRepository.findByEmailWithPassword(user.email);
    if (userWithHistory?.passwordHistory?.length) {
      for (const entry of userWithHistory.passwordHistory) {
        const wasUsed = await verifyPassword(entry.hash, newPassword);
        if (wasUsed) {
          throw new BadRequestException(
            'Cannot reuse a recent password. Please choose a different password.',
          );
        }
      }
    }

    // Hash new password
    const newPasswordHash = await hashPassword(newPassword);

    // Update password
    await this.userRepository.updatePassword(
      user._id,
      newPasswordHash,
      userWithHistory?.password,
    );

    // Revoke all tokens (security: force re-login everywhere)
    await this.tokenService.revokeAllUserTokens(user._id, 'password_change');

    await this.auditLogRepository.logEvent({
      userId: user._id,
      action: 'password_reset_completed',
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
      },
      riskScore: 30,
    });
  }

  /**
   * Change password (authenticated user)
   */
  async changePassword(
    dto: ChangePasswordDto,
    user: AuthenticatedUser,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    const { currentPassword, newPassword } = dto;

    // Get user with password
    const fullUser = await this.userRepository.findByEmailWithPassword(user.email);
    if (!fullUser) {
      throw new NotFoundException('User not found');
    }

    // Verify current password
    const isCurrentValid = await verifyPassword(fullUser.password, currentPassword);
    if (!isCurrentValid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    // Check if new password is same as current
    const isSamePassword = await verifyPassword(fullUser.password, newPassword);
    if (isSamePassword) {
      throw new BadRequestException('New password must be different from current password');
    }

    // Check password history
    for (const entry of fullUser.passwordHistory || []) {
      const wasUsed = await verifyPassword(entry.hash, newPassword);
      if (wasUsed) {
        throw new BadRequestException(
          'Cannot reuse a recent password. Please choose a different password.',
        );
      }
    }

    // Hash and update
    const newPasswordHash = await hashPassword(newPassword);
    await this.userRepository.updatePassword(
      fullUser._id,
      newPasswordHash,
      fullUser.password,
    );

    // Revoke all other tokens
    await this.tokenService.revokeAllUserTokens(fullUser._id, 'password_change');

    await this.auditLogRepository.logEvent({
      userId: fullUser._id,
      action: 'password_changed',
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
      },
      riskScore: 20,
    });
  }

  // ============================================================
  // EMAIL VERIFICATION
  // ============================================================

  /**
   * Verify email with token
   */
  async verifyEmail(token: string, deviceInfo: RequestDeviceInfo): Promise<void> {
    // Find and consume token
    const storedToken = await this.authTokenRepository.findAndConsumeToken(
      token,
      'email_verification',
    );

    if (!storedToken) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    // Verify email
    await this.userRepository.verifyEmail(storedToken.userId);

    await this.auditLogRepository.logEvent({
      userId: storedToken.userId,
      action: 'email_verified',
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
      },
      riskScore: 0,
    });
  }

  /**
   * Resend verification email
   */
  async resendVerification(
    email: string,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    const user = await this.userRepository.findByEmail(email);

    if (user && !user.emailVerified) {
      // Check for recent token
      const hasRecent = await this.authTokenRepository.hasRecentToken(
        user._id,
        'email_verification',
        5,
      );

      if (!hasRecent) {
        // Invalidate old tokens
        await this.authTokenRepository.invalidateUserTokens(
          user._id,
          'email_verification',
        );

        // Generate new token
        const { raw: verificationToken, hashed } = generateTokenPair();
        await this.authTokenRepository.createToken({
          userId: user._id,
          token: hashed,
          type: 'email_verification',
          expiresAt: addHours(24),
        });

        // Send verification email
        await this.mailService.sendVerificationEmail(user.email, verificationToken);
      }
    }
  }

  // ============================================================
  // HELPER METHODS
  // ============================================================

  /**
   * Check rate limits for login
   */
  private async checkRateLimits(email: string, ip: string): Promise<boolean> {
    const [ipLimited, emailLimited] = await Promise.all([
      this.loginAttemptRepository.isIpRateLimited(ip, 20, 15),
      this.loginAttemptRepository.isEmailRateLimited(email, 5, 15),
    ]);
    return ipLimited || emailLimited;
  }

  /**
   * Record login attempt
   */
  private async recordLoginAttempt(
    email: string,
    userId: Types.ObjectId | null,
    status: 'success' | 'failed_password' | 'failed_2fa' | 'account_locked' | 'account_not_found' | 'rate_limited',
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    await this.loginAttemptRepository.recordAttempt({
      userId: userId || undefined,
      email,
      status,
      authMethod: 'password',
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
        device: deviceInfo.device,
        browser: deviceInfo.browser,
        os: deviceInfo.os,
      },
    });
  }

  /**
   * Check if account is locked
   */
  private isAccountLocked(user: any): boolean {
    if (!user.lockout?.isLocked) return false;
    if (!user.lockout.lockUntil) return true; // Permanent lock
    return user.lockout.lockUntil > new Date();
  }

  /**
   * Convert user document to safe response
   */
  private toUserResponse(user: any): UserResponse {
    return {
      id: user._id.toString(),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      emailVerified: user.emailVerified,
      twoFactorEnabled: user.twoFactorAuth?.enabled || false,
      createdAt: user.createdAt,
    };
  }
}