import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Headers,
  Get,
} from '@nestjs/common';
import { AuthService } from '../services/auth.service';
import {
  Public,
  CurrentUser,
  DeviceInfo,
  type AuthenticatedUser,
  type RequestDeviceInfo,
} from '../../../common';
import {
  RegisterDto,
  LoginDto,
  RefreshTokenDto,
  ForgotPasswordDto,
  ResetPasswordDto,
  ChangePasswordDto,
  VerifyEmailDto,
  ResendVerificationDto,
} from '../dto';

/**
 * Auth Controller
 * 
 * All authentication endpoints:
 * 
 * Public:
 * - POST /auth/register       - Create new account
 * - POST /auth/login          - Login with credentials
 * - POST /auth/refresh        - Refresh access token
 * - POST /auth/forgot-password - Request password reset
 * - POST /auth/reset-password - Reset password with token
 * - POST /auth/verify-email   - Verify email address
 * - POST /auth/resend-verification - Resend verification email
 * 
 * Protected:
 * - POST /auth/logout         - Logout (revoke token)
 * - POST /auth/logout-all     - Logout all devices
 * - POST /auth/change-password - Change password
 * - GET  /auth/me             - Get current user
 */
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) { }

  // ============================================================
  // PUBLIC ENDPOINTS
  // ============================================================

  /**
   * Register new user
   */
  @Public()
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    return this.authService.register(dto, deviceInfo);
  }

  /**
   * Login with email/password
   */
  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    return this.authService.login(dto, deviceInfo);
  }

  /**
   * Refresh access token
   */
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Body() dto: RefreshTokenDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    return this.authService.refreshTokens(dto.refreshToken, deviceInfo);
  }

  /**
   * Request password reset email
   */
  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  async forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.authService.forgotPassword(dto, deviceInfo);
    return {
      message: 'If your email is registered, you will receive a password reset link.',
    };
  }

  /**
   * Reset password with token
   */
  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  async resetPassword(
    @Body() dto: ResetPasswordDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.authService.resetPassword(dto, deviceInfo);
    return { message: 'Password has been reset successfully.' };
  }

  /**
   * Verify email address
   */
  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  async verifyEmail(
    @Body() dto: VerifyEmailDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.authService.verifyEmail(dto.token, deviceInfo);
    return { message: 'Email verified successfully.' };
  }

  /**
   * Resend verification email
   */
  @Public()
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  async resendVerification(
    @Body() dto: ResendVerificationDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.authService.resendVerification(dto.email, deviceInfo);
    return {
      message: 'If your email is registered and not verified, you will receive a verification link.',
    };
  }

  // ============================================================
  // PROTECTED ENDPOINTS
  // ============================================================

  /**
   * Logout (revoke current token)
   */
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  async logout(
    @Headers('x-refresh-token') refreshToken: string,
    @CurrentUser() user: AuthenticatedUser,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    if (refreshToken) {
      await this.authService.logout(refreshToken, user, deviceInfo);
    }
    return { message: 'Logged out successfully.' };
  }

  /**
   * Logout from all devices
   */
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  async logoutAll(
    @CurrentUser() user: AuthenticatedUser,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.authService.logoutAll(user, deviceInfo);
    return { message: 'Logged out from all devices successfully.' };
  }

  /**
   * Change password
   */
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @CurrentUser() user: AuthenticatedUser,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.authService.changePassword(dto, user, deviceInfo);
    return { message: 'Password changed successfully. Please login again.' };
  }

  /**
   * Get current user profile
   */
  @Get('me')
  async me(@CurrentUser() user: AuthenticatedUser) {
    return {
      id: user.userId,
      email: user.email,
      role: user.role,
    };
  }
}
