import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

// Config
import { AppConfigModule, AppConfigService } from '../../config';

// Strategies
import { JwtStrategy, LocalStrategy } from './strategies';

// Services
import { TokenService, AuthService } from './services';

// Controllers
import { AuthController } from './controllers';

/**
 * Auth Module
 * 
 * Core authentication module providing:
 * - JWT-based authentication
 * - Local (email/password) authentication
 * - Token rotation with refresh tokens
 * - Password reset flow
 * - Email verification
 * 
 * Dependencies:
 * - DatabaseModule (global) - provides repositories
 * - AppConfigModule (global) - provides configuration
 */
@Module({
  imports: [
    // Passport configuration
    PassportModule.register({
      defaultStrategy: 'jwt',
    }),

    // JWT configuration
    JwtModule.registerAsync({
      imports: [AppConfigModule],
      inject: [AppConfigService],
      useFactory: (configService: AppConfigService) => ({
        secret: configService.jwt.accessToken.secret,
        signOptions: {
          expiresIn: configService.jwt.accessToken.expiresIn as `${number}${'s' | 'm' | 'h' | 'd'}`,
          issuer: configService.jwt.issuer,
        },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [
    // Strategies
    JwtStrategy,
    LocalStrategy,

    // Services
    TokenService,
    AuthService,
  ],
  exports: [
    // Export for use in other modules
    AuthService,
    TokenService,
    JwtModule,
    PassportModule,
  ],
})
export class AuthModule { }
