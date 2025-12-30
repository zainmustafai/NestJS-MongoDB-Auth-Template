import { Module } from '@nestjs/common';

// Services
import { UsersService } from './services/users.service';

// Controllers
import { UsersController } from './controllers/users.controller';
import { AdminUsersController } from './controllers/admin-users.controller';

/**
 * Users Module
 * 
 * Provides user management functionality:
 * 
 * User-facing:
 * - Profile management
 * - Email change
 * - Device management
 * - Account deletion
 * 
 * Admin:
 * - User CRUD
 * - Account unlock
 * - Force logout
 * 
 * Dependencies:
 * - DatabaseModule (global) - provides repositories
 * - AppConfigModule (global) - provides configuration
 */
@Module({
  controllers: [UsersController, AdminUsersController],
  providers: [UsersService],
  exports: [UsersService],
})
export class UsersModule {}
