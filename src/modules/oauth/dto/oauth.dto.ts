/**
 * Google profile from OAuth
 */
export interface GoogleProfile {
  id: string;
  displayName: string;
  emails: { value: string; verified: boolean }[];
  photos: { value: string }[];
  name: {
    givenName: string;
    familyName: string;
  };
}

/**
 * OAuth user data (normalized)
 */
export interface OAuthUserData {
  provider: 'google';
  providerId: string;
  email: string;
  emailVerified: boolean;
  firstName?: string;
  lastName?: string;
  avatar?: string;
  accessToken: string;
  refreshToken?: string;
}

/**
 * OAuth callback response
 */
export interface OAuthCallbackResponse {
  user: {
    id: string;
    email: string;
    firstName?: string;
    lastName?: string;
    isNewUser: boolean;
  };
  tokens: {
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    tokenType: 'Bearer';
  };
}

/**
 * Linked accounts response
 */
export interface LinkedAccountsResponse {
  accounts: {
    provider: 'google';
    email: string;
    linkedAt: Date;
  }[];
}
