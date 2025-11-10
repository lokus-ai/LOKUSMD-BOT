/**
 * Security Service
 * Handles permission auditing, security monitoring, and automated security actions
 */

import { Guild, GuildMember, Role, AuditLogEvent, EmbedBuilder, TextChannel, User } from 'discord.js';
import logger from '../utils/logger';
import { postgresConnection } from '../database/connection';
import { redisConnection } from '../database/redis';
import database from '../utils/database';

interface AuditLogEntry {
  id: string;
  guildId: string;
  userId: string;
  executorId: string;
  action: string;
  targetType: 'user' | 'role' | 'channel' | 'permission' | 'bot';
  targetId: string;
  changes: Record<string, any>;
  reason?: string;
  timestamp: Date;
  severity: 'low' | 'medium' | 'high' | 'critical';
  metadata?: Record<string, any>;
}

interface SecurityAlert {
  id: string;
  guildId: string;
  type: 'permission_escalation' | 'suspicious_activity' | 'failed_auth' | 'unusual_pattern' | 'security_breach';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  userId?: string;
  metadata: Record<string, any>;
  timestamp: Date;
  resolved: boolean;
  resolvedBy?: string;
  resolvedAt?: Date;
}

interface SecurityReport {
  period: string;
  startDate: Date;
  endDate: Date;
  totalActions: number;
  roleChanges: number;
  channelAccessChanges: number;
  adminActions: number;
  suspiciousActivities: number;
  failedAuthentications: number;
  topActions: Array<{ action: string; count: number }>;
  topUsers: Array<{ userId: string; actionCount: number }>;
  criticalAlerts: SecurityAlert[];
  recommendations: string[];
}

interface PermissionChange {
  roleId: string;
  roleName: string;
  permissions: {
    added: string[];
    removed: string[];
  };
  changedBy: string;
  timestamp: Date;
  dangerous: boolean;
}

export class SecurityService {
  private dangerousPermissions = [
    'Administrator',
    'ManageGuild',
    'ManageRoles',
    'ManageChannels',
    'BanMembers',
    'KickMembers',
    'ManageWebhooks',
    'ManageGuildExpressions',
    'ManageEvents',
    'ModerateMembers'
  ];

  /**
   * Initialize database tables for security
   */
  async initialize(): Promise<void> {
    try {
      // Create audit logs table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS security_audit_logs (
          id VARCHAR(255) PRIMARY KEY,
          guild_id VARCHAR(255) NOT NULL,
          user_id VARCHAR(255) NOT NULL,
          executor_id VARCHAR(255) NOT NULL,
          action VARCHAR(255) NOT NULL,
          target_type VARCHAR(50) NOT NULL,
          target_id VARCHAR(255) NOT NULL,
          changes JSONB,
          reason TEXT,
          timestamp TIMESTAMP DEFAULT NOW(),
          severity VARCHAR(20) DEFAULT 'low',
          metadata JSONB,
          INDEX idx_guild_timestamp (guild_id, timestamp),
          INDEX idx_user_id (user_id),
          INDEX idx_action (action)
        )
      `);

      // Create security alerts table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS security_alerts (
          id VARCHAR(255) PRIMARY KEY,
          guild_id VARCHAR(255) NOT NULL,
          type VARCHAR(100) NOT NULL,
          severity VARCHAR(20) NOT NULL,
          description TEXT NOT NULL,
          user_id VARCHAR(255),
          metadata JSONB,
          timestamp TIMESTAMP DEFAULT NOW(),
          resolved BOOLEAN DEFAULT FALSE,
          resolved_by VARCHAR(255),
          resolved_at TIMESTAMP,
          INDEX idx_guild_severity (guild_id, severity),
          INDEX idx_resolved (resolved, timestamp)
        )
      `);

