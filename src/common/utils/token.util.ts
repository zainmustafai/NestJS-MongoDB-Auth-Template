import { v4 as uuidv4 } from 'uuid';
import { generateSecureToken, generateUrlSafeToken, hashValue } from './encryption.util';

/**
 * Token pair (raw + hashed)
 * Send raw to user, store hashed in database
 */
export interface TokenPair {
  raw: string;       // Send to user
  hashed: string;    // Store in database
}

/**
 * Generate a token pair for auth tokens
 * (email verification, password reset, magic links)
 * 
 * @returns Object with raw token (for user) and hashed token (for DB)
 * 
 * @example
 * ```typescript
 * const { raw, hashed } = generateTokenPair();
 * // Send raw in email link: /verify?token=<raw>
 * // Store hashed in database
 * // When user clicks link, hash their token and compare
 * ```
 */
export function generateTokenPair(): TokenPair {
  const raw = generateUrlSafeToken(32);
  const hashed = hashValue(raw);
  return { raw, hashed };
}

/**
 * Verify a token against its hash
 * 
 * @param rawToken - Token from user
 * @param storedHash - Hash stored in database
 * @returns True if token matches
 */
export function verifyToken(rawToken: string, storedHash: string): boolean {
  const hashed = hashValue(rawToken);
  return hashed === storedHash;
}

/**
 * Generate a session ID
 */
export function generateSessionId(): string {
  return uuidv4();
}

/**
 * Generate a token family ID (for refresh token rotation)
 */
export function generateTokenFamily(): string {
  return uuidv4();
}

/**
 * Generate backup codes for 2FA
 * 
 * @param count - Number of codes (default 10)
 * @returns Array of backup codes
 */
export function generateBackupCodes(count: number = 10): string[] {
  const codes: string[] = [];
  for (let i = 0; i < count; i++) {
    // Generate 8-character alphanumeric code
    const code = generateSecureToken(4)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .substring(0, 8);
    codes.push(code);
  }
  return codes;
}

/**
 * Generate a device fingerprint from device info
 * 
 * @param deviceInfo - Device information object
 * @returns Hashed fingerprint
 */
export function generateDeviceFingerprint(deviceInfo: {
  userAgent: string;
  ip?: string;
  [key: string]: any;
}): string {
  // Combine stable device characteristics
  const fingerprintData = [
    deviceInfo.userAgent,
    // Don't include IP as it changes
    // Include other stable characteristics if available
  ].join('|');

  return hashValue(fingerprintData);
}

/**
 * Generate a verification code (6 digits)
 * For SMS/email verification
 */
export function generateVerificationCode(): string {
  const min = 100000;
  const max = 999999;
  const code = Math.floor(Math.random() * (max - min + 1)) + min;
  return code.toString();
}
