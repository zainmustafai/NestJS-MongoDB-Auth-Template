import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';
import { DEFAULT_SCHEMA_OPTIONS } from './schema.config';
import { DeviceInfoSchema, DeviceInfoSubSchema } from './session.schema';

// ============ TYPES ============
export type DeviceTrustStatus = 'pending' | 'trusted' | 'blocked';
export type UserDeviceDocument = HydratedDocument<UserDevice>;

// ============ CONSTANTS ============
export const MAX_TRUSTED_DEVICES = 10;

export const TRUST_DURATIONS = {
  session: 0,
  day: 24 * 60 * 60 * 1000,
  week: 7 * 24 * 60 * 60 * 1000,
  month: 30 * 24 * 60 * 60 * 1000,
  forever: null,
} as const;

/**
 * User Device Schema
 * 
 * Manages known/trusted devices for a user.
 * Features:
 * - "Remember this device" → Skip 2FA
 * - Device management UI
 * - Security alerts for new devices
 */
@Schema({
  ...DEFAULT_SCHEMA_OPTIONS,
  collection: 'user_devices',
})
export class UserDevice {
  _id: Types.ObjectId;

  @Prop({
    type: Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  })
  userId: Types.ObjectId;

  @Prop({ required: true, index: true })
  fingerprint: string;

  @Prop()
  name?: string;

  @Prop({ type: DeviceInfoSubSchema, required: true })
  deviceInfo: DeviceInfoSchema;

  // ============ TRUST STATUS ============
  @Prop({
    type: String,
    enum: ['pending', 'trusted', 'blocked'],
    default: 'pending',
    index: true,
  })
  trustStatus: DeviceTrustStatus;

  @Prop()
  trustedAt?: Date;

  @Prop()
  trustedUntil?: Date;

  // ============ ACTIVITY ============
  @Prop({ required: true, default: Date.now })
  lastSeenAt: Date;

  @Prop({ required: true })
  lastIp: string;

  @Prop({ default: 1 })
  loginCount: number;

  // ============ VERIFICATION ============
  @Prop({ select: false })
  verificationCode?: string;

  @Prop()
  verificationExpiresAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

export const UserDeviceSchema = SchemaFactory.createForClass(UserDevice);

// ============ INDEXES ============
UserDeviceSchema.index({ userId: 1, fingerprint: 1 }, { unique: true, name: 'user_device_unique' });
UserDeviceSchema.index({ userId: 1, trustStatus: 1 }, { name: 'user_trusted_devices' });
UserDeviceSchema.index({ lastSeenAt: 1 }, { name: 'last_seen' });

// ============ INSTANCE METHODS ============
UserDeviceSchema.methods.isTrusted = function (this: UserDeviceDocument): boolean {
  if (this.trustStatus !== 'trusted') return false;
  if (this.trustedUntil && this.trustedUntil < new Date()) return false;
  return true;
};

UserDeviceSchema.methods.isBlocked = function (this: UserDeviceDocument): boolean {
  return this.trustStatus === 'blocked';
};

UserDeviceSchema.methods.trust = function (this: UserDeviceDocument, untilDate?: Date): void {
  this.trustStatus = 'trusted';
  this.trustedAt = new Date();
  this.trustedUntil = untilDate;
};

UserDeviceSchema.methods.block = function (this: UserDeviceDocument): void {
  this.trustStatus = 'blocked';
  this.trustedAt = undefined;
  this.trustedUntil = undefined;
};

UserDeviceSchema.methods.revokeTrust = function (this: UserDeviceDocument): void {
  this.trustStatus = 'pending';
  this.trustedAt = undefined;
  this.trustedUntil = undefined;
};

UserDeviceSchema.methods.recordSeen = function (this: UserDeviceDocument, ip: string): void {
  this.lastSeenAt = new Date();
  this.lastIp = ip;
  this.loginCount += 1;
};

// ============ STATIC METHODS ============
UserDeviceSchema.statics.findByFingerprint = function (userId: Types.ObjectId, fingerprint: string) {
  return this.findOne({ userId, fingerprint });
};

UserDeviceSchema.statics.getUserDevices = function (userId: Types.ObjectId) {
  return this.find({ userId }).sort({ lastSeenAt: -1 });
};

UserDeviceSchema.statics.getTrustedDevices = function (userId: Types.ObjectId) {
  return this.find({
    userId,
    trustStatus: 'trusted',
    $or: [{ trustedUntil: null }, { trustedUntil: { $gt: new Date() } }],
  });
};

UserDeviceSchema.statics.countTrustedDevices = async function (userId: Types.ObjectId): Promise<number> {
  return this.countDocuments({
    userId,
    trustStatus: 'trusted',
    $or: [{ trustedUntil: null }, { trustedUntil: { $gt: new Date() } }],
  });
};

UserDeviceSchema.statics.isDeviceTrusted = async function (
  userId: Types.ObjectId,
  fingerprint: string
): Promise<boolean> {
  const device = await this.findOne({ userId, fingerprint, trustStatus: 'trusted' });
  if (!device) return false;
  if (device.trustedUntil && device.trustedUntil < new Date()) return false;
  return true;
};

UserDeviceSchema.statics.removeStaleDevices = function (days: number = 90) {
  const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  return this.deleteMany({ lastSeenAt: { $lt: cutoff }, trustStatus: { $ne: 'trusted' } });
};

UserDeviceSchema.statics.blockAllForUser = function (userId: Types.ObjectId) {
  return this.updateMany(
    { userId },
    { $set: { trustStatus: 'blocked', trustedAt: null, trustedUntil: null } }
  );
};
