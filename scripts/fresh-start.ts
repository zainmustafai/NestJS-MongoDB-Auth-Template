/**
 * Fresh Start Script
 * 
 * Resets the entire database and optionally seeds initial data.
 * 
 * Usage:
 *   bun run fresh-start.ts
 *   bun run fresh-start.ts --seed        # Reset + seed admin user
 *   bun run fresh-start.ts --drop-db     # Drop entire database (not just collections)
 * 
 * ⚠️  WARNING: This will DELETE ALL DATA. Use only in development!
 */

import mongoose from 'mongoose';
import * as argon2 from 'argon2';
import * as readline from 'readline';
import * as dotenv from 'dotenv';
import type { CreateIndexesOptions, IndexSpecification } from 'mongodb';

// Load environment variables
dotenv.config();

// =============================================================================
// CONFIGURATION
// =============================================================================

const CONFIG = {
    databaseUrl: process.env.DATABASE_URL || 'mongodb://localhost:27017/auth_system',

    // Collections to drop (in order to handle references)
    collections: [
        'audit_logs',
        'login_attempts',
        'refresh_tokens',
        'auth_tokens',
        'sessions',
        'user_devices',
        'oauth_accounts',
        'users',
    ],

    // Default admin user for seeding
    defaultAdmin: {
        email: 'admin@example.com',
        password: 'Admin@123456',
        firstName: 'System',
        lastName: 'Administrator',
        role: 'super_admin',
    },

    // Argon2 options (same as in the app)
    argon2Options: {
        type: argon2.argon2id,
        memoryCost: 65536,
        timeCost: 3,
        parallelism: 4,
    },
};

// =============================================================================
// COLORS FOR CONSOLE OUTPUT
// =============================================================================

const colors = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
};

const log = {
    info: (msg: string) => console.log(`${colors.blue}ℹ${colors.reset} ${msg}`),
    success: (msg: string) => console.log(`${colors.green}✓${colors.reset} ${msg}`),
    warning: (msg: string) => console.log(`${colors.yellow}⚠${colors.reset} ${msg}`),
    error: (msg: string) => console.log(`${colors.red}✗${colors.reset} ${msg}`),
    step: (msg: string) => console.log(`${colors.cyan}→${colors.reset} ${msg}`),
    header: (msg: string) => console.log(`\n${colors.bright}${colors.magenta}${msg}${colors.reset}\n`),
};

// =============================================================================
// HELPER FUNCTIONS
// =============================================================================

/**
 * Prompt user for confirmation
 */
async function confirm(message: string): Promise<boolean> {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    return new Promise((resolve) => {
        rl.question(`${colors.yellow}${message} (yes/no): ${colors.reset}`, (answer) => {
            rl.close();
            resolve(answer.toLowerCase() === 'yes' || answer.toLowerCase() === 'y');
        });
    });
}

/**
 * Parse command line arguments
 */
function parseArgs(): { seed: boolean; dropDb: boolean; force: boolean } {
    const args = process.argv.slice(2);
    return {
        seed: args.includes('--seed') || args.includes('-s'),
        dropDb: args.includes('--drop-db') || args.includes('-d'),
        force: args.includes('--force') || args.includes('-f'),
    };
}

/**
 * Hash password using Argon2
 */
async function hashPassword(password: string): Promise<string> {
    return argon2.hash(password, CONFIG.argon2Options);
}

/**
 * Connect to MongoDB
 */
async function connectDatabase(): Promise<typeof mongoose> {
    log.step(`Connecting to database...`);

    try {
        await mongoose.connect(CONFIG.databaseUrl);
        log.success(`Connected to: ${CONFIG.databaseUrl.replace(/\/\/.*:.*@/, '//***:***@')}`);
        return mongoose;
    } catch (error) {
        log.error(`Failed to connect: ${(error as Error).message}`);
        throw error;
    }
}

/**
 * Drop all collections
 */
async function dropCollections(): Promise<void> {
    log.header('🗑️  DROPPING COLLECTIONS');

    const db = mongoose.connection.db;
    if (!db) {
        throw new Error('Database connection not established');
    }

    // Get existing collections
    const existingCollections = await db.listCollections().toArray();
    const existingNames = existingCollections.map((c) => c.name);

    for (const collectionName of CONFIG.collections) {
        if (existingNames.includes(collectionName)) {
            try {
                await db.dropCollection(collectionName);
                log.success(`Dropped: ${collectionName}`);
            } catch (error) {
                log.warning(`Failed to drop ${collectionName}: ${(error as Error).message}`);
            }
        } else {
            log.info(`Skipped (not found): ${collectionName}`);
        }
    }
}

/**
 * Drop entire database
 */
