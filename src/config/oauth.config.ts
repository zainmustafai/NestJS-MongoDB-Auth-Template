import { registerAs } from '@nestjs/config';

/**
 * OAuth Provider Configuration
 */
export interface OAuthProviderConfig {
  clientId: string;
  clientSecret?: string;
  callbackUrl: string;
  enabled: boolean;
}

/**
 * Apple-specific configuration
 */
export interface AppleOAuthConfig extends OAuthProviderConfig {
  teamId: string;
  keyId: string;
  privateKey: string;
}

/**
 * OAuth Configuration Interface
 */
export interface OAuthConfig {
  google: OAuthProviderConfig;
  apple: AppleOAuthConfig;
}

/**
 * OAuth Configuration
 * 
 * Social login provider settings.
 * Access via: configService.get('oauth')
 */
export default registerAs(
  'oauth',
  (): OAuthConfig => ({
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID || '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
      callbackUrl:
        process.env.GOOGLE_CALLBACK_URL ||
        'http://localhost:3000/api/v1/auth/google/callback',
      enabled: !!(
        process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
      ),
    },
    apple: {
      clientId: process.env.APPLE_CLIENT_ID || '',
      teamId: process.env.APPLE_TEAM_ID || '',
      keyId: process.env.APPLE_KEY_ID || '',
      privateKey: process.env.APPLE_PRIVATE_KEY || '',
      callbackUrl:
        process.env.APPLE_CALLBACK_URL ||
        'http://localhost:3000/api/v1/auth/apple/callback',
      enabled: !!(
        process.env.APPLE_CLIENT_ID &&
        process.env.APPLE_TEAM_ID &&
        process.env.APPLE_KEY_ID &&
        process.env.APPLE_PRIVATE_KEY
      ),
    },
  }),
);
