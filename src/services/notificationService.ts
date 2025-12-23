/**
 * Notification Service
 * Handles intelligent notification routing, priorities, and delivery
 */

import { Client, User, TextChannel, EmbedBuilder, DMChannel, GuildMember } from 'discord.js';
import logger from '../utils/logger';
import { postgresConnection } from '../database/connection';
import { redisConnection } from '../database/redis';

interface NotificationPriority {
  level: 'critical' | 'high' | 'medium' | 'low';
  deliveryTime: number; // milliseconds
  shouldDM: boolean;
  shouldMention: boolean;
  retryAttempts: number;
}

interface Notification {
  id: string;
  userId: string;
  guildId: string;
  type: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  title: string;
  message: string;
  metadata: Record<string, any>;
  createdAt: Date;
  scheduledFor?: Date;
  deliveredAt?: Date;
  status: 'pending' | 'queued' | 'sent' | 'failed' | 'cancelled';
  channelId?: string;
  retryCount: number;
  error?: string;
}

interface NotificationPreferences {
  userId: string;
  guildId: string;
  enabled: boolean;
  quietHoursStart?: number; // Hour (0-23)
  quietHoursEnd?: number; // Hour (0-23)
  channels: {
    dm: boolean;
    mentions: boolean;
    email: boolean;
  };
  priorities: {
    critical: boolean;
    high: boolean;
    medium: boolean;
    low: boolean;
  };
  types: Record<string, boolean>;
  digestEnabled: boolean;
  digestFrequency: 'daily' | 'weekly';
}

interface NotificationTrigger {
  id: string;
  userId: string;
  guildId: string;
  type: 'keyword' | 'user_activity' | 'channel_activity' | 'custom';
  trigger: string;
  conditions: Record<string, any>;
  actions: Array<{
    type: string;
    config: Record<string, any>;
  }>;
  enabled: boolean;
  createdAt: Date;
}

interface NotificationRoute {
  type: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
  channels: string[];
  roles: string[];
  users: string[];
  conditions?: Record<string, any>;
}

export class NotificationService {
  private priorities: Record<string, NotificationPriority> = {
    critical: {
      level: 'critical',
      deliveryTime: 0, // Immediate
      shouldDM: true,
      shouldMention: true,
      retryAttempts: 5
    },
    high: {
      level: 'high',
      deliveryTime: 5 * 60 * 1000, // 5 minutes
      shouldDM: true,
      shouldMention: false,
      retryAttempts: 3
    },
    medium: {
      level: 'medium',
      deliveryTime: 60 * 60 * 1000, // 1 hour
      shouldDM: false,
      shouldMention: false,
      retryAttempts: 2
    },
    low: {
      level: 'low',
      deliveryTime: 24 * 60 * 60 * 1000, // 24 hours (daily digest)
      shouldDM: false,
      shouldMention: false,
      retryAttempts: 1
    }
  };

  private notificationRateLimits: Record<string, number> = {
    critical: 10, // 10 per hour
    high: 10,     // 10 per hour
    medium: 5,    // 5 per hour
    low: 3        // 3 per hour
  };

  /**
   * Initialize notification tables
   */
  async initialize(): Promise<void> {
    try {
      // Notification queue table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS notification_queue (
          id VARCHAR(255) PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL,
          guild_id VARCHAR(255) NOT NULL,
          type VARCHAR(100) NOT NULL,
          priority VARCHAR(20) NOT NULL,
          title VARCHAR(500) NOT NULL,
          message TEXT NOT NULL,
          metadata JSONB,
          created_at TIMESTAMP DEFAULT NOW(),
          scheduled_for TIMESTAMP,
          delivered_at TIMESTAMP,
          status VARCHAR(20) DEFAULT 'pending',
          channel_id VARCHAR(255),
          retry_count INTEGER DEFAULT 0,
          error TEXT,
          INDEX idx_status_priority (status, priority, scheduled_for),
          INDEX idx_user_guild (user_id, guild_id)
        )
      `);

      // Notification preferences table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS notification_preferences (
          user_id VARCHAR(255) NOT NULL,
          guild_id VARCHAR(255) NOT NULL,
          enabled BOOLEAN DEFAULT TRUE,
          quiet_hours_start INTEGER,
          quiet_hours_end INTEGER,
          dm_enabled BOOLEAN DEFAULT TRUE,
          mentions_enabled BOOLEAN DEFAULT TRUE,
          email_enabled BOOLEAN DEFAULT FALSE,
          priority_critical BOOLEAN DEFAULT TRUE,
          priority_high BOOLEAN DEFAULT TRUE,
          priority_medium BOOLEAN DEFAULT TRUE,
          priority_low BOOLEAN DEFAULT TRUE,
          digest_enabled BOOLEAN DEFAULT FALSE,
          digest_frequency VARCHAR(20) DEFAULT 'daily',
          notification_types JSONB DEFAULT '{}',
          updated_at TIMESTAMP DEFAULT NOW(),
          PRIMARY KEY (user_id, guild_id)
        )
      `);

