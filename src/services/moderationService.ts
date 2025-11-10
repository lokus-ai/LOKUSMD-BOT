import {
  Guild,
  GuildMember,
  User,
  TextChannel,
  EmbedBuilder,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  Message,
  Collection
} from 'discord.js';
import database from '../utils/database';
import logger from '../utils/logger';
import contentAnalyzer from './contentAnalyzer';
import raidProtection from './raidProtection';
import punishmentSystem from './punishmentSystem';

export interface ModerationAction {
  type: 'warn' | 'timeout' | 'kick' | 'ban' | 'unban' | 'purge' | 'note';
  targetId: string;
  moderatorId: string;
  reason: string;
  duration?: number;
  metadata?: Record<string, any>;
  severity?: number;
}

export interface AutomodConfig {
  enabled: boolean;
  spamDetection: {
    enabled: boolean;
    threshold: number;
    timeWindow: number;
    action: 'warn' | 'timeout' | 'kick';
  };
  linkFilter: {
    enabled: boolean;
    allowedDomains: string[];
    blockInvites: boolean;
    action: 'warn' | 'delete' | 'timeout';
  };
  profanityFilter: {
    enabled: boolean;
    words: string[];
    action: 'warn' | 'delete' | 'timeout';
    severity: number;
  };
  capsFilter: {
    enabled: boolean;
    threshold: number;
    minLength: number;
    action: 'warn' | 'delete';
  };
  mentionSpam: {
    enabled: boolean;
    threshold: number;
    action: 'warn' | 'timeout';
  };
  duplicateMessages: {
    enabled: boolean;
    threshold: number;
    timeWindow: number;
    action: 'warn' | 'delete';
  };
  excludedChannels: string[];
  excludedRoles: string[];
  logChannelId?: string;
}

export interface EscalationRule {
  id: number;
  warningThreshold: number;
  action: string;
  duration?: number;
  reason?: string;
  enabled: boolean;
}

export class ModerationService {
  private static instance: ModerationService;
  private messageCache: Map<string, Message[]> = new Map();
  private userViolations: Map<string, number> = new Map();

  static getInstance(): ModerationService {
    if (!ModerationService.instance) {
      ModerationService.instance = new ModerationService();
    }
    return ModerationService.instance;
  }

