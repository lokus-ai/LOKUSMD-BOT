/**
 * Database Utilities and Helper Functions
 * Provides common database operations, query builders, and transaction helpers
 */

import { PoolClient, QueryResult } from 'pg';
import { postgresConnection } from './connection';
import { cacheService, CachePrefix, CacheTTL } from './cache';
import logger from '../utils/logger';

/**
 * Query builder for common SELECT operations
 */
export class QueryBuilder {
  private table: string;
  private selectFields: string[] = ['*'];
  private whereConditions: string[] = [];
  private orderByFields: string[] = [];
  private limitValue?: number;
  private offsetValue?: number;
  private params: any[] = [];
  private paramIndex: number = 1;

  constructor(table: string) {
    this.table = table;
  }

  /**
   * Select specific fields
   */
  select(...fields: string[]): this {
    this.selectFields = fields;
    return this;
  }

  /**
   * Add WHERE condition
   */
  where(field: string, operator: string, value: any): this {
    this.whereConditions.push(`${field} ${operator} $${this.paramIndex++}`);
    this.params.push(value);
    return this;
  }

  /**
   * Add WHERE IN condition
   */
  whereIn(field: string, values: any[]): this {
    const placeholders = values.map(() => `$${this.paramIndex++}`).join(', ');
    this.whereConditions.push(`${field} IN (${placeholders})`);
    this.params.push(...values);
    return this;
  }

  /**
   * Add ORDER BY
   */
  orderBy(field: string, direction: 'ASC' | 'DESC' = 'ASC'): this {
    this.orderByFields.push(`${field} ${direction}`);
    return this;
  }

  /**
   * Add LIMIT
   */
  limit(value: number): this {
    this.limitValue = value;
    return this;
  }

  /**
   * Add OFFSET
   */
  offset(value: number): this {
    this.offsetValue = value;
    return this;
  }

  /**
   * Build and execute the query
   */
  async execute<T = any>(): Promise<T[]> {
    let query = `SELECT ${this.selectFields.join(', ')} FROM ${this.table}`;

    if (this.whereConditions.length > 0) {
      query += ` WHERE ${this.whereConditions.join(' AND ')}`;
    }

    if (this.orderByFields.length > 0) {
      query += ` ORDER BY ${this.orderByFields.join(', ')}`;
    }

    if (this.limitValue) {
      query += ` LIMIT ${this.limitValue}`;
    }

    if (this.offsetValue) {
      query += ` OFFSET ${this.offsetValue}`;
    }

    const result = await postgresConnection.queryMany<T>(query, this.params);
    return result;
  }

  /**
   * Build and execute the query, return first row
   */
  async executeOne<T = any>(): Promise<T | null> {
    const results = await this.limit(1).execute<T>();
    return results[0] || null;
  }

  /**
   * Get the built query and parameters (for debugging)
   */
  toSQL(): { query: string; params: any[] } {
    let query = `SELECT ${this.selectFields.join(', ')} FROM ${this.table}`;

    if (this.whereConditions.length > 0) {
      query += ` WHERE ${this.whereConditions.join(' AND ')}`;
    }

    if (this.orderByFields.length > 0) {
      query += ` ORDER BY ${this.orderByFields.join(', ')}`;
    }

    if (this.limitValue) {
      query += ` LIMIT ${this.limitValue}`;
    }

    if (this.offsetValue) {
      query += ` OFFSET ${this.offsetValue}`;
    }

    return { query, params: this.params };
  }
}

/**
 * Insert builder
 */
export class InsertBuilder {
  private table: string;
  private columns: string[] = [];
  private values: any[] = [];
  private returning: string = '*';

  constructor(table: string) {
    this.table = table;
  }

  /**
   * Set data to insert
   */
  data(data: Record<string, any>): this {
    this.columns = Object.keys(data);
    this.values = Object.values(data);
    return this;
  }

  /**
   * Specify RETURNING clause
   */
  return(fields: string = '*'): this {
    this.returning = fields;
    return this;
  }

