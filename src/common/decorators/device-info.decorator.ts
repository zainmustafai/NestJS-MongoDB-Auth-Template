import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { Request } from 'express';

/**
 * Device/Client information extracted from request
 */
export interface RequestDeviceInfo {
  userAgent: string;
  ip: string;
  device?: string;
  browser?: string;
  os?: string;
}

/**
 * Parse user agent string (basic parsing)
 * For production, consider using a library like 'ua-parser-js'
 */
function parseUserAgent(userAgent: string): Partial<RequestDeviceInfo> {
  const result: Partial<RequestDeviceInfo> = {};

  // Basic browser detection
  if (userAgent.includes('Chrome')) {
    result.browser = 'Chrome';
  } else if (userAgent.includes('Firefox')) {
    result.browser = 'Firefox';
  } else if (userAgent.includes('Safari')) {
    result.browser = 'Safari';
  } else if (userAgent.includes('Edge')) {
    result.browser = 'Edge';
  }

  // Basic OS detection
  if (userAgent.includes('Windows')) {
    result.os = 'Windows';
  } else if (userAgent.includes('Mac OS')) {
    result.os = 'macOS';
  } else if (userAgent.includes('Linux')) {
    result.os = 'Linux';
  } else if (userAgent.includes('Android')) {
    result.os = 'Android';
  } else if (userAgent.includes('iPhone') || userAgent.includes('iPad')) {
    result.os = 'iOS';
  }

  // Device type
  if (userAgent.includes('Mobile')) {
    result.device = 'Mobile';
  } else if (userAgent.includes('Tablet')) {
    result.device = 'Tablet';
  } else {
    result.device = 'Desktop';
  }

  return result;
}

/**
 * Get client IP from request
 * Handles proxies (X-Forwarded-For)
 */
function getClientIp(request: Request): string {
  const forwarded = request.headers['x-forwarded-for'];
  if (forwarded) {
    const ips = Array.isArray(forwarded) ? forwarded[0] : forwarded.split(',')[0];
    return ips.trim();
  }
  return request.ip || request.socket.remoteAddress || 'unknown';
}

/**
 * @DeviceInfo() Decorator
 * 
 * Extracts device/client information from the request.
 * Useful for session tracking and security logging.
 * 
 * @example
 * ```typescript
 * @Post('login')
 * async login(
 *   @Body() dto: LoginDto,
 *   @DeviceInfo() device: RequestDeviceInfo
 * ) {
 *   // Use device info for session creation
 *   return this.authService.login(dto, device);
 * }
 * ```
 */
export const DeviceInfo = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): RequestDeviceInfo => {
    const request = ctx.switchToHttp().getRequest<Request>();
    const userAgent = request.headers['user-agent'] || 'unknown';
    const ip = getClientIp(request);
    const parsed = parseUserAgent(userAgent);

    return {
      userAgent,
      ip,
      ...parsed,
    };
  },
);
