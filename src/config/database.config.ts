import { registerAs } from '@nestjs/config';

/**
 * Database Configuration Interface
 */
export interface DatabaseConfig {
  url: string;
  maxPoolSize: number;
  serverSelectionTimeoutMS: number;
  socketTimeoutMS: number;
}

/**
 * Database Configuration
 * 
 * MongoDB connection settings.
 * Access via: configService.get('database')
 */
export default registerAs(
  'database',
  (): DatabaseConfig => ({
    url: process.env.DATABASE_URL!,
    maxPoolSize: parseInt(process.env.DATABASE_POOL_SIZE || '10', 10),
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  }),
);
