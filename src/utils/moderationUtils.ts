import {
  GuildMember,
  User,
  Guild,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  TextChannel,
  Message,
  Collection
} from 'discord.js';
import logger from './logger';

export interface SafetyCheck {
  passed: boolean;
  reason?: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

export interface PermissionCheck {
  hasPermission: boolean;
  missingPermissions: string[];
}

export interface ModerationContext {
  guild: Guild;
  moderator: GuildMember;
  target: User | GuildMember;
  action: string;
  reason?: string;
}

export class ModerationUtils {
  /**
   * Comprehensive safety check for moderation actions
   */
  static performSafetyChecks(context: ModerationContext): SafetyCheck[] {
    const checks: SafetyCheck[] = [];

    // Self-moderation check
    checks.push(this.checkSelfModeration(context));

    // Bot moderation check
    checks.push(this.checkBotModeration(context));

    // Role hierarchy check
    checks.push(this.checkRoleHierarchy(context));

    // Administrator protection check
    checks.push(this.checkAdministratorProtection(context));

    // Guild owner protection check
    checks.push(this.checkGuildOwnerProtection(context));

    // Mass action protection
    checks.push(this.checkMassActionProtection(context));

    // Suspicious pattern detection
    checks.push(this.checkSuspiciousPatterns(context));

    return checks;
  }

  private static checkSelfModeration(context: ModerationContext): SafetyCheck {
    if (context.moderator.id === (context.target instanceof GuildMember ? context.target.id : context.target.id)) {
      return {
        passed: false,
        reason: 'Cannot moderate yourself',
        severity: 'high'
      };
    }
    return { passed: true, severity: 'low' };
  }

  private static checkBotModeration(context: ModerationContext): SafetyCheck {
    const isBot = context.target instanceof User ? context.target.bot : context.target.user.bot;
    
    if (isBot && !context.moderator.permissions.has(PermissionFlagsBits.Administrator)) {
      return {
        passed: false,
        reason: 'Cannot moderate bots without administrator permission',
        severity: 'medium'
      };
    }
    return { passed: true, severity: 'low' };
  }

  private static checkRoleHierarchy(context: ModerationContext): SafetyCheck {
    if (!(context.target instanceof GuildMember)) {
      return { passed: true, severity: 'low' };
    }

    const moderatorHighestRole = context.moderator.roles.highest;
    const targetHighestRole = context.target.roles.highest;

    if (moderatorHighestRole.position <= targetHighestRole.position) {
      return {
        passed: false,
        reason: 'Target has equal or higher role than moderator',
        severity: 'high'
      };
    }
    return { passed: true, severity: 'low' };
  }

  private static checkAdministratorProtection(context: ModerationContext): SafetyCheck {
    if (!(context.target instanceof GuildMember)) {
      return { passed: true, severity: 'low' };
    }

    if (context.target.permissions.has(PermissionFlagsBits.Administrator) && 
        context.guild.ownerId !== context.moderator.id) {
      return {
        passed: false,
        reason: 'Cannot moderate administrators unless you are the guild owner',
        severity: 'critical'
      };
    }
    return { passed: true, severity: 'low' };
  }

  private static checkGuildOwnerProtection(context: ModerationContext): SafetyCheck {
    const targetId = context.target instanceof GuildMember ? context.target.id : context.target.id;
    
    if (targetId === context.guild.ownerId) {
      return {
        passed: false,
        reason: 'Cannot moderate the guild owner',
        severity: 'critical'
      };
    }
    return { passed: true, severity: 'low' };
  }

  private static checkMassActionProtection(context: ModerationContext): SafetyCheck {
    // This would require tracking recent actions - simplified for now
    const dangerousActions = ['ban', 'kick'];
    
    if (dangerousActions.includes(context.action.toLowerCase())) {
      // In a real implementation, check for multiple recent actions
      return {
        passed: true, // Would check action frequency here
        severity: 'medium'
      };
    }
    return { passed: true, severity: 'low' };
  }

  private static checkSuspiciousPatterns(context: ModerationContext): SafetyCheck {
    // Check for suspicious reasons
    const suspiciousPatterns = [
      /test/i,
      /lol/i,
      /joke/i,
      /^.{1,3}$/,
      /^\s*$/
    ];

    const reason = context.reason || '';
    const isSuspicious = suspiciousPatterns.some(pattern => pattern.test(reason));

    if (isSuspicious && ['ban', 'kick'].includes(context.action.toLowerCase())) {
      return {
        passed: false,
        reason: 'Suspicious reason detected for serious action',
        severity: 'medium'
      };
    }

    return { passed: true, severity: 'low' };
  }

