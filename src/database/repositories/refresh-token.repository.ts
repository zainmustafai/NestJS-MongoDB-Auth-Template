import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BaseRepository } from './base.repository';
import {
  RefreshToken,
  RefreshTokenDocument,
  RefreshTokenRevokedReason,
  DeviceInfoSchema,
} from '../schemas';

/**
 * Refresh Token Repository
 * 
 * CRITICAL SECURITY COMPONENT
 * Handles token rotation and reuse detection.
 */
@Injectable()
export class RefreshTokenRepository extends BaseRepository<RefreshTokenDocument> {
  constructor(
    @InjectModel(RefreshToken.name)
    private readonly refreshTokenModel: Model<RefreshTokenDocument>
  ) {
    super(refreshTokenModel);
  }

  // ============ CREATE ============

  /**
   * Create a new refresh token
   */
  async createToken(data: {
    userId: Types.ObjectId | string;
    token: string;
    family: string;
    deviceInfo: DeviceInfoSchema;
    expiresAt: Date;
    sessionId?: Types.ObjectId | string;
  }): Promise<RefreshTokenDocument> {
    return this.create({
      userId: this.toObjectId(data.userId),
      token: data.token,
      family: data.family,
      deviceInfo: data.deviceInfo,
      expiresAt: data.expiresAt,
      sessionId: data.sessionId ? this.toObjectId(data.sessionId) : undefined,
      isUsed: false,
      isRevoked: false,
    } as any);
  }

  // ============ FIND ============

  /**
   * Find valid token by hash
   */
  async findValidToken(tokenHash: string): Promise<RefreshTokenDocument | null> {
    return this.refreshTokenModel
      .findOne({
        token: tokenHash,
        isUsed: false,
        isRevoked: false,
        expiresAt: { $gt: new Date() },
      })
      .exec();
  }

  /**
   * Find token by hash (regardless of status)
   */
  async findByToken(tokenHash: string): Promise<RefreshTokenDocument | null> {
    return this.refreshTokenModel.findOne({ token: tokenHash }).exec();
  }

  /**
   * Find all tokens in a family
   */
  async findFamilyTokens(family: string): Promise<RefreshTokenDocument[]> {
    return this.refreshTokenModel
      .find({ family })
      .sort({ createdAt: -1 })
      .exec();
  }

  /**
   * Find active tokens for a user
   */
  async findUserActiveTokens(userId: string | Types.ObjectId): Promise<RefreshTokenDocument[]> {
    return this.refreshTokenModel
      .find({
        userId: this.toObjectId(userId),
        isUsed: false,
        isRevoked: false,
        expiresAt: { $gt: new Date() },
      })
      .sort({ createdAt: -1 })
      .exec();
  }

  // ============ TOKEN ROTATION ============

  /**
   * Mark token as used and create replacement
   * Returns the new token document
   */
  async rotateToken(
    oldTokenId: Types.ObjectId | string,
    newTokenData: {
      userId: Types.ObjectId | string;
      token: string;
      family: string;
      deviceInfo: DeviceInfoSchema;
      expiresAt: Date;
      sessionId?: Types.ObjectId | string;
    }
  ): Promise<RefreshTokenDocument> {
    // Create new token first
    const newToken = await this.createToken(newTokenData);

    // Mark old token as used
    await this.refreshTokenModel
      .updateOne(
        { _id: this.toObjectId(oldTokenId) },
        {
          $set: {
            isUsed: true,
            usedAt: new Date(),
            replacedBy: newToken._id,
          },
        }
      )
      .exec();

    return newToken;
  }

  /**
   * Check if token is a reuse attempt (already used)
   */
  async isReuseAttempt(tokenHash: string): Promise<boolean> {
    const token = await this.refreshTokenModel
      .findOne({ token: tokenHash })
      .exec();
    return token?.isUsed === true;
  }

  // ============ REVOKE ============

  /**
   * Revoke a specific token
   */
  async revokeToken(
    tokenId: string | Types.ObjectId,
    reason: RefreshTokenRevokedReason
  ): Promise<boolean> {
    const result = await this.refreshTokenModel
      .updateOne(
        { _id: this.toObjectId(tokenId) },
        {
          $set: {
            isRevoked: true,
            revokedAt: new Date(),
            revokedReason: reason,
          },
        }
      )
      .exec();
    return result.modifiedCount > 0;
  }

  /**
   * Invalidate entire token family (SECURITY: on reuse detection!)
   */
  async invalidateFamily(family: string): Promise<number> {
    const result = await this.refreshTokenModel
      .updateMany(
        { family, isRevoked: false },
        {
          $set: {
            isRevoked: true,
            revokedAt: new Date(),
            revokedReason: 'reuse_detected',
          },
        }
      )
      .exec();
    return result.modifiedCount;
  }

  /**
   * Revoke all tokens for a user
   */
  async revokeAllUserTokens(
    userId: string | Types.ObjectId,
    reason: RefreshTokenRevokedReason = 'logout'
  ): Promise<number> {
    const result = await this.refreshTokenModel
      .updateMany(
        { userId: this.toObjectId(userId), isRevoked: false },
        {
          $set: {
            isRevoked: true,
            revokedAt: new Date(),
            revokedReason: reason,
          },
        }
      )
      .exec();
    return result.modifiedCount;
  }

  /**
   * Revoke all tokens except specific family
   */
  async revokeOtherFamilies(
    userId: string | Types.ObjectId,
    keepFamily: string,
    reason: RefreshTokenRevokedReason = 'logout'
  ): Promise<number> {
    const result = await this.refreshTokenModel
      .updateMany(
        {
          userId: this.toObjectId(userId),
          family: { $ne: keepFamily },
          isRevoked: false,
        },
        {
          $set: {
            isRevoked: true,
            revokedAt: new Date(),
            revokedReason: reason,
          },
        }
      )
      .exec();
    return result.modifiedCount;
  }

  // ============ ANALYTICS ============

  /**
   * Count active token families for a user
   */
  async countActiveFamilies(userId: string | Types.ObjectId): Promise<number> {
    const result = await this.refreshTokenModel
      .aggregate([
        {
          $match: {
            userId: this.toObjectId(userId),
            isRevoked: false,
            expiresAt: { $gt: new Date() },
          },
        },
        { $group: { _id: '$family' } },
        { $count: 'count' },
      ])
      .exec();
    return result[0]?.count || 0;
  }

  // ============ CLEANUP ============

  /**
   * Delete expired tokens
   */
  async deleteExpiredTokens(): Promise<number> {
    const result = await this.refreshTokenModel
      .deleteMany({ expiresAt: { $lt: new Date() } })
      .exec();
    return result.deletedCount;
  }
}
