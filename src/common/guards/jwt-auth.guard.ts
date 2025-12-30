import {
  Injectable,
  ExecutionContext,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { Observable } from 'rxjs';
import { METADATA_KEYS } from '../constants';

/**
 * JWT Auth Guard
 * 
 * Protects routes requiring authentication.
 * Respects @Public() decorator for public routes.
 * 
 * Usage:
 * 1. Apply globally in main.ts or app.module.ts
 * 2. Use @Public() to mark public routes
 * 
 * @example
 * ```typescript
 * // app.module.ts - Global guard
 * providers: [
 *   { provide: APP_GUARD, useClass: JwtAuthGuard },
 * ]
 * 
 * // controller.ts
 * @Public()
 * @Post('login')
 * async login() { ... }
 * 
 * @Get('protected')
 * async protectedRoute(@CurrentUser() user) { ... }
 * ```
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super();
  }

  /**
   * Check if route should be authenticated
   */
  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    // Check if route is marked as public
    const isPublic = this.reflector.getAllAndOverride<boolean>(
      METADATA_KEYS.PUBLIC,
      [context.getHandler(), context.getClass()],
    );

    // Skip authentication for public routes
    if (isPublic) {
      return true;
    }

    // Proceed with JWT validation
    return super.canActivate(context);
  }

  /**
   * Handle authentication result
   */
  handleRequest<TUser = any>(
    err: Error | null,
    user: TUser,
    info: Error | null,
  ): TUser {
    // Handle errors
    if (err) {
      throw err;
    }

    // No user means authentication failed
    if (!user) {
      const message = this.getAuthErrorMessage(info);
      throw new UnauthorizedException(message);
    }

    return user;
  }

  /**
   * Get user-friendly error message
   */
  private getAuthErrorMessage(info: Error | null): string {
    if (!info) {
      return 'Authentication required';
    }

    const message = info.message?.toLowerCase() || '';

    if (message.includes('expired')) {
      return 'Token has expired';
    }

    if (message.includes('invalid')) {
      return 'Invalid token';
    }

    if (message.includes('malformed')) {
      return 'Malformed token';
    }

    return 'Authentication required';
  }
}
