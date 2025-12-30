import { SetMetadata } from '@nestjs/common';
import { METADATA_KEYS } from '../constants';
import type { UserRole } from '../../database/schemas';

/**
 * @Roles() Decorator
 * 
 * Restricts route access to specific user roles.
 * Use with RolesGuard.
 * 
 * @example
 * ```typescript
 * @Roles('admin', 'super_admin')
 * @Get('admin/users')
 * async getUsers() {
 *   // Only admins can access
 * }
 * ```
 */
export const Roles = (...roles: UserRole[]) => SetMetadata(METADATA_KEYS.ROLES, roles);
