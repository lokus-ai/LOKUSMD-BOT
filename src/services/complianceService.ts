/**
 * Compliance Service
 * Handles GDPR compliance, data privacy, and user data management
 */

import { User, Guild, EmbedBuilder } from 'discord.js';
import logger from '../utils/logger';
import { postgresConnection } from '../database/connection';
import { redisConnection } from '../database/redis';
import database from '../utils/database';
import crypto from 'crypto';

interface UserDataExport {
  userId: string;
  username: string;
  exportDate: Date;
  data: {
    profile: any;
    tickets: any[];
    warnings: any[];
    moderationHistory: any[];
    analytics: any[];
    gamification: any[];
    preferences: any;
    auditLogs: any[];
    messages: any[];
  };
  metadata: {
    exportId: string;
    dataTypes: string[];
    totalRecords: number;
  };
}

interface ConsentRecord {
  userId: string;
  guildId: string;
  consentType: 'analytics' | 'marketing' | 'data_processing' | 'third_party';
  granted: boolean;
  timestamp: Date;
  ipAddress?: string;
  version: string;
}

interface DataDeletionRequest {
  id: string;
  userId: string;
  guildId: string;
  requestedAt: Date;
  processedAt?: Date;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  deletedRecords: number;
  remainingRecords?: number;
  error?: string;
}

interface PrivacySettings {
  userId: string;
  guildId: string;
  dataCollection: boolean;
  analytics: boolean;
  marketing: boolean;
  publicProfile: boolean;
  messageHistory: boolean;
  activityTracking: boolean;
  thirdPartySharing: boolean;
}

export class ComplianceService {
  private encryptionKey: string;

  constructor() {
    // Use environment variable for encryption key in production
    this.encryptionKey = process.env.ENCRYPTION_KEY || crypto.randomBytes(32).toString('hex');
  }

  /**
   * Initialize compliance tables
   */
  async initialize(): Promise<void> {
    try {
      // User consent table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS user_consent (
          id SERIAL PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL,
          guild_id VARCHAR(255) NOT NULL,
          consent_type VARCHAR(50) NOT NULL,
          granted BOOLEAN NOT NULL,
          timestamp TIMESTAMP DEFAULT NOW(),
          ip_address VARCHAR(50),
          version VARCHAR(20) NOT NULL,
          INDEX idx_user_consent (user_id, guild_id, consent_type),
          UNIQUE(user_id, guild_id, consent_type)
        )
      `);

      // Data deletion requests table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS data_deletion_requests (
          id VARCHAR(255) PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL,
          guild_id VARCHAR(255) NOT NULL,
          requested_at TIMESTAMP DEFAULT NOW(),
          processed_at TIMESTAMP,
          status VARCHAR(20) DEFAULT 'pending',
          deleted_records INTEGER DEFAULT 0,
          remaining_records INTEGER,
          error TEXT,
          INDEX idx_user_deletion (user_id, guild_id),
          INDEX idx_status (status, requested_at)
        )
      `);

