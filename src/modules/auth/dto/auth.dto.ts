import {
  IsEmail,
  IsString,
  MinLength,
  MaxLength,
  Matches,
  IsNotEmpty,
  Length,
} from 'class-validator';

/**
 * Refresh Token DTO
 */
export class RefreshTokenDto {
  @IsString()
  @IsNotEmpty()
  refreshToken: string;
}

/**
 * Forgot Password DTO
 * Request password reset email
 */
export class ForgotPasswordDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  email: string;
}

/**
 * Reset Password DTO
 * Complete password reset with token
 */
export class ResetPasswordDto {
  @IsString()
  @IsNotEmpty()
  token: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(72, { message: 'Password must not exceed 72 characters' })
  @Matches(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/,
    {
      message:
        'Password must contain at least 1 uppercase, 1 lowercase, 1 number, and 1 special character',
    },
  )
  newPassword: string;
}

/**
 * Change Password DTO
 * For authenticated users changing their password
 */
export class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  currentPassword: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  @MaxLength(72, { message: 'Password must not exceed 72 characters' })
  @Matches(
    /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]/,
    {
      message:
        'Password must contain at least 1 uppercase, 1 lowercase, 1 number, and 1 special character',
    },
  )
  newPassword: string;
}

/**
 * Verify Email DTO
 */
export class VerifyEmailDto {
  @IsString()
  @IsNotEmpty()
  token: string;
}

/**
 * Resend Verification DTO
 */
export class ResendVerificationDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  email: string;
}

/**
 * Magic Link Request DTO
 */
export class MagicLinkDto {
  @IsEmail({}, { message: 'Please provide a valid email address' })
  email: string;
}

/**
 * Magic Link Verify DTO
 */
export class MagicLinkVerifyDto {
  @IsString()
  @IsNotEmpty()
  token: string;
}
