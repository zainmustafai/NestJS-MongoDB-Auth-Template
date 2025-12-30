import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BaseRepository } from './base.repository';
import { AuthToken, AuthTokenDocument, AuthTokenType, getTokenExpiry } from '../schemas';

/**
 * Auth Token Repository
 * 
 * Handles tokens for email verification, password reset, magic links, etc.
 */
@Injectable()
export class AuthTokenRepository extends BaseRepository<AuthTokenDocument> {
  constructor(
    @InjectModel(AuthToken.name)
    private readonly authTokenModel: Model<AuthTokenDocument>
  ) {
    super(authTokenModel);
  }

  // ============ CREATE ============

  /**
   * Create a new auth token
   */
  async createToken(data: {
    userId: Types.ObjectId | string;
    token: string;
    type: AuthTokenType;
    metadata?: Record<string, any>;
    expiresAt?: Date;
  }): Promise<AuthTokenDocument> {
    return this.create({
      userId: this.toObjectId(data.userId),
      token: data.token,
      type: data.type,
      metadata: data.metadata,
      expiresAt: data.expiresAt || getTokenExpiry(data.type),
      isUsed: false,
    } as any);
  }

  // ============ FIND ============

  /**
   * Find valid token by hash and type
   */
  async findValidToken(
    tokenHash: string,
    type: AuthTokenType
  ): Promise<AuthTokenDocument | null> {
    return this.authTokenModel
      .findOne({
        token: tokenHash,
        type,
        isUsed: false,
        expiresAt: { $gt: new Date() },
      })
      .exec();
  }

  /**
   * Find latest token for user and type
   */
  async findLatestToken(
    userId: string | Types.ObjectId,
    type: AuthTokenType
  ): Promise<AuthTokenDocument | null> {
    return this.authTokenModel
      .findOne({
        userId: this.toObjectId(userId),
        type,
        isUsed: false,
        expiresAt: { $gt: new Date() },
      })
      .sort({ createdAt: -1 })
      .exec();
  }

  /**
   * Check if user has a recent token (prevent spam)
   */
  async hasRecentToken(
    userId: string | Types.ObjectId,
    type: AuthTokenType,
    withinMinutes: number = 5
  ): Promise<boolean> {
    const cutoff = new Date(Date.now() - withinMinutes * 60 * 1000);
    const count = await this.authTokenModel
      .countDocuments({
        userId: this.toObjectId(userId),
        type,
        createdAt: { $gt: cutoff },
      })
      .exec();
    return count > 0;
  }

  // ============ CONSUME ============

  /**
   * Mark token as used
   */
  async consumeToken(tokenId: string | Types.ObjectId): Promise<boolean> {
    const result = await this.authTokenModel
      .updateOne(
        { _id: this.toObjectId(tokenId), isUsed: false },
        { $set: { isUsed: true, usedAt: new Date() } }
      )
      .exec();
    return result.modifiedCount > 0;
  }

  /**
   * Find and consume token in one operation
   */
  async findAndConsumeToken(
    tokenHash: string,
    type: AuthTokenType
  ): Promise<AuthTokenDocument | null> {
    return this.authTokenModel
      .findOneAndUpdate(
        {
          token: tokenHash,
          type,
          isUsed: false,
          expiresAt: { $gt: new Date() },
        },
        { $set: { isUsed: true, usedAt: new Date() } },
        { new: true }
      )
      .exec();
  }

  // ============ INVALIDATE ============

  /**
   * Invalidate all tokens of a type for a user
   */
  async invalidateUserTokens(
    userId: string | Types.ObjectId,
    type: AuthTokenType
  ): Promise<number> {
    const result = await this.authTokenModel
      .updateMany(
        { userId: this.toObjectId(userId), type, isUsed: false },
        { $set: { isUsed: true, usedAt: new Date() } }
      )
      .exec();
    return result.modifiedCount;
  }

  /**
   * Invalidate all tokens for a user
   */
  async invalidateAllUserTokens(userId: string | Types.ObjectId): Promise<number> {
    const result = await this.authTokenModel
      .updateMany(
        { userId: this.toObjectId(userId), isUsed: false },
        { $set: { isUsed: true, usedAt: new Date() } }
      )
      .exec();
    return result.modifiedCount;
  }

  // ============ CLEANUP ============

  /**
   * Delete expired tokens
   */
  async deleteExpiredTokens(): Promise<number> {
    const result = await this.authTokenModel
      .deleteMany({ expiresAt: { $lt: new Date() } })
      .exec();
    return result.deletedCount;
  }
}
