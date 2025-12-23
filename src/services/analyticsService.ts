import { Client, Guild, TextChannel, GuildMember } from 'discord.js';
import { Pool } from 'pg';
import { Redis } from 'ioredis';
import logger from '../utils/logger';
import { engagementScoringService, UserEngagementMetrics } from './engagementScoring';
import redisConnection from '../database/redis';

export interface ServerStats {
  memberCount: number;
  onlineMembers: number;
  messageCount: number;
  channelCount: number;
  roleCount: number;
  joinedToday: number;
  leftToday: number;
}

export interface ActivityMetrics {
  timeframe: string;
  messages: number;
  reactions: number;
  joins: number;
  leaves: number;
  commandsUsed: number;
  activeUsers: number;
}

export interface ChannelActivity {
  channelId: string;
  channelName: string;
  messageCount: number;
  uniqueUsers: number;
  lastActivity: Date;
  category?: string;
}

export interface UserActivity {
  userId: string;
  username: string;
  messageCount: number;
  reactionCount: number;
  commandsUsed: number;
  lastSeen: Date;
  joinedAt: Date;
}

export interface LiveMetrics {
  totalMembers: number;
  membersTodayChange: number;
  onlineMembers: number;
  onlinePercentage: number;
  messagesToday: number;
  messagesTrend: string;
  openTickets: number;
  avgResponseTime: string;
  retentionRate: number;
  weeklyActivity: number;
  topChannels: Array<{ name: string; messages: number }>;
  topContributors: Array<{ username: string; count: number }>;
  communityHealth: string;
  lastUpdated: Date;
}

export class AnalyticsService {
  private client?: Client;
  private db?: Pool;
  private redis?: Redis;
  private activityCache: Map<string, any> = new Map();
  private cacheExpiry: number = 2 * 60 * 1000; // 2 minutes for real-time

  public setClient(client: Client): void {
    this.client = client;
    logger.info('Analytics Service initialized');
  }

  /**
   * Set database connection
   */
  public setDatabase(db: Pool): void {
    this.db = db;
    engagementScoringService.setDatabase(db);
    logger.info('Analytics Service: Database connection set');
  }

  /**
   * Set Redis connection
   */
  public setRedis(redis: Redis): void {
    this.redis = redis;
    logger.info('Analytics Service: Redis connection set');
  }

