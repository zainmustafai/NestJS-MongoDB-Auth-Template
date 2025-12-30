# 🔐 NestJS Enterprise Authentication System
## Complete Technical Reference & Architecture Guide

---

# Table of Contents

1. [Introduction](#1-introduction)
2. [Architecture Overview](#2-architecture-overview)
3. [Technology Stack](#3-technology-stack)
4. [Project Structure](#4-project-structure)
5. [Configuration Module](#5-configuration-module)
6. [Database Layer](#6-database-layer)
7. [Common Utilities](#7-common-utilities)
8. [Authentication Module](#8-authentication-module)
9. [Token Management](#9-token-management)
10. [Sessions Module](#10-sessions-module)
11. [Two-Factor Authentication](#11-two-factor-authentication)
12. [Users Module](#12-users-module)
13. [OAuth Module](#13-oauth-module)
14. [Email Service](#14-email-service)
15. [Security Deep Dive](#15-security-deep-dive)
16. [API Reference](#16-api-reference)
17. [Error Handling](#17-error-handling)
18. [Testing Strategies](#18-testing-strategies)
19. [Deployment Considerations](#19-deployment-considerations)
20. [Troubleshooting](#20-troubleshooting)

---

# 1. Introduction

## 1.1 What Is This System?

This is a **production-ready authentication system** built with NestJS, designed to handle:

- User registration and login
- JWT-based authentication with token rotation
- Multi-device session management
- Two-factor authentication (TOTP)
- OAuth social login (Google)
- Password management (reset, change, history)
- Email verification
- Device trust management
- Admin user management
- Comprehensive audit logging

## 1.2 Why Build Custom Authentication?

| Reason | Explanation |
|--------|-------------|
| **Full Control** | Every security decision is yours |
| **No Vendor Lock-in** | Not dependent on Auth0, Firebase, etc. |
| **Cost Efficiency** | No per-user pricing at scale |
| **Customization** | Tailor to exact business requirements |
| **Data Ownership** | All user data stays in your database |
| **Learning** | Deep understanding of auth mechanics |

## 1.3 Design Philosophy

This system follows these core principles:

1. **Security First** - Every feature considers attack vectors
2. **Separation of Concerns** - Each module has one responsibility
3. **Repository Pattern** - Data access abstracted from business logic
4. **Type Safety** - Full TypeScript with strict mode
5. **Testability** - Dependency injection enables easy mocking
6. **Auditability** - Every security action is logged

---

# 2. Architecture Overview

## 2.1 High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        CLIENT                                │
│              (Web App, Mobile App, API Consumer)            │
└─────────────────────────┬───────────────────────────────────┘
                          │ HTTPS
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                     API GATEWAY                              │
│         (Rate Limiting, CORS, Security Headers)             │
└─────────────────────────┬───────────────────────────────────┘
                          │
                          ▼
┌─────────────────────────────────────────────────────────────┐
│                    NESTJS APPLICATION                        │
│  ┌─────────────────────────────────────────────────────┐    │
│  │                    GLOBAL LAYER                      │    │
│  │  • Guards (JWT, Roles)                              │    │
│  │  • Interceptors (Logging, Transform, Timeout)       │    │
│  │  • Filters (Exception Handling)                     │    │
│  │  • Pipes (Validation)                               │    │
│  └─────────────────────────────────────────────────────┘    │
│                          │                                   │
│  ┌───────────┬───────────┼───────────┬───────────┐         │
│  ▼           ▼           ▼           ▼           ▼         │
│ ┌───┐      ┌───┐      ┌───┐      ┌───┐      ┌───┐         │
│ │Auth│     │User│     │Sess│     │2FA│      │OAuth│        │
│ │Mod │     │Mod │     │Mod │     │Mod│      │Mod │         │
│ └─┬─┘      └─┬─┘      └─┬─┘      └─┬─┘      └─┬─┘         │
│   │          │          │          │          │            │
│   └──────────┴──────────┴──────────┴──────────┘            │
│                          │                                   │
│  ┌─────────────────────────────────────────────────────┐    │
│  │                  REPOSITORY LAYER                    │    │
│  │  UserRepo │ SessionRepo │ TokenRepo │ AuditRepo     │    │
│  └─────────────────────────────────────────────────────┘    │
│                          │                                   │
└──────────────────────────┼──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│                       MONGODB                                │
│  Users │ Sessions │ RefreshTokens │ AuditLogs │ Devices    │
└─────────────────────────────────────────────────────────────┘
```

## 2.2 Request Flow

Every authenticated request follows this path:

```
1. Request arrives
       │
       ▼
2. Global Pipes ──────────► Validate DTO (class-validator)
       │
       ▼
3. Guards ────────────────► JwtAuthGuard extracts & validates token
       │                    RolesGuard checks permissions
       ▼
4. Interceptors (Pre) ────► LoggingInterceptor logs request
       │                    TimeoutInterceptor sets deadline
       ▼
5. Controller ────────────► Route handler receives request
       │
       ▼
6. Service ───────────────► Business logic executes
       │
       ▼
7. Repository ────────────► Database operations
       │
       ▼
8. Interceptors (Post) ───► TransformInterceptor wraps response
       │
       ▼
9. Response sent
```

## 2.3 Module Dependency Graph

```
AppModule
    │
    ├── AppConfigModule (Global)
    │       └── Provides: AppConfigService
    │
    ├── DatabaseModule (Global)
    │       └── Provides: All Repositories
    │
    ├── MailModule (Global)
    │       └── Provides: MailService
    │
    ├── AuthModule
    │       ├── Depends: TokenService, MailService
    │       └── Provides: AuthService, TokenService
    │
    ├── SessionsModule
    │       └── Depends: Repositories only
    │
    ├── TwoFactorModule
    │       └── Depends: Repositories only
    │
    ├── UsersModule
    │       └── Depends: MailService
    │
    └── OAuthModule
            └── Depends: AuthModule, MailModule
```

---

# 3. Technology Stack

## 3.1 Core Technologies

| Technology | Version | Purpose |
|------------|---------|---------|
| **NestJS** | 10.x | Application framework |
| **TypeScript** | 5.x | Type-safe JavaScript |
| **MongoDB** | 7.x | Document database |
| **Mongoose** | 8.x | MongoDB ODM |
| **Passport.js** | 0.7.x | Authentication middleware |

## 3.2 Security Libraries

| Library | Purpose | Why This One? |
|---------|---------|---------------|
| **argon2** | Password hashing | Winner of Password Hashing Competition, memory-hard |
| **@nestjs/jwt** | JWT operations | NestJS integration, wraps jsonwebtoken |
| **passport-jwt** | JWT strategy | Industry standard for JWT auth |
| **passport-google-oauth20** | Google OAuth | Official Google strategy |
| **otplib** | TOTP generation | Well-maintained, RFC 6238 compliant |

## 3.3 Utility Libraries

| Library | Purpose |
|---------|---------|
| **class-validator** | DTO validation with decorators |
| **class-transformer** | Object transformation |
| **nodemailer** | Email sending |
| **joi** | Environment validation |
| **uuid** | UUID generation |

## 3.4 Why MongoDB?

We chose MongoDB for this auth system because:

1. **Flexible Schema** - User profiles vary; embedded documents work well
2. **Session Storage** - Document model fits session data naturally
3. **Horizontal Scaling** - Sharding for high-traffic applications
4. **TTL Indexes** - Automatic token/session expiration
5. **Aggregation** - Powerful for audit log analytics

> ⚠️ **Note:** This architecture works with PostgreSQL too. The repository pattern makes swapping databases straightforward.

## 3.5 Why Argon2 Over Bcrypt?

| Factor | Argon2 | Bcrypt |
|--------|--------|--------|
| **Memory Hardness** | Yes (configurable) | No |
| **GPU Resistance** | Excellent | Good |
| **PHC Winner** | Yes (2015) | No |
| **Parallelism** | Configurable | Fixed |
| **Modern** | 2015+ | 1999 |

Argon2id (hybrid mode) provides:
- Protection against GPU attacks (memory-hard)
- Protection against side-channel attacks
- Future-proof security margins

---

# 4. Project Structure

## 4.1 Directory Layout

```
src/
├── common/                    # Shared utilities
│   ├── constants/            # App-wide constants
│   │   └── index.ts
│   ├── decorators/           # Custom decorators
│   │   ├── current-user.decorator.ts
│   │   ├── device-info.decorator.ts
│   │   ├── public.decorator.ts
│   │   └── roles.decorator.ts
│   ├── filters/              # Exception filters
│   │   ├── all-exceptions.filter.ts
│   │   └── http-exception.filter.ts
│   ├── guards/               # Route guards
│   │   ├── jwt-auth.guard.ts
│   │   └── roles.guard.ts
│   ├── interceptors/         # Request/response interceptors
│   │   ├── logging.interceptor.ts
│   │   ├── timeout.interceptor.ts
│   │   └── transform-response.interceptor.ts
│   └── utils/                # Helper functions
│       ├── date.util.ts
│       ├── encryption.util.ts
│       ├── hashing.util.ts
│       └── token.util.ts
│
├── config/                    # Configuration
│   ├── app.config.ts
│   ├── database.config.ts
│   ├── jwt.config.ts
│   ├── mail.config.ts
│   ├── oauth.config.ts
│   ├── redis.config.ts
│   ├── security.config.ts
│   ├── env.validation.ts     # Joi schema
│   ├── config.service.ts     # Unified config access
│   └── config.module.ts
│
├── database/                  # Data layer
│   ├── schemas/              # Mongoose schemas
│   │   ├── user.schema.ts
│   │   ├── session.schema.ts
│   │   ├── refresh-token.schema.ts
│   │   ├── auth-token.schema.ts
│   │   ├── login-attempt.schema.ts
│   │   ├── audit-log.schema.ts
│   │   ├── user-device.schema.ts
│   │   └── oauth-account.schema.ts
│   ├── repositories/         # Data access
│   │   ├── base.repository.ts
│   │   ├── user.repository.ts
│   │   ├── session.repository.ts
│   │   └── [other repos...]
│   └── database.module.ts
│
├── modules/                   # Feature modules
│   ├── auth/
│   │   ├── dto/
│   │   ├── strategies/
│   │   ├── services/
│   │   ├── controllers/
│   │   └── auth.module.ts
│   ├── sessions/
│   ├── two-factor/
│   ├── users/
│   ├── oauth/
│   └── mail/
│
├── app.module.ts
└── main.ts
```

## 4.2 File Naming Conventions

| Type | Convention | Example |
|------|------------|---------|
| Module | `{name}.module.ts` | `auth.module.ts` |
| Controller | `{name}.controller.ts` | `auth.controller.ts` |
| Service | `{name}.service.ts` | `auth.service.ts` |
| Repository | `{name}.repository.ts` | `user.repository.ts` |
| Schema | `{name}.schema.ts` | `user.schema.ts` |
| DTO | `{name}.dto.ts` | `register.dto.ts` |
| Guard | `{name}.guard.ts` | `jwt-auth.guard.ts` |
| Decorator | `{name}.decorator.ts` | `current-user.decorator.ts` |
| Util | `{name}.util.ts` | `hashing.util.ts` |

## 4.3 Barrel Exports (index.ts)

Every directory has an `index.ts` that re-exports its contents:

```typescript
// src/common/index.ts
export * from './decorators';
export * from './guards';
export * from './filters';
export * from './interceptors';
export * from './utils';
export * from './constants';
```

**Benefits:**
- Clean imports: `import { JwtAuthGuard, CurrentUser } from '../common'`
- Encapsulation: Internal structure can change without breaking imports
- IDE autocomplete works better

---

# 5. Configuration Module

## 5.1 Why a Config Module?

Configuration in NestJS should be:

1. **Type-safe** - No `process.env.PORT` everywhere
2. **Validated** - Fail fast on missing/invalid values
3. **Centralized** - One place to find all settings
4. **Testable** - Easy to mock in tests

## 5.2 Environment Validation

**File:** `src/config/env.validation.ts`

We use Joi to validate environment variables at startup:

```typescript
export const envValidationSchema = Joi.object({
  // App
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().default(3000),
  
  // JWT - MUST be at least 32 characters
  JWT_ACCESS_SECRET: Joi.string().min(32).required(),
  JWT_REFRESH_SECRET: Joi.string().min(32).required(),
  
  // Security
  HASH_ROUNDS: Joi.number().min(10).max(14).default(12),
  LOCKOUT_ATTEMPTS: Joi.number().default(5),
  
  // ... more validations
});
```

**Why Joi?**
- Declarative schema definition
- Rich validation rules
- Clear error messages
- Default values support

## 5.3 Config Files Structure

Each config area has its own file:

| File | Contains |
|------|----------|
| `app.config.ts` | PORT, APP_NAME, APP_URL, API_PREFIX |
| `database.config.ts` | DATABASE_URL |
| `jwt.config.ts` | Secrets, expiration times, issuer |
| `security.config.ts` | Hash rounds, lockout settings, rate limits |
| `mail.config.ts` | SMTP settings |
| `oauth.config.ts` | Google OAuth credentials |
| `redis.config.ts` | Redis connection (for future caching) |

## 5.4 AppConfigService

**File:** `src/config/config.service.ts`

Single service that exposes all configuration:

```typescript
@Injectable()
export class AppConfigService {
  constructor(private configService: ConfigService) {}

  get app() {
    return {
      name: this.configService.get<string>('APP_NAME'),
      url: this.configService.get<string>('APP_URL'),
      port: this.configService.get<number>('PORT'),
      // ...
    };
  }

  get jwt() {
    return {
      accessSecret: this.configService.get<string>('JWT_ACCESS_SECRET'),
      accessExpiresIn: this.configService.get<string>('JWT_ACCESS_EXPIRES_IN'),
      // ...
    };
  }

  // More getters: security, mail, oauth, database
}
```

**Usage in services:**

```typescript
@Injectable()
export class AuthService {
  constructor(private config: AppConfigService) {}

  someMethod() {
    const expiresIn = this.config.jwt.accessExpiresIn; // Type-safe!
  }
}
```

## 5.5 Required Environment Variables

```env
# Application
NODE_ENV=development
PORT=3000
APP_NAME=AuthSystem
APP_URL=http://localhost:3000
API_PREFIX=api/v1

# Database
DATABASE_URL=mongodb://localhost:27017/auth_system

# JWT (min 32 characters each!)
JWT_ACCESS_SECRET=your-super-secret-access-key-min-32-chars
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_SECRET=your-super-secret-refresh-key-min-32-chars
JWT_REFRESH_EXPIRES_IN=7d
JWT_ISSUER=auth-system

# Security
HASH_ROUNDS=12
LOCKOUT_ATTEMPTS=5
LOCKOUT_DURATION_MINUTES=15
ENCRYPTION_KEY=your-32-character-encryption-key

# Email (optional in dev)
MAIL_HOST=smtp.example.com
MAIL_PORT=587
MAIL_USER=
MAIL_PASSWORD=
MAIL_FROM=noreply@example.com

# Google OAuth (optional)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_CALLBACK_URL=http://localhost:3000/api/v1/oauth/google/callback
```

---

# 6. Database Layer

## 6.1 Schema Design Philosophy

Our schemas follow these principles:

1. **Embed when possible** - Related data that's accessed together
2. **Reference for shared data** - Users referenced by sessions, not embedded
3. **Index strategically** - Based on query patterns
4. **Use TTL indexes** - Automatic cleanup for tokens/sessions
5. **Soft delete** - Never lose user data permanently

## 6.2 Schema Overview

### Users Collection

```typescript
{
  _id: ObjectId,
  email: String,              // Unique, lowercase
  password: String,           // Argon2 hash (excluded by default)
  firstName: String,
  lastName: String,
  role: 'user' | 'admin' | 'super_admin',
  status: 'pending' | 'active' | 'suspended' | 'deactivated',
  
  // Email verification
  emailVerified: Boolean,
  emailVerifiedAt: Date,
  
  // 2FA (embedded)
  twoFactorAuth: {
    enabled: Boolean,
    secret: String,           // AES-256 encrypted
    verifiedAt: Date,
    backupCodes: [String],    // SHA-256 hashed
  },
  
  // Account lockout (embedded)
  lockout: {
    failedAttempts: Number,
    lastFailedAt: Date,
    lockedUntil: Date,
    isLocked: Boolean,
  },
  
  // Password history (embedded array)
  passwordHistory: [{
    hash: String,
    changedAt: Date,
  }],
  
  // Soft delete
  isDeleted: Boolean,
  deletedAt: Date,
  
  // Timestamps
  createdAt: Date,
  updatedAt: Date,
  lastLoginAt: Date,
  lastActiveAt: Date,
  passwordChangedAt: Date,
}

// Indexes
{ email: 1 }                  // Unique, for login lookups
{ status: 1, isDeleted: 1 }   // For active user queries
{ role: 1 }                   // For admin queries
```

### Sessions Collection

```typescript
{
  _id: ObjectId,
  userId: ObjectId,           // Reference to User
  
  // Device info (embedded)
  deviceInfo: {
    userAgent: String,
    ip: String,
    device: String,           // Parsed: "Desktop", "Mobile"
    browser: String,          // Parsed: "Chrome 120"
    os: String,               // Parsed: "Windows 11"
  },
  
  // Location (embedded)
  location: {
    country: String,
    city: String,
    timezone: String,
  },
  
  status: 'active' | 'revoked' | 'expired',
  revokedAt: Date,
  revokedReason: String,
  
  expiresAt: Date,            // TTL index target
  lastActiveAt: Date,
  
  createdAt: Date,
  updatedAt: Date,
}

// Indexes
{ userId: 1, status: 1 }      // List user's active sessions
{ expiresAt: 1 }, { expireAfterSeconds: 0 }  // TTL auto-delete
```

### Refresh Tokens Collection

```typescript
{
  _id: ObjectId,
  userId: ObjectId,
  sessionId: ObjectId,        // Links to session
  
  token: String,              // SHA-256 hash of actual token
  familyId: String,           // UUID for rotation tracking
  
  isUsed: Boolean,            // Marked true after rotation
  isRevoked: Boolean,
  revokedAt: Date,
  revokedReason: String,
  
  expiresAt: Date,            // TTL index
  createdAt: Date,
}

// Indexes
{ token: 1 }                  // Token lookup
{ familyId: 1 }               // Family invalidation
{ userId: 1 }                 // Revoke all user tokens
{ expiresAt: 1 }, { expireAfterSeconds: 0 }  // TTL
```

### Auth Tokens Collection

Used for email verification, password reset, email change:

```typescript
{
  _id: ObjectId,
  userId: ObjectId,
  
  token: String,              // SHA-256 hash
  type: 'email_verification' | 'password_reset' | 'email_change' | 'magic_link',
  
  isUsed: Boolean,
  usedAt: Date,
  
  metadata: Mixed,            // Type-specific data (e.g., newEmail)
  
  expiresAt: Date,            // TTL index
  createdAt: Date,
}
```

### Login Attempts Collection

For rate limiting and analytics:

```typescript
{
  _id: ObjectId,
  
  email: String,              // Attempted email (may not exist)
  userId: ObjectId,           // If user exists
  
  ip: String,
  userAgent: String,
  
  status: 'success' | 'failed_password' | 'failed_2fa' | 'account_locked' | 'rate_limited',
  failureReason: String,
  
  deviceInfo: { ... },
  location: { ... },
  
  createdAt: Date,            // TTL for cleanup
}

// Indexes
{ ip: 1, createdAt: -1 }      // Rate limit by IP
{ email: 1, createdAt: -1 }   // Rate limit by email
{ userId: 1, createdAt: -1 }  // User login history
```

### Audit Logs Collection

Immutable security event log:

```typescript
{
  _id: ObjectId,
  
  userId: ObjectId,           // User affected
  actorId: ObjectId,          // Who performed action (for admin actions)
  targetUserId: ObjectId,     // For admin actions on other users
  
  action: String,             // e.g., 'login_success', 'password_changed'
  
  deviceInfo: { ... },
  
  details: Mixed,             // Action-specific data
  
  riskScore: Number,          // 0-100
  riskLevel: 'low' | 'medium' | 'high' | 'critical',
  
  success: Boolean,
  errorMessage: String,
  
  requestId: String,          // Correlation ID
  sessionId: String,
  
  createdAt: Date,
}

// Indexes
{ userId: 1, createdAt: -1 }  // User timeline
{ action: 1, createdAt: -1 }  // Action queries
{ riskLevel: 1, createdAt: -1 } // Security monitoring
```

### User Devices Collection

Trusted device management:

```typescript
{
  _id: ObjectId,
  userId: ObjectId,
  
  fingerprint: String,        // Generated from device characteristics
  name: String,               // User-given name "My MacBook"
  
  deviceInfo: {
    device: String,
    browser: String,
    os: String,
  },
  
  lastIp: String,
  
  trustStatus: 'pending' | 'trusted' | 'blocked',
  trustedAt: Date,
  trustedUntil: Date,         // Trust expiration
  
  loginCount: Number,
  lastSeenAt: Date,
  
  createdAt: Date,
  updatedAt: Date,
}

// Indexes
{ userId: 1, fingerprint: 1 } // Unique device per user
{ userId: 1, trustStatus: 1 } // List trusted devices
```

### OAuth Accounts Collection

Social login connections:

```typescript
{
  _id: ObjectId,
  userId: ObjectId,
  
  provider: 'google',         // Extendable for github, apple, etc.
  providerId: String,         // Google's user ID
  
  email: String,              // Email from provider
  name: String,
  avatar: String,
  
  accessToken: String,        // Provider's access token
  refreshToken: String,       // Provider's refresh token
  tokenExpiresAt: Date,
  
  scopes: [String],           // Granted scopes
  raw: Mixed,                 // Raw profile data
  
  lastUsedAt: Date,
  createdAt: Date,
  updatedAt: Date,
}

// Indexes
{ provider: 1, providerId: 1 } // Unique per provider
{ userId: 1 }                  // User's linked accounts
```

## 6.3 Repository Pattern

### Why Repositories?

1. **Abstraction** - Business logic doesn't know about Mongoose
2. **Testability** - Mock repositories, not database
3. **Reusability** - Common operations in base class
4. **Type Safety** - Consistent return types

### Base Repository

**File:** `src/database/repositories/base.repository.ts`

Provides common CRUD operations:

```typescript
export abstract class BaseRepository<T> {
  constructor(protected readonly model: Model<T>) {}

  async create(data: Partial<T>): Promise<T>;
  async findById(id: string): Promise<T | null>;
  async findOne(filter: FilterQuery<T>): Promise<T | null>;
  async find(filter: FilterQuery<T>): Promise<T[]>;
  async updateById(id: string, update: UpdateQuery<T>): Promise<T | null>;
  async deleteById(id: string): Promise<boolean>;
  async exists(filter: FilterQuery<T>): Promise<boolean>;
  async count(filter: FilterQuery<T>): Promise<number>;
  async findPaginated(filter, options): Promise<PaginatedResult<T>>;
  
  // Helper to convert string to ObjectId
  protected toObjectId(id: string | Types.ObjectId): Types.ObjectId;
}
```

### Specialized Repositories

Each entity has specific methods:

```typescript
// UserRepository
async findByEmail(email: string): Promise<User | null>;
async findByEmailWithPassword(email: string): Promise<User | null>;
async findActiveById(id: string): Promise<User | null>;
async incrementFailedAttempts(id: string): Promise<void>;
async lockAccount(id: string, until: Date): Promise<void>;
async unlockAccount(id: string): Promise<void>;
async updatePassword(id: string, hash: string): Promise<void>;
async addPasswordToHistory(id: string, hash: string): Promise<void>;

// SessionRepository
async createSession(data): Promise<Session>;
async revokeSession(id: string, reason: string): Promise<boolean>;
async revokeAllUserSessions(userId: string, reason: string): Promise<number>;
async getActiveSessions(userId: string): Promise<Session[]>;
async updateActivity(id: string): Promise<void>;

// RefreshTokenRepository
async findValidToken(hashedToken: string): Promise<RefreshToken | null>;
async markAsUsed(id: string): Promise<void>;
async revokeByFamily(familyId: string): Promise<number>;
async revokeAllUserTokens(userId: string): Promise<number>;
```

---

# 7. Common Utilities

## 7.1 Custom Decorators

### @CurrentUser()

Extracts the authenticated user from the request:

```typescript
// Definition
export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser;
    return data ? user?.[data] : user;
  },
);

// Usage
@Get('profile')
async getProfile(@CurrentUser() user: AuthenticatedUser) {
  return this.usersService.getProfile(user);
}

// Get specific property
@Get('role')
async getRole(@CurrentUser('role') role: string) {
  return { role };
}
```

### @DeviceInfo()

Extracts device information from request headers:

```typescript
// What it extracts
interface RequestDeviceInfo {
  userAgent: string;      // Raw User-Agent header
  ip: string;             // Client IP (handles proxies)
  fingerprint?: string;   // X-Device-ID header
  device?: string;        // Parsed device type
  browser?: string;       // Parsed browser
  os?: string;            // Parsed OS
}

// Usage
@Post('login')
async login(
  @Body() dto: LoginDto,
  @DeviceInfo() deviceInfo: RequestDeviceInfo,
) {
  return this.authService.login(dto, deviceInfo);
}
```

### @Public()

Marks routes as publicly accessible (no JWT required):

```typescript
// Definition
export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

// Usage
@Public()
@Post('register')
async register(@Body() dto: RegisterDto) {
  return this.authService.register(dto);
}
```

### @Roles()

Sets required roles for a route:

```typescript
// Definition
export const ROLES_KEY = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

// Usage
@Roles('admin', 'super_admin')
@Get('users')
async listUsers() {
  return this.usersService.adminListUsers();
}
```

## 7.2 Guards

### JwtAuthGuard

Validates JWT tokens on protected routes:

```typescript
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    // Check if route is marked @Public()
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      IS_PUBLIC_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (isPublic) {
      return true; // Skip authentication
    }

    return super.canActivate(context);
  }
}
```

### RolesGuard

Checks user role against required roles:

```typescript
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<string[]>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredRoles) {
      return true; // No roles required
    }

    const { user } = context.switchToHttp().getRequest();
    return requiredRoles.includes(user.role);
  }
}
```

## 7.3 Interceptors

### LoggingInterceptor

Logs all requests with timing:

```typescript
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest();
    const { method, url } = request;
    const now = Date.now();

    return next.handle().pipe(
      tap(() => {
        const response = context.switchToHttp().getResponse();
        const delay = Date.now() - now;
        this.logger.log(
          `${method} ${url} ${response.statusCode} - ${delay}ms`,
        );
      }),
    );
  }
}
```

### TransformResponseInterceptor

Wraps all responses in consistent format:

```typescript
// Before
{ "id": "123", "email": "user@example.com" }

// After
{
  "success": true,
  "data": { "id": "123", "email": "user@example.com" },
  "timestamp": "2024-01-15T10:30:00.000Z"
}
```

### TimeoutInterceptor

Cancels long-running requests:

```typescript
@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  constructor(private readonly timeout: number = 30000) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      timeout(this.timeout),
      catchError(err => {
        if (err instanceof TimeoutError) {
          throw new RequestTimeoutException('Request timed out');
        }
        throw err;
      }),
    );
  }
}
```

## 7.4 Exception Filters

### HttpExceptionFilter

Formats HTTP exceptions:

```typescript
// Output format
{
  "success": false,
  "error": {
    "statusCode": 400,
    "message": "Email is already registered",
    "error": "Bad Request",
    "timestamp": "2024-01-15T10:30:00.000Z",
    "path": "/api/v1/auth/register"
  }
}
```

### AllExceptionsFilter

Catches unhandled exceptions (must be registered first):

```typescript
// Catches everything not handled by specific filters
// Logs full error details
// Returns sanitized error to client (no stack traces in production)
```

## 7.5 Utility Functions

### Hashing (hashing.util.ts)

```typescript
// Hash password with Argon2id
export async function hashPassword(password: string): Promise<string>;

// Verify password against hash
export async function verifyPassword(hash: string, password: string): Promise<boolean>;

// Quick SHA-256 hash (for tokens)
export function sha256(input: string): string;
```

**Why Argon2id options?**

```typescript
const options = {
  type: argon2.argon2id,  // Hybrid: resists both side-channel and GPU attacks
  memoryCost: 65536,       // 64 MB - makes GPU attacks expensive
  timeCost: 3,             // 3 iterations
  parallelism: 4,          // 4 threads
};
```

### Token Generation (token.util.ts)

```typescript
// Generate token pair (raw for user, hashed for storage)
export function generateTokenPair(): { raw: string; hashed: string };

// Generate secure random string
export function generateSecureToken(length?: number): string;

// Timing-safe comparison
export function secureCompare(a: string, b: string): boolean;

// Generate device fingerprint
export function generateDeviceFingerprint(deviceInfo: RequestDeviceInfo): string;
```

**Why timing-safe comparison?**

Regular string comparison (`===`) can leak information through timing differences. `crypto.timingSafeEqual` takes constant time regardless of where strings differ.

### Encryption (encryption.util.ts)

```typescript
// AES-256-GCM encryption (for 2FA secrets)
export function encrypt(text: string, key: string): string;
export function decrypt(encrypted: string, key: string): string;
```

**Format:** `iv:authTag:ciphertext` (all base64 encoded)

### Date Utilities (date.util.ts)

```typescript
export function addMinutes(minutes: number, from?: Date): Date;
export function addHours(hours: number, from?: Date): Date;
export function addDays(days: number, from?: Date): Date;
export function isPast(date: Date): boolean;
export function isFuture(date: Date): boolean;
```

---

# 8. Authentication Module

## 8.1 Module Structure

```
src/modules/auth/
├── dto/
│   ├── register.dto.ts      # Registration validation
│   ├── login.dto.ts         # Login validation
│   ├── auth.dto.ts          # Other DTOs (reset, change password)
│   └── responses.dto.ts     # Response interfaces
├── strategies/
│   ├── jwt.strategy.ts      # JWT validation
│   └── local.strategy.ts    # Username/password (optional)
├── services/
│   ├── auth.service.ts      # Core auth logic
│   └── token.service.ts     # JWT/refresh token management
├── controllers/
│   └── auth.controller.ts   # HTTP endpoints
└── auth.module.ts
```

## 8.2 Registration Flow

```
Client                    Server
  │                          │
  │  POST /auth/register     │
  │  {email, password, ...}  │
  │─────────────────────────>│
  │                          │
  │                     ┌────┴────┐
  │                     │ Validate │
  │                     │   DTO    │
  │                     └────┬────┘
  │                          │
  │                     ┌────┴────┐
  │                     │  Check   │
  │                     │  Email   │
  │                     │  Exists  │
  │                     └────┬────┘
  │                          │
  │                     ┌────┴────┐
  │                     │  Hash   │
  │                     │Password │
  │                     │(Argon2) │
  │                     └────┬────┘
  │                          │
  │                     ┌────┴────┐
  │                     │ Create  │
  │                     │  User   │
  │                     │(pending)│
  │                     └────┬────┘
  │                          │
  │                     ┌────┴────┐
  │                     │Generate │
  │                     │ Verify  │
  │                     │ Token   │
  │                     └────┬────┘
  │                          │
  │                     ┌────┴────┐
  │                     │  Send   │
  │                     │ Email   │
  │                     └────┬────┘
  │                          │
  │                     ┌────┴────┐
  │                     │  Audit  │
  │                     │  Log    │
  │                     └────┬────┘
  │                          │
  │    { user, message }     │
  │<─────────────────────────│
```

**Key Security Points:**

1. **Password Requirements** - Min 8 chars, uppercase, lowercase, number, special char
2. **Email Normalization** - Lowercase, trimmed
3. **Hash Before Store** - Never store plaintext
4. **Immediate Verification Email** - Token valid 24 hours
5. **Audit Logging** - Every registration logged

## 8.3 Login Flow

```
Client                    Server
  │                          │
  │  POST /auth/login        │
  │  {email, password, code?}│
  │─────────────────────────>│
  │                          │
  │                     ┌────┴────┐
  │                     │  Rate   │
  │                     │  Limit  │
  │                     │  Check  │
  │                     └────┬────┘
  │                          │
  │                     ┌────┴────┐
  │                     │  Find   │
  │                     │  User   │
  │                     └────┬────┘
  │                          │ Not found?
  │                          ├──────────> Log attempt, return generic error
  │                          │
  │                     ┌────┴────┐
  │                     │ Account │
  │                     │ Locked? │
  │                     └────┬────┘
  │                          │ Yes?
  │                          ├──────────> Return "account locked" error
  │                          │
  │                     ┌────┴────┐
  │                     │ Verify  │
  │                     │Password │
  │                     └────┬────┘
  │                          │ Invalid?
  │                          ├──────────> Increment failures, maybe lock
  │                          │
  │                     ┌────┴────┐
  │                     │  2FA    │
  │                     │Enabled? │
  │                     └────┬────┘
  │                          │ Yes?
  │                     ┌────┴────┐
  │                     │ Device  │
  │                     │Trusted? │
  │                     └────┬────┘
  │                          │ No?
  │                     ┌────┴────┐
  │                     │ Verify  │
  │                     │  TOTP   │
  │                     └────┬────┘
  │                          │ Invalid?
  │                          ├──────────> Return "2FA required" error
  │                          │
  │                     ┌────┴────┐
  │                     │ Reset   │
  │                     │ Failed  │
  │                     │ Attempts│
  │                     └────┬────┘
  │                          │
  │                     ┌────┴────┐
  │                     │Register │
  │                     │ Device  │
  │                     └────┬────┘
  │                          │
  │                     ┌────┴────┐
  │                     │Generate │
  │                     │ Tokens  │
  │                     │(JWT+RT) │
  │                     └────┬────┘
  │                          │
  │                     ┌────┴────┐
  │                     │ Create  │
  │                     │ Session │
  │                     └────┬────┘
  │                          │
  │                     ┌────┴────┐
  │                     │  Audit  │
  │                     │  Log    │
  │                     └────┬────┘
  │                          │
  │   { user, tokens }       │
  │<─────────────────────────│
```

**Key Security Points:**

1. **Rate Limiting** - By IP and email
2. **Timing-Safe Comparison** - Prevent timing attacks
3. **Generic Errors** - "Invalid credentials" (don't reveal if email exists)
4. **Account Lockout** - After N failed attempts
5. **2FA Check** - Skip if device trusted
6. **Device Registration** - Track login devices

## 8.4 JWT Strategy

**File:** `src/modules/auth/strategies/jwt.strategy.ts`

Validates JWT tokens on every protected request:

```typescript
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly configService: AppConfigService,
    private readonly userRepository: UserRepository,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.jwt.accessSecret,
      issuer: configService.jwt.issuer,
    });
  }

  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    // 1. Find user
    const user = await this.userRepository.findActiveById(payload.sub);
    
    // 2. Verify user exists and is active
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    
    // 3. Check if password changed after token issued
    if (user.passwordChangedAt) {
      const tokenIssuedAt = new Date(payload.iat * 1000);
      if (user.passwordChangedAt > tokenIssuedAt) {
        throw new UnauthorizedException('Password changed, please login again');
      }
    }
    
    // 4. Check if account is locked
    if (user.lockout?.isLocked && user.lockout.lockedUntil > new Date()) {
      throw new UnauthorizedException('Account is locked');
    }
    
    return {
      userId: payload.sub,
      email: payload.email,
      role: payload.role,
      sessionId: payload.sessionId,
    };
  }
}
```

## 8.5 Password Management

### Forgot Password

1. User submits email
2. System generates reset token (1-hour expiry)
3. Email sent with reset link
4. **Security:** Same response whether email exists or not (prevent enumeration)

### Reset Password

1. User clicks link with token
2. System validates token
3. System checks password history (last 5)
4. New password hashed and saved
5. **All sessions revoked** (force re-login everywhere)
6. Token consumed (one-time use)

### Change Password (Authenticated)

1. User provides current password
2. System verifies current password
3. System checks password history
4. New password saved
5. **Other sessions revoked** (current stays active)

## 8.6 Email Verification

### Initial Verification

- Token generated on registration
- Valid for 24 hours
- Sent to user's email
- One-time use

### Resend Verification

- Rate limited (one per 5 minutes)
- Invalidates previous tokens
- New token generated

### Verification Endpoint

```typescript
POST /auth/verify-email
{ "token": "abc123..." }
```

---

# 9. Token Management

## 9.1 Token Architecture

We use two types of tokens:

| Token Type | Purpose | Lifetime | Storage |
|------------|---------|----------|---------|
| **Access Token** | API authentication | 15 minutes | Client only (memory/localStorage) |
| **Refresh Token** | Get new access token | 7 days | Client + Database (hashed) |

**Why two tokens?**

- **Access tokens** are short-lived, limiting damage if stolen
- **Refresh tokens** are long-lived but can be revoked server-side
- Separation allows stateless validation (access) with revocation capability (refresh)

## 9.2 JWT Payload Structure

```typescript
interface JwtPayload {
  sub: string;           // User ID
  email: string;
  role: string;
  sessionId: string;     // Links to session record
  iat: number;           // Issued at (Unix timestamp)
  exp: number;           // Expires at (Unix timestamp)
  iss: string;           // Issuer (your app name)
}
```

## 9.3 Token Rotation

Every time a refresh token is used, we:

1. **Validate** the token
2. **Check for reuse** (is it marked as used?)
3. **Mark it as used**
4. **Generate new pair** (access + refresh)
5. **Return new tokens**

```
First Login:
  Generate: AT₁, RT₁ (familyId: "abc")
  Store: RT₁ (unused)

Refresh #1 (using RT₁):
  Mark: RT₁ as used
  Generate: AT₂, RT₂ (familyId: "abc")
  Store: RT₂ (unused)

Refresh #2 (using RT₂):
  Mark: RT₂ as used
  Generate: AT₃, RT₃ (familyId: "abc")
  Store: RT₃ (unused)
```

## 9.4 Token Reuse Detection

If someone tries to use an already-used refresh token:

```
Attacker steals RT₁ (after user already refreshed to RT₂)

Attacker tries RT₁:
  System finds RT₁ is marked "used"
  ⚠️ REUSE DETECTED!
  System invalidates ENTIRE family ("abc")
  Both RT₂ and RT₃ are now invalid
  User must re-login
```

**Why this matters:**

- If attacker stole RT₁, they can't use it
- If attacker somehow gets old token, we invalidate everything
- User is forced to re-login (knows something is wrong)

## 9.5 Token Storage Security

### Client Side

**Access Token:**
- Store in memory (JavaScript variable)
- Or secure httpOnly cookie (if using cookie auth)
- **Never** localStorage for access tokens

**Refresh Token:**
- httpOnly cookie (preferred)
- Or secure storage with encryption
- Consider fingerprinting for binding

### Server Side

**Refresh Token:**
- Store SHA-256 hash, not the actual token
- Even if database is breached, tokens are unusable

```typescript
// When storing
const hash = crypto.createHash('sha256').update(token).digest('hex');
await this.refreshTokenRepository.create({ token: hash, ... });

// When validating
const hash = crypto.createHash('sha256').update(providedToken).digest('hex');
const stored = await this.refreshTokenRepository.findByToken(hash);
```

## 9.6 Logout Mechanisms

### Single Device Logout

```typescript
POST /auth/logout
Authorization: Bearer <access_token>
Body: { refreshToken: "..." }
```

1. Revoke the refresh token
2. Revoke the associated session
3. Access token naturally expires (or client deletes it)

### All Devices Logout

```typescript
POST /auth/logout-all
Authorization: Bearer <access_token>
```

1. Revoke all user's refresh tokens
2. Revoke all user's sessions
3. User must re-login on every device

---

# 10. Sessions Module

## 10.1 What Is a Session?

A **session** represents a login instance on a specific device:

- One user can have multiple sessions (phone, laptop, tablet)
- Each session has its own refresh token
- Sessions track device info and activity
- Sessions can be individually revoked (remote logout)

## 10.2 Session vs Token

| Aspect | Session | Refresh Token |
|--------|---------|---------------|
| Purpose | Track login context | Authenticate refresh requests |
| Contains | Device info, location | Just the token |
| User-facing | Yes (session list) | No |
| Revocable | Yes (logout device) | Yes (invalidate token) |

They're linked: Each refresh token belongs to a session.

## 10.3 Session Data Model

```typescript
{
  userId: "user_123",
  
  deviceInfo: {
    userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64)...",
    ip: "192.168.1.100",
    device: "Desktop",
    browser: "Chrome 120",
    os: "Windows 11",
  },
  
  location: {
    country: "Pakistan",
    city: "Lahore",
    timezone: "Asia/Karachi",
  },
  
  status: "active",
  
  expiresAt: "2024-01-22T00:00:00Z",
  lastActiveAt: "2024-01-15T10:30:00Z",
}
```

## 10.4 Session Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/sessions` | List all user sessions |
| `GET` | `/sessions/current` | Get current session details |
| `GET` | `/sessions/history` | Login history (success/failures) |
| `GET` | `/sessions/security` | Security overview dashboard |
| `DELETE` | `/sessions/:id` | Revoke specific session |
| `POST` | `/sessions/revoke-others` | Logout all other devices |

## 10.5 Security Overview

The `/sessions/security` endpoint returns:

```typescript
{
  activeSessions: 3,
  totalLogins: 45,
  failedLogins: 2,
  lastSuccessfulLogin: "2024-01-15T10:30:00Z",
  lastFailedLogin: "2024-01-10T08:15:00Z",
  accountAge: "6 months",
  passwordAge: "2 months",
  twoFactorEnabled: true,
  trustedDevices: 2,
}
```

## 10.6 Login History

Tracks every login attempt:

```typescript
[
  {
    status: "success",
    device: "Chrome on Windows",
    ip: "192.168.1.100",
    location: "Lahore, PK",
    timestamp: "2024-01-15T10:30:00Z",
  },
  {
    status: "failed_password",
    device: "Unknown",
    ip: "45.33.32.156",
    location: "Unknown",
    timestamp: "2024-01-14T03:22:00Z",
  },
]
```

Useful for:
- User security awareness
- Detecting unauthorized access attempts
- Compliance requirements

---

# 11. Two-Factor Authentication

## 11.1 How TOTP Works

**TOTP** (Time-based One-Time Password) generates 6-digit codes that change every 30 seconds.

**Algorithm:**

```
Code = HOTP(Secret, Counter)

Where:
- Secret = 20-byte random value (shared between server and app)
- Counter = floor(CurrentTime / 30)  // Changes every 30 seconds
```

**Why TOTP?**

- Works offline (no SMS required)
- Standard protocol (RFC 6238)
- Compatible with Google Authenticator, Authy, etc.
- More secure than SMS (no SIM swapping risk)

## 11.2 2FA Setup Flow

```
User                   Server                  Authenticator App
  │                       │                           │
  │  POST /2fa/setup      │                           │
  │──────────────────────>│                           │
  │                       │                           │
  │                  ┌────┴────┐                      │
  │                  │Generate │                      │
  │                  │ Secret  │                      │
  │                  └────┬────┘                      │
  │                       │                           │
  │                  ┌────┴────┐                      │
  │                  │Generate │                      │
  │                  │QR Code  │                      │
  │                  │  URL    │                      │
  │                  └────┬────┘                      │
  │                       │                           │
  │                  ┌────┴────┐                      │
  │                  │Generate │                      │
  │                  │ Backup  │                      │
  │                  │ Codes   │                      │
  │                  └────┬────┘                      │
  │                       │                           │
  │  { secret, qrUrl,     │                           │
  │    backupCodes }      │                           │
  │<──────────────────────│                           │
  │                       │                           │
  │           Scan QR ────┼──────────────────────────>│
  │                       │                           │
  │  POST /2fa/verify     │                           │
  │  { code, secret }     │                           │
  │──────────────────────>│                           │
  │                       │                           │
  │                  ┌────┴────┐                      │
  │                  │ Verify  │                      │
  │                  │  Code   │                      │
  │                  └────┬────┘                      │
  │                       │                           │
  │                  ┌────┴────┐                      │
  │                  │ Encrypt │                      │
  │                  │ Secret  │                      │
  │                  │(AES-256)│                      │
  │                  └────┬────┘                      │
  │                       │                           │
  │                  ┌────┴────┐                      │
  │                  │  Hash   │                      │
  │                  │ Backup  │                      │
  │                  │ Codes   │                      │
  │                  └────┬────┘                      │
  │                       │                           │
  │                  ┌────┴────┐                      │
  │                  │ Enable  │                      │
  │                  │   2FA   │                      │
  │                  └────┬────┘                      │
  │                       │                           │
  │  { success }          │                           │
  │<──────────────────────│                           │
```

## 11.3 Secret Storage

The TOTP secret is sensitive—if stolen, attacker can generate codes.

**Our approach:**

1. Generate 20-byte random secret
2. Encrypt with AES-256-GCM before storing
3. Store encrypted secret in user document

```typescript
// Encryption format: iv:authTag:ciphertext (base64)
twoFactorAuth: {
  enabled: true,
  secret: "YWJjZGVm:MTIzNDU2:Z2hpamts...",  // Encrypted
  verifiedAt: "2024-01-15T10:30:00Z",
}
```

**Decryption only happens:**
- During login (to verify code)
- Never exposed via API

## 11.4 Backup Codes

10 one-time-use codes for when user loses their authenticator:

```typescript
// Generation
const codes = Array.from({ length: 10 }, () => 
  crypto.randomBytes(4).toString('hex').toUpperCase()
);
// Result: ["A1B2C3D4", "E5F6G7H8", ...]

// Storage (hashed)
const hashedCodes = codes.map(code => sha256(code));

// Verification
const hash = sha256(providedCode);
const index = backupCodes.findIndex(stored => stored === hash);
if (index !== -1) {
  // Valid! Remove from array (one-time use)
  backupCodes.splice(index, 1);
}
```

## 11.5 Login with 2FA

When 2FA is enabled, login requires additional step:

```typescript
// Step 1: Password
POST /auth/login
{ email, password }

// Response if 2FA enabled
{
  requiresTwoFactor: true,
  tempToken: "..."  // Optional: short-lived token for 2FA step
}

// Step 2: 2FA Code
POST /auth/login
{ email, password, code: "123456" }

// Or with backup code
POST /auth/login
{ email, password, backupCode: "A1B2C3D4" }
```

## 11.6 Trusted Devices

Users can "trust" devices to skip 2FA:

- Trust lasts 30 days (configurable)
- Based on device fingerprint
- Max 10 trusted devices
- Can be revoked anytime

```typescript
// During login, if device is trusted:
if (await this.userDeviceRepository.isDeviceTrusted(userId, fingerprint)) {
  // Skip 2FA verification
}
```

## 11.7 2FA Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/2fa/status` | Check if 2FA is enabled |
| `POST` | `/2fa/setup` | Get QR code and backup codes |
| `POST` | `/2fa/verify` | Enable 2FA with first code |
| `DELETE` | `/2fa` | Disable 2FA (requires password) |
| `POST` | `/2fa/backup-codes/regenerate` | Get new backup codes |

---

# 12. Users Module

## 12.1 Module Responsibilities

The Users module handles:

- **Profile management** - View/update user profile
- **Email change** - Request and confirm email changes
- **Device management** - Trust, block, remove devices
- **Account deletion** - Soft delete with cleanup
- **Admin operations** - User CRUD, unlock, force logout

## 12.2 Profile Management

### Get Profile

Returns user data without sensitive fields:

```typescript
{
  id: "user_123",
  email: "user@example.com",
  firstName: "John",
  lastName: "Doe",
  role: "user",
  status: "active",
  emailVerified: true,
  twoFactorEnabled: true,
  createdAt: "2024-01-01T00:00:00Z",
  lastLoginAt: "2024-01-15T10:30:00Z",
}
```

### Update Profile

Only allows safe fields:

```typescript
PUT /users/profile
{ firstName: "Jane", lastName: "Smith" }
```

Cannot update: email, password, role, status (use specific endpoints).

## 12.3 Email Change Flow

Changing email requires verification of the NEW address:

```
1. User requests change
   POST /users/email/change
   { newEmail: "new@example.com", password: "..." }

2. System verifies password
3. System sends verification to NEW email
4. User clicks link in new email
   POST /users/email/confirm/:token
   
5. Email updated, marked as verified
```

**Security:**
- Requires password confirmation
- Token sent to NEW email (proves ownership)
- Old email stays until confirmed
- 24-hour expiry

## 12.4 Device Management

### View Devices

```typescript
GET /users/devices

{
  devices: [
    {
      id: "device_1",
      fingerprint: "abc123",
      name: "My MacBook",
      device: { type: "Desktop", browser: "Chrome", os: "macOS" },
      trustStatus: "trusted",
      trustedUntil: "2024-02-15T00:00:00Z",
      lastSeenAt: "2024-01-15T10:30:00Z",
      loginCount: 15,
    },
    // ...
  ]
}
```

### Trust a Device

```typescript
POST /users/devices/:fingerprint/trust
{ trustDays: 30 }  // Optional, default 30
```

### Block a Device

Blocks device from logging in:

```typescript
POST /users/devices/:fingerprint/block
```

### Rename a Device

For user convenience:

```typescript
PUT /users/devices/:fingerprint/name
{ name: "Work Laptop" }
```

## 12.5 Account Deletion

Soft delete with full cleanup:

```typescript
DELETE /users/account
{
  password: "...",           // Verify identity
  reason: "No longer needed", // Optional, for analytics
  confirmDeletion: true       // Must be true
}
```

**Cleanup:**
1. Revoke all sessions
2. Revoke all refresh tokens
3. Soft delete user (isDeleted: true)
4. Audit log

**Data retained:** User record stays (for audit trail) but is inaccessible.

## 12.6 Admin Endpoints

### List Users

```typescript
GET /admin/users?page=1&limit=20&search=john&role=user&status=active
```

Returns paginated, filterable user list.

### User CRUD

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/admin/users/:id` | Get user details |
| `POST` | `/admin/users` | Create user |
| `PUT` | `/admin/users/:id` | Update user |
| `DELETE` | `/admin/users/:id` | Soft delete user |

### Security Operations

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/admin/users/:id/unlock` | Unlock locked account |
| `POST` | `/admin/users/:id/logout` | Force logout all devices |

### Admin Permissions

- **admin** - Can manage users, but not super_admins
- **super_admin** - Full access, cannot demote self

---

# 13. OAuth Module

## 13.1 OAuth 2.0 Overview

OAuth allows users to log in using external providers (Google, GitHub, etc.) without sharing their password with us.

**Flow:**

```
User clicks "Login with Google"
       │
       ▼
Redirect to Google ──────────────────────────────────────────┐
       │                                                      │
       │                                                      ▼
       │                                          ┌───────────────────┐
       │                                          │   Google Login    │
       │                                          │   Consent Screen  │
       │                                          └─────────┬─────────┘
       │                                                    │
       │                                                    ▼
       │                                          ┌───────────────────┐
       │                                          │  User Authorizes  │
       │                                          └─────────┬─────────┘
       │                                                    │
       │◄───────────────────────────────────────────────────┘
       │         Redirect to callback with code
       ▼
Our Server exchanges code for tokens
       │
       ▼
Our Server fetches user profile from Google
       │
       ▼
Create or link user account
       │
       ▼
Generate our JWT tokens
       │
       ▼
Redirect to frontend with tokens
```

## 13.2 Google Strategy

**File:** `src/modules/oauth/strategies/google.strategy.ts`

```typescript
@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(config: AppConfigService) {
    super({
      clientID: config.oauth.google.clientId,
      clientSecret: config.oauth.google.clientSecret!,
      callbackURL: config.oauth.google.callbackUrl,
      scope: ['email', 'profile'],
      passReqToCallback: true,
    });
  }

  async validate(
    req: Request,
    accessToken: string,
    refreshToken: string,
    profile: Profile,
    done: Function,
  ) {
    // Normalize Google profile to our format
    const userData: OAuthUserData = {
      provider: 'google',
      providerId: profile.id,
      email: profile.emails[0].value,
      firstName: profile.name.givenName,
      lastName: profile.name.familyName,
      avatar: profile.photos[0]?.value,
      accessToken,
      refreshToken,
    };
    
    done(null, userData);
  }
}
```

## 13.3 OAuth Service Logic

The service handles three scenarios:

### Scenario 1: Existing OAuth Account

User has logged in with Google before:

1. Find OAuth account by provider + providerId
2. Update stored tokens
3. Generate JWT tokens
4. Return success

### Scenario 2: New OAuth, Existing Email

User exists (registered with email) but never used Google:

1. Find user by email
2. Link Google account to user
3. Generate JWT tokens
4. Return success

### Scenario 3: Completely New User

First time seeing this user:

1. Create new user with Google data
2. Mark email as verified (Google verified it)
3. Link Google account
4. Send welcome email
5. Generate JWT tokens
6. Return success

## 13.4 Account Linking

Users can link multiple OAuth providers:

```typescript
// Link Google to existing account
GET /oauth/google/link  (requires auth)
→ Redirects to Google
→ Callback links account

// View linked accounts
GET /oauth/accounts
{
  accounts: [
    { provider: "google", email: "...", linkedAt: "..." }
  ]
}

// Unlink account
DELETE /oauth/google
```

**Safety check:** Cannot unlink last login method if no password is set.

## 13.5 Google Cloud Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create or select a project
3. Enable Google+ API
4. Go to Credentials → Create OAuth 2.0 Client ID
5. Configure consent screen
6. Add authorized redirect URIs:
   - `http://localhost:3000/api/v1/oauth/google/callback` (dev)
   - `https://yourdomain.com/api/v1/oauth/google/callback` (prod)
7. Copy Client ID and Client Secret to `.env`

---

# 14. Email Service

## 14.1 Service Overview

The mail service handles all transactional emails:

- Verification emails
- Password reset emails
- Email change confirmations
- Magic link login
- Security alerts
- Welcome emails

## 14.2 Development Mode

When `MAIL_HOST` is empty, emails are logged to console:

```
[MailService] [DEV] Email to user@example.com: Verify your email
[MailService] [DEV] Email content: Click here to verify...
```

This allows development without SMTP setup.

## 14.3 Email Methods

```typescript
// Registration verification
await mailService.sendVerificationEmail(email, token);

// Password reset
await mailService.sendPasswordResetEmail(email, token);

// Email change (sent to NEW email)
await mailService.sendEmailChangeVerification(newEmail, token);

// Magic link login
await mailService.sendMagicLinkEmail(email, token);

// Security alerts
await mailService.sendSecurityAlert(email, 'new_login', {
  device: 'Chrome on Windows',
  ip: '192.168.1.100',
  time: new Date(),
});

// Welcome email
await mailService.sendWelcomeEmail(email, firstName);
```

## 14.4 Email Template Structure

All emails follow this structure:

```html
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    /* Inline CSS for email clients */
  </style>
</head>
<body>
  <div class="container">
    <h1>Title</h1>
    <p>Message</p>
    <a href="..." class="button">Action Button</a>
    <p>Link expiry notice</p>
    <div class="footer">
      Safety note
    </div>
  </div>
</body>
</html>
```

Both HTML and plain text versions are sent for compatibility.

## 14.5 SMTP Configuration

```env
# Gmail
MAIL_HOST=smtp.gmail.com
MAIL_PORT=587
MAIL_USER=your@gmail.com
MAIL_PASSWORD=your-app-password  # Not your regular password!

# SendGrid
MAIL_HOST=smtp.sendgrid.net
MAIL_PORT=587
MAIL_USER=apikey
MAIL_PASSWORD=SG.your-api-key

# Amazon SES
MAIL_HOST=email-smtp.us-east-1.amazonaws.com
MAIL_PORT=587
MAIL_USER=your-smtp-username
MAIL_PASSWORD=your-smtp-password
```

---

# 15. Security Deep Dive

## 15.1 Password Security

### Hashing Algorithm

We use **Argon2id** with these parameters:

```typescript
{
  type: argon2.argon2id,  // Hybrid mode
  memoryCost: 65536,       // 64 MB
  timeCost: 3,             // 3 iterations
  parallelism: 4,          // 4 parallel threads
}
```

**Why these values?**

- **Memory: 64 MB** - High enough to make GPU attacks expensive
- **Time: 3** - Balance between security and UX
- **Parallelism: 4** - Uses multi-core CPUs effectively

### Password Requirements

```typescript
@Matches(
  /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/,
  { message: 'Password too weak' }
)
```

- Minimum 8 characters
- At least 1 lowercase
- At least 1 uppercase
- At least 1 number
- At least 1 special character

### Password History

Last 5 passwords are stored (hashed) to prevent reuse:

```typescript
async changePassword(userId, newPassword) {
  const user = await this.userRepository.findById(userId);
  
  // Check against history
  for (const historical of user.passwordHistory) {
    if (await verifyPassword(historical.hash, newPassword)) {
      throw new BadRequestException('Cannot reuse recent passwords');
    }
  }
  
  // Add current password to history before changing
  await this.userRepository.addPasswordToHistory(userId, user.password);
  
  // Update password
  await this.userRepository.updatePassword(userId, await hashPassword(newPassword));
}
```

## 15.2 Token Security

### JWT Best Practices

1. **Short Expiry** - Access tokens expire in 15 minutes
2. **Strong Secrets** - Minimum 32 characters, cryptographically random
3. **Secure Transmission** - HTTPS only
4. **Payload Minimization** - Only essential claims
5. **Issuer Validation** - Check `iss` claim

### Refresh Token Security

1. **Hashed Storage** - SHA-256 hash in database
2. **Token Rotation** - New token on each refresh
3. **Reuse Detection** - Invalidate family on reuse
4. **One-Time Use** - Each token can only be used once

### Token Binding (Future Enhancement)

Consider binding tokens to:
- Device fingerprint
- IP address (with caution for mobile)
- User-Agent

## 15.3 Rate Limiting

### Login Rate Limits

```typescript
// By IP
const MAX_ATTEMPTS_PER_IP = 100 per hour

// By Email
const MAX_ATTEMPTS_PER_EMAIL = 5 per 15 minutes
```

### Implementation

```typescript
async checkRateLimits(ip: string, email: string) {
  const hourAgo = new Date(Date.now() - 60 * 60 * 1000);
  
  // Check IP
  const ipAttempts = await this.loginAttemptRepository.countByIp(ip, hourAgo);
  if (ipAttempts >= 100) {
    throw new TooManyRequestsException('Too many attempts from this IP');
  }
  
  // Check email
  const emailAttempts = await this.loginAttemptRepository.countByEmail(email, 15 * 60 * 1000);
  if (emailAttempts >= 5) {
    throw new TooManyRequestsException('Too many attempts for this account');
  }
}
```

## 15.4 Account Lockout

After 5 failed password attempts:

```typescript
async handleFailedLogin(user) {
  const attempts = user.lockout.failedAttempts + 1;
  
  if (attempts >= 5) {
    // Lock for 15 minutes
    await this.userRepository.lockAccount(
      user._id,
      new Date(Date.now() + 15 * 60 * 1000)
    );
    
    // Send security alert
    await this.mailService.sendSecurityAlert(user.email, 'account_locked', {...});
  } else {
    await this.userRepository.incrementFailedAttempts(user._id);
  }
}
```

## 15.5 Timing Attack Prevention

Always use timing-safe comparison for secrets:

```typescript
// ❌ Bad - vulnerable to timing attack
if (providedToken === storedToken) { ... }

// ✅ Good - constant-time comparison
import { timingSafeEqual } from 'crypto';

const a = Buffer.from(providedToken);
const b = Buffer.from(storedToken);
if (a.length === b.length && timingSafeEqual(a, b)) { ... }
```

## 15.6 Information Leakage Prevention

### Login Errors

```typescript
// ❌ Bad - reveals if email exists
"User not found"
"Incorrect password"

// ✅ Good - generic message
"Invalid credentials"
```

### Password Reset

```typescript
// Always return success, even if email doesn't exist
"If an account exists, a reset email has been sent"
```

### Timing Consistency

```typescript
// Even if user not found, spend time hashing
if (!user) {
  await hashPassword(dto.password); // Constant time
  throw new UnauthorizedException('Invalid credentials');
}
```

## 15.7 Audit Logging

Every security event is logged:

```typescript
type AuditAction =
  | 'login_success'
  | 'login_failed'
  | 'logout'
  | 'register'
  | 'password_changed'
  | 'password_reset_requested'
  | '2fa_enabled'
  | '2fa_disabled'
  | 'session_revoked'
  | 'account_locked'
  | 'account_deleted'
  | 'oauth_linked'
  | 'admin_user_created'
  // ... many more
```

Each log includes:
- User ID
- Action type
- Device info
- IP address
- Risk score
- Timestamp
- Additional details

## 15.8 Input Validation

All input is validated using class-validator:

```typescript
export class RegisterDto {
  @IsEmail({}, { message: 'Invalid email' })
  @Transform(({ value }) => value.toLowerCase().trim())
  email: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72) // Argon2 limit
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])/)
  password: string;
}
```

ValidationPipe settings:
- `whitelist: true` - Strip unknown properties
- `forbidNonWhitelisted: true` - Throw on unknown properties
- `transform: true` - Auto-convert types

## 15.9 CORS Configuration

```typescript
app.enableCors({
  origin: process.env.CORS_ORIGINS?.split(','),
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'X-Refresh-Token',
    'X-Request-ID',
    'X-Device-ID',
  ],
});
```

## 15.10 Security Headers

Consider adding (via helmet or manually):

```typescript
// In production
app.use(helmet());

// Or manually
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  next();
});
```

---

# 16. API Reference

## 16.1 Authentication Endpoints

### POST /auth/register

Register a new user account.

**Request:**
```json
{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "firstName": "John",
  "lastName": "Doe"
}
```

**Response (201):**
```json
{
  "user": {
    "id": "user_123",
    "email": "user@example.com",
    "firstName": "John",
    "lastName": "Doe"
  },
  "message": "Registration successful. Please verify your email."
}
```

### POST /auth/login

Authenticate user and receive tokens.

**Request:**
```json
{
  "email": "user@example.com",
  "password": "SecurePass123!",
  "code": "123456",           // Optional: 2FA code
  "backupCode": "A1B2C3D4",   // Optional: 2FA backup
  "rememberDevice": true       // Optional: trust device
}
```

**Response (200):**
```json
{
  "user": {
    "id": "user_123",
    "email": "user@example.com",
    "role": "user"
  },
  "tokens": {
    "accessToken": "eyJhbG...",
    "refreshToken": "abc123...",
    "expiresIn": 900,
    "tokenType": "Bearer"
  },
  "session": {
    "id": "session_456",
    "device": "Chrome on Windows"
  }
}
```

**Response (2FA Required):**
```json
{
  "requiresTwoFactor": true,
  "message": "Two-factor authentication required"
}
```

### POST /auth/refresh

Get new tokens using refresh token.

**Request:**
```json
{
  "refreshToken": "abc123..."
}
```

**Response (200):**
```json
{
  "accessToken": "eyJhbG...",
  "refreshToken": "def456...",
  "expiresIn": 900,
  "tokenType": "Bearer"
}
```

### POST /auth/logout

Logout current device.

**Headers:** `Authorization: Bearer <token>`

**Request:**
```json
{
  "refreshToken": "abc123..."
}
```

**Response (200):**
```json
{
  "message": "Logged out successfully"
}
```

### POST /auth/logout-all

Logout all devices.

**Headers:** `Authorization: Bearer <token>`

**Response (200):**
```json
{
  "message": "Logged out from all devices",
  "revokedSessions": 3
}
```

### POST /auth/forgot-password

Request password reset email.

**Request:**
```json
{
  "email": "user@example.com"
}
```

**Response (200):**
```json
{
  "message": "If an account exists, a reset email has been sent"
}
```

### POST /auth/reset-password

Reset password with token.

**Request:**
```json
{
  "token": "abc123...",
  "password": "NewSecurePass123!"
}
```

**Response (200):**
```json
{
  "message": "Password reset successful"
}
```

### POST /auth/change-password

Change password (authenticated).

**Headers:** `Authorization: Bearer <token>`

**Request:**
```json
{
  "currentPassword": "OldPass123!",
  "newPassword": "NewPass456!"
}
```

**Response (200):**
```json
{
  "message": "Password changed successfully"
}
```

### POST /auth/verify-email

Verify email address.

**Request:**
```json
{
  "token": "abc123..."
}
```

**Response (200):**
```json
{
  "message": "Email verified successfully"
}
```

### POST /auth/resend-verification

Resend verification email.

**Request:**
```json
{
  "email": "user@example.com"
}
```

**Response (200):**
```json
{
  "message": "Verification email sent"
}
```

### GET /auth/me

Get current user info.

**Headers:** `Authorization: Bearer <token>`

**Response (200):**
```json
{
  "id": "user_123",
  "email": "user@example.com",
  "firstName": "John",
  "lastName": "Doe",
  "role": "user",
  "emailVerified": true,
  "twoFactorEnabled": false
}
```

## 16.2 Sessions Endpoints

### GET /sessions

List all user sessions.

**Headers:** `Authorization: Bearer <token>`

**Response (200):**
```json
{
  "sessions": [
    {
      "id": "session_1",
      "device": {
        "type": "Desktop",
        "browser": "Chrome 120",
        "os": "Windows 11"
      },
      "location": {
        "country": "Pakistan",
        "city": "Lahore"
      },
      "ip": "192.168.1.100",
      "status": "active",
      "current": true,
      "lastActiveAt": "2024-01-15T10:30:00Z",
      "createdAt": "2024-01-10T08:00:00Z"
    }
  ],
  "total": 1,
  "currentSessionId": "session_1"
}
```

### GET /sessions/current

Get current session details.

### GET /sessions/history

Get login history.

**Query:** `?page=1&limit=20`

### GET /sessions/security

Get security overview.

### DELETE /sessions/:id

Revoke a session.

### POST /sessions/revoke-others

Revoke all other sessions.

## 16.3 Two-Factor Endpoints

### GET /2fa/status

Check 2FA status.

**Response (200):**
```json
{
  "enabled": true,
  "verifiedAt": "2024-01-10T08:00:00Z",
  "backupCodesRemaining": 8
}
```

### POST /2fa/setup

Start 2FA setup.

**Response (200):**
```json
{
  "secret": "JBSWY3DPEHPK3PXP",
  "qrCodeUrl": "otpauth://totp/AuthSystem:user@example.com?secret=...",
  "backupCodes": ["A1B2C3D4", "E5F6G7H8", ...]
}
```

### POST /2fa/verify

Complete 2FA setup.

**Request:**
```json
{
  "code": "123456",
  "secret": "JBSWY3DPEHPK3PXP"
}
```

### DELETE /2fa

Disable 2FA.

**Request:**
```json
{
  "password": "MyPassword123!",
  "code": "123456"
}
```

### POST /2fa/backup-codes/regenerate

Get new backup codes.

## 16.4 User Endpoints

### GET /users/profile

Get current user profile.

### PUT /users/profile

Update profile.

### POST /users/email/change

Request email change.

### POST /users/email/confirm/:token

Confirm email change.

### GET /users/devices

List user devices.

### POST /users/devices/:fingerprint/trust

Trust a device.

### DELETE /users/devices/:fingerprint/trust

Revoke device trust.

### POST /users/devices/:fingerprint/block

Block a device.

### DELETE /users/devices/:fingerprint

Remove device.

### DELETE /users/account

Delete account.

## 16.5 Admin Endpoints

### GET /admin/users

List users (paginated).

### GET /admin/users/:id

Get user details.

### POST /admin/users

Create user.

### PUT /admin/users/:id

Update user.

### DELETE /admin/users/:id

Delete user.

### POST /admin/users/:id/unlock

Unlock user account.

### POST /admin/users/:id/logout

Force logout user.

## 16.6 OAuth Endpoints

### GET /oauth/google

Start Google OAuth flow.

### GET /oauth/google/callback

Google OAuth callback (internal).

### GET /oauth/accounts

List linked OAuth accounts.

### GET /oauth/google/link

Link Google account.

### DELETE /oauth/google

Unlink Google account.

---

# 17. Error Handling

## 17.1 Error Response Format

All errors follow this format:

```json
{
  "success": false,
  "error": {
    "statusCode": 400,
    "message": "Validation failed",
    "error": "Bad Request",
    "details": [
      {
        "field": "email",
        "message": "Invalid email format"
      }
    ],
    "timestamp": "2024-01-15T10:30:00.000Z",
    "path": "/api/v1/auth/register"
  }
}
```

## 17.2 Common Error Codes

| Status | Error | When |
|--------|-------|------|
| 400 | Bad Request | Validation failed, invalid input |
| 401 | Unauthorized | Invalid/missing/expired token |
| 403 | Forbidden | Insufficient permissions |
| 404 | Not Found | Resource doesn't exist |
| 409 | Conflict | Email already exists, etc. |
| 429 | Too Many Requests | Rate limit exceeded |
| 500 | Internal Server Error | Unexpected error |

## 17.3 Authentication Errors

| Error | Cause | User Action |
|-------|-------|-------------|
| `Invalid credentials` | Wrong email/password | Check credentials |
| `Account is locked` | Too many failed attempts | Wait 15 minutes |
| `Email not verified` | Unverified account | Check email |
| `Two-factor required` | 2FA enabled | Provide code |
| `Invalid 2FA code` | Wrong code | Try again |
| `Token expired` | JWT expired | Refresh token |
| `Token reuse detected` | Security violation | Login again |

---

# 18. Testing Strategies

## 18.1 Test Types

| Type | Purpose | Tools |
|------|---------|-------|
| **Unit** | Test isolated functions | Jest |
| **Integration** | Test module interactions | Jest + Supertest |
| **E2E** | Test full API flows | Jest + Supertest |

## 18.2 Unit Test Example

```typescript
// auth.service.spec.ts
describe('AuthService', () => {
  let service: AuthService;
  let userRepository: MockType<UserRepository>;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: UserRepository, useFactory: mockRepository },
        // ... other mocks
      ],
    }).compile();

    service = module.get(AuthService);
    userRepository = module.get(UserRepository);
  });

  describe('register', () => {
    it('should hash password before saving', async () => {
      const dto = { email: 'test@test.com', password: 'Test123!' };
      
      userRepository.findByEmail.mockResolvedValue(null);
      userRepository.create.mockImplementation(data => data);

      const result = await service.register(dto, mockDeviceInfo);

      expect(result.user.password).not.toBe(dto.password);
      expect(result.user.password).toMatch(/^\$argon2/);
    });

    it('should throw if email exists', async () => {
      userRepository.findByEmail.mockResolvedValue({ id: '123' });

      await expect(service.register(dto, mockDeviceInfo))
        .rejects.toThrow(ConflictException);
    });
  });
});
```

## 18.3 E2E Test Example

```typescript
// auth.e2e-spec.ts
describe('Auth (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  describe('POST /auth/register', () => {
    it('should register a new user', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          email: 'test@example.com',
          password: 'SecurePass123!',
        })
        .expect(201);

      expect(response.body.user.email).toBe('test@example.com');
      expect(response.body.user.password).toBeUndefined();
    });
  });

  describe('POST /auth/login', () => {
    it('should return tokens on successful login', async () => {
      const response = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          email: 'test@example.com',
          password: 'SecurePass123!',
        })
        .expect(200);

      expect(response.body.tokens.accessToken).toBeDefined();
      expect(response.body.tokens.refreshToken).toBeDefined();
    });
  });
});
```

## 18.4 What to Test

### Critical Paths (Must Test)

- Registration with validation
- Login with correct/incorrect credentials
- Token refresh and rotation
- Password reset flow
- 2FA enable/verify/login
- Session management
- Account lockout

### Security Tests

- Rate limiting enforcement
- Token expiration
- Reuse detection
- Input validation
- SQL/NoSQL injection attempts
- XSS attempts

---

# 19. Deployment Considerations

## 19.1 Environment Variables

Production must have:

```env
NODE_ENV=production

# Strong secrets (generate with: openssl rand -base64 32)
JWT_ACCESS_SECRET=<random-64-chars>
JWT_REFRESH_SECRET=<random-64-chars>
ENCRYPTION_KEY=<random-32-chars>

# Real database
DATABASE_URL=mongodb+srv://...

# Real email
MAIL_HOST=smtp.sendgrid.net
...
```

## 19.2 Database Indexes

Ensure indexes are created:

```javascript
// users
{ email: 1 }                    // unique
{ status: 1, isDeleted: 1 }

// sessions
{ userId: 1, status: 1 }
{ expiresAt: 1 }                // TTL

// refresh_tokens
{ token: 1 }
{ familyId: 1 }
{ expiresAt: 1 }                // TTL

// login_attempts
{ ip: 1, createdAt: -1 }
{ email: 1, createdAt: -1 }
```

## 19.3 Docker

```dockerfile
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY dist ./dist

EXPOSE 3000

CMD ["node", "dist/main.js"]
```

## 19.4 Health Check

Add health endpoint:

```typescript
@Controller('health')
export class HealthController {
  @Get()
  @Public()
  check() {
    return { status: 'ok', timestamp: new Date() };
  }
}
```

## 19.5 Scaling Considerations

### Stateless Design

Our auth system is stateless (JWT-based), enabling horizontal scaling. Multiple instances can run behind a load balancer.

### Session Affinity

Not required because:
- Access tokens are validated independently
- Refresh tokens are in shared database
- No in-memory session state

### Rate Limiting

With multiple instances, use Redis for shared rate limit counters:

```typescript
// Install: @nestjs/throttler, ioredis
ThrottlerModule.forRootAsync({
  useFactory: () => ({
    storage: new ThrottlerStorageRedisService(redisClient),
  }),
})
```

---

# 20. Troubleshooting

## 20.1 Common Issues

### "jwt malformed"

**Cause:** Token is not a valid JWT string

**Fix:**
- Check Authorization header format: `Bearer <token>`
- Ensure no extra whitespace
- Verify token is complete (not truncated)

### "jwt expired"

**Cause:** Access token has expired

**Fix:**
- Use refresh token to get new access token
- If refresh fails, user must login again

### "Token reuse detected"

**Cause:** Same refresh token used twice

**Fix:**
- This is a security event
- User must login again
- Check for token theft

### "Account is locked"

**Cause:** Too many failed login attempts

**Fix:**
- Wait 15 minutes (or configured duration)
- Admin can unlock via `/admin/users/:id/unlock`

### "Invalid 2FA code"

**Cause:** Wrong TOTP code

**Fix:**
- Check device time is accurate
- Ensure correct authenticator app
- Use backup code if needed

### MongoDB Connection Errors

**Cause:** Database unreachable

**Fix:**
- Check DATABASE_URL
- Verify network access (firewall, VPC)
- Check MongoDB Atlas IP whitelist

### Email Not Sending

**Cause:** SMTP configuration issue

**Fix:**
- Verify MAIL_* environment variables
- Check SMTP credentials
- For Gmail, use App Password (not regular password)
- Check spam folder

## 20.2 Debug Mode

Enable verbose logging:

```typescript
// main.ts
const app = await NestFactory.create(AppModule, {
  logger: ['error', 'warn', 'log', 'debug', 'verbose'],
});
```

## 20.3 Audit Log Analysis

Find suspicious activity:

```javascript
// Recent failed logins
db.audit_logs.find({
  action: 'login_failed',
  createdAt: { $gt: new Date(Date.now() - 24*60*60*1000) }
}).sort({ createdAt: -1 })

// High-risk events
db.audit_logs.find({
  riskLevel: { $in: ['high', 'critical'] }
}).sort({ createdAt: -1 })

// Specific user activity
db.audit_logs.find({
  userId: ObjectId('...')
}).sort({ createdAt: -1 })
```

---

# Conclusion

This authentication system provides:

✅ **Secure user registration and login**
✅ **JWT with token rotation and reuse detection**
✅ **Multi-device session management**
✅ **TOTP-based two-factor authentication**
✅ **OAuth social login (Google)**
✅ **Password management with history**
✅ **Email verification and notifications**
✅ **Device trust management**
✅ **Admin user management**
✅ **Comprehensive audit logging**
✅ **Production-ready security practices**

The modular architecture makes it easy to:
- Add new OAuth providers
- Extend user profiles
- Add new admin features
- Scale horizontally
- Test in isolation

**This is your foundation. Build on it.** 🚀

---

*Document Version: 1.0*
*Last Updated: January 2025*
*Author: Built with Claude AI*
