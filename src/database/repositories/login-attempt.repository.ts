import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { BaseRepository } from './base.repository';
import {
  LoginAttempt,
  LoginAttemptDocument,
  LoginAttemptStatus,
  AuthMethod,
  DeviceInfoSchema,
} from '../schemas';

/**
 * Login Attempt Repository
 * 
 * Handles recording and querying login attempts for rate limiting.
 */
@Injectable()
export class LoginAttemptRepository extends BaseRepository<LoginAttemptDocument> {
  constructor(
    @InjectModel(LoginAttempt.name)
    private readonly loginAttemptModel: Model<LoginAttemptDocument>
  ) {
    super(loginAttemptModel);
  }

  /**
   * Record a login attempt
   */
  async recordAttempt(data: {
    userId?: Types.ObjectId | string;
    email: string;
    status: LoginAttemptStatus;
    authMethod: AuthMethod;
    deviceInfo: DeviceInfoSchema;
    failureReason?: string;
    riskScore?: number;
    riskFactors?: string[];
  }): Promise<LoginAttemptDocument> {
    // Default expiry: 30 days
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    return this.create({
      ...data,
      userId: data.userId ? this.toObjectId(data.userId) : undefined,
      email: data.email.toLowerCase(),
      expiresAt,
    } as any);
  }

  // ============ RATE LIMITING QUERIES ============

  /**
   * Count recent attempts by IP
   */
  async countRecentByIp(ip: string, windowMinutes: number = 15): Promise<number> {
    const cutoff = new Date(Date.now() - windowMinutes * 60 * 1000);
    return this.loginAttemptModel
      .countDocuments({
        'deviceInfo.ip': ip,
        createdAt: { $gt: cutoff },
      })
      .exec();
  }

  /**
   * Count recent failed attempts by IP
   */
  async countRecentFailedByIp(ip: string, windowMinutes: number = 15): Promise<number> {
    const cutoff = new Date(Date.now() - windowMinutes * 60 * 1000);
    return this.loginAttemptModel
      .countDocuments({
        'deviceInfo.ip': ip,
        status: { $in: ['failed_password', 'failed_2fa', 'account_not_found'] },
        createdAt: { $gt: cutoff },
      })
      .exec();
  }

  /**
   * Count recent failed attempts by email
   */
  async countRecentFailedByEmail(email: string, windowMinutes: number = 15): Promise<number> {
    const cutoff = new Date(Date.now() - windowMinutes * 60 * 1000);
    return this.loginAttemptModel
      .countDocuments({
        email: email.toLowerCase(),
        status: { $in: ['failed_password', 'failed_2fa'] },
        createdAt: { $gt: cutoff },
      })
      .exec();
  }

  /**
   * Check if IP is rate limited
   */
  async isIpRateLimited(
    ip: string,
    maxAttempts: number = 20,
    windowMinutes: number = 15
  ): Promise<boolean> {
    const count = await this.countRecentByIp(ip, windowMinutes);
    return count >= maxAttempts;
  }

  /**
   * Check if email is rate limited
   */
  async isEmailRateLimited(
    email: string,
    maxAttempts: number = 5,
    windowMinutes: number = 15
  ): Promise<boolean> {
    const count = await this.countRecentFailedByEmail(email, windowMinutes);
    return count >= maxAttempts;
  }

  // ============ ANALYTICS ============

  /**
   * Get last successful login for user
   */
  async getLastSuccessful(userId: string | Types.ObjectId): Promise<LoginAttemptDocument | null> {
    return this.loginAttemptModel
      .findOne({ userId: this.toObjectId(userId), status: 'success' })
      .sort({ createdAt: -1 })
      .exec();
  }

  /**
   * Get security report for user
   */
  async getSecurityReport(userId: string | Types.ObjectId, days: number = 30) {
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    return this.loginAttemptModel
      .aggregate([
        { $match: { userId: this.toObjectId(userId), createdAt: { $gt: cutoff } } },
        {
          $group: {
            _id: '$status',
            count: { $sum: 1 },
            lastAttempt: { $max: '$createdAt' },
          },
        },
      ])
      .exec();
  }

  /**
   * Get recent attempts for user
   */
  async getRecentAttempts(
    userId: string | Types.ObjectId,
    limit: number = 10
  ): Promise<LoginAttemptDocument[]> {
    return this.loginAttemptModel
      .find({ userId: this.toObjectId(userId) })
      .sort({ createdAt: -1 })
      .limit(limit)
      .exec();
  }
}