  /**
   * Execute the insert
   */
  async execute<T = any>(): Promise<T> {
    const placeholders = this.values.map((_, i) => `$${i + 1}`).join(', ');
    const query = `
      INSERT INTO ${this.table} (${this.columns.join(', ')})
      VALUES (${placeholders})
      RETURNING ${this.returning}
    `;

    const result = await postgresConnection.queryOne<T>(query, this.values);
    if (!result) {
      throw new Error('Insert failed');
    }
    return result;
  }
}

/**
 * Update builder
 */
export class UpdateBuilder {
  private table: string;
  private setFields: Record<string, any> = {};
  private whereConditions: string[] = [];
  private params: any[] = [];
  private paramIndex: number = 1;
  private returning: string = '*';

  constructor(table: string) {
    this.table = table;
  }

  /**
   * Set fields to update
   */
  set(field: string, value: any): this;
  set(data: Record<string, any>): this;
  set(fieldOrData: string | Record<string, any>, value?: any): this {
    if (typeof fieldOrData === 'string') {
      this.setFields[fieldOrData] = value;
    } else {
      this.setFields = { ...this.setFields, ...fieldOrData };
    }
    return this;
  }

  /**
   * Add WHERE condition
   */
  where(field: string, operator: string, value: any): this {
    // Reserve space for SET parameters
    const setCount = Object.keys(this.setFields).length;
    const whereParamIndex = setCount + this.whereConditions.length + 1;
    this.whereConditions.push(`${field} ${operator} $${whereParamIndex}`);
    this.params.push(value);
    return this;
  }

  /**
   * Specify RETURNING clause
   */
  return(fields: string = '*'): this {
    this.returning = fields;
    return this;
  }

  /**
   * Execute the update
   */
  async execute<T = any>(): Promise<T | null> {
    const setClause = Object.keys(this.setFields)
      .map((key, i) => `${key} = $${i + 1}`)
      .join(', ');

    const setValues = Object.values(this.setFields);
    const allParams = [...setValues, ...this.params];

    let query = `UPDATE ${this.table} SET ${setClause}`;

    if (this.whereConditions.length > 0) {
      query += ` WHERE ${this.whereConditions.join(' AND ')}`;
    }

    query += ` RETURNING ${this.returning}`;

    return await postgresConnection.queryOne<T>(query, allParams);
  }
}

/**
 * Database utilities class
 */
export class DatabaseUtils {
  /**
   * Execute a function within a transaction
   */
  static async transaction<T>(
    callback: (client: PoolClient) => Promise<T>
  ): Promise<T> {
    return await postgresConnection.transaction(callback);
  }

  /**
   * Insert with automatic caching
   */
  static async insertWithCache<T>(
    table: string,
    data: Record<string, any>,
    cachePrefix: string,
    cacheTTL: number,
    cacheKey: string
  ): Promise<T> {
    const result = await new InsertBuilder(table).data(data).execute<T>();

    // Cache the inserted data
    await cacheService.set(cachePrefix, result, cacheTTL, cacheKey);

    return result;
  }

  /**
   * Update with automatic cache invalidation
   */
  static async updateWithCache<T>(
    table: string,
    data: Record<string, any>,
    whereField: string,
    whereValue: any,
    cachePrefix: string,
    cacheKey: string
  ): Promise<T | null> {
    const result = await new UpdateBuilder(table)
      .set(data)
      .where(whereField, '=', whereValue)
      .execute<T>();

    // Invalidate cache
    await cacheService.delete(cachePrefix, cacheKey);

    return result;
  }

  /**
   * Get with automatic caching
   */
  static async getWithCache<T>(
    fetcher: () => Promise<T>,
    cachePrefix: string,
    cacheTTL: number,
    ...cacheKeyParts: (string | number)[]
  ): Promise<T> {
    return await cacheService.getOrSet(
      cachePrefix,
      fetcher,
      cacheTTL,
      ...cacheKeyParts
    );
  }

