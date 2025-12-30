import { registerAs } from '@nestjs/config';

/**
 * Redis Configuration Interface
 */
export interface RedisConfig {
  host: string;
  port: number;
  password?: string;
  enabled: boolean;
  url: string;
}

/**
 * Redis Configuration
 * 
 * Redis connection settings for BullMQ queues and caching.
 * Access via: configService.get('redis')
 */
export default registerAs(
  'redis',
  (): RedisConfig => {
    const host = process.env.REDIS_HOST || 'localhost';
    const port = parseInt(process.env.REDIS_PORT || '6379', 10);
    const password = process.env.REDIS_PASSWORD || undefined;

    // Build Redis URL
    let url = `redis://`;
    if (password) url += `:${password}@`;
    url += `${host}:${port}`;

    return {
      host,
      port,
      password,
      enabled: !!host,
      url,
    };
  },
);
