import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { UsersService } from '../services/users.service';
import {
  Roles,
  CurrentUser,
  DeviceInfo,
  type AuthenticatedUser,
  type RequestDeviceInfo,
} from '../../../common';
import {
  ListUsersQueryDto,
  AdminCreateUserDto,
  AdminUpdateUserDto,
} from '../dto';

/**
 * Admin Users Controller
 * 
 * Admin-only endpoints for user management:
 * 
 * GET    /admin/users              - List all users
 * GET    /admin/users/:id          - Get user by ID
 * POST   /admin/users              - Create new user
 * PUT    /admin/users/:id          - Update user
 * DELETE /admin/users/:id          - Delete user
 * POST   /admin/users/:id/unlock   - Unlock user account
 * POST   /admin/users/:id/logout   - Force logout user
 */
@Controller('admin/users')
@Roles('admin', 'super_admin')
export class AdminUsersController {
  constructor(private readonly usersService: UsersService) {}

  /**
   * List all users (paginated, filterable)
   */
  @Get()
  async listUsers(@Query() query: ListUsersQueryDto) {
    return this.usersService.adminListUsers(query);
  }

  /**
   * Get user by ID
   */
  @Get(':id')
  async getUser(@Param('id') id: string) {
    const user = await this.usersService.adminGetUser(id);
    return { user };
  }

  /**
   * Create new user
   */
  @Post()
  async createUser(
    @Body() dto: AdminCreateUserDto,
    @CurrentUser() admin: AuthenticatedUser,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    const user = await this.usersService.adminCreateUser(dto, admin, deviceInfo);
    return { user, message: 'User created successfully.' };
  }

  /**
   * Update user
   */
  @Put(':id')
  async updateUser(
    @Param('id') id: string,
    @Body() dto: AdminUpdateUserDto,
    @CurrentUser() admin: AuthenticatedUser,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    const user = await this.usersService.adminUpdateUser(id, dto, admin, deviceInfo);
    return { user, message: 'User updated successfully.' };
  }

  /**
   * Delete user (soft delete)
   */
  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async deleteUser(
    @Param('id') id: string,
    @CurrentUser() admin: AuthenticatedUser,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.usersService.adminDeleteUser(id, admin, deviceInfo);
    return { message: 'User deleted successfully.' };
  }

  /**
   * Unlock user account
   */
  @Post(':id/unlock')
  @HttpCode(HttpStatus.OK)
  async unlockUser(
    @Param('id') id: string,
    @CurrentUser() admin: AuthenticatedUser,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    await this.usersService.adminUnlockUser(id, admin, deviceInfo);
    return { message: 'User account unlocked.' };
  }

  /**
   * Force logout user from all devices
   */
  @Post(':id/logout')
  @HttpCode(HttpStatus.OK)
  async forceLogout(
    @Param('id') id: string,
    @CurrentUser() admin: AuthenticatedUser,
    @DeviceInfo() deviceInfo: RequestDeviceInfo,
  ) {
    const count = await this.usersService.adminForceLogout(id, admin, deviceInfo);
    return {
      message: `User logged out from ${count} device(s).`,
      revokedSessions: count,
    };
  }
}
