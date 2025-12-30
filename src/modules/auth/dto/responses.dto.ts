/**
 * Token pair returned after login
 */
export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;        // Access token expiry in seconds
  tokenType: 'Bearer';
}

/**
 * Login response
 */
export interface LoginResponse {
  user: UserResponse;
  tokens: AuthTokens;
  requiresTwoFactor?: boolean;
}

/**
 * User data in responses (safe, no sensitive data)
 */
export interface UserResponse {
  id: string;
  email: string;
  firstName?: string;
  lastName?: string;
  role: string;
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: Date;
}

/**
 * Register response
 */
export interface RegisterResponse {
  user: UserResponse;
  message: string;
}

/**
 * Token refresh response
 */
export interface RefreshResponse {
  tokens: AuthTokens;
}

/**
 * Session info for "Where you're logged in"
 */
export interface SessionInfo {
  id: string;
  device: string;
  browser?: string;
  os?: string;
  ip: string;
  location?: string;
  lastActive: Date;
  current: boolean;
}

/**
 * Generic success response
 */
export interface SuccessResponse {
  success: boolean;
  message: string;
}
