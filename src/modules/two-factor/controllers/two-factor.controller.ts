import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { TwoFactorService } from '../services/two-factor.service';
import {
  CurrentUser,
  DeviceInfo,
  type AuthenticatedUser,
  type RequestDeviceInfo,
} from '../../../common';
import {
  Verify2FASetupDto,
  Disable2FADto,
  RegenerateBackupCodesDto,
} from '../dto';

/**
 * Two-Factor Authentication Controller
 * 
 * Endpoints:
 * GET    /2fa/status     - Get 2FA status
 * POST   /2fa/setup      - Start 2FA setup (get QR code)
 * POST   /2fa/verify     - Verify and enable 2FA
 * DELETE /2fa            - Disable 2FA
 * POST   /2fa/backup-codes/regenerate - Get new backup codes
 */
@Controller('2fa')
export class TwoFactorController {
  constructor(private readonly twoFactorService: TwoFactorService) { }

  /**
   * Get 2FA status
   */
  @Get('status')
  async getStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.twoFactorService.get2FAStatus(user);
  }

  /**
   * Start 2FA setup - generates secret and QR code
   */
  @Post('setup')
  async setup2FA(
    @CurrentUser() user: AuthenticatedUser,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    return this.twoFactorService.setup2FA(user, deviceInfo);
  }

  /**
   * Verify code and enable 2FA
   */
  @Post('verify')
  @HttpCode(HttpStatus.OK)
  async verify2FA(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: Verify2FASetupDto & { backupCodes: string[] },
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.twoFactorService.verify2FASetup(
      user,
      dto.secret,
      dto.code,
      dto.backupCodes,
      deviceInfo,
    );
    return { message: '2FA has been enabled successfully' };
  }

  /**
   * Disable 2FA
   */
  @Delete()
  @HttpCode(HttpStatus.OK)
  async disable2FA(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: Disable2FADto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.twoFactorService.disable2FA(
      user,
      dto.password,
      dto.code,
      deviceInfo,
    );
    return { message: '2FA has been disabled' };
  }

  /**
   * Regenerate backup codes
   */
  @Post('backup-codes/regenerate')
  @HttpCode(HttpStatus.OK)
  async regenerateBackupCodes(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegenerateBackupCodesDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    const backupCodes = await this.twoFactorService.regenerateBackupCodes(
      user,
      dto.password,
      dto.code,
      deviceInfo,
    );
    return {
      backupCodes,
      message: 'New backup codes generated. Store them safely!',
    };
  }
}
