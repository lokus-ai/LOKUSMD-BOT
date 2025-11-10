/**
 * SQLite to PostgreSQL Migration Script
 * Migrates data from existing SQLite database to new PostgreSQL database
 */

import sqlite3 from 'sqlite3';
import { promisify } from 'util';
import { postgresConnection } from './connection';
import { redisConnection } from './redis';
import logger from '../utils/logger';
import * as fs from 'fs';
import * as path from 'path';

interface MigrationStats {
  tableName: string;
  rowsMigrated: number;
  errors: number;
  duration: number;
}

/**
 * SQLite Database Wrapper
 */
class SQLiteDB {
  private db: sqlite3.Database;
  private dbAll: (sql: string, params?: any[]) => Promise<any[]>;

  constructor(dbPath: string) {
    this.db = new sqlite3.Database(dbPath);
    this.dbAll = promisify(this.db.all.bind(this.db));
  }

  async query(sql: string, params: any[] = []): Promise<any[]> {
    return await this.dbAll(sql, params);
  }

  close(): void {
    this.db.close();
  }
}

/**
 * Migration Manager
 */
export class MigrationManager {
  private sqliteDb: SQLiteDB;
  private stats: MigrationStats[] = [];

  constructor(sqlitePath: string) {
    this.sqliteDb = new SQLiteDB(sqlitePath);
  }

  /**
   * Run complete migration
   */
  async migrate(): Promise<void> {
    logger.info('Starting migration from SQLite to PostgreSQL...');
    const startTime = Date.now();

    try {
      // Initialize PostgreSQL schema
      await this.initializeSchema();

      // Migrate data table by table
      await this.migrateUsers();
      await this.migrateTickets();
      await this.migrateTicketActivities();
      await this.migrateServerStats();
      await this.migrateWarnings();
      await this.migrateModerationLogs();
      await this.migrateAutomodConfig();
      await this.migrateAutomodViolations();
      await this.migrateMuteRecords();
      await this.migrateWebsiteStatus();
      await this.migrateMonitoringConfigs();
      await this.migrateMonitoringResults();

      // Generate report
      const duration = Date.now() - startTime;
      this.generateReport(duration);

      logger.info('Migration completed successfully!');
    } catch (error) {
      logger.error('Migration failed:', error);
      throw error;
    } finally {
      this.sqliteDb.close();
    }
  }

  /**
   * Initialize PostgreSQL schema from SQL file
   */
  private async initializeSchema(): Promise<void> {
    logger.info('Initializing PostgreSQL schema...');

    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');

    // Split by semicolon and execute each statement
    const statements = schema
      .split(';')
      .filter(stmt => stmt.trim().length > 0)
      .filter(stmt => !stmt.trim().startsWith('--')); // Remove comments

    for (const statement of statements) {
      try {
        await postgresConnection.query(statement);
      } catch (error: any) {
        if (!error.message.includes('already exists')) {
          logger.warn('Schema statement warning:', error.message);
        }
      }
    }

    logger.info('Schema initialized successfully');
  }

  /**
   * Migrate users (create from tickets if no user table exists)
   */
  private async migrateUsers(): Promise<void> {
    const startTime = Date.now();
    logger.info('Migrating users...');

    try {
      // Check if users table exists in SQLite
      const tables = await this.sqliteDb.query(
        "SELECT name FROM sqlite_master WHERE type='table' AND name='users'"
      );

      let migrated = 0;
      let errors = 0;

      if (tables.length === 0) {
        // Extract unique users from tickets
        logger.info('No users table found, extracting from tickets...');
        const tickets = await this.sqliteDb.query('SELECT DISTINCT userId FROM tickets');

        for (const ticket of tickets) {
          try {
            await postgresConnection.query(
              `INSERT INTO users (discord_id, username, created_at)
               VALUES ($1, $2, CURRENT_TIMESTAMP)
               ON CONFLICT (discord_id) DO NOTHING`,
              [ticket.userId, `User_${ticket.userId}`]
            );
            migrated++;
          } catch (error) {
            logger.error('Error migrating user:', error);
            errors++;
          }
        }
      }

      this.stats.push({
        tableName: 'users',
        rowsMigrated: migrated,
        errors,
        duration: Date.now() - startTime
      });

      logger.info(`Users migrated: ${migrated} rows (${errors} errors)`);
    } catch (error) {
      logger.error('Error migrating users:', error);
    }
  }

