/**
 * Redis Client Configuration and Utilities
 * Provides caching, session management, and rate limiting
 */

import Redis, { RedisOptions, Redis as RedisClient } from 'ioredis';
import logger from '../utils/logger';

interface RedisConfig {
  host: string;
  port: number;
  password?: string;
  db?: number;
  maxRetriesPerRequest?: number;
  enableReadyCheck?: boolean;
  retryStrategy?: (times: number) => number | void;
}

/**
 * Redis Connection Manager
 * Handles Redis connections with automatic reconnection and pub/sub support
 */
class RedisConnection {
  private client: RedisClient | null = null;
  private subscriber: RedisClient | null = null;
  private publisher: RedisClient | null = null;
  private isConnected: boolean = false;

  /**
   * Connect to Redis
   */
  async connect(config?: RedisConfig): Promise<void> {
    const redisConfig: RedisOptions = {
      host: config?.host || process.env.REDIS_HOST || 'localhost',
      port: config?.port || parseInt(process.env.REDIS_PORT || '6379'),
      password: config?.password || process.env.REDIS_PASSWORD || undefined,
      db: config?.db || parseInt(process.env.REDIS_DB || '0'),
      maxRetriesPerRequest: config?.maxRetriesPerRequest || 3,
      enableReadyCheck: config?.enableReadyCheck !== false,
      retryStrategy: config?.retryStrategy || ((times: number) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      }),
      // Connection settings
      connectTimeout: 10000,
      lazyConnect: false,
      // Keep-alive settings
      keepAlive: 30000,
    };