      // Create failed auth attempts table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS failed_auth_attempts (
          id SERIAL PRIMARY KEY,
          guild_id VARCHAR(255) NOT NULL,
          user_id VARCHAR(255) NOT NULL,
          attempt_type VARCHAR(100) NOT NULL,
          ip_address VARCHAR(50),
          user_agent TEXT,
          timestamp TIMESTAMP DEFAULT NOW(),
          INDEX idx_user_time (user_id, timestamp)
        )
      `);

      logger.info('Security service tables initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize security service tables:', error);
      throw error;
    }
  }

  /**
   * Log an audit entry
   */
  async logAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): Promise<void> {
    try {
      const id = `audit_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      await postgresConnection.query(
        `INSERT INTO security_audit_logs
         (id, guild_id, user_id, executor_id, action, target_type, target_id, changes, reason, severity, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          id,
          entry.guildId,
          entry.userId,
          entry.executorId,
          entry.action,
          entry.targetType,
          entry.targetId,
          JSON.stringify(entry.changes),
          entry.reason || null,
          entry.severity,
          JSON.stringify(entry.metadata || {})
        ]
      );

      // Cache recent audit logs in Redis
      await redisConnection.lpush(
        `security:audit:${entry.guildId}`,
        JSON.stringify({ id, ...entry, timestamp: new Date() })
      );
      await redisConnection.expire(`security:audit:${entry.guildId}`, 86400); // 24 hours

      logger.info(`Audit log created: ${entry.action} by ${entry.executorId}`);
    } catch (error) {
      logger.error('Failed to log audit entry:', error);
      throw error;
    }
  }

  /**
   * Create a security alert
   */
  async createAlert(alert: Omit<SecurityAlert, 'id' | 'timestamp' | 'resolved'>): Promise<void> {
    try {
      const id = `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      await postgresConnection.query(
        `INSERT INTO security_alerts
         (id, guild_id, type, severity, description, user_id, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          id,
          alert.guildId,
          alert.type,
          alert.severity,
          alert.description,
          alert.userId || null,
          JSON.stringify(alert.metadata)
        ]
      );

      // Store critical alerts in Redis for immediate access
      if (alert.severity === 'critical' || alert.severity === 'high') {
        await redisConnection.lpush(
          `security:alerts:critical:${alert.guildId}`,
          JSON.stringify({ id, ...alert, timestamp: new Date(), resolved: false })
        );
        await redisConnection.expire(`security:alerts:critical:${alert.guildId}`, 604800); // 7 days
      }

      logger.warn(`Security alert created: ${alert.type} - ${alert.severity}`);
    } catch (error) {
      logger.error('Failed to create security alert:', error);
      throw error;
    }
  }

  /**
   * Resolve a security alert
   */
  async resolveAlert(alertId: string, resolvedBy: string): Promise<void> {
    try {
      await postgresConnection.query(
        `UPDATE security_alerts
         SET resolved = TRUE, resolved_by = $1, resolved_at = NOW()
         WHERE id = $2`,
        [resolvedBy, alertId]
      );

      logger.info(`Security alert resolved: ${alertId} by ${resolvedBy}`);
    } catch (error) {
      logger.error('Failed to resolve security alert:', error);
      throw error;
    }
  }

  /**
   * Track role permission changes
   */
  async trackRoleChanges(guild: Guild, role: Role, executor: User, oldPermissions: any, newPermissions: any): Promise<void> {
    try {
      const oldPerms = oldPermissions?.bitfield || BigInt(0);
      const newPerms = newPermissions?.bitfield || BigInt(0);

      if (oldPerms === newPerms) return;

      const changes = {
        oldPermissions: oldPerms.toString(),
        newPermissions: newPerms.toString(),
        added: [],
        removed: []
      };

      // Check for dangerous permission additions
      const hasDangerousPermission = this.dangerousPermissions.some(perm =>
        newPermissions.has(perm) && !oldPermissions?.has(perm)
      );

      await this.logAudit({
        guildId: guild.id,
        userId: role.id,
        executorId: executor.id,
        action: 'ROLE_PERMISSION_UPDATE',
        targetType: 'role',
        targetId: role.id,
        changes,
        severity: hasDangerousPermission ? 'high' : 'medium',
        metadata: {
          roleName: role.name,
          dangerous: hasDangerousPermission
        }
      });

      // Create alert for dangerous permission escalation
      if (hasDangerousPermission) {
        await this.createAlert({
          guildId: guild.id,
          type: 'permission_escalation',
          severity: 'high',
          description: `Role "${role.name}" was granted dangerous permissions by ${executor.tag}`,
          userId: executor.id,
          metadata: {
            roleId: role.id,
            roleName: role.name,
            changes
          }
        });
      }
    } catch (error) {
      logger.error('Failed to track role changes:', error);
    }
  }

  /**
   * Track channel permission changes
   */
  async trackChannelPermissions(guild: Guild, channelId: string, channelName: string, executor: User, changes: any): Promise<void> {
    try {
      await this.logAudit({
        guildId: guild.id,
        userId: executor.id,
        executorId: executor.id,
        action: 'CHANNEL_PERMISSION_UPDATE',
        targetType: 'channel',
        targetId: channelId,
        changes,
        severity: 'medium',
        metadata: {
          channelName
        }
      });
    } catch (error) {
      logger.error('Failed to track channel permissions:', error);
    }
  }

  /**
   * Log failed authentication attempt
   */
  async logFailedAuth(guildId: string, userId: string, attemptType: string, metadata?: Record<string, any>): Promise<void> {
    try {
      await postgresConnection.query(
        `INSERT INTO failed_auth_attempts
         (guild_id, user_id, attempt_type, ip_address, user_agent)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          guildId,
          userId,
          attemptType,
          metadata?.ipAddress || null,
          metadata?.userAgent || null
        ]
      );

      // Check for suspicious patterns (multiple failed attempts)
      const recentAttempts = await postgresConnection.query(
        `SELECT COUNT(*) as count FROM failed_auth_attempts
         WHERE user_id = $1 AND timestamp > NOW() - INTERVAL '1 hour'`,
        [userId]
      );

      const attemptCount = parseInt(recentAttempts.rows[0]?.count || '0');

      if (attemptCount >= 5) {
        await this.createAlert({
          guildId,
          type: 'suspicious_activity',
          severity: 'high',
          description: `User has ${attemptCount} failed authentication attempts in the last hour`,
          userId,
          metadata: {
            attemptCount,
            attemptType
          }
        });
      }
    } catch (error) {
      logger.error('Failed to log failed auth attempt:', error);
    }
  }

  /**
   * Detect unusual bot activity
   */
  async detectUnusualBotActivity(guildId: string, botId: string, activity: any): Promise<void> {
    try {
      const key = `security:bot_activity:${guildId}:${botId}`;

      // Track activity in Redis
      await redisConnection.increment(key);
      await redisConnection.expire(key, 3600); // 1 hour window

      const activityCount = await redisConnection.get(key);
      const count = parseInt(activityCount || '0');

      // Alert if bot is unusually active (more than 100 actions per hour)
      if (count > 100 && count % 50 === 0) {
        await this.createAlert({
          guildId,
          type: 'unusual_pattern',
          severity: 'medium',
          description: `Bot ${botId} has performed ${count} actions in the last hour`,
          userId: botId,
          metadata: {
            activityCount: count,
            activity
          }
        });
      }
    } catch (error) {
      logger.error('Failed to detect unusual bot activity:', error);
    }
  }

  /**
   * Generate security report
   */
  async generateSecurityReport(guildId: string, days: number = 7): Promise<SecurityReport> {
    try {
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);
      const endDate = new Date();

      // Get audit logs for period
      const auditLogs = await postgresConnection.query(
        `SELECT * FROM security_audit_logs
         WHERE guild_id = $1 AND timestamp >= $2 AND timestamp <= $3
         ORDER BY timestamp DESC`,
        [guildId, startDate, endDate]
      );

      // Get alerts for period
      const alerts = await postgresConnection.query(
        `SELECT * FROM security_alerts
         WHERE guild_id = $1 AND timestamp >= $2 AND timestamp <= $3
         ORDER BY timestamp DESC`,
        [guildId, startDate, endDate]
      );

      // Calculate statistics
      const totalActions = auditLogs.rows.length;
      const roleChanges = auditLogs.rows.filter(log => log.action.includes('ROLE')).length;
      const channelAccessChanges = auditLogs.rows.filter(log => log.action.includes('CHANNEL')).length;
      const adminActions = auditLogs.rows.filter(log => log.severity === 'high' || log.severity === 'critical').length;
      const suspiciousActivities = alerts.rows.filter(a => a.type === 'suspicious_activity').length;

      // Get failed auth count
      const failedAuthResult = await postgresConnection.query(
        `SELECT COUNT(*) as count FROM failed_auth_attempts
         WHERE guild_id = $1 AND timestamp >= $2 AND timestamp <= $3`,
        [guildId, startDate, endDate]
      );
      const failedAuthentications = parseInt(failedAuthResult.rows[0]?.count || '0');

      // Top actions
      const actionCounts: Record<string, number> = {};
      auditLogs.rows.forEach(log => {
        actionCounts[log.action] = (actionCounts[log.action] || 0) + 1;
      });
      const topActions = Object.entries(actionCounts)
        .map(([action, count]) => ({ action, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10);

      // Top users
      const userCounts: Record<string, number> = {};
      auditLogs.rows.forEach(log => {
        userCounts[log.executor_id] = (userCounts[log.executor_id] || 0) + 1;
      });
      const topUsers = Object.entries(userCounts)
        .map(([userId, actionCount]) => ({ userId, actionCount }))
        .sort((a, b) => b.actionCount - a.actionCount)
        .slice(0, 10);

      // Critical alerts
      const criticalAlerts: SecurityAlert[] = alerts.rows
        .filter(a => a.severity === 'critical' || a.severity === 'high')
        .map(a => ({
          id: a.id,
          guildId: a.guild_id,
          type: a.type,
          severity: a.severity,
          description: a.description,
          userId: a.user_id,
          metadata: a.metadata,
          timestamp: a.timestamp,
          resolved: a.resolved,
          resolvedBy: a.resolved_by,
          resolvedAt: a.resolved_at
        }));

      // Generate recommendations
      const recommendations: string[] = [];

      if (roleChanges > 20) {
        recommendations.push('High number of role changes detected. Review role management permissions.');
      }

      if (failedAuthentications > 50) {
        recommendations.push('Multiple failed authentication attempts detected. Consider implementing additional security measures.');
      }

      if (criticalAlerts.length > 5) {
        recommendations.push('Multiple critical security alerts detected. Immediate review recommended.');
      }

      if (adminActions > 100) {
        recommendations.push('High volume of administrative actions. Ensure all actions are authorized.');
      }

      return {
        period: `${days} days`,
        startDate,
        endDate,
        totalActions,
        roleChanges,
        channelAccessChanges,
        adminActions,
        suspiciousActivities,
        failedAuthentications,
        topActions,
        topUsers,
        criticalAlerts,
        recommendations
      };
    } catch (error) {
      logger.error('Failed to generate security report:', error);
      throw error;
    }
  }

  /**
   * Get recent audit logs
   */
  async getRecentAuditLogs(guildId: string, limit: number = 50): Promise<AuditLogEntry[]> {
    try {
      const result = await postgresConnection.query(
        `SELECT * FROM security_audit_logs
         WHERE guild_id = $1
         ORDER BY timestamp DESC
         LIMIT $2`,
        [guildId, limit]
      );

      return result.rows.map(row => ({
        id: row.id,
        guildId: row.guild_id,
        userId: row.user_id,
        executorId: row.executor_id,
        action: row.action,
        targetType: row.target_type,
        targetId: row.target_id,
        changes: row.changes,
        reason: row.reason,
        timestamp: row.timestamp,
        severity: row.severity,
        metadata: row.metadata
      }));
    } catch (error) {
      logger.error('Failed to get recent audit logs:', error);
      throw error;
    }
  }

  /**
   * Get active security alerts
   */
  async getActiveAlerts(guildId: string): Promise<SecurityAlert[]> {
    try {
      const result = await postgresConnection.query(
        `SELECT * FROM security_alerts
         WHERE guild_id = $1 AND resolved = FALSE
         ORDER BY severity DESC, timestamp DESC`,
        [guildId]
      );

      return result.rows.map(row => ({
        id: row.id,
        guildId: row.guild_id,
        type: row.type,
        severity: row.severity,
        description: row.description,
        userId: row.user_id,
        metadata: row.metadata,
        timestamp: row.timestamp,
        resolved: row.resolved,
        resolvedBy: row.resolved_by,
        resolvedAt: row.resolved_at
      }));
    } catch (error) {
      logger.error('Failed to get active alerts:', error);
      throw error;
    }
  }

  /**
   * Format security report as Discord embed
   */
  formatSecurityReportEmbed(report: SecurityReport): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setTitle(`Security Report - ${report.period}`)
      .setDescription(`Report for ${report.startDate.toLocaleDateString()} - ${report.endDate.toLocaleDateString()}`)
      .setColor(report.criticalAlerts.length > 0 ? 0xff0000 : 0x00ff00)
      .setTimestamp()
      .addFields(
        {
          name: 'Overview',
          value: [
            `Total Actions: ${report.totalActions}`,
            `Role Changes: ${report.roleChanges}`,
            `Channel Access Changes: ${report.channelAccessChanges}`,
            `Administrative Actions: ${report.adminActions}`,
            `Suspicious Activities: ${report.suspiciousActivities}`,
            `Failed Auth Attempts: ${report.failedAuthentications}`
          ].join('\n'),
          inline: false
        }
      );

    if (report.topActions.length > 0) {
      embed.addFields({
        name: 'Top Actions',
        value: report.topActions
          .slice(0, 5)
          .map(a => `${a.action}: ${a.count}`)
          .join('\n'),
        inline: true
      });
    }

    if (report.criticalAlerts.length > 0) {
      embed.addFields({
        name: `Critical Alerts (${report.criticalAlerts.length})`,
        value: report.criticalAlerts
          .slice(0, 5)
          .map(a => `${a.severity.toUpperCase()}: ${a.description.substring(0, 50)}...`)
          .join('\n'),
        inline: false
      });
    }

    if (report.recommendations.length > 0) {
      embed.addFields({
        name: 'Recommendations',
        value: report.recommendations.map(r => `• ${r}`).join('\n'),
        inline: false
      });
    }

    return embed;
  }
}

export const securityService = new SecurityService();
export default securityService;
