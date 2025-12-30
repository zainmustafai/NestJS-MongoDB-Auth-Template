import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  SessionRepository,
  LoginAttemptRepository,
  UserRepository,
  UserDeviceRepository,
  AuditLogRepository,
} from "../../../database";
import type { AuthenticatedUser, RequestDeviceInfo } from '../../../common';
import {
  SessionResponse,
  SessionsListResponse,
  LoginHistoryEntry,
  LoginHistoryResponse,
  SecurityOverviewResponse,
} from '../dto';

/**
 * Sessions Service
 * 
 * Manages user sessions:
 * - List active sessions
 * - Revoke sessions (logout from device)
 * - View login history
 * - Security overview
 */
@Injectable()
export class SessionsService {
  constructor(
    private readonly sessionRepository: SessionRepository,
    private readonly loginAttemptRepository: LoginAttemptRepository,
    private readonly userRepository: UserRepository,
    private readonly userDeviceRepository: UserDeviceRepository,
    private readonly auditLogRepository: AuditLogRepository,
  ) { }

  // ============================================================
  // SESSION MANAGEMENT
  // ============================================================

  /**
   * Get all sessions for the current user
   */
  async getSessions(
    user: AuthenticatedUser,
    options: { status?: string; page?: number; limit?: number } = {},
  ): Promise<SessionsListResponse> {
    const { status = 'active', page = 1, limit = 10 } = options;

    // Get user's sessions
    const sessions = await this.sessionRepository.findUserActiveSessions(user.userId);

    // Filter by status if needed
    let filteredSessions = sessions;
    if (status !== 'all') {
      filteredSessions = sessions.filter((s) => s.status === status);
    }

    // Map to response format
    const sessionResponses: SessionResponse[] = filteredSessions.map((session) =>
      this.toSessionResponse(session, user.sessionId),
    );

    // Sort by last active (most recent first)
    sessionResponses.sort(
      (a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime(),
    );

    // Paginate
    const start = (page - 1) * limit;
    const paginatedSessions = sessionResponses.slice(start, start + limit);

    return {
      sessions: paginatedSessions,
      total: filteredSessions.length,
      currentSessionId: user.sessionId,
    };
  }

  /**
   * Get a specific session
   */
  async getSession(
    user: AuthenticatedUser,
    sessionId: string,
  ): Promise<SessionResponse> {
    const session = await this.sessionRepository.findBySessionId(sessionId);

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    // Verify ownership
    if (session.userId.toString() !== user.userId) {
      throw new ForbiddenException('You can only view your own sessions');
    }

    return this.toSessionResponse(session, user.sessionId);
  }

  /**
   * Revoke a specific session
   */
  async revokeSession(
    user: AuthenticatedUser,
    sessionId: string,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    const session = await this.sessionRepository.findBySessionId(sessionId);

    if (!session) {
      throw new NotFoundException('Session not found');
    }

    // Verify ownership
    if (session.userId.toString() !== user.userId) {
      throw new ForbiddenException('You can only revoke your own sessions');
    }

    // Don't allow revoking current session through this endpoint
    if (sessionId === user.sessionId) {
      throw new ForbiddenException(
        'Cannot revoke current session. Use logout instead.',
      );
    }

    // Revoke the session
    await this.sessionRepository.revokeSession(sessionId, 'user_revoked');

    // Log audit event
    await this.auditLogRepository.logEvent({
      userId: new Types.ObjectId(user.userId),
      action: 'session_revoked',
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
      },
      details: {
        revokedSessionId: sessionId,
        revokedDevice: session.deviceInfo?.device,
      },
      riskScore: 10,
    });
  }

  /**
   * Revoke multiple sessions
   */
  async revokeSessions(
    user: AuthenticatedUser,
    sessionIds: string[],
    deviceInfo: RequestDeviceInfo,
  ): Promise<{ revoked: number; skipped: number }> {
    let revoked = 0;
    let skipped = 0;

    for (const sessionId of sessionIds) {
      // Skip current session
      if (sessionId === user.sessionId) {
        skipped++;
        continue;
      }

      try {
        const session = await this.sessionRepository.findBySessionId(sessionId);

        if (session && session.userId.toString() === user.userId) {
          await this.sessionRepository.revokeSession(sessionId, 'user_revoked');
          revoked++;
        } else {
          skipped++;
        }
      } catch {
        skipped++;
      }
    }

    // Log audit event
    if (revoked > 0) {
      await this.auditLogRepository.logEvent({
        userId: new Types.ObjectId(user.userId),
        action: 'sessions_revoked_bulk',
        deviceInfo: {
          userAgent: deviceInfo.userAgent,
          ip: deviceInfo.ip,
        },
        details: { revokedCount: revoked, skippedCount: skipped },
        riskScore: 15,
      });
    }

    return { revoked, skipped };
  }

