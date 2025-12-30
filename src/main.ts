import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import {
  HttpExceptionFilter,
  AllExceptionsFilter,
  TransformResponseInterceptor,
  LoggingInterceptor,
  TimeoutInterceptor,
} from './common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';

async function bootstrap() {
  const logger = new Logger('Bootstrap');

  const app = await NestFactory.create(AppModule, {
    logger: ['error', 'warn', 'log', 'debug', 'verbose'],
  });



  // ===========================================
  // Global Prefix
  // ===========================================
  app.setGlobalPrefix('api/v1');

  // ===========================================
  // CORS
  // ===========================================
  app.enableCors({
    origin: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:3000'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Refresh-Token',
      'X-Request-ID',
      'X-Device-ID',
    ],
  });

  // ===========================================
  // Global Pipes (Validation)
  // ===========================================
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,           // Strip unknown properties
      forbidNonWhitelisted: true, // Throw error for unknown properties
      transform: true,            // Auto-transform payloads
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // ===========================================
  // Global Filters (Error Handling)
  // ===========================================
  app.useGlobalFilters(
    new AllExceptionsFilter(),   // Catch-all (must be first)
    new HttpExceptionFilter(),   // HTTP exceptions
  );

  // ===========================================
  // Global Interceptors
  // ===========================================
  app.useGlobalInterceptors(
    new LoggingInterceptor(),           // Request logging
    new TimeoutInterceptor(30000),      // 30 second timeout
    new TransformResponseInterceptor(), // Response formatting
  );


  // Swagger setup
  const config = new DocumentBuilder()
    .setTitle('Auth API')
    .setDescription('Authentication System API')
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('docs', app, document);

  // ===========================================
  // Start Server
  // ===========================================
  const port = process.env.PORT || 3000;
  await app.listen(port);

  logger.log(`🚀 Application running on: http://localhost:${port}/api/v1`);
  logger.log(`📚 Environment: ${process.env.NODE_ENV || 'development'}`);
}

bootstrap();