  /**
   * Migrate tickets
   */
  private async migrateTickets(): Promise<void> {
    const startTime = Date.now();
    logger.info('Migrating tickets...');

    try {
      const tickets = await this.sqliteDb.query('SELECT * FROM tickets');
      let migrated = 0;
      let errors = 0;

      for (const ticket of tickets) {
        try {
          // Get or create user
          let userId: number;
          const user = await postgresConnection.queryOne(
            'SELECT id FROM users WHERE discord_id = $1',
            [ticket.userId]
          );

          if (user) {
            userId = user.id;
          } else {
            const newUser = await postgresConnection.queryOne(
              'INSERT INTO users (discord_id, username) VALUES ($1, $2) RETURNING id',
              [ticket.userId, `User_${ticket.userId}`]
            );
            userId = newUser.id;
          }

          // Parse JSON fields
          const tags = this.parseJSON(ticket.tags, []);

          // Insert ticket
          await postgresConnection.query(
            `INSERT INTO tickets (
              ticket_number, user_id, category, type, status, priority,
              title, description, channel_id, thread_id, category_id,
              assigned_to, claimed_by, created_at, closed_at, resolved_at,
              last_activity_at, tags, escalated_reason, sla_breach_time,
              transcript_url, satisfaction_rating, feedback_note
            ) VALUES (
              $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13,
              $14, $15, $16, $17, $18, $19, $20, $21, $22, $23
            ) ON CONFLICT (ticket_number) DO NOTHING`,
            [
              ticket.id || `TICKET-${String(migrated + 1).padStart(6, '0')}`,
              userId,
              ticket.type || 'general',
              ticket.type || 'general',
              ticket.status || 'open',
              ticket.priority || 'medium',
              ticket.title || 'Migrated Ticket',
              ticket.description,
              ticket.channelId,
              null, // thread_id
              ticket.categoryId,
              null, // assigned_to
              ticket.claimedBy,
              ticket.createdAt || new Date(),
              ticket.closedAt,
              ticket.resolvedAt,
              ticket.lastActivity || ticket.createdAt || new Date(),
              JSON.stringify(tags),
              ticket.escalatedReason,
              ticket.slaBreachTime,
              ticket.transcriptUrl,
              ticket.rating,
              ticket.feedbackNote
            ]
          );

          migrated++;
        } catch (error) {
          logger.error('Error migrating ticket:', error);
          errors++;
        }
      }

      this.stats.push({
        tableName: 'tickets',
        rowsMigrated: migrated,
        errors,
        duration: Date.now() - startTime
      });

      logger.info(`Tickets migrated: ${migrated} rows (${errors} errors)`);
    } catch (error) {
      logger.error('Error migrating tickets:', error);
    }
  }