  /**
   * Batch insert with transaction
   */
  static async batchInsert(
    table: string,
    columns: string[],
    rows: any[][]
  ): Promise<number> {
    if (rows.length === 0) return 0;

    return await this.transaction(async (client) => {
      let inserted = 0;

      for (const row of rows) {
        const placeholders = row.map((_, i) => `$${i + 1}`).join(', ');
        const query = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`;

        await client.query(query, row);
        inserted++;
      }

      return inserted;
    });
  }

  /**
   * Paginate query results
   */
  static async paginate<T>(
    query: string,
    params: any[],
    page: number = 1,
    pageSize: number = 20
  ): Promise<{
    data: T[];
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  }> {
    // Get total count
    const countQuery = `SELECT COUNT(*) as total FROM (${query}) as count_query`;
    const countResult = await postgresConnection.queryOne<{ total: string }>(countQuery, params);
    const total = parseInt(countResult?.total || '0');

    // Get paginated data
    const offset = (page - 1) * pageSize;
    const paginatedQuery = `${query} LIMIT ${pageSize} OFFSET ${offset}`;
    const data = await postgresConnection.queryMany<T>(paginatedQuery, params);

    return {
      data,
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    };
  }

  /**
   * Upsert (INSERT ... ON CONFLICT DO UPDATE)
   */
  static async upsert<T>(
    table: string,
    data: Record<string, any>,
    conflictFields: string[],
    updateFields: string[]
  ): Promise<T> {
    const columns = Object.keys(data);
    const values = Object.values(data);
    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');

    const updateClause = updateFields
      .map(field => `${field} = EXCLUDED.${field}`)
      .join(', ');

    const query = `
      INSERT INTO ${table} (${columns.join(', ')})
      VALUES (${placeholders})
      ON CONFLICT (${conflictFields.join(', ')})
      DO UPDATE SET ${updateClause}
      RETURNING *
    `;

    const result = await postgresConnection.queryOne<T>(query, values);
    if (!result) {
      throw new Error('Upsert failed');
    }
    return result;
  }

  /**
   * Soft delete (set deleted_at timestamp)
   */
  static async softDelete(
    table: string,
    whereField: string,
    whereValue: any
  ): Promise<boolean> {
    const query = `
      UPDATE ${table}
      SET deleted_at = CURRENT_TIMESTAMP
      WHERE ${whereField} = $1 AND deleted_at IS NULL
      RETURNING id
    `;

    const result = await postgresConnection.queryOne(query, [whereValue]);
    return result !== null;
  }

  /**
   * Bulk update multiple rows
   */
  static async bulkUpdate(
    table: string,
    updates: Array<{ id: any; data: Record<string, any> }>
  ): Promise<number> {
    return await this.transaction(async (client) => {
      let updated = 0;

      for (const { id, data } of updates) {
        const setClause = Object.keys(data)
          .map((key, i) => `${key} = $${i + 1}`)
          .join(', ');

        const values = [...Object.values(data), id];
        const query = `UPDATE ${table} SET ${setClause} WHERE id = $${values.length}`;

        const result = await client.query(query, values);
        updated += result.rowCount || 0;
      }

      return updated;
    });
  }

  /**
   * Check database health
   */
  static async healthCheck(): Promise<{
    postgres: boolean;
    redis: boolean;
    details: any;
  }> {
    const [postgresHealth, redisHealth] = await Promise.all([
      postgresConnection.healthCheck(),
      cacheService.get('health', 'redis').then(() => true).catch(() => false),
    ]);

    return {
      postgres: postgresHealth.healthy,
      redis: redisHealth,
      details: {
        postgres: postgresHealth,
        redis: redisHealth,
      },
    };
  }

  /**
   * Execute raw SQL with caching
   */
  static async queryWithCache<T>(
    query: string,
    params: any[],
    cacheKey: string,
    cacheTTL: number
  ): Promise<T[]> {
    return await cacheService.getOrSet(
      CachePrefix.TEMP,
      async () => await postgresConnection.queryMany<T>(query, params),
      cacheTTL,
      'query',
      cacheKey
    );
  }

  /**
   * Get table row count
   */
  static async getRowCount(table: string, whereClause?: string): Promise<number> {
    let query = `SELECT COUNT(*) as count FROM ${table}`;
    if (whereClause) {
      query += ` WHERE ${whereClause}`;
    }

    const result = await postgresConnection.queryOne<{ count: string }>(query);
    return parseInt(result?.count || '0');
  }

  /**
   * Check if record exists
   */
  static async exists(
    table: string,
    field: string,
    value: any
  ): Promise<boolean> {
    const query = `SELECT EXISTS(SELECT 1 FROM ${table} WHERE ${field} = $1) as exists`;
    const result = await postgresConnection.queryOne<{ exists: boolean }>(query, [value]);
    return result?.exists || false;
  }

  /**
   * Get or create record
   */
  static async getOrCreate<T>(
    table: string,
    searchData: Record<string, any>,
    createData: Record<string, any>
  ): Promise<{ record: T; created: boolean }> {
    return await this.transaction(async (client) => {
      // Try to find existing
      const searchFields = Object.keys(searchData);
      const searchValues = Object.values(searchData);
      const whereClause = searchFields
        .map((field, i) => `${field} = $${i + 1}`)
        .join(' AND ');

      const selectQuery = `SELECT * FROM ${table} WHERE ${whereClause}`;
      const existing = await client.query<T>(selectQuery, searchValues);

      if (existing.rows.length > 0) {
        return { record: existing.rows[0], created: false };
      }

      // Create new
      const allData = { ...searchData, ...createData };
      const columns = Object.keys(allData);
      const values = Object.values(allData);
      const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');

      const insertQuery = `
        INSERT INTO ${table} (${columns.join(', ')})
        VALUES (${placeholders})
        RETURNING *
      `;

      const created = await client.query<T>(insertQuery, values);
      return { record: created.rows[0], created: true };
    });
  }

  /**
   * Search with full-text search
   */
  static async fullTextSearch<T>(
    table: string,
    searchField: string,
    searchTerm: string,
    limit: number = 20
  ): Promise<T[]> {
    const query = `
      SELECT *, ts_rank(to_tsvector('english', ${searchField}), plainto_tsquery('english', $1)) as rank
      FROM ${table}
      WHERE to_tsvector('english', ${searchField}) @@ plainto_tsquery('english', $1)
      ORDER BY rank DESC
      LIMIT $2
    `;

    return await postgresConnection.queryMany<T>(query, [searchTerm, limit]);
  }
}

/**
 * Helper functions
 */

/**
 * Build a query for SELECT
 */
export function query(table: string): QueryBuilder {
  return new QueryBuilder(table);
}

/**
 * Build a query for INSERT
 */
export function insert(table: string): InsertBuilder {
  return new InsertBuilder(table);
}

/**
 * Build a query for UPDATE
 */
export function update(table: string): UpdateBuilder {
  return new UpdateBuilder(table);
}

/**
 * Sanitize input for SQL (basic protection)
 */
export function sanitize(input: string): string {
  return input.replace(/[^\w\s-]/gi, '');
}

/**
 * Generate a unique ticket number
 */
export async function generateTicketNumber(): Promise<string> {
  const count = await DatabaseUtils.getRowCount('tickets');
  return `TICKET-${String(count + 1).padStart(6, '0')}`;
}

/**
 * Calculate pagination offset
 */
export function calculateOffset(page: number, pageSize: number): number {
  return (page - 1) * pageSize;
}

/**
 * Format date for PostgreSQL
 */
export function formatDate(date: Date): string {
  return date.toISOString();
}

// Export singleton instance
export const dbUtils = DatabaseUtils;
export default DatabaseUtils;