async function dropDatabase(): Promise<void> {
    log.header('💣 DROPPING ENTIRE DATABASE');

    const db = mongoose.connection.db;
    if (!db) {
        throw new Error('Database connection not established');
    }

    try {
        await db.dropDatabase();
        log.success(`Database dropped successfully`);
    } catch (error) {
        log.error(`Failed to drop database: ${(error as Error).message}`);
        throw error;
    }
}

/**
 * Create indexes
 */
async function createIndexes(): Promise<void> {
    log.header('📇 CREATING INDEXES');

    const db = mongoose.connection.db;
    if (!db) {
        throw new Error('Database connection not established');
    }

    const indexes: Array<{
        collection: string;
        index: IndexSpecification;
        options?: CreateIndexesOptions;
    }> = [
            // Users
            { collection: 'users', index: { email: 1 }, options: { unique: true } },
            { collection: 'users', index: { status: 1, isDeleted: 1 } },
            { collection: 'users', index: { role: 1 } },
            { collection: 'users', index: { createdAt: -1 } },

            // Sessions
            { collection: 'sessions', index: { userId: 1, status: 1 } },
            { collection: 'sessions', index: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },

            // Refresh Tokens
            { collection: 'refresh_tokens', index: { token: 1 } },
            { collection: 'refresh_tokens', index: { userId: 1 } },
            { collection: 'refresh_tokens', index: { familyId: 1 } },
            { collection: 'refresh_tokens', index: { sessionId: 1 } },
            { collection: 'refresh_tokens', index: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },

            // Auth Tokens
            { collection: 'auth_tokens', index: { token: 1 } },
            { collection: 'auth_tokens', index: { userId: 1, type: 1 } },
            { collection: 'auth_tokens', index: { expiresAt: 1 }, options: { expireAfterSeconds: 0 } },

            // Login Attempts
            { collection: 'login_attempts', index: { ip: 1, createdAt: -1 } },
            { collection: 'login_attempts', index: { email: 1, createdAt: -1 } },
            { collection: 'login_attempts', index: { userId: 1, createdAt: -1 } },
            { collection: 'login_attempts', index: { createdAt: 1 }, options: { expireAfterSeconds: 30 * 24 * 60 * 60 } }, // 30 days

            // Audit Logs
            { collection: 'audit_logs', index: { userId: 1, createdAt: -1 } },
            { collection: 'audit_logs', index: { action: 1, createdAt: -1 } },
            { collection: 'audit_logs', index: { riskLevel: 1, createdAt: -1 } },
            { collection: 'audit_logs', index: { createdAt: -1 } },

            // User Devices
            { collection: 'user_devices', index: { userId: 1, fingerprint: 1 }, options: { unique: true } },
            { collection: 'user_devices', index: { userId: 1, trustStatus: 1 } },

            // OAuth Accounts
            { collection: 'oauth_accounts', index: { provider: 1, providerId: 1 }, options: { unique: true } },
            { collection: 'oauth_accounts', index: { userId: 1 } },
        ];

    for (const { collection, index, options } of indexes) {
        try {
            // Ensure collection exists
            const collections = await db.listCollections({ name: collection }).toArray();
            if (collections.length === 0) {
                await db.createCollection(collection);
            }

            await db.collection(collection).createIndex(index, options);
            log.success(`Index created: ${collection} (${JSON.stringify(index)})`);
        } catch (error) {
            // Ignore "already exists" errors
            if (!(error as Error).message.includes('already exists')) {
                log.warning(`Index failed: ${collection} - ${(error as Error).message}`);
            }
        }
    }
}

/**
 * Seed default admin user
 */
