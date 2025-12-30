import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { Request } from 'express';

/**
 * Standard API response format
 */
export interface ApiResponse<T> {
  success: boolean;
  data: T;
  meta?: {
    timestamp: string;
    path: string;
    requestId?: string;
  };
}

/**
 * Paginated response format
 */
export interface PaginatedApiResponse<T> extends ApiResponse<T[]> {
  pagination: {
    total: number;
    page: number;
    limit: number;
    pages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

/**
 * Transform Response Interceptor
 * 
 * Wraps all successful responses in a consistent format.
 * 
 * @example
 * ```typescript
 * // Before: { id: 1, name: 'John' }
 * // After: { success: true, data: { id: 1, name: 'John' }, meta: {...} }
 * ```
 */
@Injectable()
export class TransformResponseInterceptor<T>
  implements NestInterceptor<T, ApiResponse<T>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler,
  ): Observable<ApiResponse<T>> {
    const request = context.switchToHttp().getRequest<Request>();

    return next.handle().pipe(
      map((data) => {
        // If data is null/undefined, return empty object
        if (data === null || data === undefined) {
          return {
            success: true,
            data: null as any,
            meta: this.buildMeta(request),
          };
        }

        // If already wrapped (has success property), return as-is
        if (typeof data === 'object' && 'success' in data) {
          return data;
        }

        // Wrap the response
        return {
          success: true,
          data,
          meta: this.buildMeta(request),
        };
      }),
    );
  }

  private buildMeta(request: Request) {
    return {
      timestamp: new Date().toISOString(),
      path: request.url,
      requestId: request.headers['x-request-id'] as string,
    };
  }
}
