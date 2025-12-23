/**
 * Cache Layer with TTL Management
 * Provides intelligent caching strategies for different data types
 */

import { redisConnection } from './redis';
import logger from '../utils/logger';

/**
 * Cache TTL Configuration (in seconds)
 */
export const CacheTTL = {
  // User data
  USER_PROFILE: 3600, // 1 hour
  USER_SESSION: 86400, // 24 hours
  USER_PERMISSIONS: 1800, // 30 minutes
  USER_STATS: 300, // 5 minutes

  // Server data
  SERVER_CONFIG: 3600, // 1 hour
  SERVER_METRICS: 60, // 1 minute
  SERVER_STATS: 300, // 5 minutes

  // Tickets
  TICKET_DATA: 600, // 10 minutes
  TICKET_LIST: 120, // 2 minutes
  TICKET_STATS: 300, // 5 minutes

  // Analytics
  ANALYTICS_DASHBOARD: 60, // 1 minute
  ANALYTICS_REPORT: 1800, // 30 minutes

  // Rate limiting
  RATE_LIMIT: 60, // 1 minute
  RATE_LIMIT_WINDOW: 3600, // 1 hour

  // Leaderboards
  LEADERBOARD: 300, // 5 minutes

  // Temporary data
  VERIFICATION_CODE: 600, // 10 minutes
  PASSWORD_RESET: 1800, // 30 minutes

  // Short-lived
  TEMP_DATA: 300, // 5 minutes
  VERY_SHORT: 30, // 30 seconds
} as const;

/**
 * Cache key prefixes for organization
 */
export const CachePrefix = {
  USER: 'user',
  TICKET: 'ticket',
  SERVER: 'server',
  ANALYTICS: 'analytics',
  RATE_LIMIT: 'ratelimit',
  SESSION: 'session',
  LEADERBOARD: 'leaderboard',
  TEMP: 'temp',
  LOCK: 'lock',
} as const;

/**
 * Cache Layer Class
 * Provides high-level caching operations with automatic key management
 */
export class CacheService {
  /**
   * Build a cache key with prefix
   */
  private buildKey(prefix: string, ...parts: (string | number)[]): string {
    return `${prefix}:${parts.join(':')}`;
  }

  /**
   * Get cached data with automatic JSON parsing
   */
  async get<T = any>(prefix: string, ...keyParts: (string | number)[]): Promise<T | null> {
    const key = this.buildKey(prefix, ...keyParts);

    try {
      const data = await redisConnection.getJSON<T>(key);

      if (data) {
        logger.debug(`Cache HIT: ${key}`);
      } else {
        logger.debug(`Cache MISS: ${key}`);
      }

      return data;
    } catch (error) {
      logger.error(`Cache GET error for key ${key}:`, error);
      return null;
    }
  }

  /**
   * Set cached data with TTL
   */
  async set(
    prefix: string,
    value: any,
    ttl: number,
    ...keyParts: (string | number)[]
  ): Promise<void> {
    const key = this.buildKey(prefix, ...keyParts);

    try {
      await redisConnection.set(key, value, ttl);
      logger.debug(`Cache SET: ${key} (TTL: ${ttl}s)`);
    } catch (error) {
      logger.error(`Cache SET error for key ${key}:`, error);
      throw error;
    }
  }

  /**
   * Delete cached data
   */
  async delete(prefix: string, ...keyParts: (string | number)[]): Promise<boolean> {
    const key = this.buildKey(prefix, ...keyParts);

    try {
      const result = await redisConnection.delete(key);
      logger.debug(`Cache DELETE: ${key}`);
      return result > 0;
    } catch (error) {
      logger.error(`Cache DELETE error for key ${key}:`, error);
      return false;
    }
  }

  /**
   * Delete all keys matching a pattern
   */
  async deletePattern(prefix: string, pattern: string): Promise<number> {
    const fullPattern = this.buildKey(prefix, pattern);

    try {
      const deleted = await redisConnection.deletePattern(fullPattern);
      logger.debug(`Cache DELETE PATTERN: ${fullPattern} (${deleted} keys)`);
      return deleted;
    } catch (error) {
      logger.error(`Cache DELETE PATTERN error for ${fullPattern}:`, error);
      return 0;
    }
  }

  /**
   * Check if key exists in cache
   */
  async exists(prefix: string, ...keyParts: (string | number)[]): Promise<boolean> {
    const key = this.buildKey(prefix, ...keyParts);
    return await redisConnection.exists(key);
  }

  /**
   * Extend TTL of existing key
   */
  async extend(prefix: string, ttl: number, ...keyParts: (string | number)[]): Promise<boolean> {
    const key = this.buildKey(prefix, ...keyParts);
    return await redisConnection.expire(key, ttl);
  }

  // ========================================
  // User Cache Operations
  // ========================================

  async getUserProfile(userId: string): Promise<any | null> {
    return this.get(CachePrefix.USER, 'profile', userId);
  }

