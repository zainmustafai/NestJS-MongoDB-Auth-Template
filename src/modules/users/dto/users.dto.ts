import {
  IsEmail,
  IsString,
  IsOptional,
  MinLength,
  MaxLength,
  IsEnum,
  IsBoolean,
  IsNumber,
  Min,
  Max,
} from 'class-validator';
import { Type } from 'class-transformer';

// ============================================================
// PROFILE DTOs
// ============================================================

/**
 * Update profile DTO
 */
export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  lastName?: string;
}

/**
 * Update email DTO (requires password confirmation)
 */
export class UpdateEmailDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  newEmail: string;

  @IsString()
  password: string;
}

/**
 * User profile response
 */
export interface UserProfileResponse {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role: string;
  status: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: Date;
  lastLoginAt?: Date;
  lastActiveAt?: Date;
}

// ============================================================
// TRUSTED DEVICES DTOs
// ============================================================

/**
 * Trusted device response
 */
export interface TrustedDeviceResponse {
  id: string;
  fingerprint: string;
  name?: string;
  device: {
    type?: string;
    browser?: string;
    os?: string;
  };
  lastIp: string;
  trustStatus: 'pending' | 'trusted' | 'blocked';
  trustedAt?: Date;
  trustedUntil?: Date;
  lastSeenAt: Date;
  loginCount: number;
}

/**
 * Update device name DTO
 */
export class UpdateDeviceNameDto {
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  name: string;
}

/**
 * Trust device DTO
 */
export class TrustDeviceDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(365)
  trustDays?: number; // How many days to trust (default: 30)
}

// ============================================================
// ADMIN DTOs
// ============================================================

/**
 * Admin: List users query
 */
export class ListUsersQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 20;

  @IsOptional()
  @IsString()
  search?: string;

  @IsOptional()
  @IsEnum(['user', 'admin', 'super_admin'])
  role?: string;

  @IsOptional()
  @IsEnum(['pending', 'active', 'suspended', 'deactivated'])
  status?: string;

  @IsOptional()
  @IsBoolean()
  @Type(() => Boolean)
  emailVerified?: boolean;
}

/**
 * Admin: Update user DTO
 */
export class AdminUpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  lastName?: string;

  @IsOptional()
  @IsEnum(['user', 'admin', 'super_admin'])
  role?: string;

  @IsOptional()
  @IsEnum(['pending', 'active', 'suspended', 'deactivated'])
  status?: string;

  @IsOptional()
  @IsBoolean()
  emailVerified?: boolean;
}

/**
 * Admin: Create user DTO
 */
export class AdminCreateUserDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  firstName?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(50)
  lastName?: string;

  @IsOptional()
  @IsEnum(['user', 'admin', 'super_admin'])
  role?: string;

  @IsOptional()
  @IsBoolean()
  emailVerified?: boolean;
}

/**
 * Admin: User list response
 */
export interface AdminUserResponse {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role: string;
  status: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  isLocked: boolean;
  createdAt: Date;
  lastLoginAt?: Date;
}

/**
 * Admin: Users list response
 */
export interface AdminUsersListResponse {
  users: AdminUserResponse[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

// ============================================================
// ACCOUNT DELETION
// ============================================================

/**
 * Delete account DTO
 */
export class DeleteAccountDto {
  @IsString()
  password: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;

  @IsBoolean()
  confirmDeletion: boolean;
}
