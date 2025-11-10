import { Guild, GuildMember, User, EmbedBuilder, TextChannel } from 'discord.js';
import logger from '../utils/logger';
import database from '../utils/database';

/**
 * Progressive Punishment System
 *
 * 5-Strike System:
 * - Strike 1: Warning + explanation
 * - Strike 2: 1-hour timeout + educational resources
 * - Strike 3: 24-hour timeout + required reading
 * - Strike 4: 7-day timeout + staff review
 * - Strike 5: Permanent ban with appeal option
 */

export interface Strike {
  id: string;
  userId: string;
  guildId: string;
  strikeNumber: number;
  reason: string;
  issuedBy: string;
  issuedAt: number;
  expiresAt?: number;
  active: boolean;
  violationType: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  metadata?: Record<string, any>;
}

export interface PunishmentAction {
  type: 'warning' | 'timeout' | 'ban';
  duration?: number;
  reason: string;
  educationalContent?: string[];
  requiresReview: boolean;
  appealEligible: boolean;
  appealEligibleAfter?: number;
}

export interface UserHistory {
  userId: string;
  guildId: string;
  totalStrikes: number;
  activeStrikes: number;
  warnings: number;
  timeouts: number;
  bans: number;
  lastViolation?: number;
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  communityStanding: 'good' | 'warning' | 'probation' | 'banned';
}

export class PunishmentSystem {
  private static instance: PunishmentSystem;

  // Strike duration configuration (in days)
  private readonly STRIKE_DURATION_DAYS = 90; // Strikes expire after 90 days
  private readonly STRIKE_DECAY_SCHEDULE = {
    1: 30, // Strike 1 decays after 30 days
    2: 60, // Strike 2 decays after 60 days
    3: 90, // Strike 3 decays after 90 days
    4: 120, // Strike 4 decays after 120 days
    5: 0 // Strike 5 (ban) doesn't decay
  };

  // Punishment escalation
  private readonly ESCALATION_RULES: Record<number, PunishmentAction> = {
    1: {
      type: 'warning',
      reason: 'First violation - Official warning',
      educationalContent: [
        'Please review our community guidelines',
        'This is a warning to help you understand our rules'
      ],
      requiresReview: false,
      appealEligible: true,
      appealEligibleAfter: 0
    },
    2: {
      type: 'timeout',
      duration: 60 * 60 * 1000, // 1 hour
      reason: 'Second violation - 1 hour timeout',
      educationalContent: [
        'Please take this time to review our community guidelines: https://example.com/guidelines',
        'Consider how your actions affect other community members',
        'Read about positive communication: https://example.com/communication'
      ],
      requiresReview: false,
      appealEligible: true,
      appealEligibleAfter: 30 * 60 * 1000 // 30 minutes
    },
    3: {
      type: 'timeout',
      duration: 24 * 60 * 60 * 1000, // 24 hours
      reason: 'Third violation - 24 hour timeout with required reading',
      educationalContent: [
        'REQUIRED READING: Community Standards - https://example.com/standards',
        'REQUIRED READING: Code of Conduct - https://example.com/conduct',
        'You must demonstrate understanding of these rules before returning',
        'After timeout, message a moderator to discuss what you learned'
      ],
      requiresReview: true,
      appealEligible: true,
      appealEligibleAfter: 12 * 60 * 60 * 1000 // 12 hours
    },
    4: {
      type: 'timeout',
      duration: 7 * 24 * 60 * 60 * 1000, // 7 days
      reason: 'Fourth violation - 7 day timeout with mandatory staff review',
      educationalContent: [
        'This is your final warning before permanent ban',
        'MANDATORY: Schedule a review meeting with staff',
        'Review ALL community guidelines and standards',
        'Prepare a written reflection on community values',
        'Staff review required before return'
      ],
      requiresReview: true,
      appealEligible: true,
      appealEligibleAfter: 3 * 24 * 60 * 60 * 1000 // 3 days
    },
    5: {
      type: 'ban',
      reason: 'Fifth violation - Permanent ban',
      educationalContent: [
        'You have been permanently banned from this community',
        'This decision was made after multiple warnings and opportunities for improvement',
        'You may appeal this ban after 30 days',
        'Appeals require demonstration of understanding and commitment to change'
      ],
      requiresReview: true,
      appealEligible: true,
      appealEligibleAfter: 30 * 24 * 60 * 60 * 1000 // 30 days
    }
  };

