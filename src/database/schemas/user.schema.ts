import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { DEFAULT_SCHEMA_OPTIONS, PASSWORD_CONFIG, LOCKOUT_CONFIG } from './schema.config';

// ============ TYPES ============
export type UserRole = 'user' | 'admin' | 'super_admin';
export type AccountStatus = 'pending' | 'active' | 'suspended' | 'deactivated';
export type UserDocument = HydratedDocument<User>;

/**
 * Password History Sub-Schema
 */
@Schema({ _id: false })
export class PasswordHistory {
  @Prop({ required: true })
  hash: string;

  @Prop({ required: true, default: Date.now })
  changedAt: Date;
}

const PasswordHistorySchema = SchemaFactory.createForClass(PasswordHistory);

/**
 * Two-Factor Auth Sub-Schema
 */
@Schema({ _id: false })
export class TwoFactorAuthSettings {
  @Prop({ default: false })
  enabled: boolean;

  @Prop({ select: false })
  secret?: string;

  @Prop({ type: [String], select: false })
  backupCodes?: string[];

  @Prop()
  verifiedAt?: Date;
}

const TwoFactorAuthSchema = SchemaFactory.createForClass(TwoFactorAuthSettings);

/**
 * Account Lockout Sub-Schema
 */
@Schema({ _id: false })
export class AccountLockoutSettings {
  @Prop({ default: false })
  isLocked: boolean;

  @Prop()
  lockUntil?: Date;

  @Prop()
  lockReason?: string;

  @Prop({ default: 0 })
  failedAttempts: number;

  @Prop()
  lastFailedAt?: Date;
}

const AccountLockoutSchema = SchemaFactory.createForClass(AccountLockoutSettings);

/**
 * Main User Schema
 */
@Schema({
  ...DEFAULT_SCHEMA_OPTIONS,
  collection: 'users',
})
export class User {
  _id: Types.ObjectId;

  // ============ IDENTITY ============
  @Prop({
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
    index: true,
  })
  email: string;

  @Prop({ default: false })
  emailVerified: boolean;

  @Prop()
  emailVerifiedAt?: Date;

  // ============ AUTHENTICATION ============
  @Prop({
    required: true,
    select: false,
  })
  password: string;

  @Prop()
  passwordChangedAt?: Date;

  @Prop({
    type: [PasswordHistorySchema],
    select: false,
    default: [],
  })
  passwordHistory: PasswordHistory[];

  // ============ PROFILE ============
  @Prop({ trim: true })
  firstName?: string;

  @Prop({ trim: true })
  lastName?: string;

  @Prop()
  avatar?: string;

  // ============ AUTHORIZATION ============
  @Prop({
    type: String,
    enum: ['user', 'admin', 'super_admin'],
    default: 'user',
    index: true,
  })
  role: UserRole;

  @Prop({ type: [String], default: [] })
  permissions: string[];

  // ============ ACCOUNT STATUS ============
  @Prop({
    type: String,
    enum: ['pending', 'active', 'suspended', 'deactivated'],
    default: 'pending',
    index: true,
  })
  status: AccountStatus;

  // ============ SECURITY ============
  @Prop({
    type: TwoFactorAuthSchema,
    default: () => ({ enabled: false, backupCodes: [] }),
  })
  twoFactorAuth: TwoFactorAuthSettings;

  @Prop({
    type: AccountLockoutSchema,
    default: () => ({ isLocked: false, failedAttempts: 0 }),
  })
  lockout: AccountLockoutSettings;

  // ============ ACTIVITY ============
  @Prop()
  lastLoginAt?: Date;

  @Prop()
  lastActiveAt?: Date;

  // ============ SOFT DELETE ============
  @Prop({ default: false, index: true })
  isDeleted: boolean;

  @Prop()
  deletedAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

export const UserSchema = SchemaFactory.createForClass(User);

// ============ INDEXES ============
UserSchema.index({ email: 1, isDeleted: 1 }, { name: 'email_active' });
UserSchema.index(
  { 'lockout.isLocked': 1, 'lockout.lockUntil': 1 },
  { name: 'lockout_expiry', partialFilterExpression: { 'lockout.isLocked': true } }
);
UserSchema.index({ role: 1, status: 1, createdAt: -1 }, { name: 'admin_user_list' });

// ============ VIRTUALS ============
UserSchema.virtual('fullName').get(function (this: UserDocument) {
  if (this.firstName && this.lastName) return `${this.firstName} ${this.lastName}`;
  return this.firstName || this.lastName || undefined;
});

UserSchema.virtual('isCurrentlyLocked').get(function (this: UserDocument) {
  if (!this.lockout.isLocked) return false;
  if (!this.lockout.lockUntil) return true;
  return this.lockout.lockUntil > new Date();
});

// ============ INSTANCE METHODS ============
UserSchema.methods.passwordChangedAfter = function (this: UserDocument, timestamp: number): boolean {
  if (this.passwordChangedAt) {
    const changedTimestamp = Math.floor(this.passwordChangedAt.getTime() / 1000);
    return timestamp < changedTimestamp;
  }
  return false;
};

UserSchema.methods.recordFailedAttempt = function (this: UserDocument): void {
  this.lockout.failedAttempts += 1;
  this.lockout.lastFailedAt = new Date();

  if (this.lockout.failedAttempts >= LOCKOUT_CONFIG.maxAttempts) {
    this.lockout.isLocked = true;
    this.lockout.lockUntil = new Date(Date.now() + LOCKOUT_CONFIG.lockoutDuration);
    this.lockout.lockReason = 'too_many_attempts';
  }
};

UserSchema.methods.resetFailedAttempts = function (this: UserDocument): void {
  this.lockout.failedAttempts = 0;
  this.lockout.lastFailedAt = undefined;
  this.lockout.isLocked = false;
  this.lockout.lockUntil = undefined;
  this.lockout.lockReason = undefined;
};

UserSchema.methods.addPasswordToHistory = function (this: UserDocument, hash: string): void {
  this.passwordHistory.unshift({ hash, changedAt: new Date() });
  if (this.passwordHistory.length > PASSWORD_CONFIG.historyCount) {
    this.passwordHistory = this.passwordHistory.slice(0, PASSWORD_CONFIG.historyCount);
  }
};

// ============ STATIC METHODS ============
UserSchema.statics.findActiveByEmail = function (email: string) {
  return this.findOne({ email: email.toLowerCase(), isDeleted: false });
};

UserSchema.statics.findForAuth = function (email: string) {
  return this.findOne({ email: email.toLowerCase(), isDeleted: false }).select('+password +passwordHistory');
};
