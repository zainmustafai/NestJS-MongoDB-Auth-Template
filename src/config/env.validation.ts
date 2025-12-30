import * as Joi from 'joi';

/**
 * Environment Validation Schema
 * 
 * Validates ALL environment variables at application startup.
 * If validation fails, the app won't start - fail fast principle!
 */
export const envValidationSchema = Joi.object({
  // ===========================================
  // Application
  // ===========================================
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().default(3000),
  APP_NAME: Joi.string().default('AuthSystem'),
  APP_URL: Joi.string().uri().required(),
  API_PREFIX: Joi.string().default('api/v1'),

  // ===========================================
  // Database
  // ===========================================
  DATABASE_URL: Joi.string().required().messages({
    'string.empty': 'DATABASE_URL is required',
  }),

  // ===========================================
  // JWT Configuration
  // ===========================================
  JWT_ACCESS_SECRET: Joi.string().min(32).required().messages({
    'string.min': 'JWT_ACCESS_SECRET must be at least 32 characters',
    'string.empty': 'JWT_ACCESS_SECRET is required',
  }),
  JWT_ACCESS_EXPIRES_IN: Joi.string().default('15m'),
  
  JWT_REFRESH_SECRET: Joi.string().min(32).required().messages({
    'string.min': 'JWT_REFRESH_SECRET must be at least 32 characters',
    'string.empty': 'JWT_REFRESH_SECRET is required',
  }),
  JWT_REFRESH_EXPIRES_IN: Joi.string().default('7d'),
  
  JWT_ISSUER: Joi.string().default('auth-system'),

  // ===========================================
  // Security
  // ===========================================
  HASH_ROUNDS: Joi.number().min(10).max(14).default(12),
  LOCKOUT_ATTEMPTS: Joi.number().min(3).max(10).default(5),
  LOCKOUT_DURATION_MINUTES: Joi.number().min(5).max(60).default(15),
  
  RATE_LIMIT_TTL: Joi.number().default(60),
  RATE_LIMIT_MAX: Joi.number().default(100),
  
  CORS_ORIGINS: Joi.string().default('http://localhost:3000'),

  // ===========================================
  // Email
  // ===========================================
  MAIL_HOST: Joi.string().optional(),
  MAIL_PORT: Joi.number().default(587),
  MAIL_USER: Joi.string().optional(),
  MAIL_PASSWORD: Joi.string().optional(),
  MAIL_FROM: Joi.string().email().optional(),

  // ===========================================
  // Redis
  // ===========================================
  REDIS_HOST: Joi.string().default('localhost'),
  REDIS_PORT: Joi.number().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').optional(),

  // ===========================================
  // OAuth (all optional)
  // ===========================================
  GOOGLE_CLIENT_ID: Joi.string().optional(),
  GOOGLE_CLIENT_SECRET: Joi.string().optional(),
  GOOGLE_CALLBACK_URL: Joi.string().uri().optional(),

  APPLE_CLIENT_ID: Joi.string().optional(),
  APPLE_TEAM_ID: Joi.string().optional(),
  APPLE_KEY_ID: Joi.string().optional(),
  APPLE_PRIVATE_KEY: Joi.string().optional(),
  APPLE_CALLBACK_URL: Joi.string().uri().optional(),

  // ===========================================
  // Encryption
  // ===========================================
  ENCRYPTION_KEY: Joi.string().length(32).optional().messages({
    'string.length': 'ENCRYPTION_KEY must be exactly 32 characters',
  }),
});

/**
 * Validation options
 */
export const envValidationOptions = {
  abortEarly: false, // Show all errors, not just the first
  allowUnknown: true, // Allow env vars not in schema
};