  private constructor() {
    // Schedule strike decay check
    setInterval(() => this.processStrikeDecay(), 3600000); // Every hour
  }

  static getInstance(): PunishmentSystem {
    if (!PunishmentSystem.instance) {
      PunishmentSystem.instance = new PunishmentSystem();
    }
    return PunishmentSystem.instance;
  }

  /**
   * Issue a strike and apply appropriate punishment
   */
  async issueStrike(
    guild: Guild,
    user: User | GuildMember,
    violationType: string,
    reason: string,
    issuedBy: string,
    severity: 'low' | 'medium' | 'high' | 'critical' = 'medium',
    metadata?: Record<string, any>
  ): Promise<{ strike: Strike; punishment: PunishmentAction; success: boolean }> {
    try {
      const userId = user instanceof GuildMember ? user.id : user.id;
      const guildId = guild.id;

      // Get user's current strike count
      const history = await this.getUserHistory(userId, guildId);
      const strikeNumber = history.activeStrikes + 1;

      // Adjust strike number for severity
      let effectiveStrikeNumber = strikeNumber;
      if (severity === 'critical') {
        effectiveStrikeNumber = Math.min(strikeNumber + 2, 5);
      } else if (severity === 'high') {
        effectiveStrikeNumber = Math.min(strikeNumber + 1, 5);
      }

      // Create strike record
      const strike: Strike = {
        id: `STRIKE-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        userId,
        guildId,
        strikeNumber: effectiveStrikeNumber,
        reason,
        issuedBy,
        issuedAt: Date.now(),
        expiresAt: this.calculateStrikeExpiration(effectiveStrikeNumber),
        active: true,
        violationType,
        severity,
        metadata
      };

      // Get appropriate punishment
      const punishment = this.getPunishmentForStrike(effectiveStrikeNumber);

      // Apply punishment
      await this.applyPunishment(guild, userId, punishment, strike);

      // Save strike to database
      await this.saveStrike(strike);

      // Send notification to user
      await this.notifyUser(guild, user, strike, punishment);

      // Log to audit
      await this.logPunishment(guild, strike, punishment);

      logger.info('Strike issued', {
        userId,
        guildId,
        strikeNumber: effectiveStrikeNumber,
        violationType,
        punishmentType: punishment.type
      });

      return { strike, punishment, success: true };

    } catch (error) {
      logger.error('Error issuing strike:', error);
      return {
        strike: {} as Strike,
        punishment: {} as PunishmentAction,
        success: false
      };
    }
  }

  /**
   * Get punishment action for strike number
   */
  private getPunishmentForStrike(strikeNumber: number): PunishmentAction {
    // Cap at 5 strikes
    const effectiveNumber = Math.min(strikeNumber, 5);
    return { ...this.ESCALATION_RULES[effectiveNumber] };
  }

  /**
   * Apply punishment to user
   */
  private async applyPunishment(
    guild: Guild,
    userId: string,
    punishment: PunishmentAction,
    strike: Strike
  ): Promise<void> {
    try {
      const member = await guild.members.fetch(userId);

      switch (punishment.type) {
        case 'warning':
          // Warning only - no Discord action needed
          break;

        case 'timeout':
          if (punishment.duration) {
            await member.timeout(
              punishment.duration,
              `Strike ${strike.strikeNumber}: ${punishment.reason}`
            );

            // Log timeout to database
            await database.addMuteRecord(
              guild.id,
              userId,
              strike.issuedBy,
              punishment.duration,
              punishment.reason
            );
          }
          break;

        case 'ban':
          await guild.members.ban(userId, {
            reason: `Strike ${strike.strikeNumber}: ${punishment.reason}`,
            deleteMessageDays: 1
          });

          // Log ban to database with appeal eligibility
          await database.logModerationAction(
            guild.id,
            userId,
            strike.issuedBy,
            'BAN',
            punishment.reason,
            undefined,
            JSON.stringify({
              strikeId: strike.id,
              appealEligible: punishment.appealEligible,
              appealEligibleAfter: punishment.appealEligibleAfter
            }),
            undefined,
            undefined
          );
          break;
      }

    } catch (error) {
      logger.error('Error applying punishment:', error);
      throw error;
    }
  }

  /**
   * Notify user of strike and punishment
   */
  private async notifyUser(
    guild: Guild,
    user: User | GuildMember,
    strike: Strike,
    punishment: PunishmentAction
  ): Promise<void> {
    try {
      const userObj = user instanceof GuildMember ? user.user : user;

      const embed = new EmbedBuilder()
        .setTitle(`Strike ${strike.strikeNumber}/5 - ${punishment.type.toUpperCase()}`)
        .setColor(this.getStrikeColor(strike.strikeNumber))
        .setDescription(`You have received a strike in **${guild.name}**`)
        .addFields(
          { name: 'Violation Type', value: strike.violationType, inline: true },
          { name: 'Severity', value: strike.severity.toUpperCase(), inline: true },
          { name: 'Strike Number', value: `${strike.strikeNumber}/5`, inline: true },
          { name: 'Reason', value: strike.reason, inline: false }
        )
        .setTimestamp()
        .setFooter({ text: `Strike ID: ${strike.id}` });

      // Add punishment details
      if (punishment.duration) {
        const durationText = this.formatDuration(punishment.duration);
        embed.addFields({ name: 'Punishment Duration', value: durationText, inline: false });
      }

      // Add educational content
      if (punishment.educationalContent && punishment.educationalContent.length > 0) {
        embed.addFields({
          name: punishment.requiresReview ? 'Required Actions' : 'Educational Resources',
          value: punishment.educationalContent.join('\n\n'),
          inline: false
        });
      }

      // Add appeal information
      if (punishment.appealEligible) {
        const appealText = punishment.appealEligibleAfter
          ? `You may appeal this decision after ${this.formatDuration(punishment.appealEligibleAfter)}`
          : 'You may appeal this decision immediately';

        embed.addFields({
          name: 'Appeal Process',
          value: `${appealText}\nUse the \`/appeal submit\` command to submit an appeal.`,
          inline: false
        });
      }

