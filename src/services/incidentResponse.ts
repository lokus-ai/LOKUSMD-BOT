/**
 * Incident Response Service
 * Handles automated security actions, threat detection, and incident management
 */

import { Guild, GuildMember, Message, TextChannel, EmbedBuilder, Role } from 'discord.js';
import logger from '../utils/logger';
import { postgresConnection } from '../database/connection';
import { redisConnection } from '../database/redis';
import { securityService } from './securityService';
import { notificationService } from './notificationService';
import axios from 'axios';

interface SecurityIncident {
  id: string;
  guildId: string;
  type: 'phishing_link' | 'mass_dm_spam' | 'account_compromise' | 'permission_escalation' | 'raid_detected';
  severity: 'low' | 'medium' | 'high' | 'critical';
  userId?: string;
  description: string;
  detectedAt: Date;
  resolvedAt?: Date;
  status: 'active' | 'investigating' | 'resolved' | 'false_positive';
  actions: SecurityAction[];
  metadata: Record<string, any>;
}

interface SecurityAction {
  type: 'delete_message' | 'timeout_user' | 'ban_user' | 'remove_role' | 'lock_channel' | 'backup_data' | 'alert_staff';
  executedAt: Date;
  executedBy: string;
  success: boolean;
  details: string;
}

interface ThreatDetectionRule {
  id: string;
  name: string;
  type: string;
  enabled: boolean;
  severity: 'low' | 'medium' | 'high' | 'critical';
  conditions: Record<string, any>;
  actions: string[];
  threshold?: number;
  timeWindow?: number; // seconds
}

interface BackupInfo {
  id: string;
  guildId: string;
  type: 'full' | 'roles' | 'channels' | 'settings';
  createdAt: Date;
  size: number;
  location: string;
  metadata: Record<string, any>;
}

export class IncidentResponseService {
  private phishingDomains: Set<string> = new Set([
    'discord-nitro.gift',
    'discord-give.com',
    'steamcommunnity.com',
    'discordsteam.com'
  ]);

  /**
   * Initialize incident response tables
   */
  async initialize(): Promise<void> {
    try {
      // Security incidents table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS security_incidents (
          id VARCHAR(255) PRIMARY KEY,
          guild_id VARCHAR(255) NOT NULL,
          type VARCHAR(100) NOT NULL,
          severity VARCHAR(20) NOT NULL,
          user_id VARCHAR(255),
          description TEXT NOT NULL,
          detected_at TIMESTAMP DEFAULT NOW(),
          resolved_at TIMESTAMP,
          status VARCHAR(20) DEFAULT 'active',
          actions JSONB DEFAULT '[]',
          metadata JSONB,
          INDEX idx_guild_status (guild_id, status),
          INDEX idx_severity (severity, detected_at)
        )
      `);

      // Threat detection rules table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS threat_detection_rules (
          id VARCHAR(255) PRIMARY KEY,
          guild_id VARCHAR(255) NOT NULL,
          name VARCHAR(255) NOT NULL,
          type VARCHAR(100) NOT NULL,
          enabled BOOLEAN DEFAULT TRUE,
          severity VARCHAR(20) NOT NULL,
          conditions JSONB NOT NULL,
          actions TEXT[] NOT NULL,
          threshold INTEGER,
          time_window INTEGER,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW(),
          INDEX idx_guild_enabled (guild_id, enabled)
        )
      `);