  /**
   * Check if moderator has required permissions for specific action
   */
  static checkPermissions(member: GuildMember, action: string): PermissionCheck {
    const requiredPermissions: Record<string, bigint[]> = {
      'warn': [PermissionFlagsBits.ModerateMembers],
      'timeout': [PermissionFlagsBits.ModerateMembers],
      'kick': [PermissionFlagsBits.KickMembers],
      'ban': [PermissionFlagsBits.BanMembers],
      'unban': [PermissionFlagsBits.BanMembers],
      'purge': [PermissionFlagsBits.ManageMessages],
      'automod': [PermissionFlagsBits.ManageGuild],
      'logs': [PermissionFlagsBits.ModerateMembers]
    };

    const required = requiredPermissions[action.toLowerCase()] || [];
    const missing: string[] = [];

    for (const permission of required) {
      if (!member.permissions.has(permission)) {
        missing.push(this.getPermissionName(permission));
      }
    }

    return {
      hasPermission: missing.length === 0,
      missingPermissions: missing
    };
  }

  private static getPermissionName(permission: bigint): string {
    const permissionNames: Record<string, string> = {
      [PermissionFlagsBits.ModerateMembers.toString()]: 'Moderate Members',
      [PermissionFlagsBits.KickMembers.toString()]: 'Kick Members',
      [PermissionFlagsBits.BanMembers.toString()]: 'Ban Members',
      [PermissionFlagsBits.ManageMessages.toString()]: 'Manage Messages',
      [PermissionFlagsBits.ManageGuild.toString()]: 'Manage Server'
    };

    return permissionNames[permission.toString()] || 'Unknown Permission';
  }

  /**
   * Create safety confirmation embed for dangerous actions
   */
  static createSafetyEmbed(context: ModerationContext, checks: SafetyCheck[]): EmbedBuilder {
    const failedChecks = checks.filter(check => !check.passed);
    const warnings = checks.filter(check => check.passed && check.severity !== 'low');

    const embed = new EmbedBuilder()
      .setTitle('🛡️ Safety Check Results')
      .setTimestamp();

    if (failedChecks.length > 0) {
      embed.setColor(0xff0000);
      embed.addFields({
        name: '❌ Failed Safety Checks',
        value: failedChecks.map(check => `• ${check.reason}`).join('\n'),
        inline: false
      });
    } else {
      embed.setColor(0x00ff00);
      embed.addFields({
        name: '✅ All Safety Checks Passed',
        value: 'Action can proceed safely',
        inline: false
      });
    }

    if (warnings.length > 0) {
      embed.addFields({
        name: '⚠️ Warnings',
        value: warnings.map(check => `• ${check.severity.toUpperCase()}: ${check.reason || 'Review required'}`).join('\n'),
        inline: false
      });
    }

    embed.addFields(
      { name: 'Action', value: context.action, inline: true },
      { name: 'Target', value: `${context.target instanceof GuildMember ? context.target.user.tag : context.target.tag}`, inline: true },
      { name: 'Moderator', value: context.moderator.user.tag, inline: true }
    );

    if (context.reason) {
      embed.addFields({ name: 'Reason', value: context.reason, inline: false });
    }

    return embed;
  }

  /**
   * Create confirmation buttons for dangerous actions
   */
  static createConfirmationButtons(confirmId: string, cancelId: string): ActionRowBuilder<ButtonBuilder> {
    return new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId(confirmId)
          .setLabel('Confirm')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('⚠️'),
        new ButtonBuilder()
          .setCustomId(cancelId)
          .setLabel('Cancel')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('❌')
      );
  }

  /**
   * Parse duration string into milliseconds
   */
  static parseDuration(duration: string): number | null {
    const regex = /^(\d+)([smhd])$/i;
    const match = duration.match(regex);

    if (!match) return null;

    const value = parseInt(match[1]);
    const unit = match[2].toLowerCase();

    const multipliers: Record<string, number> = {
      's': 1000,
      'm': 60 * 1000,
      'h': 60 * 60 * 1000,
      'd': 24 * 60 * 60 * 1000
    };

    return value * multipliers[unit];
  }

