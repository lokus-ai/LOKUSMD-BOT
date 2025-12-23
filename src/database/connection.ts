/**
 * PostgreSQL Connection Pool Manager
 * Handles database connections with automatic reconnection and health checks
 */

import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import logger from '../utils/logger';

interface ConnectionConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  max?: number;
  idleTimeoutMillis?: number;
  connectionTimeoutMillis?: number;
}

/**
 * PostgreSQL Connection Pool Manager
 * Provides connection pooling, health checks, and automatic reconnection
 */
class PostgresConnection {
  private pool: Pool | null = null;
  private isConnected: boolean = false;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 5;
  private reconnectDelay: number = 5000; // 5 seconds

  /**
   * Initialize the connection pool
   */
  async connect(config: ConnectionConfig): Promise<void> {
    try {
      const poolConfig = {
        host: config.host,
        port: config.port,
        database: config.database,
        user: config.user,
        password: config.password,
        max: config.max || 20, // Maximum 20 connections
        idleTimeoutMillis: config.idleTimeoutMillis || 30000,
        connectionTimeoutMillis: config.connectionTimeoutMillis || 10000,
        // SSL configuration for production
        ssl: process.env.NODE_ENV === 'production' ? {
          rejectUnauthorized: false
        } : undefined,
      };

      this.pool = new Pool(poolConfig);

      // Event handlers for pool
      this.pool.on('connect', (client) => {
        logger.info('New PostgreSQL client connected to the pool');
      });

      this.pool.on('error', (err, client) => {
        logger.error('Unexpected error on idle PostgreSQL client:', err);
        this.handleConnectionError(err);
      });

      this.pool.on('remove', (client) => {
        logger.info('PostgreSQL client removed from pool');
      });

      // Test the connection
      await this.testConnection();

      this.isConnected = true;
      this.reconnectAttempts = 0;
      logger.info(`PostgreSQL connection pool established successfully (max: ${poolConfig.max} connections)`);
    } catch (error) {
      logger.error('Failed to connect to PostgreSQL:', error);
      await this.attemptReconnect(config);
      throw error;
    }
  }

  /**
   * Test database connection
   */
  private async testConnection(): Promise<void> {
    if (!this.pool) {
      throw new Error('Pool not initialized');
    }

    const client = await this.pool.connect();
    try {
      const result = await client.query('SELECT NOW() as now, version() as version');
      logger.info('PostgreSQL connection test successful:', {
        timestamp: result.rows[0].now,
        version: result.rows[0].version.split(',')[0]
      });
    } finally {
      client.release();
    }
  }

