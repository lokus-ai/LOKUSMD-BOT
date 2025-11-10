import { Guild, GuildMember, TextChannel, ChannelType, PermissionFlagsBits, Role } from 'discord.js';
import logger from '../utils/logger';
import database from '../utils/database';

/**
 * 4-Level Raid Protection System
 *
 * Detects and responds to raid attempts with escalating countermeasures:
 * - Level 1 (Soft): Slow mode + new member restrictions
 * - Level 2 (Medium): Channel locks + staff alerts
 * - Level 3 (Hard): Server lockdown + auto-kick recent joins
 * - Level 4 (Critical): Complete lockdown + admin-only access
 */

export interface RaidEvent {
  id: string;
  guildId: string;
  level: 1 | 2 | 3 | 4;
  type: 'member_join' | 'message_spam' | 'coordinated_attack' | 'bot_raid';
  detectedAt: number;
  triggeredBy: string[];
  metrics: {
    joinCount?: number;
    messageCount?: number;
    timeWindow?: number;
    suspiciousAccounts?: number;
  };
  status: 'active' | 'resolved' | 'monitoring';
  actionsToken: string[];
  resolvedAt?: number;
}

export interface RaidConfig {
  enabled: boolean;
  detection: {
    joinThreshold: number;
    joinTimeWindow: number; // seconds
    messageThreshold: number;
    messageTimeWindow: number; // seconds
    newAccountAgeHours: number;
  };
  response: {
    level1Threshold: number;
    level2Threshold: number;
    level3Threshold: number;
    level4Threshold: number;
    autoResolveMinutes: number;
  };
  whitelist: {
    roleIds: string[];
    userIds: string[];
  };
  notifications: {
    channelId?: string;
    roleId?: string;
  };
}

export interface JoinEvent {
  userId: string;
  username: string;
  timestamp: number;
  accountAge: number;
  suspicious: boolean;
}

export class RaidProtection {
  private static instance: RaidProtection;
  private activeRaids: Map<string, RaidEvent> = new Map();
  private joinTracking: Map<string, JoinEvent[]> = new Map();
  private messageTracking: Map<string, Array<{ userId: string; timestamp: number; channelId: string }>> = new Map();

  private readonly DEFAULT_CONFIG: RaidConfig = {
    enabled: true,
    detection: {
      joinThreshold: 10,
      joinTimeWindow: 60,
      messageThreshold: 5,
      messageTimeWindow: 30,
      newAccountAgeHours: 24
    },
    response: {
      level1Threshold: 10,
      level2Threshold: 20,
      level3Threshold: 35,
      level4Threshold: 50,
      autoResolveMinutes: 30
    },
    whitelist: {
      roleIds: [],
      userIds: []
    },
    notifications: {}
  };

  private constructor() {
    // Auto-resolve checker
    setInterval(() => this.checkAutoResolve(), 60000); // Every minute
  }

  static getInstance(): RaidProtection {
    if (!RaidProtection.instance) {
      RaidProtection.instance = new RaidProtection();
    }
    return RaidProtection.instance;
  }

  /**
   * Track member join and check for raid patterns
   */
  async trackMemberJoin(member: GuildMember): Promise<void> {
    const guildId = member.guild.id;
    const config = await this.getConfig(guildId);

    if (!config.enabled) return;

    // Check if member is whitelisted
    if (this.isWhitelisted(member, config)) {
      logger.debug('Member whitelisted, skipping raid check', {
        userId: member.id,
        guildId
      });
      return;
    }

    // Track join event
    if (!this.joinTracking.has(guildId)) {
      this.joinTracking.set(guildId, []);
    }

    const joins = this.joinTracking.get(guildId)!;
    const now = Date.now();
    const accountAge = now - member.user.createdTimestamp;
    const accountAgeHours = accountAge / (1000 * 60 * 60);

    const joinEvent: JoinEvent = {
      userId: member.id,
      username: member.user.username,
      timestamp: now,
      accountAge,
      suspicious: accountAgeHours < config.detection.newAccountAgeHours || this.hasDefaultAvatar(member)
    };

    joins.push(joinEvent);

    // Clean old join events
    const cutoff = now - (config.detection.joinTimeWindow * 1000);
    this.joinTracking.set(guildId, joins.filter(j => j.timestamp > cutoff));

    // Check for raid
    await this.analyzeJoinPattern(member.guild, config);
  }

