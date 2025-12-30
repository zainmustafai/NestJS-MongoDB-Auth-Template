import { Module } from '@nestjs/common';

// Services
import { SessionsService } from './services/sessions.service';

// Controllers
import { SessionsController } from './controllers/sessions.controller';

/**
 * Sessions Module
 * 
 * Provides session management functionality:
 * - View active sessions across devices
 * - Revoke sessions (remote logout)
 * - View login history
 * - Security overview dashboard
 * 
 * Dependencies:
 * - DatabaseModule (global) - provides repositories
 */
@Module({
  controllers: [SessionsController],
  providers: [SessionsService],
  exports: [SessionsService],
})
export class SessionsModule {}
