import {
  Controller,
  Get,
  Delete,
  Req,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
  Query,
} from '@nestjs/common';
import type { Response } from 'express';
import { OAuthService } from '../services/oauth.service';
import { GoogleAuthGuard } from '../strategies/google-auth.guard';
import {
  Public,
  CurrentUser,
  DeviceInfo,
  type AuthenticatedUser,
  type RequestDeviceInfo,
} from '../../../common';
import { AppConfigService } from '../../../config';
import type { OAuthUserData } from '../dto';

/**
 * OAuth Controller
 * 
 * Endpoints:
 * 
 * Public (OAuth flow):
 * GET  /oauth/google           - Redirect to Google
 * GET  /oauth/google/callback  - Handle Google callback
 * 
 * Protected (account linking):
 * GET  /oauth/accounts         - Get linked accounts
 * POST /oauth/google/link      - Link Google account
 * DELETE /oauth/google         - Unlink Google account
 */
@Controller('oauth')
export class OAuthController {
  constructor(
    private readonly oauthService: OAuthService,
    private readonly configService: AppConfigService,
  ) { }

  // ============================================================
  // GOOGLE OAUTH FLOW
  // ============================================================

  /**
   * Redirect to Google OAuth
   * 
   * Optional query params:
   * - redirect: URL to redirect after login
   * - link: 'true' to link account (requires auth)
   */
  @Public()
  @Get('google')
  @UseGuards(GoogleAuthGuard)
  async googleAuth() {
    // Guard redirects to Google
  }

  /**
   * Google OAuth callback
   */
  @Public()
  @Get('google/callback')
  @UseGuards(GoogleAuthGuard)
  async googleCallback(
    @Req() req: any,
    @Res() res: Response,
    @Query('state') state: string,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    try {
      const oauthData = req.user as OAuthUserData;

      // Handle the OAuth callback
      const result = await this.oauthService.handleOAuthCallback(oauthData, deviceInfo);

      // Redirect to frontend with tokens
      // In production, you'd use a more secure method (like setting httpOnly cookies)
      const frontendUrl = this.configService.app.url;
      const redirectUrl = new URL('/auth/oauth/callback', frontendUrl);

      redirectUrl.searchParams.set('accessToken', result.tokens.accessToken);
      redirectUrl.searchParams.set('refreshToken', result.tokens.refreshToken);
      redirectUrl.searchParams.set('expiresIn', result.tokens.expiresIn.toString());
      redirectUrl.searchParams.set('isNewUser', result.user.isNewUser.toString());

      return res.redirect(redirectUrl.toString());
    } catch (error) {
      // Redirect to frontend with error
      const frontendUrl = this.configService.app.url;
      const errorUrl = new URL('/auth/oauth/error', frontendUrl);
      errorUrl.searchParams.set('error', (error as Error).message);

      return res.redirect(errorUrl.toString());
    }
  }

  // ============================================================
  // ACCOUNT LINKING (Authenticated)
  // ============================================================

  /**
   * Get linked OAuth accounts
   */
  @Get('accounts')
  async getLinkedAccounts(@CurrentUser() user: AuthenticatedUser) {
    return this.oauthService.getLinkedAccounts(user);
  }

  /**
   * Link Google account to current user
   * Redirects to Google OAuth flow
   */
  @Get('google/link')
  @UseGuards(GoogleAuthGuard)
  async linkGoogle() {
    // Guard redirects to Google
    // After callback, we'll detect this is a linking flow
  }

  /**
   * Unlink Google account
   */
  @Delete('google')
  @HttpCode(HttpStatus.OK)
  async unlinkGoogle(
    @CurrentUser() user: AuthenticatedUser,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.oauthService.unlinkAccount(user, 'google', deviceInfo);
    return { message: 'Google account unlinked successfully' };
  }
}
