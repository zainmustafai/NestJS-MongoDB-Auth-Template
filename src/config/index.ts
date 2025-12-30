// Module
export * from './config.module';

// Typed service
export * from './config.service';

// Validation
export * from './env.validation';

// Individual configs (for type imports)
export type { AppConfig } from './app.config';
export type { DatabaseConfig } from './database.config';
export type { JwtConfig } from './jwt.config';
export type { SecurityConfig } from './security.config';
export type { MailConfig } from './mail.config';
export type { RedisConfig } from './redis.config';
export type { OAuthConfig, OAuthProviderConfig, AppleOAuthConfig } from './oauth.config';
