import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AppConfigService } from '../../../config';
import { UserRepository } from '../../../database';
import type { JwtPayload, AuthenticatedUser } from '../../../common';

/**
 * JWT Strategy
 * 
 * Validates JWT tokens from Authorization header.
 * Attaches user to request on successful validation.
 * 
 * Token extraction: Bearer token from Authorization header
 * 
 * Validation steps:
 * 1. Extract & decode token
 * 2. Check signature & expiry (handled by passport-jwt)
 * 3. Verify user exists and is active
 * 4. Check if password changed after token issued
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly configService: AppConfigService,
    private readonly userRepository: UserRepository,
  ) {
    super({
      // Extract token from Authorization: Bearer <token>
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),

      // Reject expired tokens
      ignoreExpiration: false,

      // Secret for verification
      secretOrKey: configService.jwt.accessToken.secret,

      // Expected issuer
      issuer: configService.jwt.issuer,
    });
  }

  /**
   * Validate JWT payload
   * Called after token signature is verified
   * 
   * @param payload - Decoded JWT payload
   * @returns User object to attach to request
   */
  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const { sub: userId, email, role, sessionId, iat } = payload;

    // Find user
    const user = await this.userRepository.findActiveById(userId);

    if (!user) {
      throw new UnauthorizedException('User not found or inactive');
    }

    // Check if user is locked
    if (user.lockout?.isLocked) {
      const lockUntil = user.lockout.lockUntil;
      if (!lockUntil || lockUntil > new Date()) {
        throw new UnauthorizedException('Account is locked');
      }
    }

    // Check if password was changed after token was issued
    // This invalidates all tokens when password changes
    if (iat && user.passwordChangedAt) {
      const passwordChangedTimestamp = Math.floor(
        user.passwordChangedAt.getTime() / 1000,
      );
      if (iat < passwordChangedTimestamp) {
        throw new UnauthorizedException(
          'Password was changed. Please login again.',
        );
      }
    }

    // Return user object (attached to request.user)
    return {
      sub: userId,
      userId,
      email: user.email,
      role: user.role,
      sessionId,
    };
  }
}
