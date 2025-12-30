import { SetMetadata } from '@nestjs/common';
import { METADATA_KEYS } from '../constants';

/**
 * @Public() Decorator
 * 
 * Marks a route as publicly accessible (no authentication required).
 * Use with JwtAuthGuard as global guard.
 * 
 * @example
 * ```typescript
 * @Public()
 * @Post('login')
 * async login(@Body() dto: LoginDto) {
 *   // This route doesn't require JWT
 * }
 * ```
 */
export const Public = () => SetMetadata(METADATA_KEYS.PUBLIC, true);
