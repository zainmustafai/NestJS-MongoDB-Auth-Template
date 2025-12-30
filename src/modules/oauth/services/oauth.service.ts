import {
  Injectable,
  ConflictException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import {
  UserRepository,
  OAuthAccountRepository,
  AuditLogRepository,
} from '../../../database';
import { TokenService } from '../../auth/services/token.service';
import { MailService } from '../../mail';
import type { AuthenticatedUser, RequestDeviceInfo } from '../../../common';
import type { OAuthUserData, OAuthCallbackResponse, LinkedAccountsResponse } from '../dto';

/**
 * OAuth Service
 * 
 * Handles OAuth authentication flow:
 * - Login/Register via OAuth
 * - Link OAuth account to existing user
 * - Unlink OAuth account
 */
@Injectable()
export class OAuthService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly oauthAccountRepository: OAuthAccountRepository,
    private readonly auditLogRepository: AuditLogRepository,
    private readonly tokenService: TokenService,
    private readonly mailService: MailService,
  ) { }

  /**
   * Handle OAuth callback (login or register)
   */
  async handleOAuthCallback(
    oauthData: OAuthUserData,
    deviceInfo: RequestDeviceInfo,
  ): Promise<OAuthCallbackResponse> {
    const { provider, providerId, email, emailVerified, firstName, lastName, accessToken, refreshToken } = oauthData;

    // Check if OAuth account already exists
    let oauthAccount = await this.oauthAccountRepository.findByProvider(provider, providerId);
    let user;
    let isNewUser = false;

    if (oauthAccount) {
      // Existing OAuth account - get user and update tokens
      user = await this.userRepository.findActiveById(oauthAccount.userId);

      if (!user) {
        throw new NotFoundException('User account not found');
      }

      // Update OAuth tokens
      await this.oauthAccountRepository.updateTokens(
        oauthAccount._id,
        accessToken,
        refreshToken,
      );
    } else {
      // New OAuth account - check if email exists
      user = await this.userRepository.findByEmail(email);

      if (user) {
        // Email exists - link OAuth to existing account
        oauthAccount = await this.oauthAccountRepository.linkAccount({
          userId: user._id,
          provider,
          providerId,
          email,
          accessToken,
          refreshToken,
        });

        await this.auditLogRepository.logEvent({
          userId: user._id,
          action: 'oauth_linked',
          deviceInfo: { userAgent: deviceInfo.userAgent, ip: deviceInfo.ip },
          details: { provider },
          riskScore: 20,
        });
      } else {
        // Create new user
        user = await this.userRepository.create({
          email: email.toLowerCase(),
          password: '', // No password for OAuth-only users
          firstName,
          lastName,
          role: 'user',
          status: 'active',
          emailVerified: emailVerified,
          emailVerifiedAt: emailVerified ? new Date() : undefined,
        } as any);

        isNewUser = true;

        // Link OAuth account
        oauthAccount = await this.oauthAccountRepository.linkAccount({
          userId: user._id,
          provider,
          providerId,
          email,
          accessToken,
          refreshToken,
        });

        await this.auditLogRepository.logEvent({
          userId: user._id,
          action: 'register',
          deviceInfo: { userAgent: deviceInfo.userAgent, ip: deviceInfo.ip },
          details: { provider, method: 'oauth' },
          riskScore: 0,
        });

        // Send welcome email
        await this.mailService.sendWelcomeEmail(email, firstName);
      }
    }

    // Update last login
    await this.userRepository.updateLastLogin(user._id);

    // Record OAuth usage
    await this.oauthAccountRepository.recordUsage(oauthAccount._id);

    // Generate JWT tokens
    const tokens = await this.tokenService.generateTokens(user, deviceInfo);

    // Log login
    await this.auditLogRepository.logEvent({
      userId: user._id,
      action: 'login_success',
      sessionId: tokens.sessionId,
      deviceInfo: { userAgent: deviceInfo.userAgent, ip: deviceInfo.ip },
      details: { provider, method: 'oauth' },
      riskScore: 0,
    });

    return {
      user: {
        id: user._id.toString(),
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        isNewUser,
      },
      tokens: {
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
        tokenType: tokens.tokenType,
      },
    };
  }

  /**
   * Link OAuth account to authenticated user
   */
  async linkAccount(
    user: AuthenticatedUser,
    oauthData: OAuthUserData,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    const { provider, providerId, email, accessToken, refreshToken } = oauthData;

    // Check if this OAuth account is already linked to someone
    const existingOAuth = await this.oauthAccountRepository.findByProvider(provider, providerId);

    if (existingOAuth) {
      if (existingOAuth.userId.toString() === user.userId) {
        throw new ConflictException('This Google account is already linked to your account');
      }
      throw new ConflictException('This Google account is linked to another user');
    }

    // Check if user already has this provider linked
    const isLinked = await this.oauthAccountRepository.isProviderLinked(user.userId, provider);
    if (isLinked) {
      throw new ConflictException(`You already have a ${provider} account linked`);
    }

    // Link the account
    await this.oauthAccountRepository.linkAccount({
      userId: new Types.ObjectId(user.userId),
      provider,
      providerId,
      email,
      accessToken,
      refreshToken,
    });

    await this.auditLogRepository.logEvent({
      userId: new Types.ObjectId(user.userId),
      action: 'oauth_linked',
      deviceInfo: { userAgent: deviceInfo.userAgent, ip: deviceInfo.ip },
      details: { provider, email },
      riskScore: 15,
    });
  }

  /**
   * Unlink OAuth account from user
   */
  async unlinkAccount(
    user: AuthenticatedUser,
    provider: 'google',
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    // Check if user has a password (can't unlink if only OAuth)
    const userDoc = await this.userRepository.findByEmailWithPassword(user.email);

    if (!userDoc) {
      throw new NotFoundException('User not found');
    }

    // Check how many OAuth accounts user has
    const linkedAccounts = await this.oauthAccountRepository.getUserAccounts(user.userId);
    const hasPassword = !!userDoc.password && userDoc.password.length > 0;

    if (linkedAccounts.length <= 1 && !hasPassword) {
      throw new BadRequestException(
        'Cannot unlink your only login method. Please set a password first.',
      );
    }

    // Unlink
    const success = await this.oauthAccountRepository.unlinkAccount(user.userId, provider);

    if (!success) {
      throw new NotFoundException('OAuth account not found');
    }

    await this.auditLogRepository.logEvent({
      userId: new Types.ObjectId(user.userId),
      action: 'oauth_unlinked',
      deviceInfo: { userAgent: deviceInfo.userAgent, ip: deviceInfo.ip },
      details: { provider },
      riskScore: 20,
    });
  }

  /**
   * Get user's linked OAuth accounts
   */
  async getLinkedAccounts(user: AuthenticatedUser): Promise<LinkedAccountsResponse> {
    const accounts = await this.oauthAccountRepository.getUserAccounts(user.userId);

    return {
      accounts: accounts.map((account) => ({
        provider: account.provider as 'google',
        email: account.email || '',
        linkedAt: account.createdAt,
      })),
    };
  }
}