  /**
   * Generate unique case ID for moderation actions
   */
  generateCaseId(): string {
    return `CASE-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Check if user has permission to moderate another user
   */
  async canModerate(moderator: GuildMember, target: GuildMember): Promise<boolean> {
    // Prevent self-moderation
    if (moderator.id === target.id) {
      return false;
    }

    // Prevent moderating bots (except with explicit permission)
    if (target.user.bot && !moderator.permissions.has(PermissionFlagsBits.Administrator)) {
      return false;
    }

    // Check role hierarchy
    if (moderator.roles.highest.position <= target.roles.highest.position) {
      return false;
    }

    // Prevent moderating administrators (unless moderator is owner)
    if (target.permissions.has(PermissionFlagsBits.Administrator) && moderator.guild.ownerId !== moderator.id) {
      return false;
    }

    return true;
  }

  /**
   * Check if action is safe to perform
   */
  async validateModerationAction(action: ModerationAction, guild: Guild): Promise<{ valid: boolean; reason?: string }> {
    try {
      const target = await guild.members.fetch(action.targetId);
      const moderator = await guild.members.fetch(action.moderatorId);

      // Check if moderator can moderate target
      if (!(await this.canModerate(moderator, target))) {
        return { valid: false, reason: 'Insufficient permissions to moderate this user' };
      }

      // Check specific action requirements
      switch (action.type) {
        case 'ban':
          if (!moderator.permissions.has(PermissionFlagsBits.BanMembers)) {
            return { valid: false, reason: 'Missing BAN_MEMBERS permission' };
          }
          break;
        case 'kick':
          if (!moderator.permissions.has(PermissionFlagsBits.KickMembers)) {
            return { valid: false, reason: 'Missing KICK_MEMBERS permission' };
          }
          break;
        case 'timeout':
          if (!moderator.permissions.has(PermissionFlagsBits.ModerateMembers)) {
            return { valid: false, reason: 'Missing MODERATE_MEMBERS permission' };
          }
          break;
        case 'warn':
          if (!moderator.permissions.has(PermissionFlagsBits.ModerateMembers)) {
            return { valid: false, reason: 'Missing MODERATE_MEMBERS permission' };
          }
          break;
      }

      return { valid: true };
    } catch (error) {
      logger.error('Error validating moderation action:', error);
      return { valid: false, reason: 'Failed to validate action' };
    }
  }

  /**
   * Execute moderation action with full logging and safety checks
   */
  async executeModerationAction(action: ModerationAction, guild: Guild): Promise<{ success: boolean; caseId?: string; error?: string }> {
    const validation = await this.validateModerationAction(action, guild);
    if (!validation.valid) {
      return { success: false, error: validation.reason };
    }

    const caseId = this.generateCaseId();

    try {
      const target = await guild.members.fetch(action.targetId);
      let result: any;

      // Execute the action
      switch (action.type) {
        case 'warn':
          await this.executeWarning(action, guild, caseId);
          break;
        case 'timeout':
          result = await this.executeTimeout(action, guild, target, caseId);
          break;
        case 'kick':
          result = await this.executeKick(action, guild, target, caseId);
          break;
        case 'ban':
          result = await this.executeBan(action, guild, target, caseId);
          break;
        case 'unban':
          result = await this.executeUnban(action, guild, caseId);
          break;
      }

      // Log to database
      await database.logModerationAction(
        guild.id,
        action.targetId,
        action.moderatorId,
        action.type.toUpperCase(),
        action.reason,
        action.duration,
        JSON.stringify({ caseId, ...action.metadata }),
        undefined,
        undefined
      );

      // Send to moderation log channel
      await this.logModerationAction(guild, action, caseId);

      return { success: true, caseId };
    } catch (error) {
      logger.error('Error executing moderation action:', error);
      return { success: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  private async executeWarning(action: ModerationAction, guild: Guild, caseId: string): Promise<void> {
    const points = action.metadata?.points || 1;
    const duration = action.metadata?.duration || '30d';
    
    let expiresAt: string | undefined;
    if (duration !== 'never') {
      const days = parseInt(duration.replace('d', ''));
      expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    }

    await database.addWarning(action.targetId, guild.id, action.reason, action.moderatorId, points, expiresAt);
    
    // Check for auto-escalation
    await this.checkWarningEscalation(action.targetId, guild, action.moderatorId);
  }

  private async executeTimeout(action: ModerationAction, guild: Guild, target: GuildMember, caseId: string): Promise<void> {
    const duration = action.duration || 10 * 60 * 1000; // 10 minutes default
    await target.timeout(duration, `${action.reason} [Case: ${caseId}]`);
    
    await database.addMuteRecord(guild.id, action.targetId, action.moderatorId, duration, action.reason);
  }

  private async executeKick(action: ModerationAction, guild: Guild, target: GuildMember, caseId: string): Promise<void> {
    await target.kick(`${action.reason} [Case: ${caseId}]`);
  }

  private async executeBan(action: ModerationAction, guild: Guild, target: GuildMember, caseId: string): Promise<void> {
    const deleteMessageDays = action.metadata?.deleteMessageDays || 0;
    await guild.members.ban(target, {
      reason: `${action.reason} [Case: ${caseId}]`,
      deleteMessageDays: Math.min(deleteMessageDays, 7)
    });
  }

  private async executeUnban(action: ModerationAction, guild: Guild, caseId: string): Promise<void> {
    await guild.members.unban(action.targetId, `${action.reason} [Case: ${caseId}]`);
  }

  /**
   * Check for warning escalation rules
   */
  private async checkWarningEscalation(userId: string, guild: Guild, moderatorId: string): Promise<void> {
    try {
      const warningCount = await database.getWarningCount(userId, guild.id);
      const escalationRules = await database.getEscalationRules(guild.id);

      for (const rule of escalationRules) {
        if (warningCount >= rule.warningThreshold) {
          const escalationAction: ModerationAction = {
            type: rule.action.toLowerCase() as any,
            targetId: userId,
            moderatorId: guild.client.user!.id,
            reason: `Auto-escalation: ${warningCount} warnings`,
            duration: rule.duration,
            metadata: { ruleId: rule.id, auto: true }
          };

          await this.executeModerationAction(escalationAction, guild);
          break; // Only apply the first matching rule
        }
      }
    } catch (error) {
      logger.error('Error checking warning escalation:', error);
    }
  }

  /**
   * Auto-moderation message checker with AI integration
   */
  async checkMessage(message: Message): Promise<boolean> {
    if (!message.guild || message.author.bot) return false;

    const config = await this.getAutomodConfig(message.guild.id);
    if (!config.enabled) return false;

    const member = message.member;
    if (!member) return false;

    // Check if user/channel is excluded
    if (config.excludedChannels.includes(message.channel.id) ||
        member.roles.cache.some(role => config.excludedRoles.includes(role.id)) ||
        member.permissions.has(PermissionFlagsBits.ManageMessages)) {
      return false;
    }

    let violated = false;
    const violations: string[] = [];

    // AI-POWERED CONTENT ANALYSIS (NEW)
    try {
      const analysisResult = await contentAnalyzer.analyzeContent(message);

      if (!analysisResult.safe) {
        violated = true;
        violations.push(...analysisResult.violations);

        logger.info('AI content analysis flagged message', {
          userId: message.author.id,
          violations: analysisResult.violations,
          severity: analysisResult.severity,
          confidence: analysisResult.confidence
        });

        // Apply progressive punishment based on AI analysis
        if (analysisResult.suggestedAction !== 'none') {
          await this.handleAIViolation(message, analysisResult);
        }
      }
    } catch (error) {
      logger.error('Error in AI content analysis:', error);
    }

    // LEGACY RULE-BASED CHECKS (Fallback)
    // Spam detection
    if (config.spamDetection.enabled) {
      violated = await this.checkSpam(message, config) || violated;
      if (violated) violations.push('spam');
    }

    // Link filter
    if (config.linkFilter.enabled) {
      violated = await this.checkLinks(message, config) || violated;
      if (violated) violations.push('links');
    }

    // Profanity filter
    if (config.profanityFilter.enabled) {
      violated = await this.checkProfanity(message, config) || violated;
      if (violated) violations.push('profanity');
    }

    // Caps filter
    if (config.capsFilter.enabled) {
      violated = await this.checkCaps(message, config) || violated;
      if (violated) violations.push('caps');
    }

    // Mention spam
    if (config.mentionSpam.enabled) {
      violated = await this.checkMentionSpam(message, config) || violated;
      if (violated) violations.push('mention-spam');
    }

    // Duplicate messages
    if (config.duplicateMessages.enabled) {
      violated = await this.checkDuplicates(message, config) || violated;
      if (violated) violations.push('duplicates');
    }

    if (violated && violations.length > 0) {
      await database.logAutomodViolation(
        message.guild.id,
        message.author.id,
        message.channel.id,
        violations.join(', '),
        'automatic',
        message.id,
        message.content.substring(0, 500)
      );
    }

    return violated;
  }

  /**
   * Handle violations detected by AI analysis with progressive punishment
   */
  private async handleAIViolation(message: Message, analysisResult: any): Promise<void> {
    try {
      const { severity, violations, suggestedAction, reasons } = analysisResult;

      // Delete message if it's severe
      if (severity === 'high' || severity === 'critical') {
        try {
          await message.delete();
        } catch (error) {
          logger.error('Failed to delete violating message:', error);
        }
      }

      // Issue strike through punishment system
      const violationType = violations.join(', ');
      const reason = reasons.join('; ');

      await punishmentSystem.issueStrike(
        message.guild!,
        message.author,
        violationType,
        `AI Moderation: ${reason}`,
        message.client.user!.id,
        severity,
        {
          messageId: message.id,
          channelId: message.channelId,
          aiConfidence: analysisResult.confidence,
          suggestedAction
        }
      );

      logger.info('AI violation handled', {
        userId: message.author.id,
        guildId: message.guild!.id,
        severity,
        violations
      });

    } catch (error) {
      logger.error('Error handling AI violation:', error);
    }
  }

  /**
   * Track member join for raid detection
   */
  async trackMemberJoin(member: GuildMember): Promise<void> {
    try {
      await raidProtection.trackMemberJoin(member);
    } catch (error) {
      logger.error('Error tracking member join:', error);
    }
  }

  /**
   * Track message for raid spam detection
   */
  async trackMessageForRaid(message: Message): Promise<void> {
    if (!message.guild) return;

    try {
      await raidProtection.trackMessage(message.guild.id, message.author.id, message.channelId);
    } catch (error) {
      logger.error('Error tracking message for raid:', error);
    }
  }

  private async checkSpam(message: Message, config: AutomodConfig): Promise<boolean> {
    const userId = message.author.id;
    const now = Date.now();

    if (!this.messageCache.has(userId)) {
      this.messageCache.set(userId, []);
    }

    const userMessages = this.messageCache.get(userId)!;
    
    // Clean old messages
    const cutoff = now - (config.spamDetection.timeWindow * 1000);
    this.messageCache.set(userId, userMessages.filter(msg => msg.createdTimestamp > cutoff));

    // Add current message
    userMessages.push(message);

    if (userMessages.length >= config.spamDetection.threshold) {
      await this.executeAutomodAction(message, config.spamDetection.action, 'Spam detected');
      this.messageCache.set(userId, []); // Reset count
      return true;
    }

    return false;
  }

  private async checkLinks(message: Message, config: AutomodConfig): Promise<boolean> {
    const urlRegex = /(https?:\/\/[^\s]+)/gi;
    const inviteRegex = /(discord\.gg\/|discord\.com\/invite\/|discordapp\.com\/invite\/)[^\s]+/gi;
    
    const urls = message.content.match(urlRegex) || [];
    const invites = message.content.match(inviteRegex) || [];

    if (config.linkFilter.blockInvites && invites.length > 0) {
      await this.executeAutomodAction(message, config.linkFilter.action, 'Discord invite detected');
      return true;
    }

    if (urls.length > 0 && config.linkFilter.allowedDomains.length > 0) {
      const hasDisallowedLink = urls.some(url => {
        try {
          const domain = new URL(url).hostname;
          return !config.linkFilter.allowedDomains.some(allowed => domain.includes(allowed));
        } catch {
          return true; // Invalid URL, block it
        }
      });

      if (hasDisallowedLink) {
        await this.executeAutomodAction(message, config.linkFilter.action, 'Disallowed link detected');
        return true;
      }
    }

    return false;
  }

  private async checkProfanity(message: Message, config: AutomodConfig): Promise<boolean> {
    const content = message.content.toLowerCase();
    const containsProfanity = config.profanityFilter.words.some(word => 
      content.includes(word.toLowerCase())
    );

    if (containsProfanity) {
      await this.executeAutomodAction(message, config.profanityFilter.action, 'Profanity detected');
      return true;
    }

    return false;
  }

  private async checkCaps(message: Message, config: AutomodConfig): Promise<boolean> {
    const content = message.content;
    if (content.length < config.capsFilter.minLength) return false;

    const capsCount = (content.match(/[A-Z]/g) || []).length;
    const capsPercentage = (capsCount / content.length) * 100;

    if (capsPercentage >= config.capsFilter.threshold) {
      await this.executeAutomodAction(message, config.capsFilter.action, 'Excessive caps detected');
      return true;
    }

    return false;
  }

  private async checkMentionSpam(message: Message, config: AutomodConfig): Promise<boolean> {
    const mentions = message.mentions.users.size + message.mentions.roles.size;
    
    if (mentions >= config.mentionSpam.threshold) {
      await this.executeAutomodAction(message, config.mentionSpam.action, 'Mention spam detected');
      return true;
    }

    return false;
  }

  private async checkDuplicates(message: Message, config: AutomodConfig): Promise<boolean> {
    const userId = message.author.id;
    const now = Date.now();

    if (!this.messageCache.has(userId)) {
      this.messageCache.set(userId, []);
    }

    const userMessages = this.messageCache.get(userId)!;
    const cutoff = now - (config.duplicateMessages.timeWindow * 1000);
    
    const recentMessages = userMessages.filter(msg => 
      msg.createdTimestamp > cutoff && msg.content === message.content
    );

    if (recentMessages.length >= config.duplicateMessages.threshold) {
      await this.executeAutomodAction(message, config.duplicateMessages.action, 'Duplicate message spam');
      return true;
    }

    return false;
  }

  private async executeAutomodAction(message: Message, action: string, reason: string): Promise<void> {
    try {
      switch (action) {
        case 'delete':
          await message.delete();
          break;
        case 'warn':
          const warnAction: ModerationAction = {
            type: 'warn',
            targetId: message.author.id,
            moderatorId: message.guild!.client.user!.id,
            reason: `Auto-moderation: ${reason}`,
            metadata: { auto: true, points: 1 }
          };
          await this.executeModerationAction(warnAction, message.guild!);
          break;
        case 'timeout':
          const timeoutAction: ModerationAction = {
            type: 'timeout',
            targetId: message.author.id,
            moderatorId: message.guild!.client.user!.id,
            reason: `Auto-moderation: ${reason}`,
            duration: 10 * 60 * 1000, // 10 minutes
            metadata: { auto: true }
          };
          await this.executeModerationAction(timeoutAction, message.guild!);
          break;
      }
    } catch (error) {
      logger.error('Error executing automod action:', error);
    }
  }

  /**
   * Get automod configuration for guild
   */
  async getAutomodConfig(guildId: string): Promise<AutomodConfig> {
    const config = await database.getAutomodConfig(guildId);
    
    if (!config) {
      // Return default config
      return {
        enabled: false,
        spamDetection: {
          enabled: true,
          threshold: 5,
          timeWindow: 10,
          action: 'warn'
        },
        linkFilter: {
          enabled: true,
          allowedDomains: [],
          blockInvites: true,
          action: 'warn'
        },
        profanityFilter: {
          enabled: true,
          words: [],
          action: 'warn',
          severity: 1
        },
        capsFilter: {
          enabled: true,
          threshold: 70,
          minLength: 5,
          action: 'warn'
        },
        mentionSpam: {
          enabled: true,
          threshold: 10,
          action: 'warn'
        },
        duplicateMessages: {
          enabled: true,
          threshold: 3,
          timeWindow: 60,
          action: 'delete'
        },
        excludedChannels: [],
        excludedRoles: []
      };
    }

    // Parse JSON fields
    return {
      enabled: config.enabled,
      spamDetection: {
        enabled: config.spamEnabled,
        threshold: config.spamThreshold,
        timeWindow: config.spamTimeWindow,
        action: 'warn'
      },
      linkFilter: {
        enabled: config.linksEnabled,
        allowedDomains: JSON.parse(config.allowedDomains || '[]'),
        blockInvites: config.inviteLinksEnabled,
        action: 'warn'
      },
      profanityFilter: {
        enabled: config.profanityEnabled,
        words: JSON.parse(config.profanityWords || '[]'),
        action: 'warn',
        severity: 1
      },
      capsFilter: {
        enabled: config.capsEnabled,
        threshold: config.capsThreshold,
        minLength: 5,
        action: 'warn'
      },
      mentionSpam: {
        enabled: config.mentionEnabled,
        threshold: config.mentionThreshold,
        action: 'warn'
      },
      duplicateMessages: {
        enabled: config.duplicationEnabled,
        threshold: config.duplicationThreshold,
        timeWindow: 60,
        action: 'delete'
      },
      excludedChannels: JSON.parse(config.excludedChannels || '[]'),
      excludedRoles: JSON.parse(config.excludedRoles || '[]'),
      logChannelId: config.logChannelId
    };
  }

  /**
   * Log moderation action to designated channel
   */
  private async logModerationAction(guild: Guild, action: ModerationAction, caseId: string): Promise<void> {
    try {
      const config = await this.getAutomodConfig(guild.id);
      if (!config.logChannelId) return;

      const logChannel = guild.channels.cache.get(config.logChannelId) as TextChannel;
      if (!logChannel) return;

      const target = await guild.client.users.fetch(action.targetId);
      const moderator = await guild.client.users.fetch(action.moderatorId);

      const embed = new EmbedBuilder()
        .setTitle(`Moderation Action: ${action.type.toUpperCase()}`)
        .setColor(this.getActionColor(action.type))
        .addFields(
          { name: 'Case ID', value: caseId, inline: true },
          { name: 'Target', value: `${target.tag} (${target.id})`, inline: true },
          { name: 'Moderator', value: `${moderator.tag} (${moderator.id})`, inline: true },
          { name: 'Reason', value: action.reason || 'No reason provided', inline: false }
        )
        .setThumbnail(target.displayAvatarURL())
        .setTimestamp();

      if (action.duration) {
        embed.addFields({ 
          name: 'Duration', 
          value: this.formatDuration(action.duration), 
          inline: true 
        });
      }

      if (action.metadata?.auto) {
        embed.setFooter({ text: 'Automated Action' });
      }

      await logChannel.send({ embeds: [embed] });
    } catch (error) {
      logger.error('Error logging moderation action:', error);
    }
  }

  private getActionColor(actionType: string): number {
    switch (actionType) {
      case 'warn': return 0xffc107;
      case 'timeout': return 0xff6b35;
      case 'kick': return 0xff4757;
      case 'ban': return 0xff3838;
      case 'unban': return 0x28a745;
      default: return 0x6c757d;
    }
  }

  private formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ${hours % 24}h`;
    if (hours > 0) return `${hours}h ${minutes % 60}m`;
    if (minutes > 0) return `${minutes}m ${seconds % 60}s`;
    return `${seconds}s`;
  }

  /**
   * Get moderation statistics for a guild
   */
  async getModerationStats(guildId: string, days: number = 30): Promise<any> {
    try {
      const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
      
      const logs = await database.getModerationLogs(guildId, 1000);
      const recentLogs = logs.filter(log => new Date(log.createdAt) > new Date(since));

      const stats = {
        totalActions: recentLogs.length,
        actionBreakdown: {} as Record<string, number>,
        topModerators: {} as Record<string, number>,
        dailyActions: {} as Record<string, number>
      };

      recentLogs.forEach(log => {
        // Action breakdown
        stats.actionBreakdown[log.action] = (stats.actionBreakdown[log.action] || 0) + 1;
        
        // Top moderators
        stats.topModerators[log.moderatorId] = (stats.topModerators[log.moderatorId] || 0) + 1;
        
        // Daily actions
        const date = new Date(log.createdAt).toDateString();
        stats.dailyActions[date] = (stats.dailyActions[date] || 0) + 1;
      });

      return stats;
    } catch (error) {
      logger.error('Error getting moderation stats:', error);
      return null;
    }
  }
}

export default ModerationService.getInstance();