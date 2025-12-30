import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { DEFAULT_SCHEMA_OPTIONS } from './schema.config';
import { DeviceInfoSchema, DeviceInfoSubSchema } from './session.schema';

// ============ TYPES ============
export type RefreshTokenRevokedReason = 'logout' | 'password_change' | 'reuse_detected' | 'admin_action' | ({} & string);
export type RefreshTokenDocument = HydratedDocument<RefreshToken>;

/**
 * Refresh Token Schema
 * 
 * Implements token rotation with reuse detection:
 * 1. Each refresh token belongs to a "family" (created at login)
 * 2. When used, token is marked "used" and new token is issued
 * 3. If a "used" token is presented again → ATTACK DETECTED
 * 4. Entire family is invalidated → user must re-login
 */
@Schema({
  ...DEFAULT_SCHEMA_OPTIONS,
  collection: 'refresh_tokens',
})
export class RefreshToken {
  _id: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  userId: Types.ObjectId;

  @Prop({ type: Types.ObjectId, ref: 'Session' })
  sessionId?: Types.ObjectId;

  @Prop({ required: true, index: true })
  token: string;

  @Prop({ required: true, index: true })
  family: string;

  // ============ ROTATION TRACKING ============
  @Prop({ default: false })
  isUsed: boolean;

  @Prop()
  usedAt?: Date;

  @Prop({ type: Types.ObjectId, ref: 'RefreshToken' })
  replacedBy?: Types.ObjectId;

  // ============ REVOCATION ============
  @Prop({ default: false, index: true })
  isRevoked: boolean;

  @Prop()
  revokedAt?: Date;

  @Prop({
    type: String,
    enum: ['logout', 'password_change', 'reuse_detected', 'admin_action'],
  })
  revokedReason?: RefreshTokenRevokedReason;

  // ============ DEVICE INFO ============
  @Prop({ type: DeviceInfoSubSchema, required: true })
  deviceInfo: DeviceInfoSchema;

  // ============ EXPIRY ============
  @Prop({ required: true, index: true })
  expiresAt: Date;

  createdAt: Date;
  updatedAt: Date;
}

export const RefreshTokenSchema = SchemaFactory.createForClass(RefreshToken);

// ============ INDEXES ============
RefreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'refresh_token_ttl' });
RefreshTokenSchema.index({ token: 1, isUsed: 1, isRevoked: 1 }, { name: 'token_lookup' });
RefreshTokenSchema.index({ family: 1, createdAt: -1 }, { name: 'token_family' });
RefreshTokenSchema.index({ userId: 1, isRevoked: 1, expiresAt: 1 }, { name: 'user_tokens' });

// ============ INSTANCE METHODS ============
RefreshTokenSchema.methods.isValid = function (this: RefreshTokenDocument): boolean {
  if (this.isUsed) return false;
  if (this.isRevoked) return false;
  if (this.expiresAt < new Date()) return false;
  return true;
};

RefreshTokenSchema.methods.isReuseAttempt = function (this: RefreshTokenDocument): boolean {
  return this.isUsed;
};

RefreshTokenSchema.methods.markUsed = function (this: RefreshTokenDocument, replacementId: Types.ObjectId): void {
  this.isUsed = true;
  this.usedAt = new Date();
  this.replacedBy = replacementId;
};

RefreshTokenSchema.methods.revoke = function (this: RefreshTokenDocument, reason: RefreshTokenRevokedReason): void {
  this.isRevoked = true;
  this.revokedAt = new Date();
  this.revokedReason = reason;
};

// ============ STATIC METHODS ============
RefreshTokenSchema.statics.findValidToken = function (tokenHash: string) {
  return this.findOne({
    token: tokenHash,
    isUsed: false,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  });
};

RefreshTokenSchema.statics.invalidateFamily = async function (family: string) {
  return this.updateMany(
    { family },
    { $set: { isRevoked: true, revokedAt: new Date(), revokedReason: 'reuse_detected' } }
  );
};

RefreshTokenSchema.statics.revokeAllForUser = function (
  userId: Types.ObjectId,
  reason: RefreshTokenRevokedReason = 'logout'
) {
  return this.updateMany(
    { userId, isRevoked: false },
    { $set: { isRevoked: true, revokedAt: new Date(), revokedReason: reason } }
  );
};

RefreshTokenSchema.statics.countActiveFamilies = async function (userId: Types.ObjectId) {
  const result = await this.aggregate([
    { $match: { userId, isRevoked: false, expiresAt: { $gt: new Date() } } },
    { $group: { _id: '$family' } },
    { $count: 'count' },
  ]);
  return result[0]?.count || 0;
};
