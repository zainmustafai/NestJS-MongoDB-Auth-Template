import { SchemaOptions } from 'mongoose';

/**
 * Default schema options applied to all schemas
 */
export const DEFAULT_SCHEMA_OPTIONS: SchemaOptions = {
  timestamps: true,
  versionKey: false,
  toJSON: {
    virtuals: true,
    transform: (_doc, ret: Record<string, any>) => {
      ret.id = ret._id;
      delete ret._id;
      return ret;
    },
  },
  toObject: {
    virtuals: true,
  },
};

/**
 * Password history configuration
 */
export const PASSWORD_CONFIG = {
  historyCount: 5,
  minLength: 8,
  requireUppercase: true,
  requireLowercase: true,
  requireNumber: true,
  requireSpecial: true,
};

/**
 * Token expiry times (in seconds)
 */
export const TOKEN_EXPIRY = {
  accessToken: 15 * 60,
  refreshToken: 7 * 24 * 60 * 60,
  emailVerification: 24 * 60 * 60,
  passwordReset: 60 * 60,
  magicLink: 15 * 60,
} as const;

/**
 * Session configuration
 */
export const SESSION_CONFIG = {
  maxActiveSessions: 10,
  idleTimeout: 30 * 60 * 1000,
  absoluteTimeout: 24 * 60 * 60 * 1000,
} as const;

/**
 * Lockout configuration
 */
export const LOCKOUT_CONFIG = {
  maxAttempts: 5,
  lockoutDuration: 15 * 60 * 1000,
  resetAttemptsAfter: 60 * 60 * 1000,
} as const;