  /**
   * Track message and check for coordinated spam
   */
  async trackMessage(guildId: string, userId: string, channelId: string): Promise<void> {
    const config = await this.getConfig(guildId);

    if (!config.enabled) return;

    if (!this.messageTracking.has(guildId)) {
      this.messageTracking.set(guildId, []);
    }

    const messages = this.messageTracking.get(guildId)!;
    const now = Date.now();

    messages.push({ userId, timestamp: now, channelId });

    // Clean old messages
    const cutoff = now - (config.detection.messageTimeWindow * 1000);
    this.messageTracking.set(guildId, messages.filter(m => m.timestamp > cutoff));

    // Check for message spam raid
    if (messages.length >= config.detection.messageThreshold) {
      await this.analyzeMessagePattern(guildId, config);
    }
  }

  /**
   * Analyze join patterns for raid detection
   */
  private async analyzeJoinPattern(guild: Guild, config: RaidConfig): Promise<void> {
    const joins = this.joinTracking.get(guild.id) || [];

    if (joins.length < config.detection.joinThreshold) return;

    const suspiciousCount = joins.filter(j => j.suspicious).length;
    const riskScore = joins.length + (suspiciousCount * 2);

    // Determine raid level
    let level: 1 | 2 | 3 | 4 = 1;
    if (riskScore >= config.response.level4Threshold) level = 4;
    else if (riskScore >= config.response.level3Threshold) level = 3;
    else if (riskScore >= config.response.level2Threshold) level = 2;
    else if (riskScore >= config.response.level1Threshold) level = 1;
    else return; // Below threshold

    // Check if already handling raid
    const existingRaid = this.activeRaids.get(guild.id);
    if (existingRaid && existingRaid.status === 'active') {
      // Escalate if necessary
      if (level > existingRaid.level) {
        logger.warn('Escalating raid level', {
          guildId: guild.id,
          from: existingRaid.level,
          to: level
        });
        await this.escalateRaid(guild, existingRaid, level, config);
      }
      return;
    }

    // Create new raid event
    const raid: RaidEvent = {
      id: `RAID-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      guildId: guild.id,
      level,
      type: 'member_join',
      detectedAt: Date.now(),
      triggeredBy: joins.slice(-10).map(j => j.userId),
      metrics: {
        joinCount: joins.length,
        timeWindow: config.detection.joinTimeWindow,
        suspiciousAccounts: suspiciousCount
      },
      status: 'active',
      actionsToken: []
    };

    this.activeRaids.set(guild.id, raid);

    logger.warn('RAID DETECTED', {
      guildId: guild.id,
      raidId: raid.id,
      level,
      joinCount: joins.length,
      suspiciousCount
    });

    // Execute response
    await this.executeRaidResponse(guild, raid, config);

    // Log to database
    await this.logRaidEvent(raid);
  }

  /**
   * Analyze message patterns for coordinated spam
   */
  private async analyzeMessagePattern(guildId: string, config: RaidConfig): Promise<void> {
    const messages = this.messageTracking.get(guildId) || [];

    // Count unique users
    const uniqueUsers = new Set(messages.map(m => m.userId));

    // If 5+ different users sending messages rapidly
    if (uniqueUsers.size >= config.detection.messageThreshold) {
      // Get guild
      // Note: Would need guild instance passed or stored
      logger.warn('Message spam raid pattern detected', {
        guildId,
        uniqueUsers: uniqueUsers.size,
        totalMessages: messages.length
      });

      // This would trigger similar raid response logic
      // Implementation depends on having guild instance available
    }
  }

  /**
   * Execute raid response based on level
   */
  private async executeRaidResponse(guild: Guild, raid: RaidEvent, config: RaidConfig): Promise<void> {
    try {
      switch (raid.level) {
        case 1:
          await this.executeLevel1Response(guild, raid, config);
          break;
        case 2:
          await this.executeLevel2Response(guild, raid, config);
          break;
        case 3:
          await this.executeLevel3Response(guild, raid, config);
          break;
        case 4:
          await this.executeLevel4Response(guild, raid, config);
          break;
      }

      // Send notifications
      await this.notifyStaff(guild, raid, config);

    } catch (error) {
      logger.error('Error executing raid response:', error);
    }
  }

  /**
   * Level 1: Soft measures
   */
  private async executeLevel1Response(guild: Guild, raid: RaidEvent, config: RaidConfig): Promise<void> {
    logger.info('Executing Level 1 raid response', { guildId: guild.id });

    // Enable slow mode on text channels
    const textChannels = guild.channels.cache.filter(c => c.type === ChannelType.GuildText);

    for (const [_, channel] of textChannels) {
      try {
        const textChannel = channel as TextChannel;
        if (!textChannel.rateLimitPerUser || textChannel.rateLimitPerUser < 5) {
          await textChannel.setRateLimitPerUser(5, 'Level 1 raid protection');
          raid.actionsToken.push(`slowmode_${channel.id}`);
        }
      } catch (error) {
        logger.error('Failed to set slow mode', { channelId: channel.id, error });
      }
    }

    // Apply restrictions to new members (via role or timeout)
    // This would require configuration of a "new member" role
    raid.actionsToken.push('level1_restrictions');
  }

  /**
   * Level 2: Medium measures
   */
  private async executeLevel2Response(guild: Guild, raid: RaidEvent, config: RaidConfig): Promise<void> {
    logger.info('Executing Level 2 raid response', { guildId: guild.id });

    // Execute Level 1 first
    await this.executeLevel1Response(guild, raid, config);

    // Lock high-traffic channels (prevent @everyone from sending messages)
    const publicChannels = guild.channels.cache.filter(
      c => c.type === ChannelType.GuildText && c.permissionsFor(guild.roles.everyone)?.has(PermissionFlagsBits.SendMessages)
    );

    for (const [_, channel] of publicChannels) {
      try {
        await channel.permissionOverwrites.edit(guild.roles.everyone, {
          SendMessages: false
        }, { reason: 'Level 2 raid protection - channel lock' });
        raid.actionsToken.push(`lock_${channel.id}`);
      } catch (error) {
        logger.error('Failed to lock channel', { channelId: channel.id, error });
      }
    }

    raid.actionsToken.push('level2_locks');
  }

  /**
   * Level 3: Hard measures
   */
  private async executeLevel3Response(guild: Guild, raid: RaidEvent, config: RaidConfig): Promise<void> {
    logger.info('Executing Level 3 raid response', { guildId: guild.id });

    // Execute Level 2 first
    await this.executeLevel2Response(guild, raid, config);

    // Kick recent suspicious joins
    const joins = this.joinTracking.get(guild.id) || [];
    const recentSuspicious = joins.filter(j => j.suspicious);

    for (const join of recentSuspicious) {
      try {
        const member = await guild.members.fetch(join.userId);
        await member.kick('Level 3 raid protection - suspicious account');
        raid.actionsToken.push(`kick_${join.userId}`);
      } catch (error) {
        logger.error('Failed to kick member', { userId: join.userId, error });
      }
    }

    // Enable verification level
    try {
      await guild.setVerificationLevel(3, 'Level 3 raid protection'); // High verification
      raid.actionsToken.push('verification_high');
    } catch (error) {
      logger.error('Failed to set verification level', error);
    }

    raid.actionsToken.push('level3_lockdown');
  }

  /**
   * Level 4: Critical measures
   */
  private async executeLevel4Response(guild: Guild, raid: RaidEvent, config: RaidConfig): Promise<void> {
    logger.info('Executing Level 4 raid response (CRITICAL)', { guildId: guild.id });

    // Execute Level 3 first
    await this.executeLevel3Response(guild, raid, config);

    // Lock down all channels - only admins can send messages
    const allChannels = guild.channels.cache.filter(c => c.type === ChannelType.GuildText);

    for (const [_, channel] of allChannels) {
      try {
        await channel.permissionOverwrites.edit(guild.roles.everyone, {
          SendMessages: false,
          AddReactions: false,
          CreatePublicThreads: false,
          CreatePrivateThreads: false
        }, { reason: 'Level 4 raid protection - COMPLETE LOCKDOWN' });
        raid.actionsToken.push(`lockdown_${channel.id}`);
      } catch (error) {
        logger.error('Failed to lockdown channel', { channelId: channel.id, error });
      }
    }

    // Set maximum verification level
    try {
      await guild.setVerificationLevel(4, 'Level 4 raid protection - CRITICAL'); // Highest
      raid.actionsToken.push('verification_critical');
    } catch (error) {
      logger.error('Failed to set max verification', error);
    }

    // Ban all recent suspicious joins
    const joins = this.joinTracking.get(guild.id) || [];
    const recentSuspicious = joins.filter(j => j.suspicious);

    for (const join of recentSuspicious) {
      try {
        await guild.members.ban(join.userId, {
          reason: 'Level 4 raid protection - raid participant',
          deleteMessageDays: 1
        });
        raid.actionsToken.push(`ban_${join.userId}`);
      } catch (error) {
        logger.error('Failed to ban member', { userId: join.userId, error });
      }
    }

    raid.actionsToken.push('level4_critical_lockdown');
  }

  /**
   * Escalate existing raid to higher level
   */
  private async escalateRaid(guild: Guild, raid: RaidEvent, newLevel: 1 | 2 | 3 | 4, config: RaidConfig): Promise<void> {
    const oldLevel = raid.level;
    raid.level = newLevel;

    logger.warn('Raid escalated', {
      guildId: guild.id,
      raidId: raid.id,
      from: oldLevel,
      to: newLevel
    });

    // Execute response for new level
    await this.executeRaidResponse(guild, raid, config);

    // Update in database
    await this.logRaidEvent(raid);
  }

  /**
   * Resolve raid and restore normal operations
   */
  async resolveRaid(guild: Guild, raidId?: string): Promise<void> {
    const raid = raidId
      ? Array.from(this.activeRaids.values()).find(r => r.id === raidId)
      : this.activeRaids.get(guild.id);

    if (!raid) {
      logger.warn('No active raid to resolve', { guildId: guild.id });
      return;
    }

    logger.info('Resolving raid', { guildId: guild.id, raidId: raid.id });

    try {
      // Reverse actions based on tokens
      for (const action of raid.actionsToken) {
        if (action.startsWith('slowmode_')) {
          const channelId = action.replace('slowmode_', '');
          const channel = guild.channels.cache.get(channelId) as TextChannel;
          if (channel) {
            await channel.setRateLimitPerUser(0, 'Raid resolved');
          }
        } else if (action.startsWith('lock_') || action.startsWith('lockdown_')) {
          const channelId = action.replace(/^(lock_|lockdown_)/, '');
          const channel = guild.channels.cache.get(channelId);
          if (channel) {
            await channel.permissionOverwrites.delete(guild.roles.everyone, 'Raid resolved');
          }
        } else if (action === 'verification_high' || action === 'verification_critical') {
          await guild.setVerificationLevel(1, 'Raid resolved - restore normal verification');
        }
      }

      raid.status = 'resolved';
      raid.resolvedAt = Date.now();

      // Update database
      await this.logRaidEvent(raid);

      // Clear tracking
      this.activeRaids.delete(guild.id);
      this.joinTracking.delete(guild.id);
      this.messageTracking.delete(guild.id);

      logger.info('Raid resolved successfully', { guildId: guild.id, raidId: raid.id });

    } catch (error) {
      logger.error('Error resolving raid:', error);
    }
  }

  /**
   * Auto-resolve raids after configured time
   */
  private async checkAutoResolve(): Promise<void> {
    const now = Date.now();

    for (const [guildId, raid] of this.activeRaids) {
      if (raid.status !== 'active') continue;

      const config = await this.getConfig(guildId);
      const autoResolveMs = config.response.autoResolveMinutes * 60 * 1000;

      if (now - raid.detectedAt > autoResolveMs) {
        logger.info('Auto-resolving raid', { guildId, raidId: raid.id });
        // Note: Would need guild instance to resolve
        // For now, just mark as monitoring
        raid.status = 'monitoring';
        await this.logRaidEvent(raid);
      }
    }
  }

  /**
   * Notify staff about raid
   */
  private async notifyStaff(guild: Guild, raid: RaidEvent, config: RaidConfig): Promise<void> {
    if (!config.notifications.channelId) return;

    try {
      const channel = guild.channels.cache.get(config.notifications.channelId) as TextChannel;
      if (!channel) return;

      const levelEmojis = ['🟡', '🟠', '🔴', '🚨'];
      const emoji = levelEmojis[raid.level - 1];

      let message = `${emoji} **RAID DETECTED - LEVEL ${raid.level}**\n\n`;
      message += `**Raid ID:** ${raid.id}\n`;
      message += `**Type:** ${raid.type}\n`;
      message += `**Metrics:**\n`;
      if (raid.metrics.joinCount) message += `- ${raid.metrics.joinCount} joins in ${raid.metrics.timeWindow}s\n`;
      if (raid.metrics.suspiciousAccounts) message += `- ${raid.metrics.suspiciousAccounts} suspicious accounts\n`;
      message += `\n**Response:** Level ${raid.level} measures activated\n`;

      const roleMention = config.notifications.roleId ? `<@&${config.notifications.roleId}>` : '@here';

      await channel.send(`${roleMention}\n${message}`);

    } catch (error) {
      logger.error('Error notifying staff of raid:', error);
    }
  }

  /**
   * Helper: Check if member is whitelisted
   */
  private isWhitelisted(member: GuildMember, config: RaidConfig): boolean {
    // Check user whitelist
    if (config.whitelist.userIds.includes(member.id)) return true;

    // Check role whitelist
    return member.roles.cache.some(role => config.whitelist.roleIds.includes(role.id));
  }

  /**
   * Helper: Check if member has default avatar
   */
  private hasDefaultAvatar(member: GuildMember): boolean {
    return member.user.avatar === null;
  }

  /**
   * Get raid configuration
   */
  private async getConfig(guildId: string): Promise<RaidConfig> {
    try {
      // This would load from database
      // For now, return default config
      return this.DEFAULT_CONFIG;
    } catch (error) {
      logger.error('Error loading raid config:', error);
      return this.DEFAULT_CONFIG;
    }
  }

  /**
   * Log raid event to database
   */
  private async logRaidEvent(raid: RaidEvent): Promise<void> {
    try {
      // This would save to the raid_events table
      logger.info('Raid event logged', { raidId: raid.id, level: raid.level });
    } catch (error) {
      logger.error('Error logging raid event:', error);
    }
  }

  /**
   * Get active raids
   */
  getActiveRaids(): Map<string, RaidEvent> {
    return this.activeRaids;
  }

  /**
   * Get raid info
   */
  getRaidInfo(guildId: string): RaidEvent | undefined {
    return this.activeRaids.get(guildId);
  }
}

export default RaidProtection.getInstance();