  /**
   * Format duration from milliseconds to human readable
   */
  static formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) {
      return `${days} day${days !== 1 ? 's' : ''}`;
    } else if (hours > 0) {
      return `${hours} hour${hours !== 1 ? 's' : ''}`;
    } else if (minutes > 0) {
      return `${minutes} minute${minutes !== 1 ? 's' : ''}`;
    } else {
      return `${seconds} second${seconds !== 1 ? 's' : ''}`;
    }
  }

  /**
   * Validate reason string
   */
  static validateReason(reason: string): { valid: boolean; message?: string } {
    if (!reason || reason.trim().length === 0) {
      return { valid: false, message: 'Reason cannot be empty' };
    }

    if (reason.length < 3) {
      return { valid: false, message: 'Reason must be at least 3 characters long' };
    }

    if (reason.length > 500) {
      return { valid: false, message: 'Reason cannot exceed 500 characters' };
    }

    // Check for suspicious patterns
    const suspiciousPatterns = [
      /^\s*test\s*$/i,
      /^\s*lol\s*$/i,
      /^\s*joke\s*$/i,
      /^\s*idk\s*$/i
    ];

    if (suspiciousPatterns.some(pattern => pattern.test(reason))) {
      return { valid: false, message: 'Reason appears to be a joke or test - please provide a valid reason' };
    }

    return { valid: true };
  }

  /**
   * Create moderation embed template
   */
  static createModerationEmbed(
    action: string,
    target: User | GuildMember,
    moderator: User,
    reason: string,
    additional?: Record<string, string>
  ): EmbedBuilder {
    const targetUser = target instanceof GuildMember ? target.user : target;

    const embed = new EmbedBuilder()
      .setTitle(`${this.getActionEmoji(action)} ${action.charAt(0).toUpperCase() + action.slice(1)}`)
      .setColor(this.getActionColor(action))
      .addFields(
        { name: 'User', value: `${targetUser.tag} (${targetUser.id})`, inline: true },
        { name: 'Moderator', value: `${moderator.tag}`, inline: true },
        { name: 'Reason', value: reason || 'No reason provided', inline: false }
      )
      .setThumbnail(targetUser.displayAvatarURL())
      .setTimestamp();

    if (additional) {
      for (const [key, value] of Object.entries(additional)) {
        embed.addFields({ name: key, value, inline: true });
      }
    }

    return embed;
  }

  private static getActionEmoji(action: string): string {
    const emojis: Record<string, string> = {
      'warn': '⚠️',
      'timeout': '⏰',
      'kick': '👢',
      'ban': '🔨',
      'unban': '🔓',
      'purge': '🧹',
      'note': '📝'
    };
    return emojis[action.toLowerCase()] || '📋';
  }

  private static getActionColor(action: string): number {
    const colors: Record<string, number> = {
      'warn': 0xffc107,
      'timeout': 0xff6b35,
      'kick': 0xff4757,
      'ban': 0xff3838,
      'unban': 0x28a745,
      'purge': 0x17a2b8,
      'note': 0x6c757d
    };
    return colors[action.toLowerCase()] || 0x6c757d;
  }

  /**
   * Rate limiting for moderation actions
   */
  private static actionTimestamps = new Map<string, number[]>();

  static checkRateLimit(userId: string, action: string, maxActions: number = 5, windowMs: number = 60000): boolean {
    const key = `${userId}-${action}`;
    const now = Date.now();
    
    if (!this.actionTimestamps.has(key)) {
      this.actionTimestamps.set(key, []);
    }

    const timestamps = this.actionTimestamps.get(key)!;
    
    // Remove old timestamps
    const validTimestamps = timestamps.filter(timestamp => now - timestamp < windowMs);
    this.actionTimestamps.set(key, validTimestamps);

    // Check if under limit
    if (validTimestamps.length >= maxActions) {
      return false;
    }

    // Add current timestamp
    validTimestamps.push(now);
    return true;
  }

  /**
   * Sanitize input to prevent injection attacks
   */
  static sanitizeInput(input: string): string {
    return input
      .replace(/[<>]/g, '') // Remove potential HTML/XML tags
      .replace(/[@#]/g, '') // Remove Discord formatting that could be abused
      .trim();
  }

  /**
   * Log security event
   */
  static logSecurityEvent(event: string, details: any): void {
    logger.warn(`Security Event: ${event}`, {
      timestamp: new Date().toISOString(),
      ...details
    });
  }

  /**
   * Generate secure random ID
   */
  static generateSecureId(): string {
    return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Check if user should be exempt from moderation
   */
  static shouldExemptFromModeration(member: GuildMember): boolean {
    // Guild owner is always exempt
    if (member.guild.ownerId === member.id) {
      return true;
    }

    // Administrators are exempt from automatic moderation
    if (member.permissions.has(PermissionFlagsBits.Administrator)) {
      return true;
    }

    // Moderators are exempt from certain automatic actions
    if (member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      return true;
    }

    return false;
  }

  /**
   * Create appeal instructions for punishments
   */
  static createAppealInstructions(guildName: string): EmbedBuilder {
    return new EmbedBuilder()
      .setTitle('📋 Appeal Instructions')
      .setDescription('If you believe this action was taken in error, you can appeal.')
      .addFields(
        { 
          name: 'How to Appeal', 
          value: '1. Contact a server administrator\n2. Provide your case ID\n3. Explain your situation respectfully\n4. Wait for review', 
          inline: false 
        },
        { 
          name: 'Important Notes', 
          value: '• Appeals may take time to process\n• Respectful communication is required\n• Additional violations may affect appeal status', 
          inline: false 
        }
      )
      .setColor(0x17a2b8)
      .setFooter({ text: `Server: ${guildName}` })
      .setTimestamp();
  }
}

export default ModerationUtils;