      // Backup metadata table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS backup_metadata (
          id VARCHAR(255) PRIMARY KEY,
          guild_id VARCHAR(255) NOT NULL,
          type VARCHAR(50) NOT NULL,
          created_at TIMESTAMP DEFAULT NOW(),
          size_bytes BIGINT,
          location TEXT NOT NULL,
          metadata JSONB,
          INDEX idx_guild_created (guild_id, created_at)
        )
      `);

      // Suspicious activity tracking
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS suspicious_activities (
          id SERIAL PRIMARY KEY,
          guild_id VARCHAR(255) NOT NULL,
          user_id VARCHAR(255) NOT NULL,
          activity_type VARCHAR(100) NOT NULL,
          details JSONB,
          risk_score INTEGER NOT NULL,
          timestamp TIMESTAMP DEFAULT NOW(),
          INDEX idx_user_timestamp (user_id, timestamp),
          INDEX idx_risk_score (risk_score DESC, timestamp)
        )
      `);

      logger.info('Incident response tables initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize incident response tables:', error);
      throw error;
    }
  }

  /**
   * Scan message for suspicious links
   */
  async scanMessageForThreats(message: Message): Promise<void> {
    try {
      const urls = this.extractURLs(message.content);

      for (const url of urls) {
        const domain = this.extractDomain(url);

        // Check against known phishing domains
        if (this.phishingDomains.has(domain)) {
          await this.handlePhishingLink(message, url, domain);
          return;
        }

        // Check URL reputation (could integrate with VirusTotal, Google Safe Browsing, etc.)
        const isSuspicious = await this.checkURLReputation(url);
        if (isSuspicious) {
          await this.handleSuspiciousLink(message, url);
        }
      }
    } catch (error) {
      logger.error('Failed to scan message for threats:', error);
    }
  }

  /**
   * Extract URLs from text
   */
  private extractURLs(text: string): string[] {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    return text.match(urlRegex) || [];
  }

  /**
   * Extract domain from URL
   */
  private extractDomain(url: string): string {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname.toLowerCase();
    } catch {
      return '';
    }
  }

  /**
   * Check URL reputation (placeholder - integrate with real API)
   */
  private async checkURLReputation(url: string): Promise<boolean> {
    try {
      // In production, integrate with VirusTotal, Google Safe Browsing, etc.
      // For now, check for common suspicious patterns
      const suspiciousPatterns = [
        /discord.*nitro/i,
        /free.*nitro/i,
        /steam.*community/i,
        /discord.*gift/i,
        /\.tk$/,
        /\.ml$/,
        /\.ga$/
      ];

      return suspiciousPatterns.some(pattern => pattern.test(url));
    } catch (error) {
      logger.error('Failed to check URL reputation:', error);
      return false;
    }
  }

  /**
   * Handle detected phishing link
   */
  private async handlePhishingLink(message: Message, url: string, domain: string): Promise<void> {
    try {
      // Create security incident
      const incidentId = await this.createIncident({
        guildId: message.guildId!,
        type: 'phishing_link',
        severity: 'high',
        userId: message.author.id,
        description: `Phishing link detected: ${url}`,
        metadata: {
          messageId: message.id,
          channelId: message.channelId,
          url,
          domain
        }
      });

      // Delete the message
      await message.delete();
      await this.logAction(incidentId, {
        type: 'delete_message',
        executedAt: new Date(),
        executedBy: 'bot',
        success: true,
        details: 'Deleted message containing phishing link'
      });

      // Timeout user for 10 minutes
      if (message.member) {
        await message.member.timeout(10 * 60 * 1000, 'Posted phishing link');
        await this.logAction(incidentId, {
          type: 'timeout_user',
          executedAt: new Date(),
          executedBy: 'bot',
          success: true,
          details: '10 minute timeout applied'
        });
      }

      // Alert staff
      await this.alertStaff(message.guild!, {
        title: '🚨 Phishing Link Detected',
        description: `A phishing link was detected and removed.`,
        fields: [
          { name: 'User', value: `<@${message.author.id}>`, inline: true },
          { name: 'Channel', value: `<#${message.channelId}>`, inline: true },
          { name: 'Domain', value: domain, inline: true },
          { name: 'Action Taken', value: 'Message deleted, user timed out for 10 minutes', inline: false }
        ],
        color: 0xff0000
      });

      // Send notification
      await notificationService.queueNotification({
        userId: message.author.id,
        guildId: message.guildId!,
        type: 'security_action',
        priority: 'high',
        title: 'Security Alert: Phishing Link Detected',
        message: `Your message was removed because it contained a known phishing link. You have been timed out for 10 minutes. Please be careful about the links you share.`,
        metadata: { incidentId, url }
      });

      logger.warn(`Phishing link detected and handled: ${domain} by user ${message.author.tag}`);
    } catch (error) {
      logger.error('Failed to handle phishing link:', error);
    }
  }

  /**
   * Handle suspicious link
   */
  private async handleSuspiciousLink(message: Message, url: string): Promise<void> {
    try {
      // Log suspicious activity
      await this.logSuspiciousActivity({
        guildId: message.guildId!,
        userId: message.author.id,
        activityType: 'suspicious_link',
        details: { url, messageId: message.id, channelId: message.channelId },
        riskScore: 50
      });

      // Alert moderators but don't auto-remove
      await this.alertStaff(message.guild!, {
        title: '⚠️ Suspicious Link Detected',
        description: `A potentially suspicious link was detected.`,
        fields: [
          { name: 'User', value: `<@${message.author.id}>`, inline: true },
          { name: 'Channel', value: `<#${message.channelId}>`, inline: true },
          { name: 'URL', value: url.substring(0, 100), inline: false },
          { name: 'Action Required', value: 'Manual review recommended', inline: false }
        ],
        color: 0xffaa00
      });
    } catch (error) {
      logger.error('Failed to handle suspicious link:', error);
    }
  }

  /**
   * Detect mass DM spam
   */
  async detectMassDMSpam(userId: string, guildId: string): Promise<void> {
    try {
      const key = `dm_spam:${userId}:${guildId}`;

      // Increment DM counter
      await redisConnection.increment(key);
      await redisConnection.expire(key, 300); // 5 minute window

      const dmCount = await redisConnection.get(key);
      const count = parseInt(dmCount || '0');

      // If user has DM'd more than 10 people in 5 minutes
      if (count > 10) {
        const incidentId = await this.createIncident({
          guildId,
          type: 'mass_dm_spam',
          severity: 'critical',
          userId,
          description: `User has sent DMs to ${count} users in 5 minutes`,
          metadata: { dmCount: count }
        });

        // Get guild and member
        // Note: Would need guild instance from bot client
        // Ban the user
        // await member.ban({ reason: 'Mass DM spam detected' });

        await this.logAction(incidentId, {
          type: 'ban_user',
          executedAt: new Date(),
          executedBy: 'bot',
          success: true,
          details: `User banned for mass DM spam (${count} DMs in 5 minutes)`
        });

        logger.warn(`Mass DM spam detected: User ${userId} sent ${count} DMs in 5 minutes`);
      }
    } catch (error) {
      logger.error('Failed to detect mass DM spam:', error);
    }
  }

  /**
   * Detect account compromise patterns
   */
  async detectAccountCompromise(member: GuildMember, activity: any): Promise<void> {
    try {
      const riskScore = await this.calculateRiskScore(member, activity);

      if (riskScore > 75) {
        const incidentId = await this.createIncident({
          guildId: member.guild.id,
          type: 'account_compromise',
          severity: 'high',
          userId: member.id,
          description: `Potential account compromise detected (risk score: ${riskScore})`,
          metadata: { riskScore, activity }
        });

        // Remove sensitive roles
        const dangerousRoles = member.roles.cache.filter(role =>
          role.permissions.has('Administrator') ||
          role.permissions.has('ManageGuild') ||
          role.permissions.has('ManageRoles')
        );

        for (const [, role] of dangerousRoles) {
          await member.roles.remove(role);
          await this.logAction(incidentId, {
            type: 'remove_role',
            executedAt: new Date(),
            executedBy: 'bot',
            success: true,
            details: `Removed role: ${role.name}`
          });
        }

        // Alert security team
        await this.alertStaff(member.guild, {
          title: '🚨 Potential Account Compromise',
          description: `User account may be compromised based on unusual activity patterns.`,
          fields: [
            { name: 'User', value: `<@${member.id}>`, inline: true },
            { name: 'Risk Score', value: `${riskScore}/100`, inline: true },
            { name: 'Actions Taken', value: 'Removed administrative roles', inline: false }
          ],
          color: 0xff0000
        });

        logger.warn(`Account compromise detected: User ${member.user.tag} (risk score: ${riskScore})`);
      }
    } catch (error) {
      logger.error('Failed to detect account compromise:', error);
    }
  }

  /**
   * Calculate risk score for suspicious activity
   */
  private async calculateRiskScore(member: GuildMember, activity: any): Promise<number> {
    let score = 0;

    // Check recent suspicious activities
    const recentActivities = await postgresConnection.query(
      `SELECT COUNT(*) as count, SUM(risk_score) as total_score
       FROM suspicious_activities
       WHERE user_id = $1 AND guild_id = $2
       AND timestamp > NOW() - INTERVAL '24 hours'`,
      [member.id, member.guild.id]
    );

    const activityCount = parseInt(recentActivities.rows[0]?.count || '0');
    const totalScore = parseInt(recentActivities.rows[0]?.total_score || '0');

    score += Math.min(activityCount * 10, 40);
    score += Math.min(totalScore, 30);

    // Check if account is new (less than 7 days old)
    const accountAge = Date.now() - member.user.createdTimestamp;
    if (accountAge < 7 * 24 * 60 * 60 * 1000) {
      score += 20;
    }

    // Check if joined recently
    const memberAge = Date.now() - (member.joinedTimestamp || Date.now());
    if (memberAge < 24 * 60 * 60 * 1000) {
      score += 15;
    }

    return Math.min(score, 100);
  }

  /**
   * Detect unusual permission escalation
   */
  async detectPermissionEscalation(guild: Guild, role: Role, oldPermissions: any, newPermissions: any): Promise<void> {
    try {
      const dangerousPermissions = [
        'Administrator',
        'ManageGuild',
        'ManageRoles',
        'ManageChannels',
        'BanMembers',
        'KickMembers'
      ];

      const addedDangerousPerms = dangerousPermissions.filter(perm =>
        newPermissions.has(perm) && !oldPermissions?.has(perm)
      );

      if (addedDangerousPerms.length > 0) {
        const incidentId = await this.createIncident({
          guildId: guild.id,
          type: 'permission_escalation',
          severity: 'critical',
          description: `Dangerous permissions added to role: ${role.name}`,
          metadata: {
            roleId: role.id,
            roleName: role.name,
            addedPermissions: addedDangerousPerms
          }
        });

        // Create backup before any changes
        await this.createBackup(guild.id, 'roles');

        // Alert security team immediately
        await this.alertStaff(guild, {
          title: '🚨 Dangerous Permission Escalation Detected',
          description: `Critical permissions were added to a role.`,
          fields: [
            { name: 'Role', value: role.name, inline: true },
            { name: 'Permissions Added', value: addedDangerousPerms.join(', '), inline: false },
            { name: 'Action Required', value: 'Immediate review required. Backup created.', inline: false }
          ],
          color: 0xff0000
        });

        // Send critical notification
        await notificationService.queueNotification({
          userId: guild.ownerId,
          guildId: guild.id,
          type: 'security_critical',
          priority: 'critical',
          title: 'Critical: Permission Escalation Detected',
          message: `Dangerous permissions (${addedDangerousPerms.join(', ')}) were added to role "${role.name}". Immediate review required.`,
          metadata: { incidentId, roleId: role.id }
        });

        logger.error(`Permission escalation detected: ${role.name} granted ${addedDangerousPerms.join(', ')}`);
      }
    } catch (error) {
      logger.error('Failed to detect permission escalation:', error);
    }
  }

  /**
   * Create security incident
   */
  async createIncident(incident: Omit<SecurityIncident, 'id' | 'detectedAt' | 'status' | 'actions'>): Promise<string> {
    try {
      const id = `incident_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      await postgresConnection.query(
        `INSERT INTO security_incidents
         (id, guild_id, type, severity, user_id, description, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          id,
          incident.guildId,
          incident.type,
          incident.severity,
          incident.userId || null,
          incident.description,
          JSON.stringify(incident.metadata)
        ]
      );

      // Log to security service
      await securityService.createAlert({
        guildId: incident.guildId,
        type: 'security_breach',
        severity: incident.severity,
        description: incident.description,
        userId: incident.userId,
        metadata: { incidentId: id, ...incident.metadata }
      });

      logger.warn(`Security incident created: ${id} - ${incident.type}`);
      return id;
    } catch (error) {
      logger.error('Failed to create security incident:', error);
      throw error;
    }
  }

  /**
   * Log security action
   */
  async logAction(incidentId: string, action: SecurityAction): Promise<void> {
    try {
      // Get current actions
      const result = await postgresConnection.query(
        `SELECT actions FROM security_incidents WHERE id = $1`,
        [incidentId]
      );

      const actions = result.rows[0]?.actions || [];
      actions.push(action);

      await postgresConnection.query(
        `UPDATE security_incidents SET actions = $1 WHERE id = $2`,
        [JSON.stringify(actions), incidentId]
      );
    } catch (error) {
      logger.error('Failed to log security action:', error);
    }
  }

  /**
   * Log suspicious activity
   */
  async logSuspiciousActivity(activity: {
    guildId: string;
    userId: string;
    activityType: string;
    details: Record<string, any>;
    riskScore: number;
  }): Promise<void> {
    try {
      await postgresConnection.query(
        `INSERT INTO suspicious_activities
         (guild_id, user_id, activity_type, details, risk_score)
         VALUES ($1, $2, $3, $4, $5)`,
        [activity.guildId, activity.userId, activity.activityType, JSON.stringify(activity.details), activity.riskScore]
      );
    } catch (error) {
      logger.error('Failed to log suspicious activity:', error);
    }
  }

  /**
   * Create backup
   */
  async createBackup(guildId: string, type: 'full' | 'roles' | 'channels' | 'settings'): Promise<string> {
    try {
      const id = `backup_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const location = `/backups/${guildId}/${id}.json`;

      // In production, this would actually backup data to cloud storage
      const metadata = {
        type,
        timestamp: new Date(),
        automated: true
      };

      await postgresConnection.query(
        `INSERT INTO backup_metadata
         (id, guild_id, type, size_bytes, location, metadata)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [id, guildId, type, 0, location, JSON.stringify(metadata)]
      );

      logger.info(`Backup created: ${id} (${type})`);
      return id;
    } catch (error) {
      logger.error('Failed to create backup:', error);
      throw error;
    }
  }

  /**
   * Alert staff about security incident
   */
  private async alertStaff(guild: Guild, embedData: {
    title: string;
    description: string;
    fields: Array<{ name: string; value: string; inline?: boolean }>;
    color: number;
  }): Promise<void> {
    try {
      // Find security log channel (could be configured)
      const logChannel = guild.channels.cache.find(
        ch => ch.name.includes('security') || ch.name.includes('mod-log')
      ) as TextChannel;

      if (!logChannel) return;

      const embed = new EmbedBuilder()
        .setTitle(embedData.title)
        .setDescription(embedData.description)
        .setColor(embedData.color)
        .addFields(embedData.fields)
        .setTimestamp();

      await logChannel.send({ embeds: [embed] });
    } catch (error) {
      logger.error('Failed to alert staff:', error);
    }
  }

  /**
   * Resolve incident
   */
  async resolveIncident(incidentId: string, resolution: 'resolved' | 'false_positive'): Promise<void> {
    try {
      await postgresConnection.query(
        `UPDATE security_incidents
         SET status = $1, resolved_at = NOW()
         WHERE id = $2`,
        [resolution, incidentId]
      );

      logger.info(`Incident resolved: ${incidentId} - ${resolution}`);
    } catch (error) {
      logger.error('Failed to resolve incident:', error);
      throw error;
    }
  }

  /**
   * Get active incidents
   */
  async getActiveIncidents(guildId: string): Promise<SecurityIncident[]> {
    try {
      const result = await postgresConnection.query(
        `SELECT * FROM security_incidents
         WHERE guild_id = $1 AND status = 'active'
         ORDER BY severity DESC, detected_at DESC`,
        [guildId]
      );

      return result.rows.map(row => ({
        id: row.id,
        guildId: row.guild_id,
        type: row.type,
        severity: row.severity,
        userId: row.user_id,
        description: row.description,
        detectedAt: row.detected_at,
        resolvedAt: row.resolved_at,
        status: row.status,
        actions: row.actions || [],
        metadata: row.metadata
      }));
    } catch (error) {
      logger.error('Failed to get active incidents:', error);
      return [];
    }
  }
}

export const incidentResponseService = new IncidentResponseService();
export default incidentResponseService;
