import { IsString, Length, IsOptional, IsBoolean } from 'class-validator';

/**
 * Setup 2FA - Generate secret
 */
export interface Setup2FAResponse {
  secret: string;
  qrCodeUrl: string;
  backupCodes: string[];
  message: string;
}

/**
 * Verify 2FA setup DTO
 */
export class Verify2FASetupDto {
  @IsString()
  @Length(6, 6, { message: 'Code must be 6 digits' })
  code: string;

  @IsString()
  secret: string;
}

/**
 * Verify 2FA code DTO (for login)
 */
export class Verify2FACodeDto {
  @IsString()
  @Length(6, 6, { message: 'Code must be 6 digits' })
  code: string;
}

/**
 * Use backup code DTO
 */
export class UseBackupCodeDto {
  @IsString()
  @Length(8, 8, { message: 'Backup code must be 8 characters' })
  backupCode: string;
}

/**
 * Disable 2FA DTO
 */
export class Disable2FADto {
  @IsString()
  password: string;

  @IsOptional()
  @IsString()
  @Length(6, 6)
  code?: string;
}

/**
 * Regenerate backup codes DTO
 */
export class RegenerateBackupCodesDto {
  @IsString()
  password: string;

  @IsString()
  @Length(6, 6)
  code: string;
}

/**
 * 2FA Status response
 */
export interface TwoFactorStatusResponse {
  enabled: boolean;
  verifiedAt?: Date;
  backupCodesRemaining?: number;
}
