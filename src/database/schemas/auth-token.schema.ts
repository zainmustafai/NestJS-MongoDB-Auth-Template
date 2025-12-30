import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { DEFAULT_SCHEMA_OPTIONS, TOKEN_EXPIRY } from './schema.config';

// ============ TYPES ============
export type AuthTokenType = 'email_verification' | 'password_reset' | 'magic_link' | 'account_recovery' | 'email_change';
export type AuthTokenDocument = HydratedDocument<AuthToken>;

/**
 * Auth Token Schema
 * 
 * Generic tokens for various auth flows:
 * - Email verification
 * - Password reset
 * - Magic link login
 * - Email change confirmation
 */
@Schema({
  ...DEFAULT_SCHEMA_OPTIONS,
  collection: 'auth_tokens',
})
export class AuthToken {
  _id: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  userId: Types.ObjectId;

  @Prop({ required: true, index: true })
  token: string;

  @Prop({
    type: String,
    enum: ['email_verification', 'password_reset', 'magic_link', 'account_recovery', 'email_change'],
    required: true,
    index: true,
  })
  type: AuthTokenType;

  @Prop({ default: false })
  isUsed: boolean;

  @Prop()
  usedAt?: Date;

  @Prop({ type: Object })
  metadata?: {
    newEmail?: string;
    [key: string]: any;
  };

  @Prop({ required: true, index: true })
  expiresAt: Date;

  createdAt: Date;
  updatedAt: Date;
}

export const AuthTokenSchema = SchemaFactory.createForClass(AuthToken);

// ============ INDEXES ============
AuthTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'auth_token_ttl' });
AuthTokenSchema.index({ token: 1, type: 1, isUsed: 1 }, { name: 'token_type_lookup' });
AuthTokenSchema.index({ userId: 1, type: 1, isUsed: 1 }, { name: 'user_pending_tokens' });

// ============ INSTANCE METHODS ============
AuthTokenSchema.methods.isValid = function (this: AuthTokenDocument): boolean {
  if (this.isUsed) return false;
  if (this.expiresAt < new Date()) return false;
  return true;
};

AuthTokenSchema.methods.consume = function (this: AuthTokenDocument): void {
  this.isUsed = true;
  this.usedAt = new Date();
};

// ============ STATIC METHODS ============
AuthTokenSchema.statics.findValidToken = function (tokenHash: string, type: AuthTokenType) {
  return this.findOne({
    token: tokenHash,
    type,
    isUsed: false,
    expiresAt: { $gt: new Date() },
  });
};

AuthTokenSchema.statics.invalidateUserTokens = function (userId: Types.ObjectId, type: AuthTokenType) {
  return this.updateMany(
    { userId, type, isUsed: false },
    { $set: { isUsed: true, usedAt: new Date() } }
  );
};

AuthTokenSchema.statics.hasRecentToken = async function (
  userId: Types.ObjectId,
  type: AuthTokenType,
  withinMinutes: number = 5
): Promise<boolean> {
  const cutoff = new Date(Date.now() - withinMinutes * 60 * 1000);
  const count = await this.countDocuments({ userId, type, createdAt: { $gt: cutoff } });
  return count > 0;
};

// ============ HELPER FUNCTIONS ============
export function getTokenExpiry(type: AuthTokenType): Date {
  const expiryMap: Record<AuthTokenType, number> = {
    email_verification: TOKEN_EXPIRY.emailVerification,
    password_reset: TOKEN_EXPIRY.passwordReset,
    magic_link: TOKEN_EXPIRY.magicLink,
    account_recovery: TOKEN_EXPIRY.emailVerification,
    email_change: TOKEN_EXPIRY.emailVerification,
  };
  return new Date(Date.now() + (expiryMap[type] || TOKEN_EXPIRY.emailVerification) * 1000);
}