  /**
   * Get live metrics from database and cache in Redis
   */
  async getLiveMetrics(guildId: string): Promise<LiveMetrics | null> {
    try {
      // Try to get from Redis cache first
      if (this.redis) {
        const cached = await this.redis.get(`analytics:live:${guildId}`);
        if (cached) {
          return JSON.parse(cached);
        }
      }

      if (!this.db || !this.client) {
        logger.warn('Database or client not initialized for live metrics');
        return null;
      }

      const guild = this.client.guilds.cache.get(guildId);
      if (!guild) {
        return null;
      }

      // Fetch all members to get accurate online count
      await guild.members.fetch();

      const totalMembers = guild.memberCount;
      const onlineMembers = guild.members.cache.filter(member =>
        member.presence?.status && member.presence.status !== 'offline'
      ).size;

      // Get today's stats
      const todayResult = await this.db.query(
        `SELECT
          total_messages_today,
          new_members_today,
          retention_rate,
          engagement_score
        FROM server_metrics
        ORDER BY recorded_at DESC
        LIMIT 1`
      );

      const today = todayResult.rows[0] || {
        total_messages_today: 0,
        new_members_today: 0,
        retention_rate: 0,
        engagement_score: 0
      };

      // Get yesterday's message count for trend
      const yesterdayResult = await this.db.query(
        `SELECT total_messages
        FROM daily_stats
        WHERE date = CURRENT_DATE - INTERVAL '1 day'`
      );

      const yesterdayMessages = yesterdayResult.rows[0]?.total_messages || 1;
      const messageTrend = ((today.total_messages_today - yesterdayMessages) / yesterdayMessages * 100).toFixed(1);

      // Get open tickets and response time
      const ticketsResult = await this.db.query(
        `SELECT
          COUNT(*) FILTER (WHERE status = 'open') as open_count,
          AVG(EXTRACT(EPOCH FROM (COALESCE(first_response_at, NOW()) - created_at)) / 60)
            FILTER (WHERE first_response_at IS NOT NULL) as avg_response
        FROM tickets`
      );

      const tickets = ticketsResult.rows[0];
      const avgResponseMinutes = Math.round(tickets.avg_response || 0);

      // Get top channels (last 24 hours)
      const channelsResult = await this.db.query(
        `SELECT channel_name, SUM(message_count) as total_messages
        FROM channel_activity
        WHERE date >= CURRENT_DATE - INTERVAL '1 day'
        GROUP BY channel_name
        ORDER BY total_messages DESC
        LIMIT 3`
      );

      const topChannels = channelsResult.rows.map(row => ({
        name: row.channel_name,
        messages: row.message_count || 0
      }));

      // Get top contributors
      const contributorsResult = await this.db.query(
        `SELECT username, helpful_messages
        FROM users
        WHERE ban_status = FALSE
        ORDER BY helpful_messages DESC
        LIMIT 3`
      );

      const topContributors = contributorsResult.rows.map(row => ({
        username: row.username,
        count: row.helpful_messages || 0
      }));

      // Determine community health
      const retentionRate = today.retention_rate || 0;
      const weeklyActivity = today.engagement_score || 0;

      let communityHealth: string;
      if (retentionRate >= 80 && weeklyActivity >= 75) {
        communityHealth = 'EXCELLENT';
      } else if (retentionRate >= 60 && weeklyActivity >= 60) {
        communityHealth = 'GOOD';
      } else if (retentionRate >= 40 && weeklyActivity >= 40) {
        communityHealth = 'FAIR';
      } else {
        communityHealth = 'POOR';
      }

      const metrics: LiveMetrics = {
        totalMembers,
        membersTodayChange: today.new_members_today || 0,
        onlineMembers,
        onlinePercentage: Math.round((onlineMembers / totalMembers) * 100 * 10) / 10,
        messagesToday: today.total_messages_today || 0,
        messagesTrend: `${messageTrend > 0 ? '+' : ''}${messageTrend}%`,
        openTickets: tickets.open_count || 0,
        avgResponseTime: `${avgResponseMinutes}m`,
        retentionRate,
        weeklyActivity,
        topChannels,
        topContributors,
        communityHealth,
        lastUpdated: new Date()
      };

      // Cache in Redis for 2 minutes
      if (this.redis) {
        await this.redis.setex(
          `analytics:live:${guildId}`,
          120, // 2 minutes
          JSON.stringify(metrics)
        );
      }

      return metrics;
    } catch (error) {
      logger.error('Error fetching live metrics:', error);
      return null;
    }
  }

  /**
   * Get channel-specific analytics
   */
  async getChannelAnalytics(channelId: string, days: number = 7): Promise<any> {
    if (!this.db) {
      return null;
    }

    try {
      const result = await this.db.query(
        `SELECT
          channel_name,
          SUM(message_count) as total_messages,
          AVG(unique_users) as avg_unique_users,
          SUM(reaction_count) as total_reactions,
          SUM(thread_count) as total_threads,
          AVG(avg_messages_per_user) as engagement_rate
        FROM channel_activity
        WHERE channel_id = $1
          AND date >= CURRENT_DATE - INTERVAL '${days} days'
        GROUP BY channel_name`,
        [channelId]
      );

      if (result.rows.length === 0) {
        return null;
      }

      const data = result.rows[0];

      // Get daily breakdown
      const dailyResult = await this.db.query(
        `SELECT date, message_count, unique_users
        FROM channel_activity
        WHERE channel_id = $1
          AND date >= CURRENT_DATE - INTERVAL '${days} days'
        ORDER BY date DESC`,
        [channelId]
      );

      return {
        channelName: data.channel_name,
        totalMessages: data.total_messages || 0,
        avgUniqueUsers: Math.round(data.avg_unique_users || 0),
        totalReactions: data.total_reactions || 0,
        totalThreads: data.total_threads || 0,
        engagementRate: (data.engagement_rate || 0).toFixed(2),
        dailyBreakdown: dailyResult.rows
      };
    } catch (error) {
      logger.error('Error fetching channel analytics:', error);
      return null;
    }
  }

