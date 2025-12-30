import { registerAs } from '@nestjs/config';

/**
 * JWT Configuration Interface
 */
export interface JwtConfig {
  accessToken: {
    secret: string;
    expiresIn: string;
    expiresInMs: number;
  };
  refreshToken: {
    secret: string;
    expiresIn: string;
    expiresInMs: number;
  };
  issuer: string;
}

/**
 * Parse duration string to milliseconds
 * Supports: 15m, 1h, 7d, etc.
 */
function parseDuration(duration: string): number {
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) return 15 * 60 * 1000; // Default 15 minutes

  const value = parseInt(match[1], 10);
  const unit = match[2];

  switch (unit) {
    case 's':
      return value * 1000;
    case 'm':
      return value * 60 * 1000;
    case 'h':
      return value * 60 * 60 * 1000;
    case 'd':
      return value * 24 * 60 * 60 * 1000;
    default:
      return 15 * 60 * 1000;
  }
}

/**
 * JWT Configuration
 * 
 * Settings for access and refresh tokens.
 * Access via: configService.get('jwt')
 */
export default registerAs(
  'jwt',
  (): JwtConfig => {
    const accessExpiresIn = process.env.JWT_ACCESS_EXPIRES_IN || '15m';
    const refreshExpiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

    return {
      accessToken: {
        secret: process.env.JWT_ACCESS_SECRET!,
        expiresIn: accessExpiresIn,
        expiresInMs: parseDuration(accessExpiresIn),
      },
      refreshToken: {
        secret: process.env.JWT_REFRESH_SECRET!,
        expiresIn: refreshExpiresIn,
        expiresInMs: parseDuration(refreshExpiresIn),
      },
      issuer: process.env.JWT_ISSUER || 'auth-system',
    };
  },
);
