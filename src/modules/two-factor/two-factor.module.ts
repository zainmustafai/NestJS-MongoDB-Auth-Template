import { Module } from '@nestjs/common';

// Services
import { TwoFactorService } from './services/two-factor.service';

// Controllers
import { TwoFactorController } from './controllers/two-factor.controller';

/**
 * Two-Factor Authentication Module
 * 
 * Provides TOTP-based 2FA:
 * - Setup with QR code
 * - Code verification
 * - Backup codes
 * - Enable/disable
 * 
 * Dependencies:
 * - DatabaseModule (global) - provides repositories
 * - AppConfigModule (global) - provides encryption key
 */
@Module({
  controllers: [TwoFactorController],
  providers: [TwoFactorService],
  exports: [TwoFactorService],
})
export class TwoFactorModule {}