  async setUserProfile(userId: string, profile: any): Promise<void> {
    await this.set(CachePrefix.USER, profile, CacheTTL.USER_PROFILE, 'profile', userId);
  }

  async invalidateUserProfile(userId: string): Promise<boolean> {
    return this.delete(CachePrefix.USER, 'profile', userId);
  }

  async getUserSession(userId: string): Promise<any | null> {
    return this.get(CachePrefix.SESSION, userId);
  }

  async setUserSession(userId: string, session: any): Promise<void> {
    await this.set(CachePrefix.SESSION, session, CacheTTL.USER_SESSION, userId);
  }

  async deleteUserSession(userId: string): Promise<boolean> {
    return this.delete(CachePrefix.SESSION, userId);
  }

  // ========================================
  // Ticket Cache Operations
  // ========================================

  async getTicket(ticketId: string): Promise<any | null> {
    return this.get(CachePrefix.TICKET, ticketId);
  }

  async setTicket(ticketId: string, ticket: any): Promise<void> {
    await this.set(CachePrefix.TICKET, ticket, CacheTTL.TICKET_DATA, ticketId);
  }

  async invalidateTicket(ticketId: string): Promise<boolean> {
    return this.delete(CachePrefix.TICKET, ticketId);
  }

  async getOpenTickets(): Promise<any[] | null> {
    return this.get(CachePrefix.TICKET, 'list', 'open');
  }

  async setOpenTickets(tickets: any[]): Promise<void> {
    await this.set(CachePrefix.TICKET, tickets, CacheTTL.TICKET_LIST, 'list', 'open');
  }

  async invalidateTicketLists(): Promise<number> {
    return this.deletePattern(CachePrefix.TICKET, 'list:*');
  }

  // ========================================
  // Server Cache Operations
  // ========================================

  async getServerConfig(guildId: string): Promise<any | null> {
    return this.get(CachePrefix.SERVER, 'config', guildId);
  }

  async setServerConfig(guildId: string, config: any): Promise<void> {
    await this.set(CachePrefix.SERVER, config, CacheTTL.SERVER_CONFIG, 'config', guildId);
  }

  async invalidateServerConfig(guildId: string): Promise<boolean> {
    return this.delete(CachePrefix.SERVER, 'config', guildId);
  }

  async getServerMetrics(): Promise<any | null> {
    return this.get(CachePrefix.SERVER, 'metrics');
  }

  async setServerMetrics(metrics: any): Promise<void> {
    await this.set(CachePrefix.SERVER, metrics, CacheTTL.SERVER_METRICS, 'metrics');
  }

  // ========================================
  // Analytics Cache Operations
  // ========================================

  async getAnalyticsDashboard(): Promise<any | null> {
    return this.get(CachePrefix.ANALYTICS, 'dashboard');
  }

  async setAnalyticsDashboard(data: any): Promise<void> {
    await this.set(CachePrefix.ANALYTICS, data, CacheTTL.ANALYTICS_DASHBOARD, 'dashboard');
  }

  async getAnalyticsReport(reportType: string): Promise<any | null> {
    return this.get(CachePrefix.ANALYTICS, 'report', reportType);
  }

  async setAnalyticsReport(reportType: string, data: any): Promise<void> {
    await this.set(CachePrefix.ANALYTICS, data, CacheTTL.ANALYTICS_REPORT, 'report', reportType);
  }

  // ========================================
  // Rate Limiting Operations
  // ========================================

  /**
   * Check and increment rate limit counter
   * Returns true if limit is exceeded
   */
  async checkRateLimit(
    identifier: string,
    limit: number,
    window: number = CacheTTL.RATE_LIMIT
  ): Promise<{ limited: boolean; current: number; remaining: number }> {
    const key = this.buildKey(CachePrefix.RATE_LIMIT, identifier);

    try {
      const current = await redisConnection.increment(key);

      // Set expiration on first increment
      if (current === 1) {
        await redisConnection.expire(key, window);
      }

      const limited = current > limit;
      const remaining = Math.max(0, limit - current);

      return { limited, current, remaining };
    } catch (error) {
      logger.error('Rate limit check error:', error);
      // Fail open - don't block on error
      return { limited: false, current: 0, remaining: limit };
    }
  }

  /**
   * Reset rate limit for an identifier
   */
  async resetRateLimit(identifier: string): Promise<boolean> {
    return this.delete(CachePrefix.RATE_LIMIT, identifier);
  }

  /**
   * Get remaining rate limit
   */
  async getRateLimitRemaining(identifier: string, limit: number): Promise<number> {
    const key = this.buildKey(CachePrefix.RATE_LIMIT, identifier);
    const current = await redisConnection.get(key);
    const count = current ? parseInt(current) : 0;
    return Math.max(0, limit - count);
  }

  // ========================================
  // Leaderboard Operations
  // ========================================

  async getLeaderboard(type: string, period: string = 'weekly'): Promise<any[] | null> {
    return this.get(CachePrefix.LEADERBOARD, type, period);
  }