  /**
   * Export analytics data to CSV format
   */
  async exportAnalyticsCSV(guildId: string): Promise<string> {
    if (!this.db) {
      return 'Database not available';
    }

    try {
      const metrics = await this.getLiveMetrics(guildId);
      if (!metrics) {
        return 'No data available';
      }

      let csv = 'Metric,Value\n';
      csv += `Total Members,${metrics.totalMembers}\n`;
      csv += `Online Members,${metrics.onlineMembers}\n`;
      csv += `Messages Today,${metrics.messagesToday}\n`;
      csv += `Message Trend,${metrics.messagesTrend}\n`;
      csv += `Open Tickets,${metrics.openTickets}\n`;
      csv += `Avg Response Time,${metrics.avgResponseTime}\n`;
      csv += `Retention Rate,${metrics.retentionRate}%\n`;
      csv += `Weekly Activity,${metrics.weeklyActivity}%\n`;
      csv += `Community Health,${metrics.communityHealth}\n`;
      csv += '\nTop Channels\n';
      csv += 'Channel,Messages\n';
      metrics.topChannels.forEach(ch => {
        csv += `${ch.name},${ch.messages}\n`;
      });
      csv += '\nTop Contributors\n';
      csv += 'Username,Helpful Messages\n';
      metrics.topContributors.forEach(user => {
        csv += `${user.username},${user.count}\n`;
      });

      return csv;
    } catch (error) {
      logger.error('Error exporting analytics CSV:', error);
      return 'Error generating export';
    }
  }

  /**
   * Get comprehensive server statistics
   */
  async getServerStats(guildId: string): Promise<ServerStats> {
    if (!this.client) {
      throw new Error('Client not initialized');
    }

    const guild = this.client.guilds.cache.get(guildId);
    if (!guild) {
      throw new Error('Guild not found');
    }

    await guild.members.fetch();

    const now = Date.now();
    const oneDayAgo = now - (24 * 60 * 60 * 1000);

    const onlineMembers = guild.members.cache.filter(member => 
      member.presence?.status && member.presence.status !== 'offline'
    ).size;

    const joinedToday = guild.members.cache.filter(member => 
      member.joinedTimestamp && member.joinedTimestamp > oneDayAgo
    ).size;

    return {
      memberCount: guild.memberCount,
      onlineMembers,
      messageCount: await this.getMessageCount(guild, '24h'),
      channelCount: guild.channels.cache.filter(ch => ch.isTextBased()).size,
      roleCount: guild.roles.cache.size,
      joinedToday,
      leftToday: 0 // Would need to track this in database
    };
  }

  /**
   * Get activity metrics for specified timeframe
   */
  async getActivityMetrics(guildId: string, timeframe: '24h' | '7d' | '30d' | 'all'): Promise<ActivityMetrics> {
    const cacheKey = `activity_${guildId}_${timeframe}`;
    const cached = this.getCachedData(cacheKey);
    if (cached) {
      return cached;
    }

    // In a real implementation, this would query a database
    // For now, we'll return mock data based on timeframe
    const mockData = this.generateMockActivityData(timeframe);
    
    this.setCachedData(cacheKey, mockData);
    return mockData;
  }

