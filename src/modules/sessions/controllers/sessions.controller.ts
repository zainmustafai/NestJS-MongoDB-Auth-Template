import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Query,
  Body,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { SessionsService } from '../services/sessions.service';
import {
  CurrentUser,
  DeviceInfo,
  type AuthenticatedUser,
  type RequestDeviceInfo,
} from '../../../common';
import {
  SessionsQueryDto,
  RevokeSessionDto,
  RevokeSessionsDto,
} from '../dto';

/**
 * Sessions Controller
 * 
 * Endpoints for session management:
 * 
 * GET    /sessions              - List all sessions
 * GET    /sessions/current      - Get current session
 * GET    /sessions/history      - Get login history
 * GET    /sessions/security     - Get security overview
 * GET    /sessions/:sessionId   - Get specific session
 * DELETE /sessions/:sessionId   - Revoke specific session
 * POST   /sessions/revoke-bulk  - Revoke multiple sessions
 * POST   /sessions/revoke-others - Revoke all other sessions
 */
@Controller('sessions')
export class SessionsController {
  constructor(private readonly sessionsService: SessionsService) { }

  // ============================================================
  // SESSION LISTING
  // ============================================================

  /**
   * Get all sessions for current user
   */
  @Get()
  async getSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SessionsQueryDto,
  ) {
    return this.sessionsService.getSessions(user, {
      status: query.status,
      page: query.page,
      limit: query.limit,
    });
  }

  /**
   * Get current session details
   */
  @Get('current')
  async getCurrentSession(@CurrentUser() user: AuthenticatedUser) {
    if (!user.sessionId) {
      return { session: null, message: 'No active session' };
    }
    const session = await this.sessionsService.getSession(user, user.sessionId);
    return { session };
  }

  /**
   * Get login history
   */
  @Get('history')
  async getLoginHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: SessionsQueryDto,
  ) {
    return this.sessionsService.getLoginHistory(user, {
      page: query.page,
      limit: query.limit,
    });
  }

  /**
   * Get security overview
   */
  @Get('security')
  async getSecurityOverview(@CurrentUser() user: AuthenticatedUser) {
    return this.sessionsService.getSecurityOverview(user);
  }

  /**
   * Get specific session
   */
  @Get(':sessionId')
  async getSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') sessionId: string,
  ) {
    const session = await this.sessionsService.getSession(user, sessionId);
    return { session };
  }

  // ============================================================
  // SESSION REVOCATION
  // ============================================================

  /**
   * Revoke a specific session
   */
  @Delete(':sessionId')
  @HttpCode(HttpStatus.OK)
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId') sessionId: string,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.sessionsService.revokeSession(user, sessionId, deviceInfo);
    return { message: 'Session revoked successfully' };
  }

  /**
   * Revoke multiple sessions
   */
  @Post('revoke-bulk')
  @HttpCode(HttpStatus.OK)
  async revokeSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RevokeSessionsDto,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    const result = await this.sessionsService.revokeSessions(
      user,
      dto.sessionIds,
      deviceInfo,
    );
    return {
      message: `Revoked ${result.revoked} session(s)`,
      ...result,
    };
  }

  /**
   * Revoke all other sessions (keep current)
   */
  @Post('revoke-others')
  @HttpCode(HttpStatus.OK)
  async revokeOtherSessions(
    @CurrentUser() user: AuthenticatedUser,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    const count = await this.sessionsService.revokeOtherSessions(user, deviceInfo);
    return {
      message: `Logged out from ${count} other device(s)`,
      revokedCount: count,
    };
  }
}