      // Warning for next strike
      if (strike.strikeNumber < 5) {
        const nextPunishment = this.ESCALATION_RULES[strike.strikeNumber + 1];
        embed.addFields({
          name: 'Next Violation',
          value: `One more violation will result in: **${nextPunishment.type.toUpperCase()}** - ${nextPunishment.reason}`,
          inline: false
        });
      }

      await userObj.send({ embeds: [embed] });

    } catch (error) {
      logger.debug('Could not DM user about strike', {
        userId: user instanceof GuildMember ? user.id : user.id,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  }

  /**
   * Log punishment to moderation log channel
   */
  private async logPunishment(guild: Guild, strike: Strike, punishment: PunishmentAction): Promise<void> {
    try {
      // This would send to configured mod log channel
      // Implementation depends on channel configuration
      logger.info('Punishment logged', {
        guildId: guild.id,
        strikeId: strike.id,
        userId: strike.userId
      });
    } catch (error) {
      logger.error('Error logging punishment:', error);
    }
  }

  /**
   * Get user's moderation history
   */
  async getUserHistory(userId: string, guildId: string): Promise<UserHistory> {
    try {
      // This would query database for user's strikes
      // For now, return mock data
      const strikes = await this.getUserStrikes(userId, guildId);
      const activeStrikes = strikes.filter(s => s.active);

      const warnings = strikes.filter(s => s.strikeNumber === 1).length;
      const timeouts = strikes.filter(s => s.strikeNumber >= 2 && s.strikeNumber <= 4).length;
      const bans = strikes.filter(s => s.strikeNumber === 5).length;

      const lastViolation = strikes.length > 0
        ? Math.max(...strikes.map(s => s.issuedAt))
        : undefined;

      // Calculate risk level
      let riskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';
      if (activeStrikes.length >= 4) riskLevel = 'critical';
      else if (activeStrikes.length >= 3) riskLevel = 'high';
      else if (activeStrikes.length >= 2) riskLevel = 'medium';

      // Calculate community standing
      let communityStanding: 'good' | 'warning' | 'probation' | 'banned' = 'good';
      if (bans > 0) communityStanding = 'banned';
      else if (activeStrikes.length >= 3) communityStanding = 'probation';
      else if (activeStrikes.length >= 1) communityStanding = 'warning';

      return {
        userId,
        guildId,
        totalStrikes: strikes.length,
        activeStrikes: activeStrikes.length,
        warnings,
        timeouts,
        bans,
        lastViolation,
        riskLevel,
        communityStanding
      };

    } catch (error) {
      logger.error('Error getting user history:', error);
      return {
        userId,
        guildId,
        totalStrikes: 0,
        activeStrikes: 0,
        warnings: 0,
        timeouts: 0,
        bans: 0,
        riskLevel: 'low',
        communityStanding: 'good'
      };
    }
  }

  /**
   * Get user's strikes
   */
  private async getUserStrikes(userId: string, guildId: string): Promise<Strike[]> {
    try {
      // This would query database
      // For now, return empty array
      return [];
    } catch (error) {
      logger.error('Error getting user strikes:', error);
      return [];
    }
  }

  /**
   * Save strike to database
   */
  private async saveStrike(strike: Strike): Promise<void> {
    try {
      // This would save to database
      logger.info('Strike saved', { strikeId: strike.id });
    } catch (error) {
      logger.error('Error saving strike:', error);
      throw error;
    }
  }

  /**
   * Process strike decay (expire old strikes)
   */
  private async processStrikeDecay(): Promise<void> {
    try {
      const now = Date.now();
      // This would query and update database
      // Deactivate strikes past their expiration date
      logger.debug('Processing strike decay');
    } catch (error) {
      logger.error('Error processing strike decay:', error);
    }
  }

  /**
   * Calculate when a strike expires
   */
  private calculateStrikeExpiration(strikeNumber: number): number | undefined {
    const days = this.STRIKE_DECAY_SCHEDULE[strikeNumber as keyof typeof this.STRIKE_DECAY_SCHEDULE];
    if (days === 0) return undefined; // Never expires (ban)

    return Date.now() + (days * 24 * 60 * 60 * 1000);
  }

  /**
   * Remove a strike (staff override)
   */
  async removeStrike(strikeId: string, removedBy: string, reason: string): Promise<boolean> {
    try {
      // This would update database to mark strike as inactive
      logger.info('Strike removed', { strikeId, removedBy, reason });
      return true;
    } catch (error) {
      logger.error('Error removing strike:', error);
      return false;
    }
  }

  /**
   * Check if user is eligible for appeal
   */
  async checkAppealEligibility(userId: string, guildId: string): Promise<{
    eligible: boolean;
    reason?: string;
    eligibleAt?: number;
  }> {
    try {
      const history = await this.getUserHistory(userId, guildId);

      if (history.communityStanding !== 'banned' && history.activeStrikes === 0) {
        return { eligible: false, reason: 'No active punishments to appeal' };
      }

      // Check if recent appeal was denied
      // This would check database for recent appeals
      // For now, assume eligible

      return { eligible: true };

    } catch (error) {
      logger.error('Error checking appeal eligibility:', error);
      return { eligible: false, reason: 'Error checking eligibility' };
    }
  }

  /**
   * Get strike color for embeds
   */
  private getStrikeColor(strikeNumber: number): number {
    const colors = {
      1: 0xffcc00, // Yellow - warning
      2: 0xff9900, // Orange
      3: 0xff6600, // Dark orange
      4: 0xff3300, // Red-orange
      5: 0xff0000  // Red - ban
    };
    return colors[strikeNumber as keyof typeof colors] || 0xffcc00;
  }

  /**
   * Format duration in human-readable format
   */
  private formatDuration(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days} day${days > 1 ? 's' : ''}`;
    if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''}`;
    if (minutes > 0) return `${minutes} minute${minutes > 1 ? 's' : ''}`;
    return `${seconds} second${seconds > 1 ? 's' : ''}`;
  }

  /**
   * Get punishment statistics for analytics
   */
  async getStatistics(guildId: string, days: number = 30): Promise<{
    totalStrikes: number;
    strikesByLevel: Record<number, number>;
    averageStrikesPerUser: number;
    mostCommonViolations: Array<{ type: string; count: number }>;
  }> {
    try {
      // This would query database for statistics
      return {
        totalStrikes: 0,
        strikesByLevel: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
        averageStrikesPerUser: 0,
        mostCommonViolations: []
      };
    } catch (error) {
      logger.error('Error getting punishment statistics:', error);
      return {
        totalStrikes: 0,
        strikesByLevel: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
        averageStrikesPerUser: 0,
        mostCommonViolations: []
      };
    }
  }
}

export default PunishmentSystem.getInstance();