      // Data exports table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS data_exports (
          id VARCHAR(255) PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL,
          guild_id VARCHAR(255) NOT NULL,
          export_date TIMESTAMP DEFAULT NOW(),
          download_url TEXT,
          expires_at TIMESTAMP,
          downloaded BOOLEAN DEFAULT FALSE,
          downloaded_at TIMESTAMP,
          file_size INTEGER,
          INDEX idx_user_export (user_id, guild_id),
          INDEX idx_expires (expires_at)
        )
      `);

      // Privacy settings table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS privacy_settings (
          user_id VARCHAR(255) NOT NULL,
          guild_id VARCHAR(255) NOT NULL,
          data_collection BOOLEAN DEFAULT TRUE,
          analytics BOOLEAN DEFAULT TRUE,
          marketing BOOLEAN DEFAULT FALSE,
          public_profile BOOLEAN DEFAULT TRUE,
          message_history BOOLEAN DEFAULT TRUE,
          activity_tracking BOOLEAN DEFAULT TRUE,
          third_party_sharing BOOLEAN DEFAULT FALSE,
          updated_at TIMESTAMP DEFAULT NOW(),
          PRIMARY KEY (user_id, guild_id)
        )
      `);

      // Encrypted sensitive data table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS encrypted_user_data (
          id SERIAL PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL,
          guild_id VARCHAR(255) NOT NULL,
          data_type VARCHAR(100) NOT NULL,
          encrypted_data TEXT NOT NULL,
          iv VARCHAR(255) NOT NULL,
          created_at TIMESTAMP DEFAULT NOW(),
          INDEX idx_user_data_type (user_id, guild_id, data_type)
        )
      `);

      logger.info('Compliance service tables initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize compliance tables:', error);
      throw error;
    }
  }

  /**
   * Encrypt sensitive data
   */
  private encrypt(text: string): { encrypted: string; iv: string } {
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-cbc', Buffer.from(this.encryptionKey, 'hex'), iv);
    let encrypted = cipher.update(text, 'utf8', 'hex');
    encrypted += cipher.final('hex');
    return {
      encrypted,
      iv: iv.toString('hex')
    };
  }

  /**
   * Decrypt sensitive data
   */
  private decrypt(encrypted: string, iv: string): string {
    const decipher = crypto.createDecipheriv('aes-256-cbc', Buffer.from(this.encryptionKey, 'hex'), Buffer.from(iv, 'hex'));
    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  }

  /**
   * Record user consent
   */
  async recordConsent(consent: Omit<ConsentRecord, 'timestamp'>): Promise<void> {
    try {
      await postgresConnection.query(
        `INSERT INTO user_consent
         (user_id, guild_id, consent_type, granted, ip_address, version)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (user_id, guild_id, consent_type)
         DO UPDATE SET granted = $4, timestamp = NOW(), version = $6`,
        [consent.userId, consent.guildId, consent.consentType, consent.granted, consent.ipAddress || null, consent.version]
      );

      // Cache consent in Redis
      await redisConnection.set(
        `consent:${consent.userId}:${consent.guildId}:${consent.consentType}`,
        consent.granted ? '1' : '0',
        86400 // 24 hours
      );

      logger.info(`Consent recorded for user ${consent.userId}: ${consent.consentType} = ${consent.granted}`);
    } catch (error) {
      logger.error('Failed to record consent:', error);
      throw error;
    }
  }

  /**
   * Check if user has granted consent
   */
  async hasConsent(userId: string, guildId: string, consentType: string): Promise<boolean> {
    try {
      // Check cache first
      const cached = await redisConnection.get(`consent:${userId}:${guildId}:${consentType}`);
      if (cached !== null) {
        return cached === '1';
      }

      // Query database
      const result = await postgresConnection.query(
        `SELECT granted FROM user_consent
         WHERE user_id = $1 AND guild_id = $2 AND consent_type = $3
         ORDER BY timestamp DESC LIMIT 1`,
        [userId, guildId, consentType]
      );

      const granted = result.rows[0]?.granted || false;

      // Cache result
      await redisConnection.set(
        `consent:${userId}:${guildId}:${consentType}`,
        granted ? '1' : '0',
        86400
      );

      return granted;
    } catch (error) {
      logger.error('Failed to check consent:', error);
      return false;
    }
  }

  /**
   * Export all user data (GDPR Article 15)
   */
  async exportUserData(userId: string, guildId: string, user: User): Promise<UserDataExport> {
    try {
      logger.info(`Starting data export for user ${userId}`);

      const exportId = `export_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      // Collect all user data from various tables
      const [
        tickets,
        warnings,
        moderationHistory,
        auditLogs,
        consent,
        privacySettings,
        violations
      ] = await Promise.all([
        // Tickets
        postgresConnection.query(
          `SELECT * FROM tickets WHERE userId = $1`,
          [userId]
        ),
        // Warnings
        database.getUserWarnings(userId, guildId),
        // Moderation history
        database.getUserModerationHistory(userId, guildId),
        // Audit logs
        postgresConnection.query(
          `SELECT * FROM security_audit_logs WHERE user_id = $1 OR executor_id = $1 LIMIT 1000`,
          [userId]
        ),
        // Consent records
        postgresConnection.query(
          `SELECT * FROM user_consent WHERE user_id = $1 AND guild_id = $2`,
          [userId, guildId]
        ),
        // Privacy settings
        this.getPrivacySettings(userId, guildId),
        // Automod violations
        database.getUserViolations(userId, guildId)
      ]);

      const exportData: UserDataExport = {
        userId,
        username: user.tag,
        exportDate: new Date(),
        data: {
          profile: {
            id: user.id,
            username: user.username,
            discriminator: user.discriminator,
            avatar: user.avatar,
            createdAt: user.createdAt
          },
          tickets: tickets.rows || [],
          warnings: warnings || [],
          moderationHistory: moderationHistory || [],
          analytics: [], // Placeholder for analytics data
          gamification: [], // Placeholder for gamification data
          preferences: privacySettings,
          auditLogs: auditLogs.rows || [],
          messages: [] // Message history if tracking enabled
        },
        metadata: {
          exportId,
          dataTypes: ['profile', 'tickets', 'warnings', 'moderation', 'audit_logs', 'preferences'],
          totalRecords:
            (tickets.rows?.length || 0) +
            (warnings?.length || 0) +
            (moderationHistory?.length || 0) +
            (auditLogs.rows?.length || 0)
        }
      };

      // Store export record
      await postgresConnection.query(
        `INSERT INTO data_exports
         (id, user_id, guild_id, file_size)
         VALUES ($1, $2, $3, $4)`,
        [exportId, userId, guildId, JSON.stringify(exportData).length]
      );

      logger.info(`Data export completed for user ${userId}: ${exportData.metadata.totalRecords} records`);

      return exportData;
    } catch (error) {
      logger.error('Failed to export user data:', error);
      throw error;
    }
  }

  /**
   * Request data deletion (GDPR Article 17 - Right to be Forgotten)
   */
  async requestDataDeletion(userId: string, guildId: string): Promise<DataDeletionRequest> {
    try {
      const requestId = `deletion_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      const deletionRequest: DataDeletionRequest = {
        id: requestId,
        userId,
        guildId,
        requestedAt: new Date(),
        status: 'pending',
        deletedRecords: 0
      };

      // Store deletion request
      await postgresConnection.query(
        `INSERT INTO data_deletion_requests
         (id, user_id, guild_id, status)
         VALUES ($1, $2, $3, $4)`,
        [requestId, userId, guildId, 'pending']
      );

      logger.info(`Data deletion requested for user ${userId}`);

      // Process deletion asynchronously
      this.processDataDeletion(deletionRequest).catch(error => {
        logger.error('Failed to process data deletion:', error);
      });

      return deletionRequest;
    } catch (error) {
      logger.error('Failed to request data deletion:', error);
      throw error;
    }
  }

  /**
   * Process data deletion request
   */
  private async processDataDeletion(request: DataDeletionRequest): Promise<void> {
    try {
      // Update status to processing
      await postgresConnection.query(
        `UPDATE data_deletion_requests SET status = 'processing' WHERE id = $1`,
        [request.id]
      );

      let deletedRecords = 0;

      // Delete from various tables
      // Note: Some data may need to be retained for legal reasons
      const deletionQueries = [
        // User warnings (keep if required by moderation policy)
        `DELETE FROM user_warnings WHERE userId = $1 AND guildId = $2`,
        // Automod violations
        `DELETE FROM automod_violations WHERE user_id = $1 AND guild_id = $2`,
        // Privacy settings
        `DELETE FROM privacy_settings WHERE user_id = $1 AND guild_id = $2`,
        // Encrypted data
        `DELETE FROM encrypted_user_data WHERE user_id = $1 AND guild_id = $2`,
        // User consent (may need to retain for legal purposes)
        // `DELETE FROM user_consent WHERE user_id = $1 AND guild_id = $2`,
        // Failed auth attempts
        `DELETE FROM failed_auth_attempts WHERE user_id = $1 AND guild_id = $2`
      ];

      for (const query of deletionQueries) {
        const result = await postgresConnection.query(query, [request.userId, request.guildId]);
        deletedRecords += result.rowCount || 0;
      }

      // Clear Redis cache
      await redisConnection.deletePattern(`*:${request.userId}:${request.guildId}:*`);

      // Update deletion request status
      await postgresConnection.query(
        `UPDATE data_deletion_requests
         SET status = 'completed', processed_at = NOW(), deleted_records = $1
         WHERE id = $2`,
        [deletedRecords, request.id]
      );

      logger.info(`Data deletion completed for user ${request.userId}: ${deletedRecords} records deleted`);
    } catch (error) {
      logger.error('Failed to process data deletion:', error);

      // Update status to failed
      await postgresConnection.query(
        `UPDATE data_deletion_requests
         SET status = 'failed', error = $1
         WHERE id = $2`,
        [error instanceof Error ? error.message : String(error), request.id]
      );
    }
  }

  /**
   * Get user's privacy settings
   */
  async getPrivacySettings(userId: string, guildId: string): Promise<PrivacySettings> {
    try {
      const result = await postgresConnection.query(
        `SELECT * FROM privacy_settings WHERE user_id = $1 AND guild_id = $2`,
        [userId, guildId]
      );

      if (result.rows.length === 0) {
        // Return default settings
        return {
          userId,
          guildId,
          dataCollection: true,
          analytics: true,
          marketing: false,
          publicProfile: true,
          messageHistory: true,
          activityTracking: true,
          thirdPartySharing: false
        };
      }

      const row = result.rows[0];
      return {
        userId: row.user_id,
        guildId: row.guild_id,
        dataCollection: row.data_collection,
        analytics: row.analytics,
        marketing: row.marketing,
        publicProfile: row.public_profile,
        messageHistory: row.message_history,
        activityTracking: row.activity_tracking,
        thirdPartySharing: row.third_party_sharing
      };
    } catch (error) {
      logger.error('Failed to get privacy settings:', error);
      throw error;
    }
  }

  /**
   * Update user's privacy settings
   */
  async updatePrivacySettings(userId: string, guildId: string, settings: Partial<PrivacySettings>): Promise<void> {
    try {
      const updates: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      Object.entries(settings).forEach(([key, value]) => {
        if (key !== 'userId' && key !== 'guildId' && value !== undefined) {
          updates.push(`${key.replace(/([A-Z])/g, '_$1').toLowerCase()} = $${paramIndex++}`);
          values.push(value);
        }
      });

      if (updates.length === 0) return;

      values.push(userId, guildId);

      await postgresConnection.query(
        `INSERT INTO privacy_settings (user_id, guild_id, ${Object.keys(settings).filter(k => k !== 'userId' && k !== 'guildId').map(k => k.replace(/([A-Z])/g, '_$1').toLowerCase()).join(', ')})
         VALUES ($${paramIndex}, $${paramIndex + 1}, ${values.slice(0, -2).map((_, i) => `$${i + 1}`).join(', ')})
         ON CONFLICT (user_id, guild_id)
         DO UPDATE SET ${updates.join(', ')}, updated_at = NOW()`,
        values
      );

      logger.info(`Privacy settings updated for user ${userId}`);
    } catch (error) {
      logger.error('Failed to update privacy settings:', error);
      throw error;
    }
  }

  /**
   * Store sensitive data with encryption
   */
  async storeSensitiveData(userId: string, guildId: string, dataType: string, data: any): Promise<void> {
    try {
      const stringData = typeof data === 'object' ? JSON.stringify(data) : String(data);
      const { encrypted, iv } = this.encrypt(stringData);

      await postgresConnection.query(
        `INSERT INTO encrypted_user_data
         (user_id, guild_id, data_type, encrypted_data, iv)
         VALUES ($1, $2, $3, $4, $5)`,
        [userId, guildId, dataType, encrypted, iv]
      );

      logger.info(`Encrypted data stored for user ${userId}: ${dataType}`);
    } catch (error) {
      logger.error('Failed to store sensitive data:', error);
      throw error;
    }
  }

  /**
   * Retrieve sensitive data with decryption
   */
  async retrieveSensitiveData(userId: string, guildId: string, dataType: string): Promise<any> {
    try {
      const result = await postgresConnection.query(
        `SELECT encrypted_data, iv FROM encrypted_user_data
         WHERE user_id = $1 AND guild_id = $2 AND data_type = $3
         ORDER BY created_at DESC LIMIT 1`,
        [userId, guildId, dataType]
      );

      if (result.rows.length === 0) {
        return null;
      }

      const { encrypted_data, iv } = result.rows[0];
      const decrypted = this.decrypt(encrypted_data, iv);

      try {
        return JSON.parse(decrypted);
      } catch {
        return decrypted;
      }
    } catch (error) {
      logger.error('Failed to retrieve sensitive data:', error);
      throw error;
    }
  }

  /**
   * Get deletion request status
   */
  async getDeletionRequestStatus(userId: string, guildId: string): Promise<DataDeletionRequest | null> {
    try {
      const result = await postgresConnection.query(
        `SELECT * FROM data_deletion_requests
         WHERE user_id = $1 AND guild_id = $2
         ORDER BY requested_at DESC LIMIT 1`,
        [userId, guildId]
      );

      if (result.rows.length === 0) {
        return null;
      }

      const row = result.rows[0];
      return {
        id: row.id,
        userId: row.user_id,
        guildId: row.guild_id,
        requestedAt: row.requested_at,
        processedAt: row.processed_at,
        status: row.status,
        deletedRecords: row.deleted_records,
        remainingRecords: row.remaining_records,
        error: row.error
      };
    } catch (error) {
      logger.error('Failed to get deletion request status:', error);
      throw error;
    }
  }

  /**
   * Generate GDPR compliance report
   */
  formatDataExportEmbed(exportData: UserDataExport): EmbedBuilder {
    return new EmbedBuilder()
      .setTitle('Personal Data Export')
      .setDescription(`Data export for ${exportData.username}`)
      .setColor(0x00ff00)
      .setTimestamp(exportData.exportDate)
      .addFields(
        {
          name: 'Export Information',
          value: [
            `Export ID: ${exportData.metadata.exportId}`,
            `Export Date: ${exportData.exportDate.toLocaleString()}`,
            `Total Records: ${exportData.metadata.totalRecords}`
          ].join('\n'),
          inline: false
        },
        {
          name: 'Data Categories',
          value: exportData.metadata.dataTypes.map(type => `• ${type}`).join('\n'),
          inline: false
        },
        {
          name: 'Records Summary',
          value: [
            `Tickets: ${exportData.data.tickets.length}`,
            `Warnings: ${exportData.data.warnings.length}`,
            `Moderation Actions: ${exportData.data.moderationHistory.length}`,
            `Audit Logs: ${exportData.data.auditLogs.length}`
          ].join('\n'),
          inline: false
        }
      )
      .setFooter({ text: 'Your data has been exported in accordance with GDPR Article 15' });
  }
}

export const complianceService = new ComplianceService();
export default complianceService;