  /**
   * Revoke all other sessions (keep current)
   */
  async revokeOtherSessions(
    user: AuthenticatedUser,
    deviceInfo: RequestDeviceInfo,
  ): Promise<number> {
    if (!user.sessionId) {
      throw new ForbiddenException('No current session found');
    }

    const count = await this.sessionRepository.revokeOtherSessions(
      user.userId,
      user.sessionId,
      'user_revoked_others',
    );

    // Log audit event
    await this.auditLogRepository.logEvent({
      userId: new Types.ObjectId(user.userId),
      action: 'logout_other_devices',
      deviceInfo: {
        userAgent: deviceInfo.userAgent,
        ip: deviceInfo.ip,
      },
      details: { revokedCount: count },
      riskScore: 20,
    });

    return count;
  }

  // ============================================================
  // LOGIN HISTORY
  // ============================================================

  /**
   * Get login history for the current user
   */
  async getLoginHistory(
    user: AuthenticatedUser,
    options: { page?: number; limit?: number } = {},
  ): Promise<LoginHistoryResponse> {
    const { page = 1, limit = 20 } = options;

    const attempts = await this.loginAttemptRepository.getRecentAttempts(
      user.userId,
      limit * page, // Get enough to paginate
    );

    // Map to response format
    const entries: LoginHistoryEntry[] = attempts.map((attempt) => ({
      id: attempt._id.toString(),
      status: attempt.status,
      device: {
        type: attempt.deviceInfo?.device,
        browser: attempt.deviceInfo?.browser,
        os: attempt.deviceInfo?.os,
        ip: attempt.deviceInfo?.ip || 'unknown',
      },
      timestamp: attempt.createdAt,
      failureReason: attempt.failureReason,
    }));

    // Paginate
    const start = (page - 1) * limit;
    const paginatedEntries = entries.slice(start, start + limit);

    return {
      entries: paginatedEntries,
      total: attempts.length,
      page,
      limit,
    };
  }

  // ============================================================
  // SECURITY OVERVIEW
  // ============================================================

  /**
   * Get security overview for the current user
   */
  async getSecurityOverview(
    user: AuthenticatedUser,
  ): Promise<SecurityOverviewResponse> {
    const userId = new Types.ObjectId(user.userId);

    // Get user details
    const userDoc = await this.userRepository.findActiveById(userId);
    if (!userDoc) {
      throw new NotFoundException('User not found');
    }

    // Get active sessions count
    const activeSessions = await this.sessionRepository.countUserActiveSessions(userId);

    // Get login stats
    const securityReport = await this.loginAttemptRepository.getSecurityReport(
      userId,
      30, // Last 30 days
    );

    let totalLoginAttempts = 0;
    let failedLoginAttempts = 0;

    for (const stat of securityReport) {
      totalLoginAttempts += stat.count;
      if (stat._id !== 'success') {
        failedLoginAttempts += stat.count;
      }
    }

    // Get last successful login
    const lastSuccessful = await this.loginAttemptRepository.getLastSuccessful(userId);

    // Get trusted devices count
    const trustedDevices = await this.userDeviceRepository.countTrustedDevices(userId);

    return {
      activeSessions,
      totalLoginAttempts,
      failedLoginAttempts,
      lastSuccessfulLogin: lastSuccessful?.createdAt,
      lastFailedLogin: undefined, // Could add this to login attempt repo
      accountCreated: userDoc.createdAt,
      passwordLastChanged: userDoc.passwordChangedAt,
      twoFactorEnabled: userDoc.twoFactorAuth?.enabled || false,
      trustedDevices,
    };
  }

  // ============================================================
  // HELPER METHODS
  // ============================================================

  /**
   * Convert session document to response format
   */
  private toSessionResponse(session: any, currentSessionId?: string): SessionResponse {
    return {
      id: session._id.toString(),
      sessionId: session.sessionId,
      device: {
        type: session.deviceInfo?.device,
        browser: session.deviceInfo?.browser,
        os: session.deviceInfo?.os,
        userAgent: session.deviceInfo?.userAgent || 'unknown',
      },
      location: {
        ip: session.deviceInfo?.ip || 'unknown',
        city: session.deviceInfo?.location?.city,
        country: session.deviceInfo?.location?.country,
      },
      lastActiveAt: session.lastActiveAt,
      createdAt: session.createdAt,
      expiresAt: session.expiresAt,
      isCurrent: session.sessionId === currentSessionId,
      status: session.status,
    };
  }
}