  /**
   * Get channel activity statistics
   */
  async getChannelActivity(guildId: string, limit: number = 10): Promise<ChannelActivity[]> {
    if (!this.client) {
      throw new Error('Client not initialized');
    }

    const guild = this.client.guilds.cache.get(guildId);
    if (!guild) {
      throw new Error('Guild not found');
    }

    const channels = guild.channels.cache.filter(ch => ch.isTextBased()) as any;
    const activity: ChannelActivity[] = [];

    for (const [channelId, channel] of channels) {
      try {
        const messageCount = await this.getChannelMessageCount(channel, '7d');
        const uniqueUsers = await this.getChannelUniqueUsers(channel, '7d');
        
        activity.push({
          channelId,
          channelName: channel.name,
          messageCount,
          uniqueUsers,
          lastActivity: new Date(),
          category: channel.parent?.name
        });
      } catch (error) {
        logger.warn(`Failed to get activity for channel ${channel.name}:`, error);
      }
    }

    return activity
      .sort((a, b) => b.messageCount - a.messageCount)
      .slice(0, limit);
  }

  /**
   * Get user activity statistics
   */
  async getUserActivity(guildId: string, limit: number = 10): Promise<UserActivity[]> {
    if (!this.client) {
      throw new Error('Client not initialized');
    }

    const guild = this.client.guilds.cache.get(guildId);
    if (!guild) {
      throw new Error('Guild not found');
    }

    // In a real implementation, this would come from database tracking
    const mockUsers = this.generateMockUserActivity(guild, limit);
    return mockUsers;
  }

  /**
   * Get command usage statistics
   */
  async getCommandStats(guildId: string): Promise<Array<{ command: string; uses: number; category: string }>> {
    const cacheKey = `commands_${guildId}`;
    const cached = this.getCachedData(cacheKey);
    if (cached) {
      return cached;
    }

    // Mock command statistics
    const mockCommands = [
      { command: 'help', uses: 234, category: 'General' },
      { command: 'ping', uses: 189, category: 'General' },
      { command: 'ticket create', uses: 67, category: 'Tickets' },
      { command: 'ask', uses: 45, category: 'AI' },
      { command: 'issues list', uses: 34, category: 'GitHub' },
      { command: 'download', uses: 29, category: 'Lokus' },
      { command: 'analyze', uses: 23, category: 'AI' },
      { command: 'stats overview', uses: 18, category: 'GitHub' }
    ];

    this.setCachedData(cacheKey, mockCommands);
    return mockCommands;
  }

  /**
   * Get ticket system analytics
   */
  async getTicketAnalytics(guildId: string): Promise<any> {
    const cacheKey = `tickets_${guildId}`;
    const cached = this.getCachedData(cacheKey);
    if (cached) {
      return cached;
    }

    const mockTicketData = {
      total: 156,
      open: 12,
      closed: 144,
      avgResponseTime: '2.3 hours',
      avgResolutionTime: '18.5 hours',
      satisfaction: 4.7,
      categories: [
        { name: 'Bug Reports', count: 45, avgTime: '12h' },
        { name: 'Feature Requests', count: 32, avgTime: '25h' },
        { name: 'General Support', count: 28, avgTime: '8h' },
        { name: 'Account Issues', count: 23, avgTime: '15h' },
        { name: 'Technical Help', count: 18, avgTime: '20h' }
      ]
    };

    this.setCachedData(cacheKey, mockTicketData);
    return mockTicketData;
  }

  /**
   * Track user command usage
   */
  async trackCommandUsage(guildId: string, userId: string, command: string): Promise<void> {
    // In a real implementation, this would store to database
    logger.info(`Command tracked: ${command} by ${userId} in ${guildId}`);
  }

  /**
   * Track message activity
   */
  async trackMessage(guildId: string, channelId: string, userId: string): Promise<void> {
    // In a real implementation, this would store to database
    logger.debug(`Message tracked: ${userId} in ${channelId} (${guildId})`);
  }

  /**
   * Track user join/leave events
   */
  async trackMemberEvent(guildId: string, userId: string, event: 'join' | 'leave'): Promise<void> {
    // In a real implementation, this would store to database
    logger.info(`Member ${event}: ${userId} in ${guildId}`);
  }

