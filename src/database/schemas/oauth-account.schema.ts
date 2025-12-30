import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { DEFAULT_SCHEMA_OPTIONS } from './schema.config';

// ============ TYPES ============
export type OAuthProvider = 'google' | 'apple' | 'github' | 'microsoft';
export type OAuthAccountDocument = HydratedDocument<OAuthAccount>;

/**
 * OAuth Account Schema
 * 
 * Links external identity providers to user accounts.
 * Supports multiple providers per user.
 */
@Schema({
  ...DEFAULT_SCHEMA_OPTIONS,
  collection: 'oauth_accounts',
})
export class OAuthAccount {
  _id: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  userId: Types.ObjectId;

  @Prop({
    type: String,
    enum: ['google', 'apple', 'github', 'microsoft'],
    required: true,
  })
  provider: OAuthProvider;

  @Prop({ required: true })
  providerId: string;

  // ============ PROFILE FROM PROVIDER ============
  @Prop()
  email?: string;

  @Prop()
  name?: string;

  @Prop()
  avatar?: string;

  // ============ TOKENS (Sensitive!) ============
  @Prop({ select: false })
  accessToken?: string;

  @Prop({ select: false })
  refreshToken?: string;

  @Prop()
  tokenExpiresAt?: Date;

  @Prop({ type: [String], default: [] })
  scopes: string[];

  // ============ METADATA ============
  @Prop({ type: Object })
  raw?: Record<string, any>;

  @Prop()
  lastUsedAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

export const OAuthAccountSchema = SchemaFactory.createForClass(OAuthAccount);

// ============ INDEXES ============
OAuthAccountSchema.index({ userId: 1, provider: 1 }, { unique: true, name: 'user_provider_unique' });
OAuthAccountSchema.index({ provider: 1, providerId: 1 }, { unique: true, name: 'provider_lookup' });

// ============ INSTANCE METHODS ============
OAuthAccountSchema.methods.areTokensExpired = function (this: OAuthAccountDocument): boolean {
  if (!this.tokenExpiresAt) return true;
  return this.tokenExpiresAt < new Date();
};

OAuthAccountSchema.methods.updateTokens = function (
  this: OAuthAccountDocument,
  accessToken: string,
  refreshToken?: string,
  expiresAt?: Date
): void {
  this.accessToken = accessToken;
  if (refreshToken) this.refreshToken = refreshToken;
  if (expiresAt) this.tokenExpiresAt = expiresAt;
};

OAuthAccountSchema.methods.recordUsage = function (this: OAuthAccountDocument): void {
  this.lastUsedAt = new Date();
};

// ============ STATIC METHODS ============
OAuthAccountSchema.statics.findByProvider = function (provider: OAuthProvider, providerId: string) {
  return this.findOne({ provider, providerId });
};

OAuthAccountSchema.statics.findUserAccounts = function (userId: Types.ObjectId) {
  return this.find({ userId });
};

OAuthAccountSchema.statics.isProviderLinked = async function (
  userId: Types.ObjectId,
  provider: OAuthProvider
): Promise<boolean> {
  const count = await this.countDocuments({ userId, provider });
  return count > 0;
};

OAuthAccountSchema.statics.unlinkProvider = function (userId: Types.ObjectId, provider: OAuthProvider) {
  return this.deleteOne({ userId, provider });
};
