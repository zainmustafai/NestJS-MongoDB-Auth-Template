import {
  IsEmail,
  IsString,
  IsOptional,
  Length,
  IsBoolean,
} from 'class-validator';

/**
 * Login DTO
 */
export class LoginDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  email: string;

  @IsString()
  password: string;

  @IsOptional()
  @IsString()
  @Length(6, 6, { message: '2FA code must be 6 digits' })
  twoFactorCode?: string;

  @IsOptional()
  @IsString()
  @Length(8, 8, { message: 'Backup code must be 8 characters' })
  backupCode?: string;

  @IsOptional()
  @IsBoolean()
  rememberDevice?: boolean;
}
