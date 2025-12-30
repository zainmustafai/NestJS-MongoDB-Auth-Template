import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';
import type { ErrorResponse } from './http-exception.filter';

/**
 * All Exceptions Filter
 * 
 * Catches ALL unhandled exceptions (not just HttpException).
 * Ensures no raw errors leak to clients in production.
 * 
 * @example
 * ```typescript
 * // main.ts - Apply after HttpExceptionFilter
 * app.useGlobalFilters(
 *   new AllExceptionsFilter(),  // Catch-all (apply first)
 *   new HttpExceptionFilter(),  // HTTP exceptions
 * );
 * ```
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    // Determine status code
    const status = HttpStatus.INTERNAL_SERVER_ERROR;

    // Get error details
    const errorDetails = this.extractErrorDetails(exception);

    // Log the full error
    this.logger.error(
      `Unhandled exception: ${request.method} ${request.url}`,
      errorDetails.stack,
    );

    // Build response (hide details in production)
    const isProduction = process.env.NODE_ENV === 'production';

    const errorResponse: ErrorResponse = {
      statusCode: status,
      message: isProduction
        ? 'Internal server error'
        : errorDetails.message,
      error: 'Internal Server Error',
      timestamp: new Date().toISOString(),
      path: request.url,
      requestId: request.headers['x-request-id'] as string,
    };

    response.status(status).json(errorResponse);
  }

  /**
   * Extract error details from unknown exception
   */
  private extractErrorDetails(exception: unknown): {
    message: string;
    stack?: string;
  } {
    if (exception instanceof Error) {
      return {
        message: exception.message,
        stack: exception.stack,
      };
    }

    if (typeof exception === 'string') {
      return { message: exception };
    }

    return { message: 'Unknown error occurred' };
  }
}
