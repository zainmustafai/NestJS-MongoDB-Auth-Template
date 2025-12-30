import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { DEFAULT_SCHEMA_OPTIONS } from './schema.config';
import { DeviceInfoSchema, DeviceInfoSubSchema } from './session.schema';

// ============ TYPES ============
export type LoginAttemptStatus = 'success' | 'failed_password' | 'failed_2fa' | 'account_locked' | 'account_not_found' | 'rate_limited';
export type AuthMethod = 'password' | 'oauth' | 'magic_link' | '2fa';
export type LoginAttemptDocument = HydratedDocument<LoginAttempt>;

/**
 * Login Attempt Schema
 * 
 * Records every authentication attempt for:
 * - Rate limiting (per IP, per email, per user)
 * - Security analytics and anomaly detection
 * - Compliance and audit trails
 */
@Schema({
  ...DEFAULT_SCHEMA_OPTIONS,
  collection: 'login_attempts',
})
export class LoginAttempt {
  _id: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    index: true,
  })
  userId?: Types.ObjectId;

  @Prop({
    required: true,
    lowercase: true,
    index: true,
  })
  email: string;

  @Prop({
    type: String,
    enum: ['success', 'failed_password', 'failed_2fa', 'account_locked', 'account_not_found', 'rate_limited'],
    required: true,
    index: true,
  })
  status: LoginAttemptStatus;

  @Prop({
    type: String,
    enum: ['password', 'oauth', 'magic_link', '2fa'],
    required: true,
  })
  authMethod: AuthMethod;

  @Prop({ type: DeviceInfoSubSchema, required: true })
  deviceInfo: DeviceInfoSchema;

  @Prop()
  failureReason?: string;

  // ============ RISK ASSESSMENT ============
  @Prop({ min: 0, max: 100 })
  riskScore?: number;

  @Prop({ type: [String], default: [] })
  riskFactors: string[];

  // ============ EXPIRY ============
  @Prop({ required: true, index: true })
  expiresAt: Date;

  createdAt: Date;
  updatedAt: Date;
}

export const LoginAttemptSchema = SchemaFactory.createForClass(LoginAttempt);

// ============ INDEXES ============
LoginAttemptSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'login_attempt_ttl' });
LoginAttemptSchema.index({ 'deviceInfo.ip': 1, createdAt: -1 }, { name: 'ip_rate_limit' });
LoginAttemptSchema.index({ email: 1, createdAt: -1 }, { name: 'email_rate_limit' });
LoginAttemptSchema.index({ status: 1, createdAt: -1 }, { name: 'status_analytics' });

// ============ STATIC METHODS ============
LoginAttemptSchema.statics.countRecentByIp = async function (ip: string, windowMinutes: number = 15): Promise<number> {
  const cutoff = new Date(Date.now() - windowMinutes * 60 * 1000);
  return this.countDocuments({ 'deviceInfo.ip': ip, createdAt: { $gt: cutoff } });
};

LoginAttemptSchema.statics.countRecentFailedByIp = async function (ip: string, windowMinutes: number = 15): Promise<number> {
  const cutoff = new Date(Date.now() - windowMinutes * 60 * 1000);
  return this.countDocuments({
    'deviceInfo.ip': ip,
    status: { $in: ['failed_password', 'failed_2fa', 'account_not_found'] },
    createdAt: { $gt: cutoff },
  });
};

LoginAttemptSchema.statics.countRecentByEmail = async function (email: string, windowMinutes: number = 15): Promise<number> {
  const cutoff = new Date(Date.now() - windowMinutes * 60 * 1000);
  return this.countDocuments({ email: email.toLowerCase(), createdAt: { $gt: cutoff } });
};

LoginAttemptSchema.statics.countRecentFailedByEmail = async function (email: string, windowMinutes: number = 15): Promise<number> {
  const cutoff = new Date(Date.now() - windowMinutes * 60 * 1000);
  return this.countDocuments({
    email: email.toLowerCase(),
    status: { $in: ['failed_password', 'failed_2fa'] },
    createdAt: { $gt: cutoff },
  });
};

LoginAttemptSchema.statics.getLastSuccessful = function (userId: Types.ObjectId) {
  return this.findOne({ userId, status: 'success' }).sort({ createdAt: -1 });
};

LoginAttemptSchema.statics.isIpRateLimited = async function (
  ip: string,
  maxAttempts: number = 20,
  windowMinutes: number = 15
): Promise<boolean> {
  const count = await (this as any).countRecentByIp(ip, windowMinutes);
  return count >= maxAttempts;
};

LoginAttemptSchema.statics.isEmailRateLimited = async function (
  email: string,
  maxAttempts: number = 5,
  windowMinutes: number = 15
): Promise<boolean> {
  const count = await (this as any).countRecentFailedByEmail(email, windowMinutes);
  return count >= maxAttempts;
};

LoginAttemptSchema.statics.getSecurityReport = async function (userId: Types.ObjectId, days: number = 30) {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return this.aggregate([
    { $match: { userId, createdAt: { $gt: cutoff } } },
    { $group: { _id: '$status', count: { $sum: 1 }, lastAttempt: { $max: '$createdAt' } } },
  ]);
};
