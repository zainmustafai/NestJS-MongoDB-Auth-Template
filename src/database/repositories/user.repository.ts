import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BaseRepository } from './base.repository';
import { User, UserDocument, UserRole, AccountStatus } from '../schemas';

/**
 * User Repository Interface
 * Defines user-specific data operations
 */
export interface IUserRepository {
  findByEmail(email: string): Promise<UserDocument | null>;
  findByEmailWithPassword(email: string): Promise<UserDocument | null>;
  findActiveById(id: string | Types.ObjectId): Promise<UserDocument | null>;
  findByRole(role: UserRole): Promise<UserDocument[]>;
  softDelete(id: string | Types.ObjectId): Promise<boolean>;
  restore(id: string | Types.ObjectId): Promise<boolean>;
  updateLastLogin(id: string | Types.ObjectId): Promise<void>;
  lockAccount(id: string | Types.ObjectId, reason: string, until?: Date): Promise<void>;
  unlockAccount(id: string | Types.ObjectId): Promise<void>;
}

/**
 * User Repository Implementation
 * 
 * Handles all user data access operations.
 * Extends base repository with user-specific methods.
 */
@Injectable()
export class UserRepository extends BaseRepository<UserDocument> implements IUserRepository {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>
  ) {
    super(userModel);
  }

  // ============ FIND METHODS ============

  /**
   * Find user by email (excluding deleted)
   */
  async findByEmail(email: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({ email: email.toLowerCase(), isDeleted: false })
      .exec();
  }

  /**
   * Find user by email WITH password (for authentication)
   * Normally password is excluded via select: false
   */
  async findByEmailWithPassword(email: string): Promise<UserDocument | null> {
    return this.userModel
      .findOne({ email: email.toLowerCase(), isDeleted: false })
      .select('+password +passwordHistory')
      .exec();
  }

  /**
   * Find active (non-deleted) user by ID
   */
  async findActiveById(id: string | Types.ObjectId): Promise<UserDocument | null> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return null;

    return this.userModel
      .findOne({ _id: objectId, isDeleted: false })
      .exec();
  }

  /**
   * Find all users with a specific role
   */
  async findByRole(role: UserRole): Promise<UserDocument[]> {
    return this.userModel
      .find({ role, isDeleted: false })
      .sort({ createdAt: -1 })
      .exec();
  }

  /**
   * Find users by status
   */
  async findByStatus(status: AccountStatus): Promise<UserDocument[]> {
    return this.userModel
      .find({ status, isDeleted: false })
      .sort({ createdAt: -1 })
      .exec();
  }

  /**
   * Check if email is already taken
   */
  async isEmailTaken(email: string, excludeUserId?: string): Promise<boolean> {
    const query: any = { email: email.toLowerCase(), isDeleted: false };
    if (excludeUserId) {
      const objectId = this.safeToObjectId(excludeUserId);
      if (objectId) {
        query._id = { $ne: objectId };
      }
    }
    return this.exists(query);
  }

  // ============ UPDATE METHODS ============

  /**
   * Update user's last login timestamp
   */
  async updateLastLogin(id: string | Types.ObjectId): Promise<void> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return;

    await this.userModel
      .updateOne(
        { _id: objectId },
        { $set: { lastLoginAt: new Date() } }
      )
      .exec();
  }

  /**
   * Update user's last active timestamp
   */
  async updateLastActive(id: string | Types.ObjectId): Promise<void> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return;

    await this.userModel
      .updateOne(
        { _id: objectId },
        { $set: { lastActiveAt: new Date() } }
      )
      .exec();
  }

  /**
   * Update password and add old one to history
   */
  async updatePassword(
    id: string | Types.ObjectId,
    newPasswordHash: string,
    oldPasswordHash?: string
  ): Promise<void> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return;

    const update: any = {
      $set: {
        password: newPasswordHash,
        passwordChangedAt: new Date(),
      },
    };

    // Add old password to history if provided
    if (oldPasswordHash) {
      update.$push = {
        passwordHistory: {
          $each: [{ hash: oldPasswordHash, changedAt: new Date() }],
          $position: 0,
          $slice: 5, // Keep only last 5
        },
      };
    }

    await this.userModel.updateOne({ _id: objectId }, update).exec();
  }

  /**
   * Verify user's email
   */
  async verifyEmail(id: string | Types.ObjectId): Promise<void> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return;

    await this.userModel
      .updateOne(
        { _id: objectId },
        {
          $set: {
            emailVerified: true,
            emailVerifiedAt: new Date(),
            status: 'active',
          },
        }
      )
      .exec();
  }

  /**
   * Update user's status
   */
  async updateStatus(id: string | Types.ObjectId, status: AccountStatus): Promise<void> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return;

    await this.userModel
      .updateOne({ _id: objectId }, { $set: { status } })
      .exec();
  }

  // ============ SOFT DELETE ============

  /**
   * Soft delete user (set isDeleted = true)
   */
  async softDelete(id: string | Types.ObjectId): Promise<boolean> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return false;

    const result = await this.userModel
      .updateOne(
        { _id: objectId },
        { $set: { isDeleted: true, deletedAt: new Date() } }
      )
      .exec();
    return result.modifiedCount > 0;
  }

  /**
   * Restore soft-deleted user
   */
  async restore(id: string | Types.ObjectId): Promise<boolean> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return false;

    const result = await this.userModel
      .updateOne(
        { _id: objectId },
        { $set: { isDeleted: false }, $unset: { deletedAt: 1 } }
      )
      .exec();
    return result.modifiedCount > 0;
  }

  // ============ ACCOUNT LOCKOUT ============

  /**
   * Lock user account
   */
  async lockAccount(
    id: string | Types.ObjectId,
    reason: string,
    until?: Date
  ): Promise<void> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return;

    await this.userModel
      .updateOne(
        { _id: objectId },
        {
          $set: {
            'lockout.isLocked': true,
            'lockout.lockReason': reason,
            'lockout.lockUntil': until,
          },
        }
      )
      .exec();
  }

  /**
   * Unlock user account
   */
  async unlockAccount(id: string | Types.ObjectId): Promise<void> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return;

    await this.userModel
      .updateOne(
        { _id: objectId },
        {
          $set: {
            'lockout.isLocked': false,
            'lockout.failedAttempts': 0,
          },
          $unset: {
            'lockout.lockReason': 1,
            'lockout.lockUntil': 1,
            'lockout.lastFailedAt': 1,
          },
        }
      )
      .exec();
  }

  /**
   * Increment failed login attempts
   */
  async incrementFailedAttempts(id: string | Types.ObjectId): Promise<number> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return 0;

    const result = await this.userModel
      .findOneAndUpdate(
        { _id: objectId },
        {
          $inc: { 'lockout.failedAttempts': 1 },
          $set: { 'lockout.lastFailedAt': new Date() },
        },
        { new: true }
      )
      .exec();
    return result?.lockout?.failedAttempts || 0;
  }

  /**
   * Reset failed login attempts
   */
  async resetFailedAttempts(id: string | Types.ObjectId): Promise<void> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return;

    await this.userModel
      .updateOne(
        { _id: objectId },
        {
          $set: { 'lockout.failedAttempts': 0 },
          $unset: { 'lockout.lastFailedAt': 1 },
        }
      )
      .exec();
  }

  // ============ 2FA ============

  /**
   * Enable 2FA for user
   */
  async enable2FA(id: string | Types.ObjectId, secret: string): Promise<void> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return;

    await this.userModel
      .updateOne(
        { _id: objectId },
        {
          $set: {
            'twoFactorAuth.enabled': true,
            'twoFactorAuth.secret': secret,
            'twoFactorAuth.verifiedAt': new Date(),
          },
        }
      )
      .exec();
  }

  /**
   * Disable 2FA for user
   */
  async disable2FA(id: string | Types.ObjectId): Promise<void> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return;

    await this.userModel
      .updateOne(
        { _id: objectId },
        {
          $set: { 'twoFactorAuth.enabled': false },
          $unset: {
            'twoFactorAuth.secret': 1,
            'twoFactorAuth.backupCodes': 1,
            'twoFactorAuth.verifiedAt': 1,
          },
        }
      )
      .exec();
  }

  /**
   * Store 2FA backup codes
   */
  async setBackupCodes(id: string | Types.ObjectId, codes: string[]): Promise<void> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return;

    await this.userModel
      .updateOne(
        { _id: objectId },
        { $set: { 'twoFactorAuth.backupCodes': codes } }
      )
      .exec();
  }

  /**
   * Get user with 2FA secret (normally excluded)
   */
  async findWithTwoFactorSecret(id: string | Types.ObjectId): Promise<UserDocument | null> {
    const objectId = this.safeToObjectId(id);
    if (!objectId) return null;

    return this.userModel
      .findById(objectId)
      .select('+twoFactorAuth.secret +twoFactorAuth.backupCodes')
      .exec();
  }

  /**
   * Check if a user ID is valid
   */
  isValidUserId(id: string | Types.ObjectId | undefined | null): boolean {
    return this.isValidObjectId(id);
  }

  /**
   * Convert ID to string format
   */
  idToString(id: string | Types.ObjectId): string {
    return this.objectIdToString(id);
  }
}