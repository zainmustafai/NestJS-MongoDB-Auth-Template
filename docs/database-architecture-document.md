# 🗄️ Database Architecture Document
## NestJS Enterprise Authentication System

---

# Table of Contents

1. [Overview](#1-overview)
2. [Design Philosophy](#2-design-philosophy)
3. [Entity Relationship Diagrams](#3-entity-relationship-diagrams)
4. [Schema Deep Dive](#4-schema-deep-dive)
5. [Relationships & References](#5-relationships--references)
6. [Indexing Strategy](#6-indexing-strategy)
7. [Data Flow Diagrams](#7-data-flow-diagrams)
8. [Query Patterns](#8-query-patterns)
9. [Data Lifecycle](#9-data-lifecycle)
10. [Security Considerations](#10-security-considerations)
11. [Performance Optimization](#11-performance-optimization)
12. [Migration Strategies](#12-migration-strategies)

---

# 1. Overview

## 1.1 Database Choice: MongoDB

This authentication system uses **MongoDB** as its primary data store.

```
┌─────────────────────────────────────────────────────────────────┐
│                         MongoDB                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │                    auth_system (DB)                      │   │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐       │   │
│  │  │  users  │ │sessions │ │ tokens  │ │  logs   │       │   │
│  │  └─────────┘ └─────────┘ └─────────┘ └─────────┘       │   │
│  │  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐       │   │
│  │  │ devices │ │  oauth  │ │attempts │ │  auth   │       │   │
│  │  │         │ │accounts │ │         │ │ tokens  │       │   │
│  │  └─────────┘ └─────────┘ └─────────┘ └─────────┘       │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
```

## 1.2 Why MongoDB?

| Reason | Explanation |
|--------|-------------|
| **Flexible Schema** | User profiles vary; easy to add fields |
| **Embedded Documents** | Device info, lockout data fits naturally |
| **TTL Indexes** | Auto-expire tokens and sessions |
| **Horizontal Scaling** | Sharding for high-traffic apps |
| **JSON-Native** | Perfect for Node.js/TypeScript |
| **Aggregation Pipeline** | Powerful for audit analytics |

## 1.3 Collections Overview

```
┌────────────────────────────────────────────────────────────────────┐
│                        COLLECTIONS MAP                              │
├────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  ┌─────────────┐      Core Identity                                │
│  │   USERS     │◄──── The central entity                           │
│  └──────┬──────┘                                                   │
│         │                                                           │
│         │ userId (reference)                                        │
│         │                                                           │
│    ┌────┴────┬────────────┬────────────┬────────────┐              │
│    ▼         ▼            ▼            ▼            ▼              │
│ ┌──────┐ ┌──────┐   ┌──────────┐ ┌──────────┐ ┌──────────┐        │
│ │SESSNS│ │DEVICS│   │ REFRESH  │ │  AUTH    │ │  OAUTH   │        │
│ │      │ │      │   │ TOKENS   │ │  TOKENS  │ │ ACCOUNTS │        │
│ └──────┘ └──────┘   └──────────┘ └──────────┘ └──────────┘        │
│                                                                     │
│    ┌────────────────────────────────────────────┐                  │
│    ▼                                            ▼                  │
│ ┌──────────┐                              ┌──────────┐             │
│ │  LOGIN   │   Analytics/Security         │  AUDIT   │             │
│ │ ATTEMPTS │                              │   LOGS   │             │
│ └──────────┘                              └──────────┘             │
│                                                                     │
└────────────────────────────────────────────────────────────────────┘

Total Collections: 8
```

---

# 2. Design Philosophy

## 2.1 Core Principles

### Principle 1: Embed When Data Is Owned

```
┌─────────────────────────────────────────────────────────────┐
│                         USER DOCUMENT                        │
│  ┌───────────────────────────────────────────────────────┐  │
│  │ _id: ObjectId                                          │  │
│  │ email: "user@example.com"                              │  │
│  │ password: "$argon2id$..."                              │  │
│  │                                                        │  │
│  │ ┌─────────────────────────────────────────────────┐   │  │
│  │ │ twoFactorAuth: {           ◄── EMBEDDED         │   │  │
│  │ │   enabled: true,               (1:1, owned)     │   │  │
│  │ │   secret: "encrypted...",                       │   │  │
│  │ │   backupCodes: [...]                            │   │  │
│  │ │ }                                               │   │  │
│  │ └─────────────────────────────────────────────────┘   │  │
│  │                                                        │  │
│  │ ┌─────────────────────────────────────────────────┐   │  │
│  │ │ lockout: {                 ◄── EMBEDDED         │   │  │
│  │ │   failedAttempts: 3,           (1:1, owned)     │   │  │
│  │ │   lockedUntil: Date                             │   │  │
│  │ │ }                                               │   │  │
│  │ └─────────────────────────────────────────────────┘   │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘

Why Embed?
• Data belongs to ONE user only
• Always accessed together
• No need for separate queries
• Atomic updates
```

### Principle 2: Reference When Data Is Shared or Large

```
┌──────────────┐         ┌──────────────┐
│    USER      │         │   SESSION    │
│  ┌────────┐  │         │  ┌────────┐  │
│  │  _id   │◄─┼─────────┼──│ userId │  │
│  └────────┘  │   ref   │  └────────┘  │
└──────────────┘         └──────────────┘
                         ┌──────────────┐
                         │   SESSION    │
                         │  ┌────────┐  │
                         │  │ userId │──┼───► Same user,
                         │  └────────┘  │    multiple sessions
                         └──────────────┘

Why Reference?
• User has MANY sessions (1:N)
• Sessions queried independently
• Need to delete sessions without touching user
• Sessions have their own lifecycle (TTL)
```

### Principle 3: Denormalize for Query Performance

```
┌─────────────────────────────────────────────────────────────┐
│                      SESSION DOCUMENT                        │
│  ┌───────────────────────────────────────────────────────┐  │
│  │ userId: ObjectId("...")    ◄── Reference              │  │
│  │                                                        │  │
│  │ deviceInfo: {              ◄── DENORMALIZED           │  │
│  │   userAgent: "...",            (copied from request)  │  │
│  │   ip: "192.168.1.1",                                  │  │
│  │   device: "Desktop",       ◄── Pre-parsed!            │  │
│  │   browser: "Chrome 120",   ◄── Pre-parsed!            │  │
│  │   os: "Windows 11"         ◄── Pre-parsed!            │  │
│  │ }                                                      │  │
│  └───────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘

Why Denormalize?
• Avoid parsing user-agent on every read
• Single query to display session list
• Trade storage for speed
```

## 2.2 Document Size Guidelines

```
┌────────────────────────────────────────────────────────────────┐
│                    DOCUMENT SIZE BUDGET                         │
├────────────────────────────────────────────────────────────────┤
│                                                                 │
│  MongoDB Limit: 16 MB per document                             │
│                                                                 │
│  Our Target: < 100 KB per document                             │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ User Document Breakdown:                                 │   │
│  │                                                          │   │
│  │   Base fields .............. ~500 bytes                 │   │
│  │   twoFactorAuth embed ...... ~200 bytes                 │   │
│  │   lockout embed ............ ~100 bytes                 │   │
│  │   passwordHistory (5) ...... ~500 bytes                 │   │
│  │   ──────────────────────────────────────                │   │
│  │   Total .................... ~1.3 KB ✓                  │   │
│  │                                                          │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                 │
│  ⚠️  We DON'T embed:                                           │
│     • Sessions (unbounded growth)                              │
│     • Audit logs (unbounded growth)                            │
│     • Login attempts (unbounded growth)                        │
│                                                                 │
└────────────────────────────────────────────────────────────────┘
```

---

# 3. Entity Relationship Diagrams

## 3.1 Complete ERD (Mermaid)

```mermaid
erDiagram
    USERS ||--o{ SESSIONS : "has"
    USERS ||--o{ REFRESH_TOKENS : "has"
    USERS ||--o{ AUTH_TOKENS : "has"
    USERS ||--o{ USER_DEVICES : "has"
    USERS ||--o{ OAUTH_ACCOUNTS : "has"
    USERS ||--o{ AUDIT_LOGS : "generates"
    USERS ||--o{ LOGIN_ATTEMPTS : "generates"
    SESSIONS ||--o{ REFRESH_TOKENS : "contains"
    
    USERS {
        ObjectId _id PK
        string email UK
        string password
        string firstName
        string lastName
        enum role
        enum status
        boolean emailVerified
        object twoFactorAuth
        object lockout
        array passwordHistory
        boolean isDeleted
        datetime createdAt
        datetime updatedAt
    }
    
    SESSIONS {
        ObjectId _id PK
        ObjectId userId FK
        object deviceInfo
        object location
        enum status
        datetime expiresAt
        datetime lastActiveAt
    }
    
    REFRESH_TOKENS {
        ObjectId _id PK
        ObjectId userId FK
        ObjectId sessionId FK
        string token UK
        string familyId
        boolean isUsed
        boolean isRevoked
        datetime expiresAt
    }
    
    AUTH_TOKENS {
        ObjectId _id PK
        ObjectId userId FK
        string token UK
        enum type
        boolean isUsed
        object metadata
        datetime expiresAt
    }
    
    USER_DEVICES {
        ObjectId _id PK
        ObjectId userId FK
        string fingerprint UK
        string name
        object deviceInfo
        enum trustStatus
        datetime trustedUntil
    }
    
    OAUTH_ACCOUNTS {
        ObjectId _id PK
        ObjectId userId FK
        enum provider
        string providerId UK
        string email
        string accessToken
        string refreshToken
    }
    
    AUDIT_LOGS {
        ObjectId _id PK
        ObjectId userId FK
        ObjectId actorId FK
        string action
        object deviceInfo
        object details
        number riskScore
        datetime createdAt
    }
    
    LOGIN_ATTEMPTS {
        ObjectId _id PK
        ObjectId userId FK
        string email
        string ip
        enum status
        object deviceInfo
        datetime createdAt
    }
```

## 3.2 ASCII ERD (Detailed)

```
┌─────────────────────────────────────────────────────────────────────────────────┐
│                              ENTITY RELATIONSHIP DIAGRAM                         │
└─────────────────────────────────────────────────────────────────────────────────┘

                                    ┌─────────────────┐
                                    │                 │
                                    │      USERS      │
                                    │                 │
                                    │  PK: _id        │
                                    │  UK: email      │
                                    │                 │
                                    └────────┬────────┘
                                             │
              ┌──────────────┬───────────────┼───────────────┬──────────────┐
              │              │               │               │              │
              │ 1:N          │ 1:N           │ 1:N           │ 1:N          │ 1:N
              ▼              ▼               ▼               ▼              ▼
    ┌─────────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐ ┌─────────────┐
    │    SESSIONS     │ │   DEVICES   │ │    OAUTH    │ │    AUTH     │ │   AUDIT     │
    │                 │ │             │ │  ACCOUNTS   │ │   TOKENS    │ │    LOGS     │
    │ PK: _id         │ │ PK: _id     │ │             │ │             │ │             │
    │ FK: userId      │ │ FK: userId  │ │ PK: _id     │ │ PK: _id     │ │ PK: _id     │
    │                 │ │ UK: viserId+│ │ FK: userId  │ │ FK: userId  │ │ FK: userId  │
    │                 │ │   fingerprnt│ │ UK: provider│ │ UK: token   │ │ FK: actorId │
    └────────┬────────┘ └─────────────┘ │   +providId │ │             │ │             │
             │                          └─────────────┘ └─────────────┘ └─────────────┘
             │ 1:N
             ▼
    ┌─────────────────┐
    │ REFRESH_TOKENS  │                        ┌─────────────┐
    │                 │                        │   LOGIN     │
    │ PK: _id         │                        │  ATTEMPTS   │
    │ FK: userId      │                        │             │
    │ FK: sessionId   │                        │ PK: _id     │
    │ UK: token       │                        │ FK: userId  │
    │ IDX: familyId   │                        │ IDX: ip     │
    └─────────────────┘                        │ IDX: email  │
                                               └─────────────┘

LEGEND:
  PK  = Primary Key
  FK  = Foreign Key
  UK  = Unique Key
  IDX = Indexed Field
  1:N = One-to-Many Relationship
```

## 3.3 Cardinality Summary

```
┌────────────────────────────────────────────────────────────────────┐
│                     RELATIONSHIP CARDINALITIES                      │
├────────────────────────────────────────────────────────────────────┤
│                                                                     │
│  USER ─────────────────────────────────────────────────────────    │
│    │                                                                │
│    ├──► SESSIONS ................ 1:N (one user, many devices)     │
│    │       │                                                        │
│    │       └──► REFRESH_TOKENS .. 1:1 (one per session)            │
│    │                                                                │
│    ├──► USER_DEVICES ............ 1:N (max ~10 trusted)            │
│    │                                                                │
│    ├──► OAUTH_ACCOUNTS .......... 1:N (one per provider)           │
│    │                                                                │
│    ├──► AUTH_TOKENS ............. 1:N (verification, reset, etc.)  │
│    │                                                                │
│    ├──► AUDIT_LOGS .............. 1:N (unbounded, historical)      │
│    │                                                                │
│    └──► LOGIN_ATTEMPTS .......... 1:N (unbounded, 30-day TTL)      │
│                                                                     │
└────────────────────────────────────────────────────────────────────┘
```

## 3.4 Token Relationships Detail

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         TOKEN SYSTEM RELATIONSHIPS                           │
└─────────────────────────────────────────────────────────────────────────────┘

                              USER
                                │
                                │ Login
                                ▼
    ┌───────────────────────────────────────────────────────────────┐
    │                         SESSION                                │
    │                                                                │
    │  Created on successful login                                   │
    │  Contains device/location info                                 │
    │  Status: active | revoked | expired                           │
    │                                                                │
    └───────────────────────────┬───────────────────────────────────┘
                                │
                                │ Owns
                                ▼
    ┌───────────────────────────────────────────────────────────────┐
    │                     REFRESH TOKEN                              │
    │                                                                │
    │  ┌─────────────────────────────────────────────────────────┐  │
    │  │ familyId: "abc-123"     ◄── Rotation tracking           │  │
    │  │                                                          │  │
    │  │   RT₁ (used) ──► RT₂ (used) ──► RT₃ (active)           │  │
    │  │                                                          │  │
    │  │ If RT₁ used again: ENTIRE FAMILY REVOKED               │  │
    │  └─────────────────────────────────────────────────────────┘  │
    │                                                                │
    └───────────────────────────────────────────────────────────────┘

    ┌───────────────────────────────────────────────────────────────┐
    │                      AUTH TOKENS                               │
    │                                                                │
    │  Separate from session flow                                    │
    │  One-time use tokens for:                                      │
    │                                                                │
    │  ┌──────────────────┐  ┌──────────────────┐                   │
    │  │ email_verification│  │  password_reset  │                   │
    │  │    (24 hours)     │  │    (1 hour)      │                   │
    │  └──────────────────┘  └──────────────────┘                   │
    │                                                                │
    │  ┌──────────────────┐  ┌──────────────────┐                   │
    │  │  email_change    │  │   magic_link     │                   │
    │  │   (24 hours)     │  │   (15 minutes)   │                   │
    │  └──────────────────┘  └──────────────────┘                   │
    │                                                                │
    └───────────────────────────────────────────────────────────────┘
```

---

# 4. Schema Deep Dive

## 4.1 Users Collection

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              USERS SCHEMA                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  {                                                                           │
│    // ══════════════════════════════════════════════════════════════════    │
│    // IDENTITY                                                               │
│    // ══════════════════════════════════════════════════════════════════    │
│    _id: ObjectId,                    // MongoDB auto-generated              │
│    email: {                                                                  │
│      type: String,                                                          │
│      required: true,                                                        │
│      unique: true,                   // Unique index                        │
│      lowercase: true,                // Normalized on save                  │
│      trim: true                                                             │
│    },                                                                        │
│    password: {                                                               │
│      type: String,                                                          │
│      required: true,                                                        │
│      select: false                   // ⚠️ EXCLUDED from queries by default │
│    },                                                                        │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // PROFILE                                                                │
│    // ══════════════════════════════════════════════════════════════════    │
│    firstName: String,                                                        │
│    lastName: String,                                                         │
│    avatar: String,                   // URL to profile picture              │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // ACCESS CONTROL                                                         │
│    // ══════════════════════════════════════════════════════════════════    │
│    role: {                                                                   │
│      type: String,                                                          │
│      enum: ['user', 'admin', 'super_admin'],                                │
│      default: 'user'                                                        │
│    },                                                                        │
│    status: {                                                                 │
│      type: String,                                                          │
│      enum: ['pending', 'active', 'suspended', 'deactivated'],               │
│      default: 'pending'              // Until email verified                │
│    },                                                                        │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // EMAIL VERIFICATION                                                     │
│    // ══════════════════════════════════════════════════════════════════    │
│    emailVerified: {                                                          │
│      type: Boolean,                                                         │
│      default: false                                                         │
│    },                                                                        │
│    emailVerifiedAt: Date,                                                    │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // TWO-FACTOR AUTHENTICATION (Embedded Document)                          │
│    // ══════════════════════════════════════════════════════════════════    │
│    twoFactorAuth: {                                                          │
│      enabled: { type: Boolean, default: false },                            │
│      secret: String,                 // 🔒 AES-256 encrypted TOTP secret    │
│      verifiedAt: Date,                                                      │
│      backupCodes: [String]           // 🔒 SHA-256 hashed                   │
│    },                                                                        │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // ACCOUNT LOCKOUT (Embedded Document)                                    │
│    // ══════════════════════════════════════════════════════════════════    │
│    lockout: {                                                                │
│      failedAttempts: { type: Number, default: 0 },                          │
│      lastFailedAt: Date,                                                    │
│      lockedUntil: Date,                                                     │
│      isLocked: { type: Boolean, default: false }                            │
│    },                                                                        │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // PASSWORD HISTORY (Embedded Array)                                      │
│    // ══════════════════════════════════════════════════════════════════    │
│    passwordHistory: [{                                                       │
│      hash: String,                   // Previous password hash              │
│      changedAt: Date                                                        │
│    }],                               // Limited to last 5                   │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // SOFT DELETE                                                            │
│    // ══════════════════════════════════════════════════════════════════    │
│    isDeleted: { type: Boolean, default: false },                            │
│    deletedAt: Date,                                                          │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // TIMESTAMPS                                                             │
│    // ══════════════════════════════════════════════════════════════════    │
│    createdAt: Date,                  // Auto by Mongoose                    │
│    updatedAt: Date,                  // Auto by Mongoose                    │
│    lastLoginAt: Date,                                                        │
│    lastActiveAt: Date,                                                       │
│    passwordChangedAt: Date                                                   │
│  }                                                                           │
│                                                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│  INDEXES:                                                                    │
│    • { email: 1 }                    unique                                 │
│    • { status: 1, isDeleted: 1 }     compound for active user queries       │
│    • { role: 1 }                     for admin queries                      │
│    • { createdAt: -1 }               for sorting                            │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 4.2 Sessions Collection

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                            SESSIONS SCHEMA                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  {                                                                           │
│    _id: ObjectId,                                                            │
│    userId: {                                                                 │
│      type: ObjectId,                                                        │
│      ref: 'User',                                                           │
│      required: true,                                                        │
│      index: true                                                            │
│    },                                                                        │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // DEVICE INFORMATION (Embedded)                                          │
│    // ══════════════════════════════════════════════════════════════════    │
│    deviceInfo: {                                                             │
│      userAgent: String,              // Raw User-Agent header               │
│      ip: String,                     // Client IP address                   │
│      device: String,                 // "Desktop", "Mobile", "Tablet"       │
│      browser: String,                // "Chrome 120", "Safari 17"           │
│      os: String                      // "Windows 11", "macOS 14"            │
│    },                                                                        │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // LOCATION (Embedded, Optional)                                          │
│    // ══════════════════════════════════════════════════════════════════    │
│    location: {                                                               │
│      country: String,                                                       │
│      city: String,                                                          │
│      region: String,                                                        │
│      timezone: String                                                       │
│    },                                                                        │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // STATUS                                                                 │
│    // ══════════════════════════════════════════════════════════════════    │
│    status: {                                                                 │
│      type: String,                                                          │
│      enum: ['active', 'revoked', 'expired'],                                │
│      default: 'active'                                                      │
│    },                                                                        │
│    revokedAt: Date,                                                          │
│    revokedReason: String,            // "user_logout", "password_changed"   │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // LIFECYCLE                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    expiresAt: {                                                              │
│      type: Date,                                                            │
│      required: true,                                                        │
│      index: { expireAfterSeconds: 0 } // 🕐 TTL INDEX                       │
│    },                                                                        │
│    lastActiveAt: Date,                                                       │
│    createdAt: Date,                                                          │
│    updatedAt: Date                                                           │
│  }                                                                           │
│                                                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│  INDEXES:                                                                    │
│    • { userId: 1, status: 1 }        compound for user's active sessions    │
│    • { expiresAt: 1 }                TTL (auto-delete expired)              │
│    • { 'deviceInfo.ip': 1 }          for security queries                   │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 4.3 Refresh Tokens Collection

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         REFRESH TOKENS SCHEMA                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  {                                                                           │
│    _id: ObjectId,                                                            │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // RELATIONSHIPS                                                          │
│    // ══════════════════════════════════════════════════════════════════    │
│    userId: { type: ObjectId, ref: 'User', required: true },                 │
│    sessionId: { type: ObjectId, ref: 'Session', required: true },           │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // TOKEN DATA                                                             │
│    // ══════════════════════════════════════════════════════════════════    │
│    token: {                                                                  │
│      type: String,                                                          │
│      required: true,                                                        │
│      unique: true                    // 🔒 SHA-256 hash, not raw token      │
│    },                                                                        │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // ROTATION TRACKING                                                      │
│    // ══════════════════════════════════════════════════════════════════    │
│    familyId: {                                                               │
│      type: String,                                                          │
│      required: true,                                                        │
│      index: true                     // For family-wide revocation          │
│    },                                                                        │
│    //                                                                        │
│    // familyId explained:                                                    │
│    //   - Generated on first login                                          │
│    //   - Inherited by rotated tokens                                       │
│    //   - If old token reused → entire family revoked                       │
│    //                                                                        │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // STATUS FLAGS                                                           │
│    // ══════════════════════════════════════════════════════════════════    │
│    isUsed: {                                                                 │
│      type: Boolean,                                                         │
│      default: false                  // Marked true after rotation          │
│    },                                                                        │
│    isRevoked: {                                                              │
│      type: Boolean,                                                         │
│      default: false                                                         │
│    },                                                                        │
│    revokedAt: Date,                                                          │
│    revokedReason: String,                                                    │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // LIFECYCLE                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    expiresAt: {                                                              │
│      type: Date,                                                            │
│      required: true,                                                        │
│      index: { expireAfterSeconds: 0 } // 🕐 TTL INDEX                       │
│    },                                                                        │
│    createdAt: Date                                                           │
│  }                                                                           │
│                                                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│  INDEXES:                                                                    │
│    • { token: 1 }                    unique, for token lookup               │
│    • { userId: 1 }                   for revoking all user tokens           │
│    • { sessionId: 1 }                for session-token linkage              │
│    • { familyId: 1 }                 for family revocation                  │
│    • { expiresAt: 1 }                TTL (auto-delete)                      │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 4.4 Auth Tokens Collection

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          AUTH TOKENS SCHEMA                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Purpose: One-time tokens for verification, password reset, etc.            │
│                                                                              │
│  {                                                                           │
│    _id: ObjectId,                                                            │
│    userId: { type: ObjectId, ref: 'User', required: true },                 │
│                                                                              │
│    token: {                                                                  │
│      type: String,                                                          │
│      required: true,                                                        │
│      unique: true                    // 🔒 SHA-256 hash                     │
│    },                                                                        │
│                                                                              │
│    type: {                                                                   │
│      type: String,                                                          │
│      enum: [                                                                │
│        'email_verification',         // 24 hours                            │
│        'password_reset',             // 1 hour                              │
│        'email_change',               // 24 hours                            │
│        'magic_link'                  // 15 minutes                          │
│      ],                                                                      │
│      required: true                                                         │
│    },                                                                        │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // USAGE TRACKING                                                         │
│    // ══════════════════════════════════════════════════════════════════    │
│    isUsed: { type: Boolean, default: false },                               │
│    usedAt: Date,                                                             │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // METADATA (Type-specific data)                                          │
│    // ══════════════════════════════════════════════════════════════════    │
│    metadata: {                                                               │
│      type: Schema.Types.Mixed                                               │
│      // Examples:                                                           │
│      // email_change: { newEmail: "new@example.com" }                       │
│      // magic_link: { redirectUrl: "/dashboard" }                           │
│    },                                                                        │
│                                                                              │
│    expiresAt: {                                                              │
│      type: Date,                                                            │
│      required: true,                                                        │
│      index: { expireAfterSeconds: 0 }                                       │
│    },                                                                        │
│    createdAt: Date                                                           │
│  }                                                                           │
│                                                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│  INDEXES:                                                                    │
│    • { token: 1 }                    unique, for token lookup               │
│    • { userId: 1, type: 1 }          for finding user's tokens by type      │
│    • { expiresAt: 1 }                TTL (auto-delete)                      │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 4.5 User Devices Collection

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         USER DEVICES SCHEMA                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Purpose: Track and manage trusted devices for 2FA bypass                   │
│                                                                              │
│  {                                                                           │
│    _id: ObjectId,                                                            │
│    userId: { type: ObjectId, ref: 'User', required: true },                 │
│                                                                              │
│    fingerprint: {                                                            │
│      type: String,                                                          │
│      required: true                                                         │
│      // Generated from: IP + UserAgent + accept-language                    │
│      // SHA-256 hash for privacy                                            │
│    },                                                                        │
│                                                                              │
│    name: String,                     // User-given name: "My MacBook"       │
│                                                                              │
│    deviceInfo: {                                                             │
│      device: String,                 // "Desktop", "Mobile"                 │
│      browser: String,                // "Chrome 120"                        │
│      os: String                      // "macOS Sonoma"                      │
│    },                                                                        │
│                                                                              │
│    lastIp: String,                                                           │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // TRUST STATUS                                                           │
│    // ══════════════════════════════════════════════════════════════════    │
│    trustStatus: {                                                            │
│      type: String,                                                          │
│      enum: ['pending', 'trusted', 'blocked'],                               │
│      default: 'pending'                                                     │
│    },                                                                        │
│    trustedAt: Date,                                                          │
│    trustedUntil: Date,               // Trust expiration (e.g., 30 days)    │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // ACTIVITY                                                               │
│    // ══════════════════════════════════════════════════════════════════    │
│    loginCount: { type: Number, default: 0 },                                │
│    lastSeenAt: Date,                                                         │
│                                                                              │
│    createdAt: Date,                                                          │
│    updatedAt: Date                                                           │
│  }                                                                           │
│                                                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│  INDEXES:                                                                    │
│    • { userId: 1, fingerprint: 1 }   unique compound                        │
│    • { userId: 1, trustStatus: 1 }   for finding trusted devices            │
│    • { trustedUntil: 1 }             for expiration queries                 │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 4.6 OAuth Accounts Collection

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        OAUTH ACCOUNTS SCHEMA                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Purpose: Link external OAuth providers (Google, etc.) to users             │
│                                                                              │
│  {                                                                           │
│    _id: ObjectId,                                                            │
│    userId: { type: ObjectId, ref: 'User', required: true },                 │
│                                                                              │
│    provider: {                                                               │
│      type: String,                                                          │
│      enum: ['google', 'github', 'apple'],  // Extensible                    │
│      required: true                                                         │
│    },                                                                        │
│                                                                              │
│    providerId: {                                                             │
│      type: String,                                                          │
│      required: true                  // Google's user ID, etc.              │
│    },                                                                        │
│                                                                              │
│    email: String,                    // Email from provider                 │
│    name: String,                                                             │
│    avatar: String,                   // Profile picture URL                 │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // PROVIDER TOKENS                                                        │
│    // ══════════════════════════════════════════════════════════════════    │
│    accessToken: String,              // Provider's access token             │
│    refreshToken: String,             // Provider's refresh token            │
│    tokenExpiresAt: Date,                                                     │
│                                                                              │
│    scopes: [String],                 // Granted scopes                      │
│    raw: Schema.Types.Mixed,          // Raw profile data (debug)            │
│                                                                              │
│    lastUsedAt: Date,                                                         │
│    createdAt: Date,                                                          │
│    updatedAt: Date                                                           │
│  }                                                                           │
│                                                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│  INDEXES:                                                                    │
│    • { provider: 1, providerId: 1 }  unique compound                        │
│    • { userId: 1 }                   for user's linked accounts             │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 4.7 Login Attempts Collection

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        LOGIN ATTEMPTS SCHEMA                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Purpose: Track login attempts for rate limiting and security analytics     │
│                                                                              │
│  {                                                                           │
│    _id: ObjectId,                                                            │
│                                                                              │
│    email: String,                    // Attempted email (may not exist)     │
│    userId: ObjectId,                 // If user exists, ref to User         │
│                                                                              │
│    ip: { type: String, required: true },                                    │
│    userAgent: String,                                                        │
│                                                                              │
│    status: {                                                                 │
│      type: String,                                                          │
│      enum: [                                                                │
│        'success',                                                           │
│        'failed_password',                                                   │
│        'failed_2fa',                                                        │
│        'account_locked',                                                    │
│        'account_suspended',                                                 │
│        'rate_limited'                                                       │
│      ],                                                                      │
│      required: true                                                         │
│    },                                                                        │
│                                                                              │
│    failureReason: String,            // Additional context                  │
│                                                                              │
│    deviceInfo: {                                                             │
│      device: String,                                                        │
│      browser: String,                                                       │
│      os: String                                                             │
│    },                                                                        │
│                                                                              │
│    location: {                                                               │
│      country: String,                                                       │
│      city: String                                                           │
│    },                                                                        │
│                                                                              │
│    createdAt: {                                                              │
│      type: Date,                                                            │
│      default: Date.now,                                                     │
│      index: { expireAfterSeconds: 30 * 24 * 60 * 60 }  // 30 days TTL      │
│    }                                                                         │
│  }                                                                           │
│                                                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│  INDEXES:                                                                    │
│    • { ip: 1, createdAt: -1 }        for IP rate limiting                   │
│    • { email: 1, createdAt: -1 }     for email rate limiting                │
│    • { userId: 1, createdAt: -1 }    for user login history                 │
│    • { status: 1, createdAt: -1 }    for failed attempt queries             │
│    • { createdAt: 1 }                TTL (auto-delete after 30 days)        │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 4.8 Audit Logs Collection

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                          AUDIT LOGS SCHEMA                                   │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Purpose: Immutable security event log for compliance and forensics         │
│                                                                              │
│  {                                                                           │
│    _id: ObjectId,                                                            │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // ACTORS                                                                 │
│    // ══════════════════════════════════════════════════════════════════    │
│    userId: ObjectId,                 // User affected by action             │
│    actorId: ObjectId,                // Who performed action (admin ops)    │
│    targetUserId: ObjectId,           // For admin actions on other users    │
│    sessionId: String,                // Session that performed action       │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // ACTION                                                                 │
│    // ══════════════════════════════════════════════════════════════════    │
│    action: {                                                                 │
│      type: String,                                                          │
│      required: true,                                                        │
│      enum: [                                                                │
│        // Auth                                                              │
│        'register', 'login_success', 'login_failed', 'logout',              │
│        'logout_all',                                                        │
│                                                                              │
│        // Password                                                          │
│        'password_changed', 'password_reset_requested', 'password_reset',    │
│                                                                              │
│        // Email                                                             │
│        'email_verified', 'email_change_requested', 'email_changed',         │
│                                                                              │
│        // 2FA                                                               │
│        '2fa_enabled', '2fa_disabled', '2fa_setup_initiated',               │
│        '2fa_backup_codes_regenerated', '2fa_backup_code_used',             │
│                                                                              │
│        // Sessions                                                          │
│        'session_created', 'session_revoked', 'sessions_revoked_bulk',       │
│                                                                              │
│        // Devices                                                           │
│        'device_trusted', 'device_trust_revoked', 'device_blocked',          │
│        'device_removed',                                                    │
│                                                                              │
│        // Account                                                           │
│        'profile_updated', 'account_locked', 'account_unlocked',             │
│        'account_deleted', 'account_suspended', 'account_reactivated',       │
│                                                                              │
│        // OAuth                                                             │
│        'oauth_linked', 'oauth_unlinked',                                    │
│                                                                              │
│        // Admin                                                             │
│        'admin_user_created', 'admin_user_updated', 'admin_user_deleted',    │
│        'admin_user_unlocked', 'admin_forced_logout'                         │
│      ]                                                                       │
│    },                                                                        │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // CONTEXT                                                                │
│    // ══════════════════════════════════════════════════════════════════    │
│    deviceInfo: {                                                             │
│      userAgent: String,                                                     │
│      ip: String,                                                            │
│      device: String,                                                        │
│      browser: String,                                                       │
│      os: String                                                             │
│    },                                                                        │
│                                                                              │
│    details: Schema.Types.Mixed,      // Action-specific data                │
│    // Examples:                                                             │
│    //   login_failed: { reason: "invalid_password" }                        │
│    //   profile_updated: { fields: ["firstName", "lastName"] }              │
│    //   admin_user_updated: { changes: { role: "admin" } }                  │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // RISK ASSESSMENT                                                        │
│    // ══════════════════════════════════════════════════════════════════    │
│    riskScore: {                                                              │
│      type: Number,                                                          │
│      min: 0,                                                                │
│      max: 100,                                                              │
│      default: 0                                                             │
│    },                                                                        │
│    riskLevel: {                                                              │
│      type: String,                                                          │
│      enum: ['low', 'medium', 'high', 'critical'],                           │
│      default: 'low'                                                         │
│      // low: 0-25, medium: 26-50, high: 51-75, critical: 76-100            │
│    },                                                                        │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // OUTCOME                                                                │
│    // ══════════════════════════════════════════════════════════════════    │
│    success: { type: Boolean, default: true },                               │
│    errorMessage: String,                                                     │
│                                                                              │
│    // ══════════════════════════════════════════════════════════════════    │
│    // CORRELATION                                                            │
│    // ══════════════════════════════════════════════════════════════════    │
│    requestId: String,                // X-Request-ID header                 │
│                                                                              │
│    createdAt: { type: Date, default: Date.now }                             │
│  }                                                                           │
│                                                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│  INDEXES:                                                                    │
│    • { userId: 1, createdAt: -1 }    user timeline                          │
│    • { action: 1, createdAt: -1 }    action queries                         │
│    • { riskLevel: 1, createdAt: -1 } security monitoring                    │
│    • { 'deviceInfo.ip': 1 }          IP forensics                           │
│    • { createdAt: -1 }               general timeline                       │
│                                                                              │
│  NOTE: No TTL - audit logs are retained indefinitely for compliance         │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

# 5. Relationships & References

## 5.1 Reference Patterns

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         REFERENCE PATTERNS USED                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PATTERN 1: Simple Reference (userId)                                        │
│                                                                              │
│  Used in: Sessions, Devices, OAuth Accounts, Auth Tokens                    │
│                                                                              │
│  ┌──────────────┐                   ┌──────────────┐                        │
│  │    USER      │                   │   SESSION    │                        │
│  │  ┌────────┐  │                   │  ┌────────┐  │                        │
│  │  │  _id   │◄─┼───────────────────┼──│ userId │  │                        │
│  │  └────────┘  │                   │  └────────┘  │                        │
│  └──────────────┘                   └──────────────┘                        │
│                                                                              │
│  Query: Find all sessions for a user                                        │
│  db.sessions.find({ userId: ObjectId("...") })                              │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PATTERN 2: Chained Reference (userId → sessionId)                           │
│                                                                              │
│  Used in: Refresh Tokens                                                     │
│                                                                              │
│  ┌──────────────┐       ┌──────────────┐       ┌──────────────┐            │
│  │    USER      │       │   SESSION    │       │REFRESH TOKEN │            │
│  │  ┌────────┐  │       │  ┌────────┐  │       │  ┌────────┐  │            │
│  │  │  _id   │◄─┼───────┼──│ userId │  │       │  │ userId │──┼───┐        │
│  │  └────────┘  │       │  │  _id   │◄─┼───────┼──│sessionId│  │   │        │
│  └──────────────┘       │  └────────┘  │       │  └────────┘  │   │        │
│                         └──────────────┘       └──────────────┘   │        │
│                                                        │          │        │
│                                                        └──────────┘        │
│                                                     (denormalized)          │
│                                                                              │
│  Why denormalize userId?                                                    │
│  - Faster queries (no join through session)                                 │
│  - Revoke all user tokens in single query                                   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PATTERN 3: Multi-Actor Reference (userId, actorId, targetUserId)            │
│                                                                              │
│  Used in: Audit Logs (for admin operations)                                  │
│                                                                              │
│  Scenario: Admin "alice" suspends user "bob"                                │
│                                                                              │
│  ┌──────────────┐                                                           │
│  │  AUDIT LOG   │                                                           │
│  │  ┌─────────────────────────────────────────┐                            │
│  │  │ userId: ObjectId("bob")      ◄── affected                            │
│  │  │ actorId: ObjectId("alice")   ◄── who did it                          │
│  │  │ targetUserId: ObjectId("bob")◄── explicit target                     │
│  │  │ action: "account_suspended"                                          │
│  │  └─────────────────────────────────────────┘                            │
│  └──────────────┘                                                           │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PATTERN 4: Compound Unique (provider + providerId)                          │
│                                                                              │
│  Used in: OAuth Accounts                                                     │
│                                                                              │
│  ┌──────────────────────────────────────────────────────────┐              │
│  │                    OAUTH ACCOUNT                          │              │
│  │  ┌────────────────────────────────────────────────────┐  │              │
│  │  │ provider: "google"       ┐                          │  │              │
│  │  │ providerId: "123456789"  ├── UNIQUE TOGETHER       │  │              │
│  │  │                          ┘                          │  │              │
│  │  │ userId: ObjectId("...")                             │  │              │
│  │  └────────────────────────────────────────────────────┘  │              │
│  └──────────────────────────────────────────────────────────┘              │
│                                                                              │
│  Ensures: Same Google account can't link to multiple users                  │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 5.2 Cascade Operations

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         CASCADE OPERATIONS                                   │
└─────────────────────────────────────────────────────────────────────────────┘

When USER is DELETED (soft):
┌──────────────────────────────────────────────────────────────────────────┐
│                                                                           │
│  USER.isDeleted = true                                                    │
│       │                                                                   │
│       ├──► SESSIONS: status = 'revoked'                                  │
│       │                                                                   │
│       ├──► REFRESH_TOKENS: isRevoked = true                              │
│       │                                                                   │
│       ├──► AUTH_TOKENS: (left to expire via TTL)                         │
│       │                                                                   │
│       ├──► USER_DEVICES: (retained for security)                         │
│       │                                                                   │
│       ├──► OAUTH_ACCOUNTS: (retained, but login blocked)                 │
│       │                                                                   │
│       └──► AUDIT_LOGS: (NEVER deleted - compliance)                      │
│                                                                           │
└──────────────────────────────────────────────────────────────────────────┘

When PASSWORD is CHANGED:
┌──────────────────────────────────────────────────────────────────────────┐
│                                                                           │
│  USER.password = newHash                                                  │
│  USER.passwordChangedAt = now                                             │
│       │                                                                   │
│       ├──► SESSIONS (other): status = 'revoked'                          │
│       │    (current session kept active)                                  │
│       │                                                                   │
│       ├──► REFRESH_TOKENS (other): isRevoked = true                      │
│       │    (current token kept)                                           │
│       │                                                                   │
│       └──► JWT validation: tokens issued before                          │
│            passwordChangedAt are rejected                                 │
│                                                                           │
└──────────────────────────────────────────────────────────────────────────┘

When SESSION is REVOKED:
┌──────────────────────────────────────────────────────────────────────────┐
│                                                                           │
│  SESSION.status = 'revoked'                                               │
│       │                                                                   │
│       └──► REFRESH_TOKENS (this session): isRevoked = true               │
│                                                                           │
└──────────────────────────────────────────────────────────────────────────┘
```

---

# 6. Indexing Strategy

## 6.1 Index Types Used

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           INDEX TYPES                                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  1. UNIQUE INDEX                                                             │
│     ┌─────────────────────────────────────────────────────────────────┐     │
│     │ Ensures no duplicate values                                      │     │
│     │                                                                  │     │
│     │ Examples:                                                        │     │
│     │   • users.email                                                  │     │
│     │   • refresh_tokens.token                                         │     │
│     │   • auth_tokens.token                                            │     │
│     │   • { userId: 1, fingerprint: 1 } on user_devices               │     │
│     │   • { provider: 1, providerId: 1 } on oauth_accounts            │     │
│     └─────────────────────────────────────────────────────────────────┘     │
│                                                                              │
│  2. COMPOUND INDEX                                                           │
│     ┌─────────────────────────────────────────────────────────────────┐     │
│     │ Multiple fields for complex queries                              │     │
│     │                                                                  │     │
│     │ Examples:                                                        │     │
│     │   • { userId: 1, status: 1 } on sessions                        │     │
│     │   • { userId: 1, type: 1 } on auth_tokens                       │     │
│     │   • { ip: 1, createdAt: -1 } on login_attempts                  │     │
│     │                                                                  │     │
│     │ Order matters! { a: 1, b: 1 } supports:                         │     │
│     │   ✓ find({ a: x })                                              │     │
│     │   ✓ find({ a: x, b: y })                                        │     │
│     │   ✗ find({ b: y })  ← won't use index                           │     │
│     └─────────────────────────────────────────────────────────────────┘     │
│                                                                              │
│  3. TTL INDEX                                                                │
│     ┌─────────────────────────────────────────────────────────────────┐     │
│     │ Auto-delete documents after expiration                           │     │
│     │                                                                  │     │
│     │ { expiresAt: 1 }, { expireAfterSeconds: 0 }                     │     │
│     │                                                                  │     │
│     │ Used on:                                                         │     │
│     │   • sessions.expiresAt                                          │     │
│     │   • refresh_tokens.expiresAt                                    │     │
│     │   • auth_tokens.expiresAt                                       │     │
│     │   • login_attempts.createdAt (30 days)                          │     │
│     │                                                                  │     │
│     │ ⚠️ MongoDB checks TTL every 60 seconds                          │     │
│     │    Documents may exist briefly past expiration                   │     │
│     └─────────────────────────────────────────────────────────────────┘     │
│                                                                              │
│  4. TEXT INDEX (Future)                                                      │
│     ┌─────────────────────────────────────────────────────────────────┐     │
│     │ For full-text search on audit logs                               │     │
│     │                                                                  │     │
│     │ { "details": "text" }                                           │     │
│     │                                                                  │     │
│     │ Would enable: db.audit_logs.find({ $text: { $search: "..." } }) │     │
│     └─────────────────────────────────────────────────────────────────┘     │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 6.2 Complete Index Reference

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        COMPLETE INDEX REFERENCE                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  USERS                                                                       │
│  ├── { email: 1 }                     unique          Login lookup          │
│  ├── { status: 1, isDeleted: 1 }      compound        Active users          │
│  ├── { role: 1 }                      single          Admin queries         │
│  └── { createdAt: -1 }                single          Sorting               │
│                                                                              │
│  SESSIONS                                                                    │
│  ├── { userId: 1, status: 1 }         compound        User's sessions       │
│  ├── { expiresAt: 1 }                 TTL             Auto-cleanup          │
│  └── { 'deviceInfo.ip': 1 }           single          Security              │
│                                                                              │
│  REFRESH_TOKENS                                                              │
│  ├── { token: 1 }                     unique          Token lookup          │
│  ├── { userId: 1 }                    single          Revoke all            │
│  ├── { sessionId: 1 }                 single          Session link          │
│  ├── { familyId: 1 }                  single          Family revoke         │
│  └── { expiresAt: 1 }                 TTL             Auto-cleanup          │
│                                                                              │
│  AUTH_TOKENS                                                                 │
│  ├── { token: 1 }                     unique          Token lookup          │
│  ├── { userId: 1, type: 1 }           compound        User's tokens         │
│  └── { expiresAt: 1 }                 TTL             Auto-cleanup          │
│                                                                              │
│  LOGIN_ATTEMPTS                                                              │
│  ├── { ip: 1, createdAt: -1 }         compound        IP rate limit         │
│  ├── { email: 1, createdAt: -1 }      compound        Email rate limit      │
│  ├── { userId: 1, createdAt: -1 }     compound        User history          │
│  ├── { status: 1, createdAt: -1 }     compound        Failed attempts       │
│  └── { createdAt: 1 }                 TTL (30d)       Auto-cleanup          │
│                                                                              │
│  AUDIT_LOGS                                                                  │
│  ├── { userId: 1, createdAt: -1 }     compound        User timeline         │
│  ├── { action: 1, createdAt: -1 }     compound        Action queries        │
│  ├── { riskLevel: 1, createdAt: -1 }  compound        Security alerts       │
│  ├── { 'deviceInfo.ip': 1 }           single          IP forensics          │
│  └── { createdAt: -1 }                single          General timeline      │
│                                                                              │
│  USER_DEVICES                                                                │
│  ├── { userId: 1, fingerprint: 1 }    unique          Device lookup         │
│  ├── { userId: 1, trustStatus: 1 }    compound        Trusted devices       │
│  └── { trustedUntil: 1 }              single          Expiration            │
│                                                                              │
│  OAUTH_ACCOUNTS                                                              │
│  ├── { provider: 1, providerId: 1 }   unique          OAuth lookup          │
│  └── { userId: 1 }                    single          User's accounts       │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 6.3 Index Size Estimation

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                     INDEX SIZE ESTIMATION                                    │
│                     (for 1 million users)                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Collection         Documents      Index Size (approx)                       │
│  ─────────────────────────────────────────────────────                      │
│  users              1,000,000      ~50 MB                                   │
│  sessions           5,000,000      ~200 MB (5 per user avg)                 │
│  refresh_tokens     5,000,000      ~150 MB                                  │
│  auth_tokens        500,000        ~20 MB (TTL cleans old)                  │
│  login_attempts     10,000,000     ~300 MB (30 days retained)               │
│  audit_logs         50,000,000     ~2 GB (never deleted)                    │
│  user_devices       3,000,000      ~100 MB                                  │
│  oauth_accounts     500,000        ~20 MB                                   │
│  ─────────────────────────────────────────────────────                      │
│  TOTAL                             ~3 GB                                    │
│                                                                              │
│  💡 Keep indexes in RAM for best performance                                │
│     Monitor with: db.collection.stats().indexSizes                          │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

# 7. Data Flow Diagrams

## 7.1 Registration Data Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        REGISTRATION DATA FLOW                                │
└─────────────────────────────────────────────────────────────────────────────┘

Client Request                          Database Operations
─────────────────                       ─────────────────────

POST /auth/register
{
  email: "user@example.com",
  password: "SecurePass123!",
  firstName: "John"
}
       │
       ▼
┌──────────────────┐
│  Validate DTO    │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Check email     │──────────────────►│  db.users.findOne({ email })     │
│  exists          │◄──────────────────│  Returns: null (available)       │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐
│  Hash password   │ ◄── Argon2id (no DB operation)
│  with Argon2     │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Create user     │──────────────────►│  db.users.insertOne({            │
│                  │                   │    email: "user@example.com",    │
│                  │                   │    password: "$argon2id$...",    │
│                  │                   │    status: "pending",            │
│                  │                   │    emailVerified: false          │
│                  │◄──────────────────│  })                              │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐
│  Generate verify │ ◄── crypto.randomBytes (no DB)
│  token           │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Store token     │──────────────────►│  db.auth_tokens.insertOne({      │
│  (hashed)        │                   │    userId: ObjectId("..."),      │
│                  │                   │    token: sha256(token),         │
│                  │                   │    type: "email_verification",   │
│                  │                   │    expiresAt: +24 hours          │
│                  │◄──────────────────│  })                              │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Audit log       │──────────────────►│  db.audit_logs.insertOne({       │
│                  │                   │    userId: ObjectId("..."),      │
│                  │                   │    action: "register",           │
│                  │                   │    riskScore: 0                  │
│                  │◄──────────────────│  })                              │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐
│  Send verify     │ ◄── Email service (async)
│  email           │
└────────┬─────────┘
         │
         ▼
Response: { user, message }
```

## 7.2 Login Data Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           LOGIN DATA FLOW                                    │
└─────────────────────────────────────────────────────────────────────────────┘

POST /auth/login
{
  email: "user@example.com",
  password: "SecurePass123!",
  code: "123456"              // Optional 2FA
}
       │
       ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Rate limit      │──────────────────►│  db.login_attempts.count({       │
│  check (IP)      │                   │    ip: "...",                    │
│                  │                   │    createdAt: { $gt: -1 hour }   │
│                  │◄──────────────────│  }) < 100?                       │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Rate limit      │──────────────────►│  db.login_attempts.count({       │
│  check (email)   │                   │    email: "user@example.com",    │
│                  │                   │    createdAt: { $gt: -15 min }   │
│                  │◄──────────────────│  }) < 5?                         │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Find user       │──────────────────►│  db.users.findOne({              │
│  (with password) │                   │    email: "user@example.com"     │
│                  │                   │  }).select('+password')          │
│                  │◄──────────────────│                                  │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ├──► User not found? Log attempt, return error
         │
         ▼
┌──────────────────┐
│  Check account   │──► Locked? Return "account locked" error
│  lockout         │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│  Verify password │──► Invalid? Increment failures, maybe lock
│  (Argon2)        │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  2FA enabled?    │──────────────────►│  Check: user.twoFactorAuth       │
│                  │                   │         .enabled === true        │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ├──► Yes + No code? Return "2FA required"
         │
         ├──► Yes + Code? Verify TOTP
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Reset failed    │──────────────────►│  db.users.updateOne(             │
│  attempts        │                   │    { _id: userId },              │
│                  │                   │    { $set: { 'lockout.*': 0 } }  │
│                  │◄──────────────────│  )                               │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Create/update   │──────────────────►│  db.user_devices.findOneAnd     │
│  device          │                   │    Update({ userId, fingerprint },│
│                  │                   │    { $set: deviceInfo,           │
│                  │                   │      $inc: { loginCount: 1 } },  │
│                  │◄──────────────────│    { upsert: true })             │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Create session  │──────────────────►│  db.sessions.insertOne({         │
│                  │                   │    userId, deviceInfo, location, │
│                  │                   │    status: "active",             │
│                  │                   │    expiresAt: +7 days            │
│                  │◄──────────────────│  })                              │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐
│  Generate JWTs   │ ◄── Sign with secrets (no DB)
│  access+refresh  │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Store refresh   │──────────────────►│  db.refresh_tokens.insertOne({   │
│  token           │                   │    userId, sessionId,            │
│                  │                   │    token: sha256(refreshToken),  │
│                  │                   │    familyId: uuid(),             │
│                  │◄──────────────────│    expiresAt: +7 days })         │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Log attempt     │──────────────────►│  db.login_attempts.insertOne({   │
│  (success)       │                   │    userId, email, ip,            │
│                  │◄──────────────────│    status: "success" })          │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Audit log       │──────────────────►│  db.audit_logs.insertOne({       │
│                  │                   │    action: "login_success",      │
│                  │                   │    sessionId })                  │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
Response: { user, tokens, session }
```

## 7.3 Token Refresh Data Flow

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        TOKEN REFRESH DATA FLOW                               │
└─────────────────────────────────────────────────────────────────────────────┘

POST /auth/refresh
{
  refreshToken: "abc123..."
}
       │
       ▼
┌──────────────────┐
│  Hash token      │ ◄── SHA-256 (no DB)
└────────┬─────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Find token      │──────────────────►│  db.refresh_tokens.findOne({     │
│                  │                   │    token: sha256(refreshToken),  │
│                  │                   │    expiresAt: { $gt: now },      │
│                  │◄──────────────────│    isRevoked: false })           │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ├──► Not found? Return "invalid token"
         │
         ▼
┌──────────────────┐
│  Check if used   │──► isUsed === true?
│  (reuse detect)  │
└────────┬─────────┘
         │
         ├──► REUSE DETECTED!
         │    ┌────────────────────────────────────────────────────────┐
         │    │  db.refresh_tokens.updateMany(                         │
         │    │    { familyId: token.familyId },                       │
         │    │    { $set: { isRevoked: true, revokedReason: "reuse" }}│
         │    │  )                                                     │
         │    │  Return "token reuse detected"                         │
         │    └────────────────────────────────────────────────────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Mark as used    │──────────────────►│  db.refresh_tokens.updateOne(    │
│                  │                   │    { _id: tokenId },             │
│                  │◄──────────────────│    { $set: { isUsed: true } })   │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Find user       │──────────────────►│  db.users.findOne({              │
│                  │                   │    _id: token.userId,            │
│                  │◄──────────────────│    isDeleted: false })           │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐
│  Generate new    │ ◄── Sign new JWTs (no DB)
│  token pair      │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Store new       │──────────────────►│  db.refresh_tokens.insertOne({   │
│  refresh token   │                   │    userId, sessionId,            │
│                  │                   │    token: sha256(newToken),      │
│                  │                   │    familyId: SAME_FAMILY_ID,     │
│                  │◄──────────────────│    expiresAt: +7 days })         │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
┌──────────────────┐                   ┌──────────────────────────────────┐
│  Update session  │──────────────────►│  db.sessions.updateOne(          │
│  activity        │                   │    { _id: sessionId },           │
│                  │◄──────────────────│    { $set: { lastActiveAt } })   │
└────────┬─────────┘                   └──────────────────────────────────┘
         │
         ▼
Response: { accessToken, refreshToken, expiresIn }
```

---

# 8. Query Patterns

## 8.1 Common Query Patterns

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                        COMMON QUERY PATTERNS                                 │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PATTERN: Find Active User by Email (Login)                                  │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  db.users.findOne({                                                         │
│    email: "user@example.com",                                               │
│    isDeleted: { $ne: true },                                                │
│    status: { $nin: ["suspended", "deactivated"] }                           │
│  }).select('+password')                                                     │
│                                                                              │
│  Index used: { email: 1 }                                                   │
│  Performance: O(1) - direct index lookup                                    │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PATTERN: Get User's Active Sessions                                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  db.sessions.find({                                                         │
│    userId: ObjectId("..."),                                                 │
│    status: "active",                                                        │
│    expiresAt: { $gt: new Date() }                                           │
│  }).sort({ lastActiveAt: -1 })                                              │
│                                                                              │
│  Index used: { userId: 1, status: 1 }                                       │
│  Performance: O(log n) - index scan                                         │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PATTERN: Rate Limit Check by IP                                             │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  db.login_attempts.countDocuments({                                         │
│    ip: "192.168.1.100",                                                     │
│    createdAt: { $gt: new Date(Date.now() - 60*60*1000) }  // -1 hour       │
│  })                                                                          │
│                                                                              │
│  Index used: { ip: 1, createdAt: -1 }                                       │
│  Performance: O(log n) - range scan with count                              │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PATTERN: Revoke Token Family (Reuse Detection)                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  db.refresh_tokens.updateMany(                                              │
│    { familyId: "abc-123-def" },                                             │
│    {                                                                         │
│      $set: {                                                                │
│        isRevoked: true,                                                     │
│        revokedAt: new Date(),                                               │
│        revokedReason: "token_reuse_detected"                                │
│      }                                                                       │
│    }                                                                         │
│  )                                                                           │
│                                                                              │
│  Index used: { familyId: 1 }                                                │
│  Performance: O(log n + k) where k = family size                            │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PATTERN: User Security Timeline                                             │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  db.audit_logs.find({                                                       │
│    userId: ObjectId("..."),                                                 │
│    action: { $in: [                                                         │
│      "login_success", "login_failed",                                       │
│      "password_changed", "2fa_enabled"                                      │
│    ]}                                                                        │
│  })                                                                          │
│  .sort({ createdAt: -1 })                                                   │
│  .limit(50)                                                                  │
│                                                                              │
│  Index used: { userId: 1, createdAt: -1 }                                   │
│  Performance: O(log n) - index scan with limit                              │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PATTERN: Admin List Users with Filters                                      │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  db.users.find({                                                            │
│    isDeleted: { $ne: true },                                                │
│    ...(role && { role }),                                                   │
│    ...(status && { status }),                                               │
│    ...(search && {                                                          │
│      $or: [                                                                 │
│        { email: { $regex: search, $options: 'i' } },                        │
│        { firstName: { $regex: search, $options: 'i' } },                    │
│        { lastName: { $regex: search, $options: 'i' } }                      │
│      ]                                                                       │
│    })                                                                        │
│  })                                                                          │
│  .sort({ createdAt: -1 })                                                   │
│  .skip((page - 1) * limit)                                                  │
│  .limit(limit)                                                               │
│                                                                              │
│  Note: Text search would be more efficient for search queries               │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PATTERN: Check Device Trust                                                 │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  db.user_devices.findOne({                                                  │
│    userId: ObjectId("..."),                                                 │
│    fingerprint: "device-fingerprint-hash",                                  │
│    trustStatus: "trusted",                                                  │
│    trustedUntil: { $gt: new Date() }                                        │
│  })                                                                          │
│                                                                              │
│  Index used: { userId: 1, fingerprint: 1 }                                  │
│  Performance: O(1) - direct compound index lookup                           │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 8.2 Aggregation Pipelines

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      AGGREGATION PIPELINES                                   │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PIPELINE: Security Dashboard Stats                                          │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  db.login_attempts.aggregate([                                              │
│    {                                                                         │
│      $match: {                                                              │
│        userId: ObjectId("..."),                                             │
│        createdAt: { $gt: thirtyDaysAgo }                                    │
│      }                                                                       │
│    },                                                                        │
│    {                                                                         │
│      $group: {                                                              │
│        _id: "$status",                                                      │
│        count: { $sum: 1 },                                                  │
│        lastAttempt: { $max: "$createdAt" }                                  │
│      }                                                                       │
│    },                                                                        │
│    {                                                                         │
│      $project: {                                                            │
│        status: "$_id",                                                      │
│        count: 1,                                                            │
│        lastAttempt: 1,                                                      │
│        _id: 0                                                               │
│      }                                                                       │
│    }                                                                         │
│  ])                                                                          │
│                                                                              │
│  Result:                                                                     │
│  [                                                                           │
│    { status: "success", count: 45, lastAttempt: "2024-01-15" },             │
│    { status: "failed_password", count: 3, lastAttempt: "2024-01-10" }       │
│  ]                                                                           │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PIPELINE: High-Risk Activity Report                                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  db.audit_logs.aggregate([                                                  │
│    {                                                                         │
│      $match: {                                                              │
│        riskLevel: { $in: ["high", "critical"] },                            │
│        createdAt: { $gt: lastWeek }                                         │
│      }                                                                       │
│    },                                                                        │
│    {                                                                         │
│      $lookup: {                                                             │
│        from: "users",                                                       │
│        localField: "userId",                                                │
│        foreignField: "_id",                                                 │
│        as: "user"                                                           │
│      }                                                                       │
│    },                                                                        │
│    { $unwind: "$user" },                                                    │
│    {                                                                         │
│      $group: {                                                              │
│        _id: {                                                               │
│          userId: "$userId",                                                 │
│          email: "$user.email"                                               │
│        },                                                                    │
│        highRiskEvents: { $sum: 1 },                                         │
│        actions: { $addToSet: "$action" },                                   │
│        maxRiskScore: { $max: "$riskScore" }                                 │
│      }                                                                       │
│    },                                                                        │
│    { $sort: { highRiskEvents: -1 } },                                       │
│    { $limit: 10 }                                                           │
│  ])                                                                          │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PIPELINE: Login Patterns by Hour                                            │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  db.login_attempts.aggregate([                                              │
│    {                                                                         │
│      $match: {                                                              │
│        status: "success",                                                   │
│        createdAt: { $gt: lastMonth }                                        │
│      }                                                                       │
│    },                                                                        │
│    {                                                                         │
│      $group: {                                                              │
│        _id: { $hour: "$createdAt" },                                        │
│        count: { $sum: 1 }                                                   │
│      }                                                                       │
│    },                                                                        │
│    { $sort: { _id: 1 } }                                                    │
│  ])                                                                          │
│                                                                              │
│  Result: Login distribution by hour (useful for anomaly detection)          │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

# 9. Data Lifecycle

## 9.1 Document Lifecycles

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         USER LIFECYCLE                                       │
└─────────────────────────────────────────────────────────────────────────────┘

  ┌──────────┐      ┌──────────┐      ┌──────────┐      ┌──────────┐
  │ CREATED  │─────►│ PENDING  │─────►│  ACTIVE  │─────►│ DELETED  │
  │          │      │          │      │          │      │ (soft)   │
  └──────────┘      └──────────┘      └──────────┘      └──────────┘
       │                 │                 │                 │
       │            Verify Email      Suspend/          Delete
       │                 │            Deactivate        Account
       │                 │                 │
       │                 │            ┌────┴────┐
       │                 │            ▼         ▼
       │                 │      ┌──────────┐ ┌──────────┐
       │                 │      │SUSPENDED │ │DEACTIVATD│
       │                 │      └──────────┘ └──────────┘
       │                 │            │           │
       │                 │            └─────┬─────┘
       │                 │                  │
       │                 │             Reactivate
       │                 │                  │
       │                 └──────────────────┘

  States:
  • pending     - Email not verified
  • active      - Normal operation
  • suspended   - Temporarily blocked (admin action)
  • deactivated - User requested deactivation
  • isDeleted   - Soft deleted (retained for audit)


┌─────────────────────────────────────────────────────────────────────────────┐
│                        SESSION LIFECYCLE                                     │
└─────────────────────────────────────────────────────────────────────────────┘

  ┌──────────┐      ┌──────────┐      ┌──────────┐
  │ CREATED  │─────►│  ACTIVE  │─────►│ REVOKED  │
  │          │      │          │      │          │
  └──────────┘      └──────────┘      └──────────┘
                         │                 │
                         │           User logout,
                         │           Password change,
                         │           Admin force logout
                         │
                         │
                         ▼
                    ┌──────────┐
                    │ EXPIRED  │ ◄── TTL auto-delete
                    │(deleted) │
                    └──────────┘

  Lifetime: 7 days (configurable)
  TTL: Document auto-deleted after expiresAt


┌─────────────────────────────────────────────────────────────────────────────┐
│                      REFRESH TOKEN LIFECYCLE                                 │
└─────────────────────────────────────────────────────────────────────────────┘

  ┌──────────┐      ┌──────────┐      ┌──────────┐
  │ CREATED  │─────►│  VALID   │─────►│   USED   │
  │          │      │          │      │(rotated) │
  └──────────┘      └──────────┘      └──────────┘
                         │                 │
                         │                 └──► Can trigger reuse detection
                         │
                    ┌────┴────┐
                    ▼         ▼
              ┌──────────┐ ┌──────────┐
              │ REVOKED  │ │ EXPIRED  │
              │          │ │(deleted) │
              └──────────┘ └──────────┘

  Lifetime: 7 days
  Rotation: Creates new token, marks old as "used"
  Reuse: If "used" token is presented again → revoke family


┌─────────────────────────────────────────────────────────────────────────────┐
│                      AUTH TOKEN LIFECYCLE                                    │
└─────────────────────────────────────────────────────────────────────────────┘

  ┌──────────┐      ┌──────────┐      ┌──────────┐
  │ CREATED  │─────►│  VALID   │─────►│   USED   │
  │          │      │          │      │(consumed)│
  └──────────┘      └──────────┘      └──────────┘
                         │                 │
                         │                 └──► One-time use, cannot reuse
                         │
                         ▼
                    ┌──────────┐
                    │ EXPIRED  │ ◄── TTL auto-delete
                    │(deleted) │
                    └──────────┘

  Types & Lifetimes:
  • email_verification: 24 hours
  • password_reset: 1 hour
  • email_change: 24 hours
  • magic_link: 15 minutes
```

## 9.2 TTL (Time-To-Live) Configuration

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         TTL CONFIGURATION                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Collection          Field         TTL Duration    Purpose                  │
│  ─────────────────────────────────────────────────────────────              │
│  sessions            expiresAt     0 seconds*      Clean expired sessions   │
│  refresh_tokens      expiresAt     0 seconds*      Clean expired tokens     │
│  auth_tokens         expiresAt     0 seconds*      Clean expired tokens     │
│  login_attempts      createdAt     30 days         Security retention       │
│                                                                              │
│  * "0 seconds" means delete when expiresAt is reached                       │
│    (the field itself contains the expiration datetime)                      │
│                                                                              │
│  ⚠️  IMPORTANT: audit_logs has NO TTL                                       │
│      Audit logs are retained indefinitely for compliance                    │
│                                                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│  How MongoDB TTL Works:                                                      │
│                                                                              │
│  1. Background thread runs every 60 seconds                                 │
│  2. Scans TTL indexes for expired documents                                 │
│  3. Deletes in batches                                                      │
│                                                                              │
│  ⚠️  Implications:                                                          │
│  • Documents may exist up to ~60 seconds past expiration                    │
│  • Always check expiration in application logic too                         │
│  • Example: Don't just rely on TTL for token validation                     │
│                                                                              │
│  // Always check in code:                                                   │
│  if (token.expiresAt < new Date()) {                                        │
│    throw new Error('Token expired');                                        │
│  }                                                                           │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

# 10. Security Considerations

## 10.1 Sensitive Data Handling

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      SENSITIVE DATA HANDLING                                 │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  DATA CLASSIFICATION                                                         │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  🔴 CRITICAL - Never expose, encrypted at rest                              │
│  ├── User passwords (Argon2 hashed)                                         │
│  ├── 2FA secrets (AES-256 encrypted)                                        │
│  └── Backup codes (SHA-256 hashed)                                          │
│                                                                              │
│  🟠 SENSITIVE - Internal only, hashed for storage                           │
│  ├── Refresh tokens (SHA-256 hashed)                                        │
│  ├── Auth tokens (SHA-256 hashed)                                           │
│  └── Device fingerprints (SHA-256 hashed)                                   │
│                                                                              │
│  🟡 PRIVATE - User data, protected by auth                                  │
│  ├── Email addresses                                                        │
│  ├── IP addresses (in logs)                                                 │
│  ├── User agents                                                            │
│  └── Location data                                                          │
│                                                                              │
│  🟢 PUBLIC - Safe to expose                                                 │
│  ├── User ID                                                                │
│  ├── Role                                                                   │
│  └── Account status                                                         │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  FIELD-LEVEL SECURITY                                                        │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  // Password field excluded by default                                      │
│  @Prop({ select: false })                                                   │
│  password: string;                                                          │
│                                                                              │
│  // Must explicitly request                                                 │
│  const user = await User.findById(id).select('+password');                  │
│                                                                              │
│  // Response transformation (never expose password)                         │
│  toJSON() {                                                                 │
│    const obj = this.toObject();                                             │
│    delete obj.password;                                                     │
│    delete obj.twoFactorAuth.secret;                                         │
│    delete obj.twoFactorAuth.backupCodes;                                    │
│    return obj;                                                              │
│  }                                                                           │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 10.2 Database Access Patterns

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      DATABASE ACCESS PATTERNS                                │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PRINCIPLE: Minimal Privilege                                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Application Database User Permissions:                                      │
│                                                                              │
│  ┌────────────────────────────────────────────────────────────────┐         │
│  │  COLLECTION        READ    WRITE   DELETE   ADMIN              │         │
│  │  ─────────────────────────────────────────────────             │         │
│  │  users             ✓       ✓       ✗*       ✗                 │         │
│  │  sessions          ✓       ✓       ✓        ✗                 │         │
│  │  refresh_tokens    ✓       ✓       ✓        ✗                 │         │
│  │  auth_tokens       ✓       ✓       ✓        ✗                 │         │
│  │  login_attempts    ✓       ✓       ✗        ✗                 │         │
│  │  audit_logs        ✓       ✓       ✗        ✗                 │         │
│  │  user_devices      ✓       ✓       ✓        ✗                 │         │
│  │  oauth_accounts    ✓       ✓       ✓        ✗                 │         │
│  └────────────────────────────────────────────────────────────────┘         │
│                                                                              │
│  * Users are soft-deleted only (isDeleted: true)                            │
│  * Audit logs and login attempts are NEVER deleted by app                   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  PRINCIPLE: Query Injection Prevention                                       │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  // ❌ VULNERABLE - User input directly in query                            │
│  db.users.find({ email: req.body.email })                                   │
│                                                                              │
│  // If req.body.email = { $gt: "" }                                         │
│  // Returns ALL users!                                                      │
│                                                                              │
│  // ✅ SAFE - Mongoose with TypeScript                                      │
│  // DTOs validate input types                                               │
│  @IsEmail()                                                                 │
│  email: string;  // Guaranteed to be string, not object                     │
│                                                                              │
│  // Repository always uses typed inputs                                     │
│  async findByEmail(email: string) {                                         │
│    return this.userModel.findOne({ email }).exec();                         │
│  }                                                                           │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

# 11. Performance Optimization

## 11.1 Query Optimization

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       QUERY OPTIMIZATION                                     │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  RULE 1: Index Prefix Matching                                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  Index: { userId: 1, status: 1, createdAt: -1 }                             │
│                                                                              │
│  ✅ Uses index:                                                             │
│     find({ userId: x })                                                     │
│     find({ userId: x, status: y })                                          │
│     find({ userId: x, status: y }).sort({ createdAt: -1 })                  │
│                                                                              │
│  ❌ Doesn't use index:                                                      │
│     find({ status: y })           ← Missing userId prefix                   │
│     find({ createdAt: z })        ← Missing userId, status prefix           │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  RULE 2: Covered Queries                                                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  A "covered query" returns data entirely from the index                     │
│  (no document fetch needed)                                                  │
│                                                                              │
│  Index: { email: 1, status: 1 }                                             │
│                                                                              │
│  // Covered - all fields in index                                           │
│  db.users.find(                                                             │
│    { email: "user@example.com" },                                           │
│    { email: 1, status: 1, _id: 0 }                                          │
│  ).explain("executionStats")                                                │
│  // totalDocsExamined: 0  ← No document reads!                              │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  RULE 3: Avoid $or When Possible                                             │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  // ❌ Slow - $or often can't use indexes efficiently                       │
│  db.users.find({                                                            │
│    $or: [                                                                   │
│      { email: { $regex: "john" } },                                         │
│      { firstName: { $regex: "john" } }                                      │
│    ]                                                                         │
│  })                                                                          │
│                                                                              │
│  // ✅ Better - Use text index for search                                   │
│  db.users.createIndex({ email: "text", firstName: "text", lastName: "text" })│
│  db.users.find({ $text: { $search: "john" } })                              │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  RULE 4: Pagination with Cursor                                              │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  // ❌ Slow for large offsets                                               │
│  db.audit_logs.find().skip(10000).limit(20)                                 │
│  // Must scan 10,000 documents to skip them                                 │
│                                                                              │
│  // ✅ Fast - cursor-based pagination                                       │
│  db.audit_logs.find({                                                       │
│    createdAt: { $lt: lastSeenCreatedAt }                                    │
│  })                                                                          │
│  .sort({ createdAt: -1 })                                                   │
│  .limit(20)                                                                  │
│  // Uses index, no skip needed                                              │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 11.2 Connection Pooling

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       CONNECTION POOLING                                     │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  MongoDB Driver Default Pool Size: 100 connections                          │
│                                                                              │
│  Recommended settings for auth system:                                      │
│                                                                              │
│  MongooseModule.forRoot(uri, {                                              │
│    maxPoolSize: 50,        // Max connections                               │
│    minPoolSize: 10,        // Keep warm connections                         │
│    maxIdleTimeMS: 30000,   // Close idle after 30s                          │
│    waitQueueTimeoutMS: 5000, // Fail fast if pool exhausted                 │
│  })                                                                          │
│                                                                              │
│  Sizing formula:                                                             │
│    Pool Size = (CPU cores × 2) + (effective spindle count)                  │
│    For cloud: Start with 50, monitor and adjust                             │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

# 12. Migration Strategies

## 12.1 Schema Evolution

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       SCHEMA EVOLUTION                                       │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  STRATEGY 1: Add New Field (Non-Breaking)                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  // Adding a new field is safe - old documents still work                   │
│                                                                              │
│  // 1. Update schema with default value                                     │
│  @Prop({ default: false })                                                  │
│  mfaRequired: boolean;                                                      │
│                                                                              │
│  // 2. Optionally backfill existing documents                               │
│  db.users.updateMany(                                                       │
│    { mfaRequired: { $exists: false } },                                     │
│    { $set: { mfaRequired: false } }                                         │
│  )                                                                           │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  STRATEGY 2: Rename Field                                                    │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  // Renaming: firstName → givenName                                         │
│                                                                              │
│  // Step 1: Add new field, copy data                                        │
│  db.users.updateMany(                                                       │
│    { firstName: { $exists: true } },                                        │
│    [{ $set: { givenName: "$firstName" } }]                                  │
│  )                                                                           │
│                                                                              │
│  // Step 2: Update application code to use givenName                        │
│  // Deploy and verify                                                       │
│                                                                              │
│  // Step 3: Remove old field (optional, can leave for safety)               │
│  db.users.updateMany(                                                       │
│    {},                                                                       │
│    { $unset: { firstName: "" } }                                            │
│  )                                                                           │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│  STRATEGY 3: Change Field Type                                               │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  // Changing role from string to array (more flexible)                      │
│  // role: "admin" → roles: ["admin"]                                        │
│                                                                              │
│  // Step 1: Add new field with transformed data                             │
│  db.users.updateMany(                                                       │
│    { role: { $exists: true }, roles: { $exists: false } },                  │
│    [{ $set: { roles: ["$role"] } }]                                         │
│  )                                                                           │
│                                                                              │
│  // Step 2: Update application to read from roles                           │
│  // Step 3: Update application to write to roles                            │
│  // Step 4: Update indexes                                                  │
│  // Step 5: Remove old field                                                │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

## 12.2 Index Management

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                       INDEX MANAGEMENT                                       │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  // List all indexes                                                        │
│  db.users.getIndexes()                                                      │
│                                                                              │
│  // Create index in background (non-blocking)                               │
│  db.users.createIndex(                                                      │
│    { newField: 1 },                                                         │
│    { background: true }  // MongoDB 4.2+ builds in background by default   │
│  )                                                                           │
│                                                                              │
│  // Drop unused index                                                       │
│  db.users.dropIndex("old_index_name")                                       │
│                                                                              │
│  // Check index usage                                                       │
│  db.users.aggregate([                                                       │
│    { $indexStats: {} }                                                      │
│  ])                                                                          │
│                                                                              │
│  ⚠️  Never drop _id index                                                   │
│  ⚠️  Monitor index build progress on large collections                      │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

# Summary

## Quick Reference Card

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                      DATABASE QUICK REFERENCE                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  COLLECTIONS (8)                                                             │
│  ───────────────                                                            │
│  users              Core identity and authentication                        │
│  sessions           Login sessions per device                               │
│  refresh_tokens     JWT refresh tokens (rotated)                            │
│  auth_tokens        One-time tokens (verify, reset)                         │
│  user_devices       Device trust management                                 │
│  oauth_accounts     Social login connections                                │
│  login_attempts     Rate limiting and history                               │
│  audit_logs         Security event log (immutable)                          │
│                                                                              │
│  KEY PATTERNS                                                                │
│  ────────────                                                               │
│  Embedding          1:1 owned data (2FA, lockout)                           │
│  References         1:N relationships (sessions, tokens)                    │
│  TTL Indexes        Auto-cleanup (sessions, tokens, attempts)               │
│  Soft Delete        Users never hard deleted                                │
│                                                                              │
│  SECURITY                                                                    │
│  ────────                                                                   │
│  Passwords          Argon2id hashed                                         │
│  2FA Secrets        AES-256-GCM encrypted                                   │
│  Tokens             SHA-256 hashed (never store raw)                        │
│  Audit Logs         Never deleted (compliance)                              │
│                                                                              │
│  INDEX TYPES                                                                 │
│  ───────────                                                                │
│  Unique             email, token                                            │
│  Compound           userId + status, ip + createdAt                         │
│  TTL                expiresAt (auto-delete)                                 │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

*Document Version: 1.0*  
*Last Updated: January 2025*  
*Database: MongoDB 7.x with Mongoose 8.x*