  /**
   * Migrate ticket activities
   */
  private async migrateTicketActivities(): Promise<void> {
    const startTime = Date.now();
    logger.info('Migrating ticket activities...');

    try {
      const activities = await this.sqliteDb.query('SELECT * FROM ticket_activities');
      let migrated = 0;
      let errors = 0;

      for (const activity of activities) {
        try {
          // Get ticket ID from ticket_number
          const ticket = await postgresConnection.queryOne(
            'SELECT id FROM tickets WHERE ticket_number = $1',
            [activity.ticketId]
          );

          if (!ticket) {
            errors++;
            continue;
          }

          const metadata = this.parseJSON(activity.metadata, {});

          await postgresConnection.query(
            `INSERT INTO ticket_activities (
              ticket_id, user_id, activity_type, description,
              metadata, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              ticket.id,
              null, // user_id (convert from discord_id if needed)
              activity.type,
              activity.description,
              JSON.stringify(metadata),
              activity.timestamp || new Date()
            ]
          );

          migrated++;
        } catch (error) {
          logger.error('Error migrating ticket activity:', error);
          errors++;
        }
      }

      this.stats.push({
        tableName: 'ticket_activities',
        rowsMigrated: migrated,
        errors,
        duration: Date.now() - startTime
      });

      logger.info(`Ticket activities migrated: ${migrated} rows (${errors} errors)`);
    } catch (error) {
      logger.error('Error migrating ticket activities:', error);
    }
  }

  /**
   * Migrate server stats
   */
  private async migrateServerStats(): Promise<void> {
    const startTime = Date.now();
    logger.info('Migrating server stats...');

    try {
      const stats = await this.sqliteDb.query('SELECT * FROM server_stats ORDER BY lastUpdated DESC LIMIT 1000');
      let migrated = 0;
      let errors = 0;

      for (const stat of stats) {
        try {
          await postgresConnection.query(
            `INSERT INTO server_metrics (
              total_members, online_members, active_members,
              total_channels, recorded_at
            ) VALUES ($1, $2, $3, $4, $5)`,
            [
              stat.memberCount || 0,
              stat.onlineCount || 0,
              0, // active_members
              stat.channelCount || 0,
              stat.lastUpdated || new Date()
            ]
          );

          migrated++;
        } catch (error) {
          logger.error('Error migrating server stat:', error);
          errors++;
        }
      }

      this.stats.push({
        tableName: 'server_metrics',
        rowsMigrated: migrated,
        errors,
        duration: Date.now() - startTime
      });

      logger.info(`Server stats migrated: ${migrated} rows (${errors} errors)`);
    } catch (error) {
      logger.error('Error migrating server stats:', error);
    }
  }

  /**
   * Migrate warnings
   */
  private async migrateWarnings(): Promise<void> {
    const startTime = Date.now();
    logger.info('Migrating warnings...');

    try {
      const warnings = await this.sqliteDb.query('SELECT * FROM user_warnings');
      let migrated = 0;
      let errors = 0;

      for (const warning of warnings) {
        try {
          // Get user IDs
          const user = await postgresConnection.queryOne(
            'SELECT id FROM users WHERE discord_id = $1',
            [warning.userId]
          );

          const moderator = await postgresConnection.queryOne(
            'SELECT id FROM users WHERE discord_id = $1',
            [warning.moderatorId]
          );

          if (!user || !moderator) {
            errors++;
            continue;
          }

          await postgresConnection.query(
            `INSERT INTO warnings (
              user_id, moderator_id, reason, severity, points,
              active, expires_at, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
            [
              user.id,
              moderator.id,
              warning.reason,
              'medium', // default severity
              warning.points || 1,
              warning.active ? true : false,
              warning.expiresAt,
              warning.createdAt || new Date()
            ]
          );

          migrated++;
        } catch (error) {
          logger.error('Error migrating warning:', error);
          errors++;
        }
      }

      this.stats.push({
        tableName: 'warnings',
        rowsMigrated: migrated,
        errors,
        duration: Date.now() - startTime
      });

      logger.info(`Warnings migrated: ${migrated} rows (${errors} errors)`);
    } catch (error) {
      logger.error('Error migrating warnings:', error);
    }
  }

  /**
   * Migrate moderation logs
   */
  private async migrateModerationLogs(): Promise<void> {
    const startTime = Date.now();
    logger.info('Migrating moderation logs...');

    try {
      const logs = await this.sqliteDb.query('SELECT * FROM moderation_logs ORDER BY createdAt DESC LIMIT 5000');
      let migrated = 0;
      let errors = 0;

      for (const log of logs) {
        try {
          // Get user IDs
          const actor = await postgresConnection.queryOne(
            'SELECT id FROM users WHERE discord_id = $1',
            [log.moderatorId]
          );

          const target = await postgresConnection.queryOne(
            'SELECT id FROM users WHERE discord_id = $1',
            [log.targetId]
          );

          await postgresConnection.query(
            `INSERT INTO audit_logs (
              action_type, target_type, target_id, actor_id,
              details, reason, created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              log.action,
              'user',
              target?.id || 0,
              actor?.id || null,
              JSON.stringify({ duration: log.duration, details: log.details }),
              log.reason,
              log.createdAt || new Date()
            ]
          );

          migrated++;
        } catch (error) {
          logger.error('Error migrating moderation log:', error);
          errors++;
        }
      }

      this.stats.push({
        tableName: 'audit_logs',
        rowsMigrated: migrated,
        errors,
        duration: Date.now() - startTime
      });

      logger.info(`Moderation logs migrated: ${migrated} rows (${errors} errors)`);
    } catch (error) {
      logger.error('Error migrating moderation logs:', error);
    }
  }

  /**
   * Helper: Migrate remaining tables with simple structure
   */
  private async migrateAutomodConfig(): Promise<void> {
    logger.info('Skipping automod_config migration (configure manually)');
  }

  private async migrateAutomodViolations(): Promise<void> {
    logger.info('Skipping automod_violations migration (recent data only)');
  }

  private async migrateMuteRecords(): Promise<void> {
    logger.info('Skipping mute_records migration (historical data)');
  }

  private async migrateWebsiteStatus(): Promise<void> {
    logger.info('Skipping website_status migration (regenerate fresh)');
  }

  private async migrateMonitoringConfigs(): Promise<void> {
    logger.info('Skipping monitoring configs (reconfigure manually)');
  }

  private async migrateMonitoringResults(): Promise<void> {
    logger.info('Skipping monitoring results (historical data)');
  }

  /**
   * Helper: Parse JSON safely
   */
  private parseJSON(value: any, defaultValue: any): any {
    if (!value) return defaultValue;
    if (typeof value === 'object') return value;

    try {
      return JSON.parse(value);
    } catch {
      return defaultValue;
    }
  }

  /**
   * Generate migration report
   */
  private generateReport(totalDuration: number): void {
    logger.info('\n========================================');
    logger.info('MIGRATION REPORT');
    logger.info('========================================');

    let totalRows = 0;
    let totalErrors = 0;

    for (const stat of this.stats) {
      logger.info(`\n${stat.tableName}:`);
      logger.info(`  Rows migrated: ${stat.rowsMigrated}`);
      logger.info(`  Errors: ${stat.errors}`);
      logger.info(`  Duration: ${(stat.duration / 1000).toFixed(2)}s`);

      totalRows += stat.rowsMigrated;
      totalErrors += stat.errors;
    }

    logger.info('\n========================================');
    logger.info(`Total rows migrated: ${totalRows}`);
    logger.info(`Total errors: ${totalErrors}`);
    logger.info(`Total duration: ${(totalDuration / 1000).toFixed(2)}s`);
    logger.info('========================================\n');
  }
}

/**
 * Run migration from command line
 */
export async function runMigration(): Promise<void> {
  const sqlitePath = process.env.DATABASE_PATH || './data/bot.db';

  if (!fs.existsSync(sqlitePath)) {
    logger.error(`SQLite database not found at: ${sqlitePath}`);
    process.exit(1);
  }

  // Initialize connections
  await postgresConnection.connect({
    host: process.env.POSTGRES_HOST || 'localhost',
    port: parseInt(process.env.POSTGRES_PORT || '5432'),
    database: process.env.POSTGRES_DB || 'lokusmd_bot',
    user: process.env.POSTGRES_USER || 'postgres',
    password: process.env.POSTGRES_PASSWORD || '',
  });

  await redisConnection.connect();

  // Run migration
  const migrator = new MigrationManager(sqlitePath);
  await migrator.migrate();

  // Cleanup
  await postgresConnection.disconnect();
  await redisConnection.disconnect();

  logger.info('Migration completed. Please verify the data and update your application configuration.');
}

// Run if executed directly
if (require.main === module) {
  runMigration().catch(error => {
    logger.error('Migration failed:', error);
    process.exit(1);
  });
}
