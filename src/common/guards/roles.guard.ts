import {
  Injectable,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { METADATA_KEYS } from '../constants';
import type { UserRole } from '../../database/schemas';
import type { AuthenticatedUser } from '../decorators';

/**
 * Roles Guard
 * 
 * Restricts access based on user roles.
 * Use with @Roles() decorator.
 * 
 * @example
 * ```typescript
 * // Apply to specific route
 * @UseGuards(RolesGuard)
 * @Roles('admin')
 * @Get('admin-only')
 * async adminRoute() { ... }
 * 
 * // Or apply globally after JwtAuthGuard
 * providers: [
 *   { provide: APP_GUARD, useClass: JwtAuthGuard },
 *   { provide: APP_GUARD, useClass: RolesGuard },
 * ]
 * ```
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    // Get required roles from decorator
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(
      METADATA_KEYS.ROLES,
      [context.getHandler(), context.getClass()],
    );

    // No roles required = allow access
    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    // Get user from request
    const request = context.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser;

    // No user = deny (should be caught by JwtAuthGuard first)
    if (!user) {
      throw new ForbiddenException('Access denied');
    }

    // Check if user has required role
    const hasRole = requiredRoles.some((role) => user.role === role);

    if (!hasRole) {
      throw new ForbiddenException(
        `Access denied. Required role: ${requiredRoles.join(' or ')}`,
      );
    }

    return true;
  }
}