  /**
   * Generate activity report
   */
  async generateReport(guildId: string): Promise<string> {
    const stats = await this.getServerStats(guildId);
    const activity = await this.getActivityMetrics(guildId, '7d');
    const commands = await this.getCommandStats(guildId);
    const tickets = await this.getTicketAnalytics(guildId);

    const report = `
# Server Analytics Report

## Overview
- **Members:** ${stats.memberCount} (${stats.onlineMembers} online)
- **Messages (24h):** ${stats.messageCount}
- **New Joins:** ${stats.joinedToday}

## Activity (7 days)
- **Messages:** ${activity.messages}
- **Reactions:** ${activity.reactions}
- **Active Users:** ${activity.activeUsers}

## Top Commands
${commands.slice(0, 5).map(cmd => `- **${cmd.command}:** ${cmd.uses} uses`).join('\n')}

## Tickets
- **Total:** ${tickets.total}
- **Open:** ${tickets.open}
- **Satisfaction:** ${tickets.satisfaction}/5.0

Generated on ${new Date().toISOString()}
`;

    return report;
  }

  // Private helper methods

  private getCachedData(key: string): any {
    const cached = this.activityCache.get(key);
    if (cached && Date.now() - cached.timestamp < this.cacheExpiry) {
      return cached.data;
    }
    return null;
  }

  private setCachedData(key: string, data: any): void {
    this.activityCache.set(key, {
      data,
      timestamp: Date.now()
    });
  }

  private async getMessageCount(guild: Guild, timeframe: string): Promise<number> {
    // Mock implementation - would query database in real app
    const multipliers = {
      '24h': 1,
      '7d': 7,
      '30d': 30,
      'all': 365
    };
    return Math.floor(Math.random() * 1000) * (multipliers[timeframe as keyof typeof multipliers] || 1);
  }

  private async getChannelMessageCount(channel: TextChannel, timeframe: string): Promise<number> {
    // Mock implementation
    return Math.floor(Math.random() * 500) + 50;
  }

  private async getChannelUniqueUsers(channel: TextChannel, timeframe: string): Promise<number> {
    // Mock implementation
    return Math.floor(Math.random() * 50) + 10;
  }

  private generateMockActivityData(timeframe: string): ActivityMetrics {
    const multipliers = {
      '24h': { messages: 1, reactions: 1, joins: 1, leaves: 1 },
      '7d': { messages: 7, reactions: 7, joins: 7, leaves: 7 },
      '30d': { messages: 30, reactions: 30, joins: 30, leaves: 30 },
      'all': { messages: 365, reactions: 365, joins: 365, leaves: 365 }
    };

    const mult = multipliers[timeframe as keyof typeof multipliers] || multipliers['7d'];

    return {
      timeframe,
      messages: Math.floor(Math.random() * 500 * mult.messages) + 100,
      reactions: Math.floor(Math.random() * 200 * mult.reactions) + 50,
      joins: Math.floor(Math.random() * 20 * mult.joins) + 1,
      leaves: Math.floor(Math.random() * 10 * mult.leaves) + 1,
      commandsUsed: Math.floor(Math.random() * 100 * mult.messages / 10) + 20,
      activeUsers: Math.floor(Math.random() * 100) + 20
    };
  }

  private generateMockUserActivity(guild: Guild, limit: number): UserActivity[] {
    const members = Array.from(guild.members.cache.values())
      .filter(member => !member.user.bot)
      .slice(0, limit);

    return members.map(member => ({
      userId: member.id,
      username: member.user.username,
      messageCount: Math.floor(Math.random() * 200) + 10,
      reactionCount: Math.floor(Math.random() * 100) + 5,
      commandsUsed: Math.floor(Math.random() * 50) + 1,
      lastSeen: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
      joinedAt: member.joinedAt || new Date()
    }));
  }
}