  /**
   * Handle connection errors and attempt reconnection
   */
  private async handleConnectionError(error: Error): Promise<void> {
    this.isConnected = false;
    logger.error('PostgreSQL connection error detected:', error);

    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      logger.info(`Attempting to reconnect in ${this.reconnectDelay / 1000} seconds...`);
      setTimeout(() => {
        // Reconnection logic would go here
        // In production, you'd want to pass the config back
      }, this.reconnectDelay);
    } else {
      logger.error('Max reconnection attempts reached. Manual intervention required.');
    }
  }

  /**
   * Attempt to reconnect to database
   */
  private async attemptReconnect(config: ConnectionConfig): Promise<void> {
    this.reconnectAttempts++;

    if (this.reconnectAttempts > this.maxReconnectAttempts) {
      logger.error(`Failed to reconnect after ${this.maxReconnectAttempts} attempts`);
      return;
    }

    logger.info(`Reconnection attempt ${this.reconnectAttempts}/${this.maxReconnectAttempts}`);

    await new Promise(resolve => setTimeout(resolve, this.reconnectDelay));

    try {
      await this.connect(config);
    } catch (error) {
      logger.error(`Reconnection attempt ${this.reconnectAttempts} failed:`, error);
      await this.attemptReconnect(config);
    }
  }

  /**
   * Execute a query with automatic retry on failure
   */
  async query<T extends QueryResultRow = any>(
    text: string,
    params?: any[]
  ): Promise<QueryResult<T>> {
    if (!this.pool) {
      throw new Error('Database pool not initialized');
    }

    const startTime = Date.now();
    let retries = 0;
    const maxRetries = 3;

    while (retries < maxRetries) {
      try {
        const result = await this.pool.query<T>(text, params);
        const duration = Date.now() - startTime;

        if (duration > 1000) {
          logger.warn(`Slow query detected (${duration}ms):`, {
            query: text.substring(0, 100),
            duration
          });
        }

        return result;
      } catch (error: any) {
        retries++;
        logger.error(`Query error (attempt ${retries}/${maxRetries}):`, {
          error: error.message,
          query: text.substring(0, 100)
        });

        if (retries >= maxRetries) {
          throw error;
        }

        // Wait before retrying (exponential backoff)
        await new Promise(resolve => setTimeout(resolve, Math.pow(2, retries) * 100));
      }
    }

    throw new Error('Query failed after maximum retries');
  }

  /**
   * Execute a query and return the first row
   */
  async queryOne<T extends QueryResultRow = any>(
    text: string,
    params?: any[]
  ): Promise<T | null> {
    const result = await this.query<T>(text, params);
    return result.rows[0] || null;
  }

  /**
   * Execute a query and return all rows
   */
  async queryMany<T extends QueryResultRow = any>(
    text: string,
    params?: any[]
  ): Promise<T[]> {
    const result = await this.query<T>(text, params);
    return result.rows;
  }

  /**
   * Get a client from the pool for transaction handling
   */
  async getClient(): Promise<PoolClient> {
    if (!this.pool) {
      throw new Error('Database pool not initialized');
    }
    return await this.pool.connect();
  }

  /**
   * Execute queries within a transaction
   */
  async transaction<T>(
    callback: (client: PoolClient) => Promise<T>
  ): Promise<T> {
    const client = await this.getClient();

    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Transaction rolled back due to error:', error);
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Execute a batch insert operation
   */
  async batchInsert(
    table: string,
    columns: string[],
    values: any[][]
  ): Promise<number> {
    if (values.length === 0) {
      return 0;
    }

    const placeholders = values.map((row, i) => {
      const rowPlaceholders = columns.map((_, j) => `$${i * columns.length + j + 1}`);
      return `(${rowPlaceholders.join(', ')})`;
    }).join(', ');

    const flatValues = values.flat();
    const query = `INSERT INTO ${table} (${columns.join(', ')}) VALUES ${placeholders}`;

    const result = await this.query(query, flatValues);
    return result.rowCount || 0;
  }

  /**
   * Check if the database is healthy
   */
  async healthCheck(): Promise<{
    healthy: boolean;
    connected: boolean;
    poolSize: number;
    idleConnections: number;
    waitingClients: number;
    responseTime: number;
  }> {
    const startTime = Date.now();
    let healthy = false;
    let poolSize = 0;
    let idleConnections = 0;
    let waitingClients = 0;

    try {
      if (this.pool) {
        poolSize = this.pool.totalCount;
        idleConnections = this.pool.idleCount;
        waitingClients = this.pool.waitingCount;

        // Test query
        await this.query('SELECT 1');
        healthy = true;
      }
    } catch (error) {
      logger.error('Health check failed:', error);
    }

    const responseTime = Date.now() - startTime;

    return {
      healthy,
      connected: this.isConnected,
      poolSize,
      idleConnections,
      waitingClients,
      responseTime
    };
  }

  /**
   * Get pool statistics
   */
  getPoolStats(): {
    total: number;
    idle: number;
    waiting: number;
  } {
    if (!this.pool) {
      return { total: 0, idle: 0, waiting: 0 };
    }

    return {
      total: this.pool.totalCount,
      idle: this.pool.idleCount,
      waiting: this.pool.waitingCount
    };
  }

  /**
   * Close all connections in the pool
   */
  async disconnect(): Promise<void> {
    if (this.pool) {
      logger.info('Closing PostgreSQL connection pool...');
      await this.pool.end();
      this.pool = null;
      this.isConnected = false;
      logger.info('PostgreSQL connection pool closed successfully');
    }
  }

  /**
   * Check if connected
   */
  isPoolConnected(): boolean {
    return this.isConnected && this.pool !== null;
  }
}

// Export singleton instance
export const postgresConnection = new PostgresConnection();
export default postgresConnection;

// Helper function to initialize from environment variables
export async function initializePostgres(): Promise<void> {
  const config: ConnectionConfig = {
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432'),
    database: process.env.POSTGRES_DB || 'lokusmd_bot',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || '',
    max: parseInt(process.env.POSTGRES_MAX_CONNECTIONS || '20'),
    idleTimeoutMillis: parseInt(process.env.POSTGRES_IDLE_TIMEOUT || '30000'),
    connectionTimeoutMillis: parseInt(process.env.POSTGRES_CONNECTION_TIMEOUT || '10000'),
  };

  await postgresConnection.connect(config);
}
