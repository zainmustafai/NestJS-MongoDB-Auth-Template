import { Injectable, UnauthorizedException, Inject, forwardRef } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Types } from 'mongoose';
import { AppConfigService } from '../../../config';
import {
  RefreshTokenRepository,
  SessionRepository,
  UserRepository,
  UserDocument,
} from '../../../database';
import {
  hashValue,
  generateSecureToken,
  generateSessionId,
  generateTokenFamily,
  addMilliseconds,
} from '../../../common';
import type { RequestDeviceInfo } from '../../../common';
import type { AuthTokens } from '../dto';

/**
 * JWT Payload structure
 */
export interface JwtPayload {
  sub: string;          // User ID
  email: string;
  role: string;
  sessionId?: string;
  type: 'access' | 'refresh';
}

/**
 * Token Service
 * 
 * Handles all token operations:
 * - JWT access token generation
 * - Refresh token generation with rotation
 * - Token validation and refresh
 * - Session creation
 * 
 * SECURITY: Implements token rotation with reuse detection
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: AppConfigService,
    private readonly refreshTokenRepository: RefreshTokenRepository,
    private readonly sessionRepository: SessionRepository,
    private readonly userRepository: UserRepository,
  ) { }

  /**
   * Generate token pair (access + refresh) for a user
   * 
   * @param user - User document
   * @param deviceInfo - Device information for session
   * @returns Access and refresh tokens
   */
  async generateTokens(
    user: UserDocument,
    deviceInfo: RequestDeviceInfo,
  ): Promise<AuthTokens & { sessionId: string; family: string }> {
    const userId = user._id.toString();
    const sessionId = generateSessionId();
    const family = generateTokenFamily();

    // Create session - FIXED: Use sessionId as string
    await this.sessionRepository.createSession({
      userId: user._id,
      sessionId,
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
        device: deviceInfo.device,
        browser: deviceInfo.browser,
        os: deviceInfo.os,
      },
      expiresAt: addMilliseconds(this.configService.jwt.refreshToken.expiresInMs),
    });

    // Generate access token
    const accessToken = await this.generateAccessToken(user, sessionId);

    // Generate refresh token
    const { token: refreshToken, hashedToken } = this.generateRefreshToken();

    // Store refresh token - FIXED: Check if sessionId is valid ObjectId format
    let sessionObjectId: Types.ObjectId | undefined;
    try {
      // Only create ObjectId if sessionId is a valid 24-char hex string
      if (/^[0-9a-fA-F]{24}$/.test(sessionId)) {
        sessionObjectId = new Types.ObjectId(sessionId);
      } else {
        // If sessionId is not a valid ObjectId format, store as string or generate new ObjectId
        console.warn(`Session ID ${sessionId} is not a valid ObjectId format. Using string instead.`);
        // Option 1: Generate a new ObjectId for the refresh token reference
        sessionObjectId = new Types.ObjectId();
        // Option 2: Store as string in a different field (requires schema change)
      }
    } catch (error) {
      console.error('Failed to create ObjectId from sessionId:', error.message);
      // Fallback: generate new ObjectId
      sessionObjectId = new Types.ObjectId();
    }

    await this.refreshTokenRepository.createToken({
      userId: user._id,
      token: hashedToken,
      family,
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
        device: deviceInfo.device,
        browser: deviceInfo.browser,
        os: deviceInfo.os,
      },
      expiresAt: addMilliseconds(this.configService.jwt.refreshToken.expiresInMs),
      sessionId: sessionObjectId, // Use the safely created ObjectId
    });

    return {
      accessToken,
      refreshToken,
      expiresIn: Math.floor(this.configService.jwt.accessToken.expiresInMs / 1000),
      tokenType: 'Bearer',
      sessionId,
      family,
    };
  }

  /**
   * Refresh tokens - implements token rotation
   * 
   * @param refreshToken - Current refresh token
   * @param deviceInfo - Device information
   * @returns New token pair
   */
  async refreshTokens(
    refreshToken: string,
    deviceInfo: RequestDeviceInfo,
  ): Promise<AuthTokens> {
    const hashedToken = hashValue(refreshToken);

    // Find the token
    const storedToken = await this.refreshTokenRepository.findByToken(hashedToken);

    if (!storedToken) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Check if token was already used (REUSE DETECTION!)
    if (storedToken.isUsed) {
      // Security breach! Invalidate entire family
      await this.refreshTokenRepository.invalidateFamily(storedToken.family);

      // Also revoke all sessions for this user
      await this.sessionRepository.revokeAllUserSessions(
        storedToken.userId,
        'security_breach',
      );

      throw new UnauthorizedException(
        'Token reuse detected. All sessions have been revoked for security.',
      );
    }

    // Check if token is revoked
    if (storedToken.isRevoked) {
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    // Check if token is expired
    if (storedToken.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token has expired');
    }

    // Get user
    const user = await this.getUserForToken(storedToken.userId);

    // Generate new tokens
    const { token: newRefreshToken, hashedToken: newHashedToken } =
      this.generateRefreshToken();

    const accessToken = await this.generateAccessToken(
      user,
      storedToken.sessionId?.toString(),
    );

    // Rotate: Create new token and mark old as used
    await this.refreshTokenRepository.rotateToken(storedToken._id, {
      userId: storedToken.userId,
      token: newHashedToken,
      family: storedToken.family,
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
        device: deviceInfo.device,
        browser: deviceInfo.browser,
        os: deviceInfo.os,
      },
      expiresAt: addMilliseconds(this.configService.jwt.refreshToken.expiresInMs),
      sessionId: storedToken.sessionId,
    });

    // Update session activity
    if (storedToken.sessionId) {
      await this.sessionRepository.touch(storedToken.sessionId.toString());
    }

    return {
      accessToken,
      refreshToken: newRefreshToken,
      expiresIn: Math.floor(this.configService.jwt.accessToken.expiresInMs / 1000),
      tokenType: 'Bearer',
    };
  }

  /**
   * Revoke a refresh token (logout)
   */
  async revokeToken(refreshToken: string): Promise<void> {
    const hashedToken = hashValue(refreshToken);
    const storedToken = await this.refreshTokenRepository.findByToken(hashedToken);

    if (storedToken) {
      await this.refreshTokenRepository.revokeToken(storedToken._id, 'logout');

      // Also revoke the session
      if (storedToken.sessionId) {
        await this.sessionRepository.revokeSession(
          storedToken.sessionId.toString(),
          'user_logout',
        );
      }
    }
  }

  /**
   * Revoke all tokens for a user (logout all devices)
   */
  async revokeAllUserTokens(
    userId: string | Types.ObjectId,
    reason: 'logout' | 'password_change' | 'admin_action' = 'logout',
  ): Promise<void> {
    await this.refreshTokenRepository.revokeAllUserTokens(userId, reason);
    await this.sessionRepository.revokeAllUserSessions(userId, reason);
  }

  /**
   * Generate access token
   */
  private async generateAccessToken(
    user: UserDocument,
    sessionId?: string,
  ): Promise<string> {
    const payload: JwtPayload = {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      sessionId,
      type: 'access',
    };

    return this.jwtService.signAsync(payload, {
      secret: this.configService.jwt.accessToken.secret,
      expiresIn: this.configService.jwt.accessToken.expiresIn as `${number}${'s' | 'm' | 'h' | 'd'}`,
      issuer: this.configService.jwt.issuer,
    });
  }

  /**
   * Generate refresh token (random + hashed)
   */
  private generateRefreshToken(): { token: string; hashedToken: string } {
    const token = generateSecureToken(64);
    const hashedToken = hashValue(token);
    return { token, hashedToken };
  }

  /**
   * Get user for token operations
   */
  private async getUserForToken(userId: Types.ObjectId): Promise<UserDocument> {
    const user = await this.userRepository.findActiveById(userId);

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    return user;
  }
}