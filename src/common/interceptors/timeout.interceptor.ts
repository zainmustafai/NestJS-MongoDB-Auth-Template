import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  RequestTimeoutException,
} from '@nestjs/common';
import { Observable, throwError, TimeoutError } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';

/**
 * Timeout Interceptor
 * 
 * Enforces a maximum request duration.
 * Prevents hanging requests from consuming resources.
 * 
 * Default: 30 seconds
 * 
 * @example
 * ```typescript
 * // Use with custom timeout
 * @UseInterceptors(new TimeoutInterceptor(60000)) // 60 seconds
 * @Get('long-operation')
 * async longOperation() { ... }
 * ```
 */
@Injectable()
export class TimeoutInterceptor implements NestInterceptor {
  constructor(private readonly timeoutMs: number = 30000) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    return next.handle().pipe(
      timeout(this.timeoutMs),
      catchError((err) => {
        if (err instanceof TimeoutError) {
          return throwError(
            () => new RequestTimeoutException('Request timeout'),
          );
        }
        return throwError(() => err);
      }),
    );
  }
}
