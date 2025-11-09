import { Client, Guild, TextChannel, GuildMember } from 'discord.js';
import logger from '../utils/logger';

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

export class AnalyticsService {
  private client?: Client;
  private activityCache: Map<string, any> = new Map();
  private cacheExpiry: number = 5 * 60 * 1000; // 5 minutes

  public setClient(client: Client): void {
    this.client = client;
    logger.info('Analytics Service initialized');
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