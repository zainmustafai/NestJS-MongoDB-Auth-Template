import { HealthModule } from './modules/health-controller';
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';

// Core modules
import { AppConfigModule, AppConfigService } from './config';
import { DatabaseModule } from './database';

// Feature modules
import { AuthModule } from './modules/auth';
import { SessionsModule } from './modules/sessions';
import { TwoFactorModule } from './modules/two-factor';
import { UsersModule } from './modules/users';
import { MailModule } from './modules/mail';
import { OAuthModule } from './modules/oauth';

// Guards
import { JwtAuthGuard, RolesGuard } from './common';

/**
 * App Module
 * 
 * Root module that imports all other modules.
 * 
 * Module loading order matters:
 * 1. AppConfigModule - loads environment variables
 * 2. DatabaseModule - connects to MongoDB
 * 3. Feature modules (AuthModule, etc.)
 */
@Module({
  imports: [
    HealthModule,
    // ===========================================
    // Configuration (load first!)
    // ===========================================
    AppConfigModule,

    // ===========================================
    // Database
    // ===========================================
    DatabaseModule,

    // ===========================================
    // Rate Limiting
    // ===========================================
    ThrottlerModule.forRootAsync({
      imports: [AppConfigModule],
      inject: [AppConfigService],
      useFactory: (config: AppConfigService) => ({
        throttlers: [
          {
            ttl: config.security.rateLimit.ttl * 1000,
            limit: config.security.rateLimit.max,
          },
        ],
      }),
    }),

    // ===========================================
    // Feature Modules
    // ===========================================
    MailModule, // Global - must be first
    AuthModule,
    SessionsModule,
    TwoFactorModule,
    UsersModule,
    OAuthModule,
    // etc.
  ],
  controllers: [],
  providers: [
    // ===========================================
    // Global Guards (applied to all routes)
    // ===========================================

    // Rate limiting
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },

    // JWT Authentication (respects @Public() decorator)
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },

    // Role-based access (respects @Roles() decorator)
    {
      provide: APP_GUARD,
      useClass: RolesGuard,
    },
  ],
})
export class AppModule { }