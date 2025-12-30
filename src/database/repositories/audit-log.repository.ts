import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BaseRepository } from './base.repository';
import {
  AuditLog,
  AuditLogDocument,
  AuditAction,
  RiskLevel,
  DeviceInfoSchema,
  getRiskLevel,
} from '../schemas';

/**
 * Audit Log Repository
 * 
 * Records all security-relevant events.
 * NEVER DELETE audit logs.
 */
@Injectable()
export class AuditLogRepository extends BaseRepository<AuditLogDocument> {
  constructor(
    @InjectModel(AuditLog.name)
    private readonly auditLogModel: Model<AuditLogDocument>
  ) {
    super(auditLogModel);
  }

  /**
   * Log a security event
   */
  async logEvent(data: {
    userId?: Types.ObjectId | string;
    actorId?: Types.ObjectId | string;
    action: AuditAction;
    targetUserId?: Types.ObjectId | string;
    targetResource?: string;
    deviceInfo?: DeviceInfoSchema;
    details?: Record<string, any>;
    riskScore?: number;
    riskFactors?: string[];
    success?: boolean;
    errorMessage?: string;
    requestId?: string;
    sessionId?: string;
  }): Promise<AuditLogDocument> {
    const riskScore = data.riskScore || 0;

    return this.create({
      ...data,
      userId: data.userId ? this.toObjectId(data.userId) : undefined,
      actorId: data.actorId ? this.toObjectId(data.actorId) : undefined,
      targetUserId: data.targetUserId ? this.toObjectId(data.targetUserId) : undefined,
      riskScore,
      riskLevel: getRiskLevel(riskScore),
      success: data.success ?? true,
    } as any);
  }

  // ============ QUERY METHODS ============

  /**
   * Get user's activity timeline
   */
  async getUserTimeline(
    userId: string | Types.ObjectId,
    options: { limit?: number; skip?: number; actions?: AuditAction[] } = {}
  ): Promise<AuditLogDocument[]> {
    const query: any = { userId: this.toObjectId(userId) };
    if (options.actions?.length) {
      query.action = { $in: options.actions };
    }

    return this.auditLogModel
      .find(query)
      .sort({ createdAt: -1 })
      .skip(options.skip || 0)
      .limit(options.limit || 50)
      .exec();
  }

  /**
   * Get high-risk events
   */
  async getHighRiskEvents(options: { hours?: number; limit?: number } = {}): Promise<AuditLogDocument[]> {
    const cutoff = new Date(Date.now() - (options.hours || 24) * 60 * 60 * 1000);
    return this.auditLogModel
      .find({
        riskLevel: { $in: ['high', 'critical'] },
        createdAt: { $gt: cutoff },
      })
      .sort({ createdAt: -1 })
      .limit(options.limit || 100)
      .exec();
  }

  /**
   * Get failed events for user
   */
  async getFailedEvents(
    userId: string | Types.ObjectId,
    hours: number = 24
  ): Promise<AuditLogDocument[]> {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
    return this.auditLogModel
      .find({
        userId: this.toObjectId(userId),
        success: false,
        createdAt: { $gt: cutoff },
      })
      .sort({ createdAt: -1 })
      .exec();
  }

  /**
   * Get events by request ID (correlation)
   */
  async getByRequestId(requestId: string): Promise<AuditLogDocument[]> {
    return this.auditLogModel.find({ requestId }).sort({ createdAt: 1 }).exec();
  }

  /**
   * Get events by action type
   */
  async getByAction(
    action: AuditAction,
    options: { hours?: number; limit?: number } = {}
  ): Promise<AuditLogDocument[]> {
    const cutoff = new Date(Date.now() - (options.hours || 24) * 60 * 60 * 1000);
    return this.auditLogModel
      .find({ action, createdAt: { $gt: cutoff } })
      .sort({ createdAt: -1 })
      .limit(options.limit || 100)
      .exec();
  }

  // ============ ANALYTICS ============

  /**
   * Get security statistics
   */
  async getSecurityStats(days: number = 7) {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    return this.auditLogModel
      .aggregate([
        { $match: { createdAt: { $gt: cutoff } } },
        {
          $group: {
            _id: { action: '$action', success: '$success' },
            count: { $sum: 1 },
            avgRiskScore: { $avg: '$riskScore' },
          },
        },
        {
          $group: {
            _id: '$_id.action',
            total: { $sum: '$count' },
            successCount: { $sum: { $cond: ['$_id.success', '$count', 0] } },
            failureCount: { $sum: { $cond: ['$_id.success', 0, '$count'] } },
            avgRiskScore: { $avg: '$avgRiskScore' },
          },
        },
        { $sort: { total: -1 } },
      ])
      .exec();
  }

  /**
   * Count events by action
   */
  async countByAction(action: AuditAction, hours: number = 24): Promise<number> {
    const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
    return this.auditLogModel.countDocuments({ action, createdAt: { $gt: cutoff } }).exec();
  }
}
