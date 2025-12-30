import * as crypto from 'crypto';

/**
 * Encryption configuration
 * 
 * AES-256-GCM is authenticated encryption:
 * - Provides confidentiality (encryption)
 * - Provides integrity (authentication tag)
 * - Prevents tampering
 */
const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;        // 128 bits
const AUTH_TAG_LENGTH = 16;  // 128 bits
const SALT_LENGTH = 32;      // 256 bits

/**
 * Encrypted data format
 */
interface EncryptedData {
  iv: string;       // Initialization vector (hex)
  data: string;     // Encrypted data (hex)
  tag: string;      // Authentication tag (hex)
}

/**
 * Derive encryption key from password/secret
 * Uses PBKDF2 for key derivation
 */
function deriveKey(secret: string, salt: Buffer): Buffer {
  return crypto.pbkdf2Sync(secret, salt, 100000, 32, 'sha256');
}

/**
 * Encrypt sensitive data
 * 
 * @param plaintext - Data to encrypt
 * @param encryptionKey - 32-character encryption key
 * @returns Encrypted string (base64 encoded JSON)
 * 
 * @example
 * ```typescript
 * const encrypted = encrypt('secret-totp-key', process.env.ENCRYPTION_KEY);
 * // Store encrypted in database
 * ```
 */
export function encrypt(plaintext: string, encryptionKey: string): string {
  if (!encryptionKey || encryptionKey.length !== 32) {
    throw new Error('Encryption key must be exactly 32 characters');
  }

  // Generate random IV and salt
  const iv = crypto.randomBytes(IV_LENGTH);
  const salt = crypto.randomBytes(SALT_LENGTH);

  // Derive key
  const key = deriveKey(encryptionKey, salt);

  // Create cipher
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);

  // Encrypt
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  // Get auth tag
  const tag = cipher.getAuthTag();

  // Combine salt + iv + tag + encrypted data
  const combined = Buffer.concat([salt, iv, tag, encrypted]);

  return combined.toString('base64');
}

/**
 * Decrypt encrypted data
 * 
 * @param encryptedData - Encrypted string (base64)
 * @param encryptionKey - 32-character encryption key
 * @returns Decrypted plaintext
 * 
 * @example
 * ```typescript
 * const secret = decrypt(storedEncrypted, process.env.ENCRYPTION_KEY);
 * ```
 */
export function decrypt(encryptedData: string, encryptionKey: string): string {
  if (!encryptionKey || encryptionKey.length !== 32) {
    throw new Error('Encryption key must be exactly 32 characters');
  }

  try {
    // Decode from base64
    const combined = Buffer.from(encryptedData, 'base64');

    // Extract parts
    const salt = combined.subarray(0, SALT_LENGTH);
    const iv = combined.subarray(SALT_LENGTH, SALT_LENGTH + IV_LENGTH);
    const tag = combined.subarray(
      SALT_LENGTH + IV_LENGTH,
      SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH,
    );
    const encrypted = combined.subarray(SALT_LENGTH + IV_LENGTH + AUTH_TAG_LENGTH);

    // Derive key
    const key = deriveKey(encryptionKey, salt);

    // Create decipher
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);

    // Decrypt
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);

    return decrypted.toString('utf8');
  } catch (error) {
    throw new Error('Decryption failed - invalid data or key');
  }
}

/**
 * Hash a value for comparison (not encryption)
 * Useful for token hashing in database
 */
export function hashValue(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

/**
 * Generate a secure random string
 * 
 * @param length - Length of string (default 32)
 * @returns Random hex string
 */
export function generateSecureToken(length: number = 32): string {
  return crypto.randomBytes(length).toString('hex');
}

/**
 * Generate a URL-safe random string
 * 
 * @param length - Length of string (default 32)
 * @returns URL-safe random string
 */
export function generateUrlSafeToken(length: number = 32): string {
  return crypto.randomBytes(length).toString('base64url');
}
