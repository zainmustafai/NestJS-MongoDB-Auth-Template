// ============================================================================
// Health Check Controller
// ============================================================================
// Add this to your application for Docker health checks and load balancers
// 
// File: src/modules/health/health.controller.ts
// ============================================================================

import { Controller, Get } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { InjectConnection } from '@nestjs/mongoose';
import { Connection } from 'mongoose';
import { Public } from '../../../../common/decorators';

interface HealthCheckResult {
    status: 'ok' | 'error';
    timestamp: string;
    uptime: number;
    environment: string;
    version: string;
    checks: {
        database: HealthStatus;
        memory: MemoryStatus;
    };
}

interface HealthStatus {
    status: 'up' | 'down';
    responseTime?: number;
    error?: string;
}

interface MemoryStatus {
    status: 'up' | 'down';
    heapUsed: string;
    heapTotal: string;
    rss: string;
    external: string;
}

@ApiTags('Health')
@Controller('health')
export class HealthController {
    constructor(
        @InjectConnection() private readonly connection: Connection,
    ) { }

    /**
     * Basic health check - for load balancers and Docker
     */
    @Public()
    @Get()
    @ApiOperation({ summary: 'Basic health check' })
    @ApiResponse({ status: 200, description: 'Service is healthy' })
    async check(): Promise<{ status: string; timestamp: string }> {
        return {
            status: 'ok',
            timestamp: new Date().toISOString(),
        };
    }

    /**
     * Detailed health check - for monitoring systems
     */
    @Public()
    @Get('detailed')
    @ApiOperation({ summary: 'Detailed health check with all dependencies' })
    @ApiResponse({ status: 200, description: 'Detailed health status' })
    async detailedCheck(): Promise<HealthCheckResult> {
        const [databaseHealth] = await Promise.all([
            this.checkDatabase(),
        ]);

        const memoryHealth = this.checkMemory();

        const allHealthy =
            databaseHealth.status === 'up' &&
            memoryHealth.status === 'up';

        return {
            status: allHealthy ? 'ok' : 'error',
            timestamp: new Date().toISOString(),
            uptime: process.uptime(),
            environment: process.env.NODE_ENV || 'development',
            version: process.env.npm_package_version || '1.0.0',
            checks: {
                database: databaseHealth,
                memory: memoryHealth,
            },
        };
    }

    /**
     * Liveness probe - is the process running?
     */
    @Public()
    @Get('live')
    @ApiOperation({ summary: 'Liveness probe for Kubernetes' })
    live(): { status: string } {
        return { status: 'alive' };
    }

    /**
     * Readiness probe - is the service ready to accept traffic?
     */
    @Public()
    @Get('ready')
    @ApiOperation({ summary: 'Readiness probe for Kubernetes' })
    async ready(): Promise<{ status: string; ready: boolean }> {
        const dbHealth = await this.checkDatabase();
        const isReady = dbHealth.status === 'up';

        return {
            status: isReady ? 'ready' : 'not_ready',
            ready: isReady,
        };
    }

    // --------------------------------------------------------------------------
    // Private Health Check Methods
    // --------------------------------------------------------------------------

    private async checkDatabase(): Promise<HealthStatus> {
        const start = Date.now();

        try {
            // Check MongoDB connection state
            // 0 = disconnected, 1 = connected, 2 = connecting, 3 = disconnecting
            if (this.connection.readyState !== 1) {
                return {
                    status: 'down',
                    error: `MongoDB not connected (state: ${this.connection.readyState})`,
                };
            }

            // Ping the database
            const db = this.connection.db;
            if (!db) {
                return {
                    status: 'down',
                    error: 'MongoDB connection db instance is not available',
                };
            }

            await db.admin().ping();

            return {
                status: 'up',
                responseTime: Date.now() - start,
            };
        } catch (error) {
            return {
                status: 'down',
                responseTime: Date.now() - start,
                error: error instanceof Error ? error.message : 'Unknown error',
            };
        }
    }

    private checkMemory(): MemoryStatus {
        const memUsage = process.memoryUsage();

        // Convert to MB for readability
        const formatMB = (bytes: number) => `${Math.round(bytes / 1024 / 1024)}MB`;

        return {
            status: 'up',
            heapUsed: formatMB(memUsage.heapUsed),
            heapTotal: formatMB(memUsage.heapTotal),
            rss: formatMB(memUsage.rss),
            external: formatMB(memUsage.external),
        };
    }
}


// ============================================================================
// Health Module
// ============================================================================
// File: src/modules/health/health.module.ts
// ============================================================================

import { Module } from '@nestjs/common';

@Module({
    controllers: [HealthController],
})
export class HealthModule { }


// ============================================================================
// Don't forget to import in AppModule!
// ============================================================================
//
// import { HealthModule } from './modules/health/health.module';
//
// @Module({
//   imports: [
//     // ... other modules
//     HealthModule,
//   ],
// })
// export class AppModule {}
//
// ============================================================================