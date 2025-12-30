import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { Types } from 'mongoose';
import {
  UserRepository,
  UserDeviceRepository,
  AuditLogRepository,
  AuthTokenRepository,
  SessionRepository,
  RefreshTokenRepository,
} from '../../../database';
import { AppConfigService } from '../../../config';
import { MailService } from '../../mail';
import {
  hashPassword,
  verifyPassword,
  generateTokenPair,
  addHours,
  addDays,
} from '../../../common';
import type { AuthenticatedUser, RequestDeviceInfo } from '../../../common';
import {
  UpdateProfileDto,
  UpdateEmailDto,
  TrustDeviceDto,
  UserProfileResponse,
  TrustedDeviceResponse,
  AdminUpdateUserDto,
  AdminCreateUserDto,
  AdminUserResponse,
  AdminUsersListResponse,
  ListUsersQueryDto,
} from '../dto';

/**
 * Users Service
 * 
 * Handles:
 * - User profile management
 * - Trusted device management
 * - Account deletion
 * - Admin user operations
 */
@Injectable()
export class UsersService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly userDeviceRepository: UserDeviceRepository,
    private readonly auditLogRepository: AuditLogRepository,
    private readonly authTokenRepository: AuthTokenRepository,
    private readonly sessionRepository: SessionRepository,
    private readonly refreshTokenRepository: RefreshTokenRepository,
    private readonly configService: AppConfigService,
    private readonly mailService: MailService,
  ) { }

  // ============================================================
  // PROFILE MANAGEMENT
  // ============================================================

  /**
   * Get current user's profile
   */
  async getProfile(user: AuthenticatedUser): Promise<UserProfileResponse> {
    const userDoc = await this.userRepository.findActiveById(user.userId);

    if (!userDoc) {
      throw new NotFoundException('User not found');
    }

    return this.toProfileResponse(userDoc);
  }

  /**
   * Update current user's profile
   */
  async updateProfile(
    user: AuthenticatedUser,
    dto: UpdateProfileDto,
    deviceInfo: RequestDeviceInfo,
  ): Promise<UserProfileResponse> {
    const userDoc = await this.userRepository.findActiveById(user.userId);

    if (!userDoc) {
      throw new NotFoundException('User not found');
    }

    // Update fields
    if (dto.firstName !== undefined) userDoc.firstName = dto.firstName;
    if (dto.lastName !== undefined) userDoc.lastName = dto.lastName;

    await userDoc.save();

    // Log audit event
    await this.logAudit('profile_updated', {
      userId: user.userId,
      deviceInfo,
      details: { updatedFields: Object.keys(dto) },
      riskScore: 5,
    });

    return this.toProfileResponse(userDoc);
  }

  /**
   * Request email change (sends verification to new email)
   */
  async requestEmailChange(
    user: AuthenticatedUser,
    dto: UpdateEmailDto,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    const userDoc = await this.userRepository.findByEmailWithPassword(user.email);

    if (!userDoc) {
      throw new NotFoundException('User not found');
    }

    // Verify password
    const isPasswordValid = await verifyPassword(userDoc.password, dto.password);
    if (!isPasswordValid) {
      throw new BadRequestException('Invalid password');
    }

    // Check if new email is already taken
    const existingUser = await this.userRepository.findByEmail(dto.newEmail);
    if (existingUser) {
      throw new ConflictException('Email is already in use');
    }

    // Invalidate any existing email change tokens
    await this.authTokenRepository.invalidateUserTokens(user.userId, 'email_change');

    // Generate email change token
    const { raw: token, hashed } = generateTokenPair();
    await this.authTokenRepository.createToken({
      userId: userDoc._id,
      token: hashed,
      type: 'email_change',
      metadata: { newEmail: dto.newEmail.toLowerCase() },
      expiresAt: addHours(24),
    });

    // Send verification email to NEW email address
    await this.mailService.sendEmailChangeVerification(dto.newEmail, token);

    // Log audit event
    await this.logAudit('email_change_requested', {
      userId: user.userId,
      deviceInfo,
      details: { newEmail: dto.newEmail },
      riskScore: 30,
    });
  }

  /**
   * Confirm email change with token
   */
  async confirmEmailChange(
    token: string,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    // Find and consume token
    const storedToken = await this.authTokenRepository.findAndConsumeToken(
      token,
      'email_change',
    );

    if (!storedToken) {
      throw new BadRequestException('Invalid or expired token');
    }

    const newEmail = storedToken.metadata?.newEmail;
    if (!newEmail) {
      throw new BadRequestException('Invalid token data');
    }

    // Double-check email isn't taken
    const existingUser = await this.userRepository.findByEmail(newEmail);
    if (existingUser) {
      throw new ConflictException('Email is already in use');
    }

    // Update email
    await this.userRepository.updateOne(
      { _id: storedToken.userId },
      { $set: { email: newEmail, emailVerified: true, emailVerifiedAt: new Date() } },
    );

    // Log audit event
    await this.logAudit('email_changed', {
      userId: storedToken.userId.toString(),
      deviceInfo,
      details: { newEmail },
      riskScore: 40,
    });
  }

  // ============================================================
  // TRUSTED DEVICES
  // ============================================================

  /**
   * Get user's devices
   */
  async getDevices(user: AuthenticatedUser): Promise<TrustedDeviceResponse[]> {
    const devices = await this.userDeviceRepository.getUserDevices(user.userId);

    return devices.map((device) => this.toDeviceResponse(device));
  }

  /**
   * Get trusted devices only
   */
  async getTrustedDevices(user: AuthenticatedUser): Promise<TrustedDeviceResponse[]> {
    const devices = await this.userDeviceRepository.getTrustedDevices(user.userId);

    return devices.map((device) => this.toDeviceResponse(device));
  }

  /**
   * Trust a device (skip 2FA)
   */
  async trustDevice(
    user: AuthenticatedUser,
    fingerprint: string,
    dto: TrustDeviceDto,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    // Check if user can add more trusted devices
    const canAdd = await this.userDeviceRepository.canAddTrustedDevice(user.userId);
    if (!canAdd) {
      throw new BadRequestException('Maximum trusted devices limit reached (10)');
    }

    // Calculate trust duration
    const trustDays = dto.trustDays || 30;
    const trustedUntil = addDays(trustDays);

    await this.userDeviceRepository.trustDevice(user.userId, fingerprint, trustedUntil);

    await this.logAudit('device_trusted', {
      userId: user.userId,
      deviceInfo,
      details: { fingerprint, trustDays },
      riskScore: 15,
    });
  }

  /**
   * Revoke trust from a device
   */
  async revokeTrust(
    user: AuthenticatedUser,
    fingerprint: string,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    const success = await this.userDeviceRepository.revokeTrust(user.userId, fingerprint);

    if (!success) {
      throw new NotFoundException('Device not found');
    }

    await this.logAudit('device_trust_revoked', {
      userId: user.userId,
      deviceInfo,
      details: { fingerprint },
      riskScore: 10,
    });
  }

  /**
   * Block a device
   */
  async blockDevice(
    user: AuthenticatedUser,
    fingerprint: string,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    const success = await this.userDeviceRepository.blockDevice(user.userId, fingerprint);

    if (!success) {
      throw new NotFoundException('Device not found');
    }

    await this.logAudit('device_blocked', {
      userId: user.userId,
      deviceInfo,
      details: { fingerprint },
      riskScore: 20,
    });
  }

  /**
   * Remove a device from history
   */
  async removeDevice(
    user: AuthenticatedUser,
    fingerprint: string,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    const success = await this.userDeviceRepository.removeDevice(user.userId, fingerprint);

    if (!success) {
      throw new NotFoundException('Device not found');
    }

    await this.logAudit('device_removed', {
      userId: user.userId,
      deviceInfo,
      details: { fingerprint },
      riskScore: 5,
    });
  }

  /**
   * Rename a device
   */
  async renameDevice(
    user: AuthenticatedUser,
    fingerprint: string,
    name: string,
  ): Promise<void> {
    const device = await this.userDeviceRepository.findByFingerprint(
      user.userId,
      fingerprint,
    );

    if (!device) {
      throw new NotFoundException('Device not found');
    }

    device.name = name;
    await device.save();
  }

  // ============================================================
  // ACCOUNT DELETION
  // ============================================================

  /**
   * Delete user account (soft delete)
   */
  async deleteAccount(
    user: AuthenticatedUser,
    password: string,
    reason: string | undefined,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    // Verify password
    const userDoc = await this.userRepository.findByEmailWithPassword(user.email);
    if (!userDoc) {
      throw new NotFoundException('User not found');
    }

    const isPasswordValid = await verifyPassword(userDoc.password, password);
    if (!isPasswordValid) {
      throw new BadRequestException('Invalid password');
    }

    // Revoke all sessions and tokens
    await this.sessionRepository.revokeAllUserSessions(user.userId, 'account_deleted');
    await this.refreshTokenRepository.revokeAllUserTokens(user.userId, 'account_deleted');

    // Soft delete the user
    await this.userRepository.softDelete(user.userId);

    // Log audit event
    await this.logAudit('account_deleted', {
      userId: user.userId,
      deviceInfo,
      details: { reason },
      riskScore: 100,
    });
  }

  // ============================================================
  // ADMIN OPERATIONS
  // ============================================================

  /**
   * Admin: List all users
   */
  async adminListUsers(
    query: ListUsersQueryDto,
  ): Promise<AdminUsersListResponse> {
    const { page = 1, limit = 20, search, role, status, emailVerified } = query;

    // Build filter
    const filter: Record<string, any> = { isDeleted: false };

    if (search) {
      filter.$or = [
        { email: { $regex: search, $options: 'i' } },
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
      ];
    }

    if (role) filter.role = role;
    if (status) filter.status = status;
    if (emailVerified !== undefined) filter.emailVerified = emailVerified;

    // Get paginated results
    const result = await this.userRepository.findPaginated(filter, {
      page,
      limit,
      sort: { createdAt: -1 },
    });

    return {
      users: result.data.map((user) => this.toAdminUserResponse(user)),
      pagination: result.pagination,
    };
  }

  /**
   * Admin: Get user by ID
   */
  async adminGetUser(userId: string): Promise<AdminUserResponse> {
    const user = await this.userRepository.findById(userId);

    if (!user || user.isDeleted) {
      throw new NotFoundException('User not found');
    }

    return this.toAdminUserResponse(user);
  }

  /**
   * Admin: Create user
   */
  async adminCreateUser(
    dto: AdminCreateUserDto,
    adminUser: AuthenticatedUser,
    deviceInfo: RequestDeviceInfo,
  ): Promise<AdminUserResponse> {
    // Check if email is taken
    const existingUser = await this.userRepository.findByEmail(dto.email);
    if (existingUser) {
      throw new ConflictException('Email is already registered');
    }

    // Hash password
    const passwordHash = await hashPassword(dto.password);

    // Create user
    const user = await this.userRepository.create({
      email: dto.email.toLowerCase(),
      password: passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      role: dto.role || 'user',
      status: 'active',
      emailVerified: dto.emailVerified ?? false,
    } as any);

    // Log audit event
    await this.logAudit('admin_user_created', {
      userId: adminUser.userId,
      actorId: adminUser.userId,
      targetUserId: user._id.toString(),
      deviceInfo,
      details: { newUserEmail: dto.email, role: dto.role },
      riskScore: 30,
    });

    return this.toAdminUserResponse(user);
  }

  /**
   * Admin: Update user
   */
  async adminUpdateUser(
    userId: string,
    dto: AdminUpdateUserDto,
    adminUser: AuthenticatedUser,
    deviceInfo: RequestDeviceInfo,
  ): Promise<AdminUserResponse> {
    const user = await this.userRepository.findById(userId);

    if (!user || user.isDeleted) {
      throw new NotFoundException('User not found');
    }

    // Prevent self-demotion for super_admins
    if (
      userId === adminUser.userId &&
      dto.role &&
      dto.role !== 'super_admin' &&
      adminUser.role === 'super_admin'
    ) {
      throw new ForbiddenException('Cannot demote your own super_admin role');
    }

    // Update fields
    if (dto.firstName !== undefined) user.firstName = dto.firstName;
    if (dto.lastName !== undefined) user.lastName = dto.lastName;
    if (dto.role !== undefined) user.role = dto.role as any;
    if (dto.status !== undefined) user.status = dto.status as any;
    if (dto.emailVerified !== undefined) {
      user.emailVerified = dto.emailVerified;
      if (dto.emailVerified) user.emailVerifiedAt = new Date();
    }

    await user.save();

    // Log audit event
    await this.logAudit('admin_user_updated', {
      userId: adminUser.userId,
      actorId: adminUser.userId,
      targetUserId: userId,
      deviceInfo,
      details: { updatedFields: Object.keys(dto) },
      riskScore: 25,
    });

    return this.toAdminUserResponse(user);
  }

  /**
   * Admin: Delete user (soft delete)
   */
  async adminDeleteUser(
    userId: string,
    adminUser: AuthenticatedUser,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    // Prevent self-deletion
    if (userId === adminUser.userId) {
      throw new ForbiddenException('Cannot delete your own account via admin');
    }

    const user = await this.userRepository.findById(userId);

    if (!user || user.isDeleted) {
      throw new NotFoundException('User not found');
    }

    // Revoke all sessions and tokens
    await this.sessionRepository.revokeAllUserSessions(userId, 'admin_deleted');
    await this.refreshTokenRepository.revokeAllUserTokens(userId, 'admin_action');

    // Soft delete
    await this.userRepository.softDelete(userId);

    // Log audit event
    await this.logAudit('admin_user_deleted', {
      userId: adminUser.userId,
      actorId: adminUser.userId,
      targetUserId: userId,
      deviceInfo,
      details: { deletedUserEmail: user.email },
      riskScore: 50,
    });
  }

  /**
   * Admin: Unlock user account
   */
  async adminUnlockUser(
    userId: string,
    adminUser: AuthenticatedUser,
    deviceInfo: RequestDeviceInfo,
  ): Promise<void> {
    await this.userRepository.unlockAccount(userId);

    await this.logAudit('admin_user_unlocked', {
      userId: adminUser.userId,
      actorId: adminUser.userId,
      targetUserId: userId,
      deviceInfo,
      riskScore: 20,
    });
  }

  /**
   * Admin: Force logout user from all devices
   */
  async adminForceLogout(
    userId: string,
    adminUser: AuthenticatedUser,
    deviceInfo: RequestDeviceInfo,
  ): Promise<number> {
    const count = await this.sessionRepository.revokeAllUserSessions(
      userId,
      'admin_forced_logout',
    );
    await this.refreshTokenRepository.revokeAllUserTokens(userId, 'admin_action');

    await this.logAudit('admin_forced_logout', {
      userId: adminUser.userId,
      actorId: adminUser.userId,
      targetUserId: userId,
      deviceInfo,
      details: { revokedSessions: count },
      riskScore: 35,
    });

    return count;
  }

  // ============================================================
  // HELPER METHODS
  // ============================================================

  /**
   * Helper to log audit events with proper typing
   */
  private async logAudit(
    action:
      | 'profile_updated'
      | 'email_change_requested'
      | 'email_changed'
      | 'device_trusted'
      | 'device_trust_revoked'
      | 'device_blocked'
      | 'device_removed'
      | 'account_deleted'
      | 'admin_user_created'
      | 'admin_user_updated'
      | 'admin_user_deleted'
      | 'admin_user_unlocked'
      | 'admin_forced_logout',
    data: {
      userId: string;
      actorId?: string;
      targetUserId?: string;
      deviceInfo: RequestDeviceInfo;
      details?: Record<string, any>;
      riskScore?: number;
    },
  ): Promise<void> {
    await this.auditLogRepository.logEvent({
      userId: new Types.ObjectId(data.userId),
      actorId: data.actorId ? new Types.ObjectId(data.actorId) : undefined,
      targetUserId: data.targetUserId ? new Types.ObjectId(data.targetUserId) : undefined,
      action,
      deviceInfo: {
        userAgent: data.deviceInfo.userAgent,
        ip: data.deviceInfo.ip,
      },
      details: data.details,
      riskScore: data.riskScore,
    });
  }

  private toProfileResponse(user: any): UserProfileResponse {
    return {
      id: user._id.toString(),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      status: user.status,
      emailVerified: user.emailVerified,
      twoFactorEnabled: user.twoFactorAuth?.enabled || false,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
      lastActiveAt: user.lastActiveAt,
    };
  }

  private toDeviceResponse(device: any): TrustedDeviceResponse {
    return {
      id: device._id.toString(),
      fingerprint: device.fingerprint,
      name: device.name,
      device: {
        type: device.deviceInfo?.device,
        browser: device.deviceInfo?.browser,
        os: device.deviceInfo?.os,
      },
      lastIp: device.lastIp,
      trustStatus: device.trustStatus,
      trustedAt: device.trustedAt,
      trustedUntil: device.trustedUntil,
      lastSeenAt: device.lastSeenAt,
      loginCount: device.loginCount,
    };
  }

  private toAdminUserResponse(user: any): AdminUserResponse {
    return {
      id: user._id.toString(),
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      status: user.status,
      emailVerified: user.emailVerified,
      twoFactorEnabled: user.twoFactorAuth?.enabled || false,
      isLocked: user.lockout?.isLocked || false,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    };
  }
}