import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BaseRepository } from './base.repository';
import { OAuthAccount, OAuthAccountDocument, OAuthProvider } from '../schemas';

/**
 * OAuth Account Repository
 * 
 * Handles social login account linking.
 */
@Injectable()
export class OAuthAccountRepository extends BaseRepository<OAuthAccountDocument> {
  constructor(
    @InjectModel(OAuthAccount.name)
    private readonly oauthModel: Model<OAuthAccountDocument>
  ) {
    super(oauthModel);
  }

  /**
   * Find by provider and provider's user ID
   */
  async findByProvider(
    provider: OAuthProvider,
    providerId: string
  ): Promise<OAuthAccountDocument | null> {
    return this.oauthModel.findOne({ provider, providerId }).exec();
  }

  /**
   * Find all OAuth accounts for a user
   */
  async getUserAccounts(userId: string | Types.ObjectId): Promise<OAuthAccountDocument[]> {
    return this.oauthModel.find({ userId: this.toObjectId(userId) }).exec();
  }

  /**
   * Check if provider is linked to user
   */
  async isProviderLinked(
    userId: string | Types.ObjectId,
    provider: OAuthProvider
  ): Promise<boolean> {
    return this.exists({ userId: this.toObjectId(userId), provider });
  }

  /**
   * Link OAuth account to user
   */
  async linkAccount(data: {
    userId: Types.ObjectId | string;
    provider: OAuthProvider;
    providerId: string;
    email?: string;
    name?: string;
    avatar?: string;
    accessToken?: string;
    refreshToken?: string;
    tokenExpiresAt?: Date;
    scopes?: string[];
    raw?: Record<string, any>;
  }): Promise<OAuthAccountDocument> {
    return this.create({
      ...data,
      userId: this.toObjectId(data.userId),
      lastUsedAt: new Date(),
    } as any);
  }

  /**
   * Unlink OAuth account
   */
  async unlinkAccount(
    userId: string | Types.ObjectId,
    provider: OAuthProvider
  ): Promise<boolean> {
    return this.deleteOne({ userId: this.toObjectId(userId), provider });
  }

  /**
   * Update OAuth tokens by account ID
   */
  async updateTokens(
    accountId: string | Types.ObjectId,
    accessToken: string,
    refreshToken?: string
  ): Promise<void> {
    await this.oauthModel
      .updateOne(
        { _id: this.toObjectId(accountId) },
        {
          $set: {
            accessToken,
            refreshToken,
            lastUsedAt: new Date()
          }
        }
      )
      .exec();
  }

  /**
   * Record usage by account ID
   */
  async recordUsage(accountId: string | Types.ObjectId): Promise<void> {
    await this.oauthModel
      .updateOne(
        { _id: this.toObjectId(accountId) },
        { $set: { lastUsedAt: new Date() } }
      )
      .exec();
  }
}