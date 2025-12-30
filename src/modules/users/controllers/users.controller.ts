import {
  Controller,
  Get,
  Put,
  Post,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UsersService } from '../services/users.service';
import {
  CurrentUser,
  DeviceInfo,
  type AuthenticatedUser,
  type RequestDeviceInfo,
} from '../../../common';
import {
  UpdateProfileDto,
  UpdateEmailDto,
  UpdateDeviceNameDto,
  TrustDeviceDto,
  DeleteAccountDto,
} from '../dto';

/**
 * Users Controller
 * 
 * User-facing endpoints:
 * 
 * Profile:
 * GET    /users/profile              - Get profile
 * PUT    /users/profile              - Update profile
 * POST   /users/email/change         - Request email change
 * POST   /users/email/confirm/:token - Confirm email change
 * 
 * Devices:
 * GET    /users/devices              - List all devices
 * GET    /users/devices/trusted      - List trusted devices
 * POST   /users/devices/:fingerprint/trust   - Trust a device
 * DELETE /users/devices/:fingerprint/trust   - Revoke trust
 * POST   /users/devices/:fingerprint/block   - Block a device
 * DELETE /users/devices/:fingerprint         - Remove device
 * PUT    /users/devices/:fingerprint/name    - Rename device
 * 
 * Account:
 * DELETE /users/account              - Delete account
 */
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  // ============================================================
  // PROFILE
  // ============================================================

  /**
   * Get current user's profile
   */
  @Get('profile')
  async getProfile(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.getProfile(user);
  }

  /**
   * Update current user's profile
   */
  @Put('profile')
  async updateProfile(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateProfileDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    return this.usersService.updateProfile(user, dto, deviceInfo);
  }

  /**
   * Request email change
   */
  @Post('email/change')
  @HttpCode(HttpStatus.OK)
  async requestEmailChange(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateEmailDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.usersService.requestEmailChange(user, dto, deviceInfo);
    return {
      message: 'Verification email sent to your new email address.',
    };
  }

  /**
   * Confirm email change with token
   */
  @Post('email/confirm/:token')
  @HttpCode(HttpStatus.OK)
  async confirmEmailChange(
    @Param('token') token: string,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.usersService.confirmEmailChange(token, deviceInfo);
    return { message: 'Email changed successfully.' };
  }

  // ============================================================
  // DEVICES
  // ============================================================

  /**
   * Get all devices
   */
  @Get('devices')
  async getDevices(@CurrentUser() user: AuthenticatedUser) {
    const devices = await this.usersService.getDevices(user);
    return { devices };
  }

  /**
   * Get trusted devices only
   */
  @Get('devices/trusted')
  async getTrustedDevices(@CurrentUser() user: AuthenticatedUser) {
    const devices = await this.usersService.getTrustedDevices(user);
    return { devices };
  }

  /**
   * Trust a device
   */
  @Post('devices/:fingerprint/trust')
  @HttpCode(HttpStatus.OK)
  async trustDevice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fingerprint') fingerprint: string,
    @Body() dto: TrustDeviceDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.usersService.trustDevice(user, fingerprint, dto, deviceInfo);
    return { message: 'Device trusted successfully.' };
  }

  /**
   * Revoke trust from a device
   */
  @Delete('devices/:fingerprint/trust')
  @HttpCode(HttpStatus.OK)
  async revokeTrust(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fingerprint') fingerprint: string,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.usersService.revokeTrust(user, fingerprint, deviceInfo);
    return { message: 'Device trust revoked.' };
  }

  /**
   * Block a device
   */
  @Post('devices/:fingerprint/block')
  @HttpCode(HttpStatus.OK)
  async blockDevice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fingerprint') fingerprint: string,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.usersService.blockDevice(user, fingerprint, deviceInfo);
    return { message: 'Device blocked.' };
  }

  /**
   * Remove a device from history
   */
  @Delete('devices/:fingerprint')
  @HttpCode(HttpStatus.OK)
  async removeDevice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fingerprint') fingerprint: string,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.usersService.removeDevice(user, fingerprint, deviceInfo);
    return { message: 'Device removed.' };
  }

  /**
   * Rename a device
   */
  @Put('devices/:fingerprint/name')
  @HttpCode(HttpStatus.OK)
  async renameDevice(
    @CurrentUser() user: AuthenticatedUser,
    @Param('fingerprint') fingerprint: string,
    @Body() dto: UpdateDeviceNameDto,
  ) {
    await this.usersService.renameDevice(user, fingerprint, dto.name);
    return { message: 'Device renamed.' };
  }

  // ============================================================
  // ACCOUNT
  // ============================================================

  /**
   * Delete account
   */
  @Delete('account')
  @HttpCode(HttpStatus.OK)
  async deleteAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: DeleteAccountDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    if (!dto.confirmDeletion) {
      return { message: 'Please confirm account deletion.' };
    }

    await this.usersService.deleteAccount(
      user,
      dto.password,
      dto.reason,
      deviceInfo,
    );
    return { message: 'Account deleted successfully.' };
  }
}
