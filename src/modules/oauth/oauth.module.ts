import { Module } from '@nestjs/common';
import { PassportModule } from '@nestjs/passport';

// Strategies
import { GoogleStrategy } from './strategies/google.strategy';

// Services
import { OAuthService } from './services/oauth.service';

// Controllers
import { OAuthController } from './controllers/oauth.controller';

// Dependencies
import { AuthModule } from '../auth';

/**
 * OAuth Module
 * 
 * Provides OAuth authentication:
 * - Google Sign-In
 * - Account linking/unlinking
 * 
 * Dependencies:
 * - AuthModule - for TokenService
 * - DatabaseModule (global) - for repositories
 * - MailModule (global) - for welcome emails
 */
@Module({
  imports: [
    PassportModule.register({ defaultStrategy: 'jwt' }),
    AuthModule, // For TokenService
  ],
  controllers: [OAuthController],
  providers: [
    GoogleStrategy,
    OAuthService,
  ],
  exports: [OAuthService],
})
export class OAuthModule {}
