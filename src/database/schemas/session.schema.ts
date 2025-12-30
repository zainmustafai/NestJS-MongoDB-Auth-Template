import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { DEFAULT_SCHEMA_OPTIONS } from './schema.config';

// ============ TYPES ============
export type SessionStatus = 'active' | 'expired' | 'revoked';
export type SessionDocument = HydratedDocument<Session>;

/**
 * Device Info Sub-Schema (reused across multiple schemas)
 */
@Schema({ _id: false })
export class DeviceInfoSchema {
  @Prop({ required: true })
  userAgent: string;

  @Prop({ required: true })
  ip: string;

  @Prop()
  device?: string;

  @Prop()
  browser?: string;

  @Prop()
  os?: string;

  @Prop({ type: Object })
  location?: {
    country?: string;
    city?: string;
    timezone?: string;
  };
}

export const DeviceInfoSubSchema = SchemaFactory.createForClass(DeviceInfoSchema);

/**
 * Session Schema
 */
@Schema({
  ...DEFAULT_SCHEMA_OPTIONS,
  collection: 'sessions',
})
export class Session {
  _id: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  userId: Types.ObjectId;

  @Prop({
    required: true,
    unique: true,
    index: true,
  })
  sessionId: string;

  @Prop({ type: DeviceInfoSubSchema, required: true })
  deviceInfo: DeviceInfoSchema;

  @Prop({
    type: String,
    enum: ['active', 'expired', 'revoked'],
    default: 'active',
    index: true,
  })
  status: SessionStatus;

  @Prop()
  revokedAt?: Date;

  @Prop()
  revokedReason?: string;

  @Prop({ required: true, default: Date.now })
  lastActiveAt: Date;

  @Prop({ required: true, index: true })
  expiresAt: Date;

  createdAt: Date;
  updatedAt: Date;
}

export const SessionSchema = SchemaFactory.createForClass(Session);

// ============ INDEXES ============
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'session_ttl' });
SessionSchema.index({ userId: 1, status: 1 }, { name: 'user_active_sessions' });

// ============ INSTANCE METHODS ============
SessionSchema.methods.isValid = function (this: SessionDocument): boolean {
  if (this.status !== 'active') return false;
  if (this.expiresAt < new Date()) return false;
  return true;
};

SessionSchema.methods.revoke = function (this: SessionDocument, reason: string = 'user_logout'): void {
  this.status = 'revoked';
  this.revokedAt = new Date();
  this.revokedReason = reason;
};

SessionSchema.methods.touch = function (this: SessionDocument): void {
  this.lastActiveAt = new Date();
};

// ============ STATIC METHODS ============
SessionSchema.statics.findActiveSessions = function (userId: Types.ObjectId) {
  return this.find({
    userId,
    status: 'active',
    expiresAt: { $gt: new Date() },
  }).sort({ lastActiveAt: -1 });
};

SessionSchema.statics.revokeAllForUser = function (userId: Types.ObjectId, reason: string = 'logout_all') {
  return this.updateMany(
    { userId, status: 'active' },
    { $set: { status: 'revoked', revokedAt: new Date(), revokedReason: reason } }
  );
};
