import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { DEFAULT_SCHEMA_OPTIONS } from './schema.config';
import { DeviceInfoSchema, DeviceInfoSubSchema } from './session.schema';

// ============ TYPES ============
export type AuditAction =
  // Authentication
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'logout_all_devices'
  | 'logout_other_devices'
  | 'register'
  // Email
  | 'email_verified'
  | 'email_change_requested'
  | 'email_changed'
  // Password
  | 'password_changed'
  | 'password_reset_requested'
  | 'password_reset_completed'
  // Two-Factor
  | '2fa_setup_initiated'
  | '2fa_enabled'
  | '2fa_disabled'
  | '2fa_backup_codes_generated'
  | '2fa_backup_codes_regenerated'
  | '2fa_backup_code_used'
  // Sessions
  | 'session_revoked'
  | 'sessions_revoked_bulk'
  | 'all_sessions_revoked'
  // OAuth
  | 'oauth_linked'
  | 'oauth_unlinked'
  // Account
  | 'account_locked'
  | 'account_unlocked'
  | 'account_deleted'
  | 'account_recovered'
  // Profile
  | 'profile_updated'
  // Devices
  | 'device_trusted'
  | 'device_trust_revoked'
  | 'device_blocked'
  | 'device_removed'
  // Admin actions
  | 'admin_user_created'
  | 'admin_user_updated'
  | 'admin_user_deleted'
  | 'admin_user_unlocked'
  | 'admin_user_suspended'
  | 'admin_user_activated'
  | 'admin_forced_logout'
  | 'admin_password_reset';

export type RiskLevel = 'low' | 'medium' | 'high' | 'critical';
export type AuditLogDocument = HydratedDocument<AuditLog>;

/**
 * Audit Log Schema
 * 
 * IMMUTABLE record of all security-relevant events.
 * NEVER delete audit logs (legal/compliance requirements).
 */
@Schema({
  ...DEFAULT_SCHEMA_OPTIONS,
  collection: 'audit_logs',
})
export class AuditLog {
  _id: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    index: true,
  })
  userId?: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'User' })
  actorId?: Types.ObjectId;

  @Prop({
    type: String,
    required: true,
    index: true,
  })
  action: AuditAction;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    index: true,
  })
  targetUserId?: Types.ObjectId;

  @Prop()
  targetResource?: string;

  @Prop({ type: DeviceInfoSubSchema })
  deviceInfo: DeviceInfoSchema;

  @Prop({ type: Object })
  details?: Record<string, any>;

  @Prop({
    type: String,
    enum: ['low', 'medium', 'high', 'critical'],
    default: 'low',
    index: true,
  })
  riskLevel: RiskLevel;

  @Prop({ min: 0, max: 100, default: 0 })
  riskScore: number;

  @Prop({ type: [String], default: [] })
  riskFactors: string[];

  @Prop({ required: true, default: true })
  success: boolean;

  @Prop()
  errorMessage?: string;

  @Prop({ index: true })
  requestId?: string;

  @Prop({ index: true })
  sessionId?: string;

  createdAt: Date;
  updatedAt: Date;
}

export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);

// ============ INDEXES ============
AuditLogSchema.index({ createdAt: -1 }, { name: 'created_desc' });
AuditLogSchema.index({ userId: 1, createdAt: -1 }, { name: 'user_timeline' });
AuditLogSchema.index({ action: 1, riskLevel: 1, createdAt: -1 }, { name: 'security_investigation' });
AuditLogSchema.index(
  { riskLevel: 1, createdAt: -1 },
  { name: 'high_risk_events', partialFilterExpression: { riskLevel: { $in: ['high', 'critical'] } } }
);
AuditLogSchema.index({ requestId: 1 }, { name: 'request_correlation', sparse: true });

// ============ STATIC METHODS ============
AuditLogSchema.statics.logEvent = async function (data: Partial<AuditLog>) {
  return this.create(data);
};

AuditLogSchema.statics.getUserTimeline = function (
  userId: Types.ObjectId,
  options: { limit?: number; skip?: number; actions?: AuditAction[] } = {}
) {
  const query: any = { userId };
  if (options.actions?.length) query.action = { $in: options.actions };
  return this.find(query).sort({ createdAt: -1 }).skip(options.skip || 0).limit(options.limit || 50);
};

AuditLogSchema.statics.getHighRiskEvents = function (options: { hours?: number; limit?: number } = {}) {
  const cutoff = new Date(Date.now() - (options.hours || 24) * 60 * 60 * 1000);
  return this.find({
    riskLevel: { $in: ['high', 'critical'] },
    createdAt: { $gt: cutoff },
  }).sort({ createdAt: -1 }).limit(options.limit || 100);
};

AuditLogSchema.statics.getFailedEvents = function (userId: Types.ObjectId, hours: number = 24) {
  const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
  return this.find({ userId, success: false, createdAt: { $gt: cutoff } }).sort({ createdAt: -1 });
};

AuditLogSchema.statics.getByRequestId = function (requestId: string) {
  return this.find({ requestId }).sort({ createdAt: 1 });
};

AuditLogSchema.statics.getSecurityStats = async function (days: number = 7) {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return this.aggregate([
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
  ]);
};

AuditLogSchema.statics.countByAction = async function (action: AuditAction, hours: number = 24): Promise<number> {
  const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000);
  return this.countDocuments({ action, createdAt: { $gt: cutoff } });
};

// ============ HELPER FUNCTIONS ============
export function getRiskLevel(score: number): RiskLevel {
  if (score >= 80) return 'critical';
  if (score >= 60) return 'high';
  if (score >= 40) return 'medium';
  return 'low';
}

export const RISK_FACTORS = {
  new_device: 15,
  new_location: 20,
  unusual_time: 10,
  multiple_failed_attempts: 25,
  password_changed: 10,
  '2fa_disabled': 30,
  unusual_ip_pattern: 20,
  tor_exit_node: 40,
  known_vpn: 10,
} as const;