async function seedAdminUser(): Promise<void> {
    log.header('🌱 SEEDING USERS FOR ALL ROLES');

    const db = mongoose.connection.db;
    if (!db) {
        throw new Error('Database connection not established');
    }

    // Define users for all roles
    const usersToSeed = [
        {
            email: 'user@example.com',
            password: 'User@123456',
            firstName: 'Normal',
            lastName: 'User',
            role: 'user',
        },
        {
            email: 'admin@example.com',
            password: 'Admin@123456',
            firstName: 'Admin',
            lastName: 'User',
            role: 'admin',
        },
        {
            email: 'superadmin@example.com',
            password: 'SuperAdmin@123456',
            firstName: 'Super',
            lastName: 'Admin',
            role: 'super_admin',
        },
    ];

    for (const userSeed of usersToSeed) {
        // Hash password
        log.step(`Hashing password for ${userSeed.email}...`);
        const hashedPassword = await hashPassword(userSeed.password);

        // Create user document
        const user = {
            email: userSeed.email.toLowerCase(),
            password: hashedPassword,
            firstName: userSeed.firstName,
            lastName: userSeed.lastName,
            role: userSeed.role,
            status: 'active',
            emailVerified: true,
            emailVerifiedAt: new Date(),
            twoFactorAuth: {
                enabled: false,
                secret: null,
                verifiedAt: null,
                backupCodes: [],
            },
            lockout: {
                failedAttempts: 0,
                lastFailedAt: null,
                lockedUntil: null,
                isLocked: false,
            },
            passwordHistory: [],
            isDeleted: false,
            deletedAt: null,
            createdAt: new Date(),
            updatedAt: new Date(),
            lastLoginAt: null,
            lastActiveAt: null,
            passwordChangedAt: new Date(),
        };

        // Insert user
        try {
            const result = await db.collection('users').insertOne(user);
            log.success(`User created: ${userSeed.email}`);
            log.info(`  ID: ${result.insertedId}`);
            log.info(`  Password: ${userSeed.password}`);
            log.info(`  Role: ${userSeed.role}`);

            // Create audit log for user creation
            await db.collection('audit_logs').insertOne({
                userId: result.insertedId,
                action: 'register',
                deviceInfo: {
                    userAgent: 'fresh-start-script',
                    ip: '127.0.0.1',
                },
                details: {
                    method: 'seed',
                    note: 'Created by fresh-start script',
                },
                success: true,
                riskScore: 0,
                riskLevel: 'low',
                createdAt: new Date(),
            });
            log.success('Audit log entry created');
        } catch (error) {
            if ((error as Error).message.includes('duplicate key')) {
                log.warning(`User already exists: ${userSeed.email}`);
            } else {
                throw error;
            }
        }
    }
}

/**
 * Print summary
 */
function printSummary(args: { seed: boolean; dropDb: boolean }): void {
    log.header('📊 SUMMARY');

    console.log(`
${colors.green}Database has been reset successfully!${colors.reset}

${colors.cyan}What was done:${colors.reset}
  • ${args.dropDb ? 'Entire database dropped' : 'All collections dropped'}
  • Indexes recreated
  ${args.seed ? `• Admin user seeded
  
${colors.yellow}Admin Credentials:${colors.reset}
  Email:    ${CONFIG.defaultAdmin.email}
  Password: ${CONFIG.defaultAdmin.password}
  Role:     ${CONFIG.defaultAdmin.role}` : ''}

${colors.cyan}Next steps:${colors.reset}
  1. Start the application: ${colors.bright}bun run start:dev${colors.reset}
  2. ${args.seed ? `Login with admin credentials` : `Register a new user or run with --seed`}
  3. Test the API at: ${colors.bright}http://localhost:3000/api/v1${colors.reset}

${colors.yellow}⚠️  Remember: Never run this script in production!${colors.reset}
`);
}

// =============================================================================
// MAIN EXECUTION
// =============================================================================

async function main(): Promise<void> {
    console.log(`
${colors.bright}${colors.red}
╔═══════════════════════════════════════════════════════════════╗
║                                                               ║
║     🔥 FRESH START - DATABASE RESET SCRIPT 🔥                 ║
║                                                               ║
║     This will DELETE ALL DATA in your database!               ║
║                                                               ║
╚═══════════════════════════════════════════════════════════════╝
${colors.reset}`);

    const args = parseArgs();

    // Show what will happen
    log.info(`Database: ${CONFIG.databaseUrl.replace(/\/\/.*:.*@/, '//***:***@')}`);
    log.info(`Mode: ${args.dropDb ? 'Drop entire database' : 'Drop collections only'}`);
    log.info(`Seed admin: ${args.seed ? 'Yes' : 'No'}`);

    // Safety check for production
    if (process.env.NODE_ENV === 'production') {
        log.error('This script cannot run in production!');
        log.error('Set NODE_ENV to "development" or "test"');
        process.exit(1);
    }

    // Confirm unless --force flag
    if (!args.force) {
        console.log('');
        const confirmed = await confirm('Are you sure you want to continue?');
        if (!confirmed) {
            log.info('Operation cancelled.');
            process.exit(0);
        }
    }

    try {
        // Connect to database
        await connectDatabase();

        // Drop data
        if (args.dropDb) {
            await dropDatabase();
        } else {
            await dropCollections();
        }

        // Recreate indexes
        await createIndexes();

        // Seed admin user if requested
        if (args.seed) {
            await seedAdminUser();
        }

        // Print summary
        printSummary(args);

    } catch (error) {
        log.error(`Fatal error: ${(error as Error).message}`);
        console.error(error);
        process.exit(1);
    } finally {
        // Close connection
        await mongoose.disconnect();
        log.info('Database connection closed.');
    }
}

// Run
main();