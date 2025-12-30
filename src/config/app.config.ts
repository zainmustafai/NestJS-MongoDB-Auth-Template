import { registerAs } from '@nestjs/config';

/**
 * App Configuration Interface
 */
export interface AppConfig {
  nodeEnv: string;
  port: number;
  name: string;
  url: string;
  apiPrefix: string;
  isProduction: boolean;
  isDevelopment: boolean;
}

/**
 * App Configuration
 * 
 * General application settings.
 * Access via: configService.get('app')
 */
export default registerAs(
  'app',
  (): AppConfig => ({
    nodeEnv: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT || '3000', 10),
    name: process.env.APP_NAME || 'AuthSystem',
    url: process.env.APP_URL || 'http://localhost:3000',
    apiPrefix: process.env.API_PREFIX || 'api/v1',
    isProduction: process.env.NODE_ENV === 'production',
    isDevelopment: process.env.NODE_ENV === 'development',
  }),
);
