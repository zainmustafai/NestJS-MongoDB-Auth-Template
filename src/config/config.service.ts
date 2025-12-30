import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from './app.config';
import type { DatabaseConfig } from './database.config';
import type { JwtConfig } from './jwt.config';
import type { SecurityConfig } from './security.config';
import type { MailConfig } from './mail.config';
import type { RedisConfig } from './redis.config';
import type { OAuthConfig } from './oauth.config';

/**
 * All configuration namespaces
 */
export interface AllConfigs {
  app: AppConfig;
  database: DatabaseConfig;
  jwt: JwtConfig;
  security: SecurityConfig;
  mail: MailConfig;
  redis: RedisConfig;
  oauth: OAuthConfig;
}

/**
 * Typed Config Service
 * 
 * Provides type-safe access to all configuration values.
 * 
 * Usage:
 * ```typescript
 * constructor(private config: AppConfigService) {}
 * 
 * // Access typed config
 * const jwtSecret = this.config.jwt.accessToken.secret;
 * const port = this.config.app.port;
 * ```
 */
@Injectable()
export class AppConfigService {
  constructor(private configService: ConfigService<AllConfigs>) { }

  /**
   * App configuration
   */
  get app(): AppConfig {
    return this.configService.get<AppConfig>('app')!;
  }

  /**
   * Database configuration
   */
  get database(): DatabaseConfig {
    return this.configService.get<DatabaseConfig>('database')!;
  }

  /**
   * JWT configuration
   */
  get jwt(): JwtConfig {
    return this.configService.get<JwtConfig>('jwt')!;
  }

  /**
   * Security configuration
   */
  get security(): SecurityConfig {
    return this.configService.get<SecurityConfig>('security')!;
  }

  /**
   * Mail configuration
   */
  get mail(): MailConfig {
    return this.configService.get<MailConfig>('mail')!;
  }

  /**
   * Redis configuration
   */
  get redis(): RedisConfig {
    return this.configService.get<RedisConfig>('redis')!;
  }

  /**
   * OAuth configuration
   */
  get oauth(): OAuthConfig {
    return this.configService.get<OAuthConfig>('oauth')!;
  }

  /**
   * Check if we're in production
   */
  get isProduction(): boolean {
    return this.app.isProduction;
  }

  /**
   * Check if we're in development
   */
  get isDevelopment(): boolean {
    return this.app.isDevelopment;
  }

  /**
   * Get raw environment variable (use sparingly)
   */
  getEnv<T = string>(key: string, defaultValue?: T): T {
    return (this.configService.get<T>(key as keyof AllConfigs) ?? defaultValue) as T;
  }
}
