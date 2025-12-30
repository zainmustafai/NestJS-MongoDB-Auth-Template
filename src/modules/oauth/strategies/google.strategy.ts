import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, Profile } from 'passport-google-oauth20';
import { Request } from 'express';
import { AppConfigService } from '../../../config';
import type { OAuthUserData } from '../dto';

/**
 * Google OAuth 2.0 Strategy
 * 
 * Handles Google Sign-In flow:
 * 1. Redirect to Google
 * 2. User authorizes
 * 3. Google redirects back with code
 * 4. Exchange code for tokens
 * 5. Get user profile
 */
@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(private readonly configService: AppConfigService) {
    super({
      clientID: configService.oauth.google.clientId,
      clientSecret: configService.oauth.google.clientSecret!, // Assert non-null
      callbackURL: configService.oauth.google.callbackUrl,
      scope: ['email', 'profile'],
      passReqToCallback: true,
    });
  }

  /**
   * Validate callback from Google
   * Called after Google redirects back with authorization code
   */
  async validate(
    req: Request,
    accessToken: string,
    refreshToken: string,
    profile: Profile,
    done: (error: any, user?: any) => void,
  ): Promise<void> {
    try {
      const { id, name, emails, photos } = profile;

      // Get primary email
      const email = emails?.[0]?.value;
      const emailVerified = (emails?.[0] as any)?.verified ?? false;

      if (!email) {
        return done(new Error('No email provided by Google'), false);
      }

      // Normalize user data
      const userData: OAuthUserData = {
        provider: 'google',
        providerId: id,
        email,
        emailVerified,
        firstName: name?.givenName,
        lastName: name?.familyName,
        avatar: photos?.[0]?.value,
        accessToken,
        refreshToken,
      };

      done(null, userData);
    } catch (error) {
      done(error as Error, false);
    }
  }
}