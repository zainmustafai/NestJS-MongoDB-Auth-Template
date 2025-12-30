import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import { UserRepository, LoginAttemptRepository } from '../../../database';
import { verifyPassword } from '../../../common';

/**
 * Local Strategy
 * 
 * Validates username (email) and password.
 * Used for initial login before JWT is issued.
 * 
 * Note: Consider rate limiting before using this strategy
 * to prevent brute force attacks.
 */
@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy, 'local') {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly loginAttemptRepository: LoginAttemptRepository,
  ) {
    super({
      // Use 'email' field instead of 'username'
      usernameField: 'email',
      passwordField: 'password',
    });
  }

  /**
   * Validate credentials
   * 
   * @param email - User email
   * @param password - Plain text password
   * @returns User document if valid
   */
  async validate(email: string, password: string): Promise<any> {
    // Find user with password field included
    const user = await this.userRepository.findByEmailWithPassword(email);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    // Check if account is locked
    if (user.lockout?.isLocked) {
      const lockUntil = user.lockout.lockUntil;
      if (!lockUntil || lockUntil > new Date()) {
        throw new UnauthorizedException(
          'Account is locked. Please try again later.',
        );
      }
    }

    // Verify password
    const isPasswordValid = await verifyPassword(user.password, password);

    if (!isPasswordValid) {
      // Increment failed attempts
      await this.userRepository.incrementFailedAttempts(user._id);
      throw new UnauthorizedException('Invalid credentials');
    }

    // Reset failed attempts on successful login
    if (user.lockout?.failedAttempts > 0) {
      await this.userRepository.resetFailedAttempts(user._id);
    }

    // Return user (without password)
    const { password: _, passwordHistory: __, ...safeUser } = user.toObject();
    return safeUser;
  }
}
