import { Module, Global } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ConfigModule, ConfigService } from '@nestjs/config';

// Import all schemas
import {
  User,
  UserSchema,
  Session,
  SessionSchema,
  RefreshToken,
  RefreshTokenSchema,
  AuthToken,
  AuthTokenSchema,
  OAuthAccount,
  OAuthAccountSchema,
  LoginAttempt,
  LoginAttemptSchema,
  AuditLog,
  AuditLogSchema,
  UserDevice,
  UserDeviceSchema,
} from './schemas';

// Import all repositories
import {
  UserRepository,
  SessionRepository,
  RefreshTokenRepository,
  AuthTokenRepository,
  OAuthAccountRepository,
  LoginAttemptRepository,
  AuditLogRepository,
  UserDeviceRepository,
} from './repositories';

/**
 * All schema registrations for MongooseModule
 */
const SCHEMA_REGISTRATIONS = [
  { name: User.name, schema: UserSchema },
  { name: Session.name, schema: SessionSchema },
  { name: RefreshToken.name, schema: RefreshTokenSchema },
  { name: AuthToken.name, schema: AuthTokenSchema },
  { name: OAuthAccount.name, schema: OAuthAccountSchema },
  { name: LoginAttempt.name, schema: LoginAttemptSchema },
  { name: AuditLog.name, schema: AuditLogSchema },
  { name: UserDevice.name, schema: UserDeviceSchema },
];

/**
 * All repositories
 */
const REPOSITORIES = [
  UserRepository,
  SessionRepository,
  RefreshTokenRepository,
  AuthTokenRepository,
  OAuthAccountRepository,
  LoginAttemptRepository,
  AuditLogRepository,
  UserDeviceRepository,
];

/**
 * Database Module
 *
 * @Global() makes this module's exports available everywhere
 * without importing in each module
 */
@Global()
@Module({
  imports: [
    // Async configuration to access environment variables
    MongooseModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        uri: configService.get<string>('DATABASE_URL'),
        retryWrites: true,
        w: 'majority',
        maxPoolSize: 10,
        serverSelectionTimeoutMS: 5000,
        socketTimeoutMS: 45000,
      }),
    }),

    // Register all schemas
    MongooseModule.forFeature(SCHEMA_REGISTRATIONS),
  ],
  providers: [...REPOSITORIES],
  exports: [MongooseModule, ...REPOSITORIES],
})
export class DatabaseModule {}

/**
 * Export schema names for type-safe model injection
 *
 * Usage in services:
 * @InjectModel(MODELS.User) private userModel: Model<UserDocument>
 */
export const MODELS = {
  User: User.name,
  Session: Session.name,
  RefreshToken: RefreshToken.name,
  AuthToken: AuthToken.name,
  OAuthAccount: OAuthAccount.name,
  LoginAttempt: LoginAttempt.name,
  AuditLog: AuditLog.name,
  UserDevice: UserDevice.name,
} as const;
