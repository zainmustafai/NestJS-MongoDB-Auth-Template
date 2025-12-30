import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  Logger,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { Request, Response } from 'express';

/**
 * Logging Interceptor
 * 
 * Logs all requests with timing information.
 * Useful for debugging and monitoring.
 * 
 * Output format:
 * [HTTP] POST /api/v1/auth/login - 201 (45ms)
 */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    const { method, url, ip } = request;
    const userAgent = request.headers['user-agent'] || 'unknown';
    const requestId = request.headers['x-request-id'] || '-';

    const startTime = Date.now();

    // Log request
    this.logger.log(
      `→ ${method} ${url} [${requestId}] from ${ip}`,
    );

    return next.handle().pipe(
      tap({
        next: () => {
          const duration = Date.now() - startTime;
          const statusCode = response.statusCode;

          this.logger.log(
            `← ${method} ${url} - ${statusCode} (${duration}ms)`,
          );
        },
        error: (error) => {
          const duration = Date.now() - startTime;
          const statusCode = error.status || 500;

          this.logger.error(
            `← ${method} ${url} - ${statusCode} (${duration}ms) - ${error.message}`,
          );
        },
      }),
    );
  }
}
