import * as argon2 from 'argon2';

/**
 * Argon2id configuration
 * 
 * Recommended settings for password hashing:
 * - Type: argon2id (hybrid, resistant to side-channel & GPU attacks)
 * - Memory: 64 MB
 * - Iterations: 3
 * - Parallelism: 4
 */
const ARGON2_OPTIONS: argon2.Options = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MB
  timeCost: 3,       // 3 iterations
  parallelism: 4,    // 4 threads
};

/**
 * Hash a password using Argon2id
 * 
 * @param password - Plain text password
 * @returns Hashed password string
 * 
 * @example
 * ```typescript
 * const hash = await hashPassword('myPassword123');
 * // $argon2id$v=19$m=65536,t=3,p=4$...
 * ```
 */
export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, ARGON2_OPTIONS);
}

/**
 * Verify a password against a hash
 * 
 * @param hash - Stored password hash
 * @param password - Plain text password to verify
 * @returns True if password matches
 * 
 * @example
 * ```typescript
 * const isValid = await verifyPassword(storedHash, 'myPassword123');
 * ```
 */
export async function verifyPassword(
  hash: string,
  password: string,
): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

/**
 * Check if a hash needs to be rehashed
 * (e.g., if we've updated our hashing parameters)
 * 
 * @param hash - Password hash to check
 * @returns True if hash should be regenerated
 */
export function needsRehash(hash: string): boolean {
  try {
    return argon2.needsRehash(hash, ARGON2_OPTIONS);
  } catch {
    return true;
  }
}
