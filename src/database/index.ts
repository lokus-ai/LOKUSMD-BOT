/**
 * Database Module - Main Entry Point
 * Exports all database-related functionality
 */

// Connection managers
export { postgresConnection, initializePostgres } from './connection';
export { redisConnection, initializeRedis } from './redis';

// Cache service
export { cacheService, CacheTTL, CachePrefix } from './cache';

// Database utilities
export {
  DatabaseUtils,
  dbUtils,
  QueryBuilder,
  InsertBuilder,
  UpdateBuilder,
  query,
  insert,
  update,
  sanitize,
  generateTicketNumber,
  calculateOffset,
  formatDate
} from './utils';

// Models
export * from './models';

// Migration
export { MigrationManager, runMigration } from './migrate';

/**
 * Initialize all database connections
 */
export async function initializeDatabase(): Promise<void> {
  await initializePostgres();
  await initializeRedis();
}

/**
 * Close all database connections
 */
export async function closeDatabase(): Promise<void> {
  await postgresConnection.disconnect();
  await redisConnection.disconnect();
}

/**
 * Health check for all database systems
 */
export async function checkDatabaseHealth(): Promise<{
  postgres: boolean;
  redis: boolean;
  details: any;
}> {
  const [postgresHealth, redisHealth] = await Promise.all([
    postgresConnection.healthCheck(),
    redisConnection.healthCheck()
  ]);

  return {
    postgres: postgresHealth.healthy,
    redis: redisHealth.healthy,
    details: {
      postgres: postgresHealth,
      redis: redisHealth
    }
  };
}