    try {
      // Main client
      this.client = new Redis(redisConfig);

      // Event handlers
      this.client.on('connect', () => {
        logger.info('Redis client connecting...');
      });

      this.client.on('ready', () => {
        this.isConnected = true;
        logger.info('Redis client connected and ready');
      });

      this.client.on('error', (err) => {
        logger.error('Redis client error:', err);
        this.isConnected = false;
      });

      this.client.on('close', () => {
        logger.warn('Redis connection closed');
        this.isConnected = false;
      });

      this.client.on('reconnecting', () => {
        logger.info('Redis client reconnecting...');
      });

      // Create separate clients for pub/sub
      this.subscriber = new Redis(redisConfig);
      this.publisher = new Redis(redisConfig);

      this.subscriber.on('error', (err) => {
        logger.error('Redis subscriber error:', err);
      });

      this.publisher.on('error', (err) => {
        logger.error('Redis publisher error:', err);
      });

      // Test connection
      await this.ping();
      logger.info('Redis connection established successfully');

    } catch (error) {
      logger.error('Failed to connect to Redis:', error);
      throw error;
    }
  }

  /**
   * Test connection
   */
  async ping(): Promise<boolean> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      const result = await this.client.ping();
      return result === 'PONG';
    } catch (error) {
      logger.error('Redis ping failed:', error);
      return false;
    }
  }

  /**
   * Get Redis client instance
   */
  getClient(): RedisClient {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }
    return this.client;
  }

  /**
   * Get subscriber instance
   */
  getSubscriber(): RedisClient {
    if (!this.subscriber) {
      throw new Error('Redis subscriber not initialized');
    }
    return this.subscriber;
  }

  /**
   * Get publisher instance
   */
  getPublisher(): RedisClient {
    if (!this.publisher) {
      throw new Error('Redis publisher not initialized');
    }
    return this.publisher;
  }

  /**
   * Set a key-value pair with optional TTL
   */
  async set(key: string, value: string | number | object, ttl?: number): Promise<void> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      const stringValue = typeof value === 'object' ? JSON.stringify(value) : String(value);

      if (ttl) {
        await this.client.setex(key, ttl, stringValue);
      } else {
        await this.client.set(key, stringValue);
      }
    } catch (error) {
      logger.error('Redis SET error:', error);
      throw error;
    }
  }

  /**
   * Get a value by key
   */
  async get(key: string): Promise<string | null> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.get(key);
    } catch (error) {
      logger.error('Redis GET error:', error);
      throw error;
    }
  }

  /**
   * Get a value and parse as JSON
   */
  async getJSON<T = any>(key: string): Promise<T | null> {
    const value = await this.get(key);
    if (!value) return null;

    try {
      return JSON.parse(value) as T;
    } catch (error) {
      logger.error('Failed to parse JSON from Redis:', error);
      return null;
    }
  }

  /**
   * Delete one or more keys
   */
  async delete(...keys: string[]): Promise<number> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.del(...keys);
    } catch (error) {
      logger.error('Redis DEL error:', error);
      throw error;
    }
  }

  /**
   * Check if a key exists
   */
  async exists(key: string): Promise<boolean> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      const result = await this.client.exists(key);
      return result === 1;
    } catch (error) {
      logger.error('Redis EXISTS error:', error);
      throw error;
    }
  }

  /**
   * Set expiration time for a key
   */
  async expire(key: string, seconds: number): Promise<boolean> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      const result = await this.client.expire(key, seconds);
      return result === 1;
    } catch (error) {
      logger.error('Redis EXPIRE error:', error);
      throw error;
    }
  }

  /**
   * Get TTL for a key
   */
  async ttl(key: string): Promise<number> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.ttl(key);
    } catch (error) {
      logger.error('Redis TTL error:', error);
      throw error;
    }
  }

  /**
   * Increment a counter
   */
  async increment(key: string, amount: number = 1): Promise<number> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      if (amount === 1) {
        return await this.client.incr(key);
      } else {
        return await this.client.incrby(key, amount);
      }
    } catch (error) {
      logger.error('Redis INCR error:', error);
      throw error;
    }
  }

  /**
   * Decrement a counter
   */
  async decrement(key: string, amount: number = 1): Promise<number> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      if (amount === 1) {
        return await this.client.decr(key);
      } else {
        return await this.client.decrby(key, amount);
      }
    } catch (error) {
      logger.error('Redis DECR error:', error);
      throw error;
    }
  }

  /**
   * Get all keys matching a pattern
   */
  async keys(pattern: string): Promise<string[]> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.keys(pattern);
    } catch (error) {
      logger.error('Redis KEYS error:', error);
      throw error;
    }
  }

  /**
   * Delete all keys matching a pattern
   */
  async deletePattern(pattern: string): Promise<number> {
    const keys = await this.keys(pattern);
    if (keys.length === 0) return 0;
    return await this.delete(...keys);
  }

  /**
   * Set multiple key-value pairs
   */
  async mset(data: Record<string, string | number | object>): Promise<void> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      const flatArray: string[] = [];
      for (const [key, value] of Object.entries(data)) {
        flatArray.push(key);
        flatArray.push(typeof value === 'object' ? JSON.stringify(value) : String(value));
      }
      await this.client.mset(...flatArray);
    } catch (error) {
      logger.error('Redis MSET error:', error);
      throw error;
    }
  }

  /**
   * Get multiple values
   */
  async mget(...keys: string[]): Promise<(string | null)[]> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.mget(...keys);
    } catch (error) {
      logger.error('Redis MGET error:', error);
      throw error;
    }
  }

  /**
   * Add to a hash
   */
  async hset(key: string, field: string, value: string | number | object): Promise<number> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      const stringValue = typeof value === 'object' ? JSON.stringify(value) : String(value);
      return await this.client.hset(key, field, stringValue);
    } catch (error) {
      logger.error('Redis HSET error:', error);
      throw error;
    }
  }

  /**
   * Get from a hash
   */
  async hget(key: string, field: string): Promise<string | null> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.hget(key, field);
    } catch (error) {
      logger.error('Redis HGET error:', error);
      throw error;
    }
  }

  /**
   * Get all fields and values from a hash
   */
  async hgetall(key: string): Promise<Record<string, string>> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.hgetall(key);
    } catch (error) {
      logger.error('Redis HGETALL error:', error);
      throw error;
    }
  }

  /**
   * Delete field from hash
   */
  async hdel(key: string, ...fields: string[]): Promise<number> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.hdel(key, ...fields);
    } catch (error) {
      logger.error('Redis HDEL error:', error);
      throw error;
    }
  }

  /**
   * Add to a list (left push)
   */
  async lpush(key: string, ...values: string[]): Promise<number> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.lpush(key, ...values);
    } catch (error) {
      logger.error('Redis LPUSH error:', error);
      throw error;
    }
  }

  /**
   * Get from list
   */
  async lrange(key: string, start: number, stop: number): Promise<string[]> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.lrange(key, start, stop);
    } catch (error) {
      logger.error('Redis LRANGE error:', error);
      throw error;
    }
  }

  /**
   * Add to a set
   */
  async sadd(key: string, ...members: string[]): Promise<number> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.sadd(key, ...members);
    } catch (error) {
      logger.error('Redis SADD error:', error);
      throw error;
    }
  }

  /**
   * Get all members of a set
   */
  async smembers(key: string): Promise<string[]> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.smembers(key);
    } catch (error) {
      logger.error('Redis SMEMBERS error:', error);
      throw error;
    }
  }

  /**
   * Check if member exists in set
   */
  async sismember(key: string, member: string): Promise<boolean> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      const result = await this.client.sismember(key, member);
      return result === 1;
    } catch (error) {
      logger.error('Redis SISMEMBER error:', error);
      throw error;
    }
  }

  /**
   * Publish a message to a channel
   */
  async publish(channel: string, message: string | object): Promise<number> {
    if (!this.publisher) {
      throw new Error('Redis publisher not initialized');
    }

    try {
      const stringMessage = typeof message === 'object' ? JSON.stringify(message) : message;
      return await this.publisher.publish(channel, stringMessage);
    } catch (error) {
      logger.error('Redis PUBLISH error:', error);
      throw error;
    }
  }

  /**
   * Subscribe to a channel
   */
  async subscribe(channel: string, callback: (message: string) => void): Promise<void> {
    if (!this.subscriber) {
      throw new Error('Redis subscriber not initialized');
    }

    try {
      await this.subscriber.subscribe(channel);
      this.subscriber.on('message', (ch, message) => {
        if (ch === channel) {
          callback(message);
        }
      });
    } catch (error) {
      logger.error('Redis SUBSCRIBE error:', error);
      throw error;
    }
  }

  /**
   * Flush all data (use with caution!)
   */
  async flushAll(): Promise<void> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      await this.client.flushall();
      logger.warn('Redis FLUSHALL executed - all data cleared');
    } catch (error) {
      logger.error('Redis FLUSHALL error:', error);
      throw error;
    }
  }

  /**
   * Get database size
   */
  async dbSize(): Promise<number> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.dbsize();
    } catch (error) {
      logger.error('Redis DBSIZE error:', error);
      throw error;
    }
  }

  /**
   * Get Redis server info
   */
  async info(section?: string): Promise<string> {
    if (!this.client) {
      throw new Error('Redis client not initialized');
    }

    try {
      return await this.client.info(section);
    } catch (error) {
      logger.error('Redis INFO error:', error);
      throw error;
    }
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<{
    healthy: boolean;
    connected: boolean;
    responseTime: number;
    dbSize: number;
  }> {
    const startTime = Date.now();
    let healthy = false;
    let dbSize = 0;

    try {
      healthy = await this.ping();
      dbSize = await this.dbSize();
    } catch (error) {
      logger.error('Redis health check failed:', error);
    }

    const responseTime = Date.now() - startTime;

    return {
      healthy,
      connected: this.isConnected,
      responseTime,
      dbSize
    };
  }

  /**
   * Disconnect from Redis
   */
  async disconnect(): Promise<void> {
    logger.info('Disconnecting from Redis...');

    if (this.client) {
      await this.client.quit();
      this.client = null;
    }

    if (this.subscriber) {
      await this.subscriber.quit();
      this.subscriber = null;
    }

    if (this.publisher) {
      await this.publisher.quit();
      this.publisher = null;
    }

    this.isConnected = false;
    logger.info('Redis disconnected successfully');
  }

  /**
   * Check if connected
   */
  isRedisConnected(): boolean {
    return this.isConnected;
  }
}

// Export singleton instance
export const redisConnection = new RedisConnection();
export default redisConnection;

// Helper function to initialize from environment
export async function initializeRedis(): Promise<void> {
  const config: RedisConfig = {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB || '0'),
  };

  await redisConnection.connect(config);
}
