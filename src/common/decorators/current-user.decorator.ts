import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';

/**
 * JWT Payload interface
 * Matches what we put in the token
 */
export interface JwtPayload {
  sub: string;          // User ID
  email: string;
  role: string;
  sessionId?: string;
  iat?: number;
  exp?: number;
}

/**
 * Authenticated user attached to request
 */
export interface AuthenticatedUser extends JwtPayload {
  userId: string;       // Alias for sub
}

/**
 * @CurrentUser() Decorator
 * 
 * Extracts the authenticated user from the request.
 * Can optionally extract a specific property.
 * 
 * @example
 * ```typescript
 * // Get full user object
 * @Get('profile')
 * async getProfile(@CurrentUser() user: AuthenticatedUser) {
 *   return user;
 * }
 * 
 * // Get specific property
 * @Get('my-id')
 * async getMyId(@CurrentUser('userId') userId: string) {
 *   return userId;
 * }
 * ```
 */
export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<Request>();
    const user = request.user as AuthenticatedUser;

    if (!user) {
      return null;
    }

    // If a specific property is requested, return just that
    if (data) {
      return user[data];
    }

    // Return full user object with userId alias
    return {
      ...user,
      userId: user.sub,
    };
  },
);
