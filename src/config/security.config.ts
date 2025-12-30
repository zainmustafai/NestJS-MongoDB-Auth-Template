import { registerAs } from '@nestjs/config';

/**
 * Security Configuration Interface
 */
export interface SecurityConfig {
  // Password hashing
  hashRounds: number;

  // Account lockout
  lockout: {
    maxAttempts: number;
    durationMinutes: number;
    durationMs: number;
  };

  // Rate limiting
  rateLimit: {
    ttl: number;
    max: number;
  };

  // CORS
  cors: {
    origins: string[];
    credentials: boolean;
  };

  // Encryption
  encryptionKey?: string;
}

/**
 * Security Configuration
 * 
 * Security-related settings.
 * Access via: configService.get('security')
 */
export default registerAs(
  'security',
  (): SecurityConfig => {
    const lockoutDurationMinutes = parseInt(
      process.env.LOCKOUT_DURATION_MINUTES || '15',
      10,
    );

    const corsOrigins = process.env.CORS_ORIGINS || 'http://localhost:3000';

    return {
      // Password hashing (Argon2 memory cost)
      hashRounds: parseInt(process.env.HASH_ROUNDS || '12', 10),

      // Account lockout
      lockout: {
        maxAttempts: parseInt(process.env.LOCKOUT_ATTEMPTS || '5', 10),
        durationMinutes: lockoutDurationMinutes,
        durationMs: lockoutDurationMinutes * 60 * 1000,
      },

      // Rate limiting
      rateLimit: {
        ttl: parseInt(process.env.RATE_LIMIT_TTL || '60', 10),
        max: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
      },

      // CORS origins
      cors: {
        origins: corsOrigins.split(',').map((origin) => origin.trim()),
        credentials: true,
      },

      // Encryption key for sensitive data at rest
      encryptionKey: process.env.ENCRYPTION_KEY,
    };
  },
);
