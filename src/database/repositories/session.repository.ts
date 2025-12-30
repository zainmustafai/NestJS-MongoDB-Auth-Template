import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BaseRepository } from './base.repository';
import { Session, SessionDocument, DeviceInfoSchema } from '../schemas';

/**
 * Session Repository
 * 
 * Handles session data operations for multi-device login support.
 */
@Injectable()
export class SessionRepository extends BaseRepository<SessionDocument> {
  constructor(
    @InjectModel(Session.name) private readonly sessionModel: Model<SessionDocument>
  ) {
    super(sessionModel);
  }

  // ============ CREATE ============

  /**
   * Create a new session
   */
  async createSession(data: {
    userId: Types.ObjectId | string;
    sessionId: string;
    deviceInfo: DeviceInfoSchema;
    expiresAt: Date;
  }): Promise<SessionDocument> {
    return this.create({
      userId: this.toObjectId(data.userId),
      sessionId: data.sessionId,
      deviceInfo: data.deviceInfo,
      status: 'active',
      lastActiveAt: new Date(),
      expiresAt: data.expiresAt,
    } as any);
  }

  // ============ FIND ============

  /**
   * Find session by session ID
   */
  async findBySessionId(sessionId: string): Promise<SessionDocument | null> {
    return this.sessionModel
      .findOne({ sessionId, status: 'active' })
      .exec();
  }

  /**
   * Find valid (active & not expired) session
   */
  async findValidSession(sessionId: string): Promise<SessionDocument | null> {
    return this.sessionModel
      .findOne({
        sessionId,
        status: 'active',
        expiresAt: { $gt: new Date() },
      })
      .exec();
  }

  /**
   * Find all active sessions for a user
   */
  async findUserActiveSessions(userId: string | Types.ObjectId): Promise<SessionDocument[]> {
    return this.sessionModel
      .find({
        userId: this.toObjectId(userId),
        status: 'active',
        expiresAt: { $gt: new Date() },
      })
      .sort({ lastActiveAt: -1 })
      .exec();
  }

  /**
   * Count active sessions for a user
   */
  async countUserActiveSessions(userId: string | Types.ObjectId): Promise<number> {
    return this.sessionModel
      .countDocuments({
        userId: this.toObjectId(userId),
        status: 'active',
        expiresAt: { $gt: new Date() },
      })
      .exec();
  }

  // ============ UPDATE ============

  /**
   * Update session's last active time (touch)
   */
  async touch(sessionId: string): Promise<void> {
    await this.sessionModel
      .updateOne(
        { sessionId },
        { $set: { lastActiveAt: new Date() } }
      )
      .exec();
  }

  /**
   * Extend session expiry
   */
  async extendSession(sessionId: string, newExpiresAt: Date): Promise<void> {
    await this.sessionModel
      .updateOne(
        { sessionId },
        { $set: { expiresAt: newExpiresAt, lastActiveAt: new Date() } }
      )
      .exec();
  }

  // ============ REVOKE ============

  /**
   * Revoke a specific session
   */
  async revokeSession(sessionId: string, reason: string = 'user_logout'): Promise<boolean> {
    const result = await this.sessionModel
      .updateOne(
        { sessionId, status: 'active' },
        {
          $set: {
            status: 'revoked',
            revokedAt: new Date(),
            revokedReason: reason,
          },
        }
      )
      .exec();
    return result.modifiedCount > 0;
  }

  /**
   * Revoke all sessions for a user
   */
  async revokeAllUserSessions(
    userId: string | Types.ObjectId,
    reason: string = 'logout_all'
  ): Promise<number> {
    const result = await this.sessionModel
      .updateMany(
        { userId: this.toObjectId(userId), status: 'active' },
        {
          $set: {
            status: 'revoked',
            revokedAt: new Date(),
            revokedReason: reason,
          },
        }
      )
      .exec();
    return result.modifiedCount;
  }

  /**
   * Revoke all sessions except the current one
   */
  async revokeOtherSessions(
    userId: string | Types.ObjectId,
    currentSessionId: string,
    reason: string = 'logout_others'
  ): Promise<number> {
    const result = await this.sessionModel
      .updateMany(
        {
          userId: this.toObjectId(userId),
          sessionId: { $ne: currentSessionId },
          status: 'active',
        },
        {
          $set: {
            status: 'revoked',
            revokedAt: new Date(),
            revokedReason: reason,
          },
        }
      )
      .exec();
    return result.modifiedCount;
  }

  // ============ CLEANUP ============

  /**
   * Delete expired sessions (if TTL index not working)
   */
  async deleteExpiredSessions(): Promise<number> {
    const result = await this.sessionModel
      .deleteMany({ expiresAt: { $lt: new Date() } })
      .exec();
    return result.deletedCount;
  }

  /**
   * Mark expired sessions as expired (alternative to delete)
   */
  async markExpiredSessions(): Promise<number> {
    const result = await this.sessionModel
      .updateMany(
        { status: 'active', expiresAt: { $lt: new Date() } },
        { $set: { status: 'expired' } }
      )
      .exec();
    return result.modifiedCount;
  }
}
