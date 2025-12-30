import { IsString, IsOptional, IsNumber, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

/**
 * Session response - what we return to the client
 */
export interface SessionResponse {
  id: string;
  sessionId: string;
  device: {
    type?: string;
    browser?: string;
    os?: string;
    userAgent: string;
  };
  location?: {
    ip: string;
    city?: string;
    country?: string;
  };
  lastActiveAt: Date;
  createdAt: Date;
  expiresAt: Date;
  isCurrent: boolean;
  status: 'active' | 'expired' | 'revoked';
}

/**
 * Sessions list response
 */
export interface SessionsListResponse {
  sessions: SessionResponse[];
  total: number;
  currentSessionId?: string;
}

/**
 * Revoke session DTO
 */
export class RevokeSessionDto {
  @IsString()
  sessionId: string;
}

/**
 * Revoke multiple sessions DTO
 */
export class RevokeSessionsDto {
  @IsString({ each: true })
  sessionIds: string[];
}

/**
 * Sessions query DTO (for pagination/filtering)
 */
export class SessionsQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(50)
  limit?: number = 10;

  @IsOptional()
  @IsString()
  status?: 'active' | 'expired' | 'revoked' | 'all';
}

/**
 * Login history entry
 */
export interface LoginHistoryEntry {
  id: string;
  status: 'success' | 'failed_password' | 'failed_2fa' | 'account_locked' | 'account_not_found' | 'rate_limited';
  device: {
    type?: string;
    browser?: string;
    os?: string;
    ip: string;
  };
  timestamp: Date;
  failureReason?: string;
}

/**
 * Login history response
 */
export interface LoginHistoryResponse {
  entries: LoginHistoryEntry[];
  total: number;
  page: number;
  limit: number;
}

/**
 * Security overview response
 */
export interface SecurityOverviewResponse {
  activeSessions: number;
  totalLoginAttempts: number;
  failedLoginAttempts: number;
  lastSuccessfulLogin?: Date;
  lastFailedLogin?: Date;
  accountCreated: Date;
  passwordLastChanged?: Date;
  twoFactorEnabled: boolean;
  trustedDevices: number;
}