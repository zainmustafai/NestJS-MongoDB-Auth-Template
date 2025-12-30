/**
 * Metadata keys for decorators
 */
export const METADATA_KEYS = {
  PUBLIC: 'isPublic',
  ROLES: 'roles',
  PERMISSIONS: 'permissions',
  SKIP_THROTTLE: 'skipThrottle',
} as const;

/**
 * Request context keys
 */
export const REQUEST_CONTEXT = {
  USER: 'user',
  SESSION: 'session',
  REQUEST_ID: 'requestId',
  DEVICE_INFO: 'deviceInfo',
} as const;

/**
 * Auth-related constants
 */
export const AUTH = {
  // Token types
  TOKEN_TYPE_BEARER: 'Bearer',
  
  // Header names
  HEADER_AUTHORIZATION: 'authorization',
  HEADER_REFRESH_TOKEN: 'x-refresh-token',
  HEADER_REQUEST_ID: 'x-request-id',
  HEADER_DEVICE_ID: 'x-device-id',
  
  // Cookie names
  COOKIE_ACCESS_TOKEN: 'access_token',
  COOKIE_REFRESH_TOKEN: 'refresh_token',
} as const;

/**
 * Pagination defaults
 */
export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  MAX_LIMIT: 100,
} as const;

/**
 * Rate limiting tiers
 */
export const RATE_LIMITS = {
  // Auth endpoints (stricter)
  AUTH: {
    ttl: 60,
    limit: 10,
  },
  // General API
  API: {
    ttl: 60,
    limit: 100,
  },
  // Sensitive operations
  SENSITIVE: {
    ttl: 60,
    limit: 5,
  },
} as const;