      // Notification triggers table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS notification_triggers (
          id VARCHAR(255) PRIMARY KEY,
          user_id VARCHAR(255) NOT NULL,
          guild_id VARCHAR(255) NOT NULL,
          type VARCHAR(50) NOT NULL,
          trigger_value TEXT NOT NULL,
          conditions JSONB,
          actions JSONB NOT NULL,
          enabled BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMP DEFAULT NOW(),
          INDEX idx_user_guild_enabled (user_id, guild_id, enabled)
        )
      `);

      // Notification routes table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS notification_routes (
          id SERIAL PRIMARY KEY,
          guild_id VARCHAR(255) NOT NULL,
          type VARCHAR(100) NOT NULL,
          priority VARCHAR(20) NOT NULL,
          channels TEXT[] DEFAULT '{}',
          roles TEXT[] DEFAULT '{}',
          users TEXT[] DEFAULT '{}',
          conditions JSONB,
          enabled BOOLEAN DEFAULT TRUE,
          created_at TIMESTAMP DEFAULT NOW(),
          INDEX idx_guild_type (guild_id, type)
        )
      `);

      // Alert history table
      await postgresConnection.query(`
        CREATE TABLE IF NOT EXISTS alert_history (
          id SERIAL PRIMARY KEY,
          notification_id VARCHAR(255) NOT NULL,
          user_id VARCHAR(255) NOT NULL,
          guild_id VARCHAR(255) NOT NULL,
          type VARCHAR(100) NOT NULL,
          priority VARCHAR(20) NOT NULL,
          sent_at TIMESTAMP DEFAULT NOW(),
          delivery_method VARCHAR(50),
          success BOOLEAN NOT NULL,
          error TEXT,
          INDEX idx_user_sent (user_id, sent_at),
          INDEX idx_notification (notification_id)
        )
      `);

      logger.info('Notification service tables initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize notification tables:', error);
      throw error;
    }
  }

  /**
   * Queue a notification for delivery
   */
  async queueNotification(notification: Omit<Notification, 'id' | 'createdAt' | 'status' | 'retryCount'>): Promise<string> {
    try {
      const id = `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const priorityConfig = this.priorities[notification.priority];

      // Calculate scheduled delivery time
      const scheduledFor = notification.scheduledFor || new Date(Date.now() + priorityConfig.deliveryTime);

      // Check rate limits
      const canSend = await this.checkRateLimit(notification.userId, notification.guildId, notification.priority);
      if (!canSend) {
        logger.warn(`Rate limit exceeded for user ${notification.userId}, notification queued for later`);
        scheduledFor.setTime(scheduledFor.getTime() + 60 * 60 * 1000); // Add 1 hour
      }

      await postgresConnection.query(
        `INSERT INTO notification_queue
         (id, user_id, guild_id, type, priority, title, message, metadata, scheduled_for, channel_id, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          id,
          notification.userId,
          notification.guildId,
          notification.type,
          notification.priority,
          notification.title,
          notification.message,
          JSON.stringify(notification.metadata),
          scheduledFor,
          notification.channelId || null,
          'queued'
        ]
      );

      // For critical notifications, add to Redis for immediate processing
      if (notification.priority === 'critical') {
        await redisConnection.lpush('notifications:critical', id);
      }

      logger.info(`Notification queued: ${id} (${notification.priority})`);
      return id;
    } catch (error) {
      logger.error('Failed to queue notification:', error);
      throw error;
    }
  }

  /**
   * Check notification rate limit
   */
  private async checkRateLimit(userId: string, guildId: string, priority: string): Promise<boolean> {
    try {
      const key = `ratelimit:notif:${userId}:${guildId}:${priority}`;
      const count = await redisConnection.get(key);
      const currentCount = parseInt(count || '0');
      const limit = this.notificationRateLimits[priority] || 5;

      if (currentCount >= limit) {
        return false;
      }

      await redisConnection.increment(key);
      await redisConnection.expire(key, 3600); // 1 hour window

      return true;
    } catch (error) {
      logger.error('Failed to check rate limit:', error);
      return true; // Allow on error
    }
  }

  /**
   * Route notification to appropriate channels/users
   */
  async routeNotification(client: Client, notification: Notification): Promise<void> {
    try {
      // Check user preferences
      const prefs = await this.getUserPreferences(notification.userId, notification.guildId);

      // Check if in quiet hours
      if (this.isQuietHours(prefs) && notification.priority !== 'critical') {
        logger.info(`User ${notification.userId} in quiet hours, rescheduling notification`);
        await this.rescheduleAfterQuietHours(notification.id, prefs);
        return;
      }

      // Check if notification type is enabled
      if (!this.isNotificationTypeEnabled(prefs, notification.type)) {
        logger.info(`Notification type ${notification.type} disabled for user ${notification.userId}`);
        await this.markNotificationCancelled(notification.id);
        return;
      }

      const priorityConfig = this.priorities[notification.priority];
      const user = await client.users.fetch(notification.userId);

      // Get routing rules for this notification type
      const routes = await this.getNotificationRoutes(notification.guildId, notification.type, notification.priority);

      // Send to configured channels
      for (const route of routes) {
        for (const channelId of route.channels) {
          await this.sendToChannel(client, channelId, notification, priorityConfig.shouldMention);
        }
      }

      // Send DM if required
      if (priorityConfig.shouldDM && prefs.channels.dm) {
        await this.sendDM(user, notification, priorityConfig.shouldMention);
      }

      // Mark as delivered
      await this.markNotificationDelivered(notification.id);

      // Log to alert history
      await this.logAlertHistory(notification, 'dm', true);

      logger.info(`Notification ${notification.id} delivered successfully`);
    } catch (error) {
      logger.error('Failed to route notification:', error);
      await this.handleNotificationFailure(notification.id, error);
    }
  }

  /**
   * Send notification to channel
   */
  private async sendToChannel(client: Client, channelId: string, notification: Notification, shouldMention: boolean): Promise<void> {
    try {
      const channel = await client.channels.fetch(channelId) as TextChannel;
      if (!channel || !channel.isTextBased()) return;

      const embed = this.createNotificationEmbed(notification);
      const content = shouldMention ? `<@${notification.userId}>` : undefined;

      await channel.send({ content, embeds: [embed] });
    } catch (error) {
      logger.error(`Failed to send notification to channel ${channelId}:`, error);
    }
  }

  /**
   * Send DM notification
   */
  private async sendDM(user: User, notification: Notification, shouldMention: boolean): Promise<void> {
    try {
      const embed = this.createNotificationEmbed(notification);
      await user.send({ embeds: [embed] });
    } catch (error) {
      logger.error(`Failed to send DM to user ${user.id}:`, error);
      throw error;
    }
  }

  /**
   * Create notification embed
   */
  private createNotificationEmbed(notification: Notification): EmbedBuilder {
    const colors = {
      critical: 0xff0000,
      high: 0xff9900,
      medium: 0xffff00,
      low: 0x00ff00
    };

    const icons = {
      critical: '🚨',
      high: '⚠️',
      medium: '📢',
      low: 'ℹ️'
    };

    return new EmbedBuilder()
      .setTitle(`${icons[notification.priority]} ${notification.title}`)
      .setDescription(notification.message)
      .setColor(colors[notification.priority])
      .setTimestamp(notification.createdAt)
      .setFooter({ text: `Priority: ${notification.priority.toUpperCase()}` });
  }

  /**
   * Check if currently in quiet hours
   */
  private isQuietHours(prefs: NotificationPreferences): boolean {
    if (!prefs.quietHoursStart || !prefs.quietHoursEnd) return false;

    const now = new Date();
    const currentHour = now.getHours();

    if (prefs.quietHoursStart < prefs.quietHoursEnd) {
      return currentHour >= prefs.quietHoursStart && currentHour < prefs.quietHoursEnd;
    } else {
      // Quiet hours span midnight
      return currentHour >= prefs.quietHoursStart || currentHour < prefs.quietHoursEnd;
    }
  }

  /**
   * Check if notification type is enabled
   */
  private isNotificationTypeEnabled(prefs: NotificationPreferences, type: string): boolean {
    if (!prefs.enabled) return false;
    if (prefs.types[type] === false) return false;
    return true;
  }

  /**
   * Get user notification preferences
   */
  async getUserPreferences(userId: string, guildId: string): Promise<NotificationPreferences> {
    try {
      const result = await postgresConnection.query(
        `SELECT * FROM notification_preferences WHERE user_id = $1 AND guild_id = $2`,
        [userId, guildId]
      );

      if (result.rows.length === 0) {
        // Return default preferences
        return {
          userId,
          guildId,
          enabled: true,
          channels: {
            dm: true,
            mentions: true,
            email: false
          },
          priorities: {
            critical: true,
            high: true,
            medium: true,
            low: true
          },
          types: {},
          digestEnabled: false,
          digestFrequency: 'daily'
        };
      }

      const row = result.rows[0];
      return {
        userId: row.user_id,
        guildId: row.guild_id,
        enabled: row.enabled,
        quietHoursStart: row.quiet_hours_start,
        quietHoursEnd: row.quiet_hours_end,
        channels: {
          dm: row.dm_enabled,
          mentions: row.mentions_enabled,
          email: row.email_enabled
        },
        priorities: {
          critical: row.priority_critical,
          high: row.priority_high,
          medium: row.priority_medium,
          low: row.priority_low
        },
        types: row.notification_types || {},
        digestEnabled: row.digest_enabled,
        digestFrequency: row.digest_frequency
      };
    } catch (error) {
      logger.error('Failed to get user preferences:', error);
      throw error;
    }
  }

  /**
   * Update user notification preferences
   */
  async updateUserPreferences(userId: string, guildId: string, preferences: Partial<NotificationPreferences>): Promise<void> {
    try {
      const updates: string[] = [];
      const values: any[] = [];
      let paramIndex = 1;

      if (preferences.enabled !== undefined) {
        updates.push(`enabled = $${paramIndex++}`);
        values.push(preferences.enabled);
      }

      if (preferences.quietHoursStart !== undefined) {
        updates.push(`quiet_hours_start = $${paramIndex++}`);
        values.push(preferences.quietHoursStart);
      }

      if (preferences.quietHoursEnd !== undefined) {
        updates.push(`quiet_hours_end = $${paramIndex++}`);
        values.push(preferences.quietHoursEnd);
      }

      if (preferences.channels) {
        if (preferences.channels.dm !== undefined) {
          updates.push(`dm_enabled = $${paramIndex++}`);
          values.push(preferences.channels.dm);
        }
        if (preferences.channels.mentions !== undefined) {
          updates.push(`mentions_enabled = $${paramIndex++}`);
          values.push(preferences.channels.mentions);
        }
        if (preferences.channels.email !== undefined) {
          updates.push(`email_enabled = $${paramIndex++}`);
          values.push(preferences.channels.email);
        }
      }

      if (preferences.digestEnabled !== undefined) {
        updates.push(`digest_enabled = $${paramIndex++}`);
        values.push(preferences.digestEnabled);
      }

      if (preferences.digestFrequency !== undefined) {
        updates.push(`digest_frequency = $${paramIndex++}`);
        values.push(preferences.digestFrequency);
      }

      if (updates.length === 0) return;

      values.push(userId, guildId);

      await postgresConnection.query(
        `INSERT INTO notification_preferences (user_id, guild_id, ${updates.map((_, i) => updates[i].split(' = ')[0]).join(', ')})
         VALUES ($${paramIndex}, $${paramIndex + 1}, ${values.slice(0, -2).map((_, i) => `$${i + 1}`).join(', ')})
         ON CONFLICT (user_id, guild_id)
         DO UPDATE SET ${updates.join(', ')}, updated_at = NOW()`,
        values
      );

      logger.info(`Notification preferences updated for user ${userId}`);
    } catch (error) {
      logger.error('Failed to update user preferences:', error);
      throw error;
    }
  }

  /**
   * Get notification routes for type and priority
   */
  private async getNotificationRoutes(guildId: string, type: string, priority: string): Promise<NotificationRoute[]> {
    try {
      const result = await postgresConnection.query(
        `SELECT * FROM notification_routes
         WHERE guild_id = $1 AND type = $2 AND priority = $3 AND enabled = TRUE`,
        [guildId, type, priority]
      );

      return result.rows.map(row => ({
        type: row.type,
        priority: row.priority,
        channels: row.channels || [],
        roles: row.roles || [],
        users: row.users || [],
        conditions: row.conditions
      }));
    } catch (error) {
      logger.error('Failed to get notification routes:', error);
      return [];
    }
  }

  /**
   * Process pending notifications
   */
  async processPendingNotifications(client: Client): Promise<void> {
    try {
      const result = await postgresConnection.query(
        `SELECT * FROM notification_queue
         WHERE status = 'queued' AND scheduled_for <= NOW()
         ORDER BY priority DESC, scheduled_for ASC
         LIMIT 100`
      );

      for (const row of result.rows) {
        const notification: Notification = {
          id: row.id,
          userId: row.user_id,
          guildId: row.guild_id,
          type: row.type,
          priority: row.priority,
          title: row.title,
          message: row.message,
          metadata: row.metadata,
          createdAt: row.created_at,
          scheduledFor: row.scheduled_for,
          deliveredAt: row.delivered_at,
          status: row.status,
          channelId: row.channel_id,
          retryCount: row.retry_count,
          error: row.error
        };

        await this.routeNotification(client, notification);
      }
    } catch (error) {
      logger.error('Failed to process pending notifications:', error);
    }
  }

  /**
   * Mark notification as delivered
   */
  private async markNotificationDelivered(notificationId: string): Promise<void> {
    await postgresConnection.query(
      `UPDATE notification_queue SET status = 'sent', delivered_at = NOW() WHERE id = $1`,
      [notificationId]
    );
  }

  /**
   * Mark notification as cancelled
   */
  private async markNotificationCancelled(notificationId: string): Promise<void> {
    await postgresConnection.query(
      `UPDATE notification_queue SET status = 'cancelled' WHERE id = $1`,
      [notificationId]
    );
  }

  /**
   * Handle notification delivery failure
   */
  private async handleNotificationFailure(notificationId: string, error: any): Promise<void> {
    const result = await postgresConnection.query(
      `SELECT retry_count, priority FROM notification_queue WHERE id = $1`,
      [notificationId]
    );

    const { retry_count, priority } = result.rows[0];
    const maxRetries = this.priorities[priority].retryAttempts;

    if (retry_count >= maxRetries) {
      await postgresConnection.query(
        `UPDATE notification_queue
         SET status = 'failed', error = $1
         WHERE id = $2`,
        [error instanceof Error ? error.message : String(error), notificationId]
      );
    } else {
      const nextSchedule = new Date(Date.now() + Math.pow(2, retry_count) * 60 * 1000);
      await postgresConnection.query(
        `UPDATE notification_queue
         SET retry_count = retry_count + 1, scheduled_for = $1
         WHERE id = $2`,
        [nextSchedule, notificationId]
      );
    }
  }

  /**
   * Reschedule notification after quiet hours
   */
  private async rescheduleAfterQuietHours(notificationId: string, prefs: NotificationPreferences): Promise<void> {
    const now = new Date();
    const nextSchedule = new Date(now);

    if (prefs.quietHoursEnd) {
      nextSchedule.setHours(prefs.quietHoursEnd, 0, 0, 0);
      if (nextSchedule <= now) {
        nextSchedule.setDate(nextSchedule.getDate() + 1);
      }
    }

    await postgresConnection.query(
      `UPDATE notification_queue SET scheduled_for = $1 WHERE id = $2`,
      [nextSchedule, notificationId]
    );
  }

  /**
   * Log alert to history
   */
  private async logAlertHistory(notification: Notification, deliveryMethod: string, success: boolean, error?: string): Promise<void> {
    try {
      await postgresConnection.query(
        `INSERT INTO alert_history
         (notification_id, user_id, guild_id, type, priority, delivery_method, success, error)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [notification.id, notification.userId, notification.guildId, notification.type, notification.priority, deliveryMethod, success, error || null]
      );
    } catch (error) {
      logger.error('Failed to log alert history:', error);
    }
  }

  /**
   * Create notification trigger
   */
  async createTrigger(trigger: Omit<NotificationTrigger, 'id' | 'createdAt'>): Promise<string> {
    try {
      const id = `trigger_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      await postgresConnection.query(
        `INSERT INTO notification_triggers
         (id, user_id, guild_id, type, trigger_value, conditions, actions, enabled)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          id,
          trigger.userId,
          trigger.guildId,
          trigger.type,
          trigger.trigger,
          JSON.stringify(trigger.conditions),
          JSON.stringify(trigger.actions),
          trigger.enabled
        ]
      );

      logger.info(`Notification trigger created: ${id}`);
      return id;
    } catch (error) {
      logger.error('Failed to create notification trigger:', error);
      throw error;
    }
  }

  /**
   * Send test notification
   */
  async sendTestNotification(client: Client, userId: string, guildId: string): Promise<void> {
    const notificationId = await this.queueNotification({
      userId,
      guildId,
      type: 'test',
      priority: 'medium',
      title: 'Test Notification',
      message: 'This is a test notification to verify your notification settings are working correctly.',
      metadata: { test: true }
    });

    logger.info(`Test notification queued: ${notificationId}`);
  }
}

export const notificationService = new NotificationService();
export default notificationService;