  async setLeaderboard(type: string, period: string, data: any[]): Promise<void> {
    await this.set(CachePrefix.LEADERBOARD, data, CacheTTL.LEADERBOARD, type, period);
  }

  async invalidateLeaderboards(): Promise<number> {
    return this.deletePattern(CachePrefix.LEADERBOARD, '*');
  }

  // ========================================
  // Distributed Lock Operations
  // ========================================

  /**
   * Acquire a distributed lock
   */
  async acquireLock(
    resource: string,
    ttl: number = 30,
    timeout: number = 10000
  ): Promise<string | null> {
    const lockKey = this.buildKey(CachePrefix.LOCK, resource);
    const lockValue = `${Date.now()}-${Math.random()}`;
    const startTime = Date.now();

    while (Date.now() - startTime < timeout) {
      try {
        const client = redisConnection.getClient();
        const result = await client.set(lockKey, lockValue, 'EX', ttl, 'NX');

        if (result === 'OK') {
          logger.debug(`Lock acquired: ${resource}`);
          return lockValue;
        }

        // Wait a bit before retrying
        await new Promise(resolve => setTimeout(resolve, 100));
      } catch (error) {
        logger.error(`Lock acquisition error for ${resource}:`, error);
        return null;
      }
    }

    logger.warn(`Lock timeout for ${resource}`);
    return null;
  }

  /**
   * Release a distributed lock
   */
  async releaseLock(resource: string, lockValue: string): Promise<boolean> {
    const lockKey = this.buildKey(CachePrefix.LOCK, resource);

    try {
      const client = redisConnection.getClient();

      // Use Lua script to ensure atomic check-and-delete
      const script = `
        if redis.call("get", KEYS[1]) == ARGV[1] then
          return redis.call("del", KEYS[1])
        else
          return 0
        end
      `;

      const result = await client.eval(script, 1, lockKey, lockValue);

      if (result === 1) {
        logger.debug(`Lock released: ${resource}`);
        return true;
      }

      logger.warn(`Lock release failed (mismatch or expired): ${resource}`);
      return false;
    } catch (error) {
      logger.error(`Lock release error for ${resource}:`, error);
      return false;
    }
  }

  /**
   * Execute a function with distributed lock
   */
  async withLock<T>(
    resource: string,
    callback: () => Promise<T>,
    ttl: number = 30
  ): Promise<T> {
    const lockValue = await this.acquireLock(resource, ttl);

    if (!lockValue) {
      throw new Error(`Failed to acquire lock for resource: ${resource}`);
    }

    try {
      return await callback();
    } finally {
      await this.releaseLock(resource, lockValue);
    }
  }

  // ========================================
  // Utility Operations
  // ========================================

  /**
   * Get or set pattern (cache-aside)
   */
  async getOrSet<T>(
    prefix: string,
    fetcher: () => Promise<T>,
    ttl: number,
    ...keyParts: (string | number)[]
  ): Promise<T> {
    // Try to get from cache
    const cached = await this.get<T>(prefix, ...keyParts);

    if (cached !== null) {
      return cached;
    }

    // Fetch from source
    const data = await fetcher();

    // Store in cache
    await this.set(prefix, data, ttl, ...keyParts);

    return data;
  }

  /**
   * Invalidate multiple related caches
   */
  async invalidateRelated(userId: string): Promise<void> {
    await Promise.all([
      this.invalidateUserProfile(userId),
      this.deleteUserSession(userId),
      this.deletePattern(CachePrefix.USER, `*:${userId}:*`),
    ]);
  }

  /**
   * Warm up cache with data
   */
  async warmup(data: Array<{ prefix: string; keyParts: (string | number)[]; value: any; ttl: number }>): Promise<void> {
    logger.info(`Warming up cache with ${data.length} entries`);

    const promises = data.map(({ prefix, keyParts, value, ttl }) =>
      this.set(prefix, value, ttl, ...keyParts)
    );

    await Promise.allSettled(promises);
  }

  /**
   * Clear all caches (use with caution!)
   */
  async clearAll(): Promise<void> {
    logger.warn('Clearing ALL cache data');
    await redisConnection.flushAll();
  }

  /**
   * Get cache statistics
   */
  async getStats(): Promise<{
    totalKeys: number;
    userKeys: number;
    ticketKeys: number;
    serverKeys: number;
  }> {
    const [
      totalKeys,
      userKeys,
      ticketKeys,
      serverKeys
    ] = await Promise.all([
      redisConnection.dbSize(),
      (await redisConnection.keys(`${CachePrefix.USER}:*`)).length,
      (await redisConnection.keys(`${CachePrefix.TICKET}:*`)).length,
      (await redisConnection.keys(`${CachePrefix.SERVER}:*`)).length,
    ]);

    return {
      totalKeys,
      userKeys,
      ticketKeys,
      serverKeys
    };
  }
}

// Export singleton instance
export const cacheService = new CacheService();
export default cacheService;
