import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';

// Validation
import { envValidationSchema, envValidationOptions } from './env.validation';

// Configurations
import appConfig from './app.config';
import databaseConfig from './database.config';
import jwtConfig from './jwt.config';
import securityConfig from './security.config';
import mailConfig from './mail.config';
import redisConfig from './redis.config';
import oauthConfig from './oauth.config';

// Typed service
import { AppConfigService } from './config.service';

/**
 * App Configuration Module
 * 
 * Centralizes all application configuration.
 * 
 * Features:
 * - Environment validation at startup
 * - Type-safe configuration access
 * - Organized by domain
 * 
 * @Global() makes AppConfigService available everywhere
 */
@Global()
@Module({
  imports: [
    ConfigModule.forRoot({
      // Load .env file
      isGlobal: true,
      
      // Environment file path
      envFilePath: [
        `.env.${process.env.NODE_ENV || 'development'}.local`,
        `.env.${process.env.NODE_ENV || 'development'}`,
        '.env.local',
        '.env',
      ],

      // Validation
      validationSchema: envValidationSchema,
      validationOptions: envValidationOptions,

      // Configuration namespaces
      load: [
        appConfig,
        databaseConfig,
        jwtConfig,
        securityConfig,
        mailConfig,
        redisConfig,
        oauthConfig,
      ],

      // Expand variables like ${VAR}
      expandVariables: true,
    }),
  ],
  providers: [AppConfigService],
  exports: [AppConfigService, ConfigModule],
})
export class AppConfigModule {}
