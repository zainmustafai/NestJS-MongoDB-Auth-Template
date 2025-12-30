import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BaseRepository } from './base.repository';
import {
  UserDevice,
  UserDeviceDocument,
  DeviceTrustStatus,
  DeviceInfoSchema,
  MAX_TRUSTED_DEVICES,
} from '../schemas';

/**
 * User Device Repository
 * 
 * Manages trusted devices for 2FA bypass and security tracking.
 */
@Injectable()
export class UserDeviceRepository extends BaseRepository<UserDeviceDocument> {
  constructor(
    @InjectModel(UserDevice.name)
    private readonly userDeviceModel: Model<UserDeviceDocument>
  ) {
    super(userDeviceModel);
  }

  // ============ FIND ============

  /**
   * Find device by fingerprint
   */
  async findByFingerprint(
    userId: string | Types.ObjectId,
    fingerprint: string
  ): Promise<UserDeviceDocument | null> {
    return this.userDeviceModel
      .findOne({ userId: this.toObjectId(userId), fingerprint })
      .exec();
  }

  /**
   * Get all devices for user
   */
  async getUserDevices(userId: string | Types.ObjectId): Promise<UserDeviceDocument[]> {
    return this.userDeviceModel
      .find({ userId: this.toObjectId(userId) })
      .sort({ lastSeenAt: -1 })
      .exec();
  }

  /**
   * Get trusted devices for user
   */
  async getTrustedDevices(userId: string | Types.ObjectId): Promise<UserDeviceDocument[]> {
    return this.userDeviceModel
      .find({
        userId: this.toObjectId(userId),
        trustStatus: 'trusted',
        $or: [{ trustedUntil: null }, { trustedUntil: { $gt: new Date() } }],
      })
      .sort({ lastSeenAt: -1 })
      .exec();
  }

  /**
   * Check if device is trusted
   */
  async isDeviceTrusted(
    userId: string | Types.ObjectId,
    fingerprint: string
  ): Promise<boolean> {
    const device = await this.userDeviceModel
      .findOne({
        userId: this.toObjectId(userId),
        fingerprint,
        trustStatus: 'trusted',
      })
      .exec();

    if (!device) return false;
    if (device.trustedUntil && device.trustedUntil < new Date()) return false;
    return true;
  }

  /**
   * Count trusted devices
   */
  async countTrustedDevices(userId: string | Types.ObjectId): Promise<number> {
    return this.userDeviceModel
      .countDocuments({
        userId: this.toObjectId(userId),
        trustStatus: 'trusted',
        $or: [{ trustedUntil: null }, { trustedUntil: { $gt: new Date() } }],
      })
      .exec();
  }

  /**
   * Check if user can add more trusted devices
   */
  async canAddTrustedDevice(userId: string | Types.ObjectId): Promise<boolean> {
    const count = await this.countTrustedDevices(userId);
    return count < MAX_TRUSTED_DEVICES;
  }

  // ============ CREATE/UPDATE ============

  /**
   * Register or update a device
   */
  async upsertDevice(data: {
    userId: Types.ObjectId | string;
    fingerprint: string;
    deviceInfo: DeviceInfoSchema;
    ip: string;
    name?: string;
  }): Promise<UserDeviceDocument> {
    const userId = this.toObjectId(data.userId);

    const device = await this.userDeviceModel
      .findOneAndUpdate(
        { userId, fingerprint: data.fingerprint },
        {
          $set: {
            deviceInfo: data.deviceInfo,
            lastSeenAt: new Date(),
            lastIp: data.ip,
            ...(data.name && { name: data.name }),
          },
          $inc: { loginCount: 1 },
          $setOnInsert: {
            userId,
            fingerprint: data.fingerprint,
            trustStatus: 'pending',
          },
        },
        { upsert: true, new: true }
      )
      .exec();

    return device!;
  }

  /**
   * Trust a device
   */
  async trustDevice(
    userId: string | Types.ObjectId,
    fingerprint: string,
    untilDate?: Date
  ): Promise<boolean> {
    const result = await this.userDeviceModel
      .updateOne(
        { userId: this.toObjectId(userId), fingerprint },
        {
          $set: {
            trustStatus: 'trusted',
            trustedAt: new Date(),
            trustedUntil: untilDate,
          },
        }
      )
      .exec();
    return result.modifiedCount > 0;
  }

  /**
   * Revoke trust from device
   */
  async revokeTrust(
    userId: string | Types.ObjectId,
    fingerprint: string
  ): Promise<boolean> {
    const result = await this.userDeviceModel
      .updateOne(
        { userId: this.toObjectId(userId), fingerprint },
        {
          $set: { trustStatus: 'pending' },
          $unset: { trustedAt: 1, trustedUntil: 1 },
        }
      )
      .exec();
    return result.modifiedCount > 0;
  }

  /**
   * Block a device
   */
  async blockDevice(
    userId: string | Types.ObjectId,
    fingerprint: string
  ): Promise<boolean> {
    const result = await this.userDeviceModel
      .updateOne(
        { userId: this.toObjectId(userId), fingerprint },
        {
          $set: { trustStatus: 'blocked' },
          $unset: { trustedAt: 1, trustedUntil: 1 },
        }
      )
      .exec();
    return result.modifiedCount > 0;
  }

  /**
   * Block all devices for user
   */
  async blockAllDevices(userId: string | Types.ObjectId): Promise<number> {
    const result = await this.userDeviceModel
      .updateMany(
        { userId: this.toObjectId(userId) },
        {
          $set: { trustStatus: 'blocked' },
          $unset: { trustedAt: 1, trustedUntil: 1 },
        }
      )
      .exec();
    return result.modifiedCount;
  }

  // ============ DELETE ============

  /**
   * Remove a device
   */
  async removeDevice(
    userId: string | Types.ObjectId,
    fingerprint: string
  ): Promise<boolean> {
    return this.deleteOne({ userId: this.toObjectId(userId), fingerprint });
  }

  /**
   * Remove stale devices (not seen in X days)
   */
  async removeStaleDevices(days: number = 90): Promise<number> {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    return this.deleteMany({
      lastSeenAt: { $lt: cutoff },
      trustStatus: { $ne: 'trusted' },
    });
  }
}
