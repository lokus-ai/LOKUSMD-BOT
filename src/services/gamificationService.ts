/**
 * Gamification Service
 * XP, Levels, and User Progression Management
 */

import { GuildMember, VoiceState, Message } from 'discord.js';
import { UserModel } from '../database/models/user';
import { query, insert, update } from '../database/utils';
import { cacheService } from '../database/cache';
import { User, UserEngagement } from '../database/models';
import { logger } from '../utils/logger';

// XP Configuration
export const XP_CONFIG = {
  MESSAGE_MIN: 15,
  MESSAGE_MAX: 25,
  REACTION_RECEIVED: 5,
  VOICE_PER_MINUTE: 10,
  EVENT_ATTENDANCE: { MIN: 100, MAX: 500 },
  HELPFUL_ACTION: { MIN: 50, MAX: 200 },
  SOLUTION_MARKED: 100,
  TICKET_HELPED: 75,

  // Anti-spam settings
  MESSAGE_COOLDOWN: 60, // seconds between XP gains from messages

  // Level calculation: Level = floor(sqrt(XP / 100))
  // XP needed for level N = 100 * N^2
  LEVEL_FORMULA_DIVISOR: 100,
};

// Cooldown tracking
const xpCooldowns = new Map<string, number>();

export class GamificationService {
  /**
   * Award XP for sending a message
   */
  static async awardMessageXP(userId: string, guildId: string): Promise<{ awarded: boolean; xp?: number; levelUp?: boolean; newLevel?: number }> {
    try {
      // Check cooldown
      const cooldownKey = `${userId}-message`;
      const lastAward = xpCooldowns.get(cooldownKey) || 0;
      const now = Date.now();

      if (now - lastAward < XP_CONFIG.MESSAGE_COOLDOWN * 1000) {
        return { awarded: false };
      }

      // Random XP between min and max
      const xp = Math.floor(Math.random() * (XP_CONFIG.MESSAGE_MAX - XP_CONFIG.MESSAGE_MIN + 1)) + XP_CONFIG.MESSAGE_MIN;

      // Update cooldown
      xpCooldowns.set(cooldownKey, now);

      // Award XP
      const result = await this.addXP(userId, xp, 'message_sent');

      return {
        awarded: true,
        xp,
        ...result
      };
    } catch (error) {
      logger.error('Error awarding message XP:', error);
      return { awarded: false };
    }
  }

  /**
   * Award XP for receiving a reaction
   */
  static async awardReactionXP(userId: string): Promise<{ awarded: boolean; xp?: number }> {
    try {
      const xp = XP_CONFIG.REACTION_RECEIVED;
      await this.addXP(userId, xp, 'reaction_received');

      return { awarded: true, xp };
    } catch (error) {
      logger.error('Error awarding reaction XP:', error);
      return { awarded: false };
    }
  }

  /**
   * Calculate and award XP for voice chat time
   */
  static async awardVoiceXP(userId: string, minutes: number): Promise<{ awarded: boolean; xp?: number }> {
    try {
      const xp = Math.floor(minutes * XP_CONFIG.VOICE_PER_MINUTE);
      await this.addXP(userId, xp, 'voice_chat');

      return { awarded: true, xp };
    } catch (error) {
      logger.error('Error awarding voice XP:', error);
      return { awarded: false };
    }
  }

  /**
   * Award XP for event attendance
   */
  static async awardEventXP(userId: string, eventImportance: 'minor' | 'regular' | 'major'): Promise<{ awarded: boolean; xp?: number }> {
    try {
      let xp: number;

      switch (eventImportance) {
        case 'minor':
          xp = XP_CONFIG.EVENT_ATTENDANCE.MIN;
          break;
        case 'major':
          xp = XP_CONFIG.EVENT_ATTENDANCE.MAX;
          break;
        default:
          xp = Math.floor((XP_CONFIG.EVENT_ATTENDANCE.MIN + XP_CONFIG.EVENT_ATTENDANCE.MAX) / 2);
      }

      await this.addXP(userId, xp, 'event_attendance');

      return { awarded: true, xp };
    } catch (error) {
      logger.error('Error awarding event XP:', error);
      return { awarded: false };
    }
  }

  /**
   * Award XP for helpful actions (solution marked, ticket helped, etc.)
   */
  static async awardHelpfulXP(userId: string, actionType: 'solution' | 'ticket' | 'other', value?: number): Promise<{ awarded: boolean; xp?: number }> {
    try {
      let xp: number;

      switch (actionType) {
        case 'solution':
          xp = XP_CONFIG.SOLUTION_MARKED;
          break;
        case 'ticket':
          xp = XP_CONFIG.TICKET_HELPED;
          break;
        default:
          xp = value || Math.floor((XP_CONFIG.HELPFUL_ACTION.MIN + XP_CONFIG.HELPFUL_ACTION.MAX) / 2);
      }

      await this.addXP(userId, xp, `helpful_${actionType}`);

      return { awarded: true, xp };
    } catch (error) {
      logger.error('Error awarding helpful XP:', error);
      return { awarded: false };
    }
  }

  /**
   * Add XP to user and check for level up
   */
  static async addXP(discordId: string, xp: number, reason: string): Promise<{ levelUp: boolean; newLevel?: number; oldLevel?: number }> {
    try {
      // Get or create user
      let user = await UserModel.getByDiscordId(discordId);

      if (!user) {
        throw new Error('User not found');
      }

      const oldXP = user.xp;
      const oldLevel = user.level;
      const newXP = oldXP + xp;
      const newLevel = this.calculateLevel(newXP);

      // Update user XP and level
      await update('users')
        .set({
          xp: newXP,
          level: newLevel,
          last_active: new Date()
        })
        .where('discord_id', '=', discordId)
        .execute();

      // Update daily engagement
      await this.updateDailyEngagement(user.id, { xp_gained: xp });

      // Invalidate cache
      await cacheService.invalidateUserProfile(discordId);

      // Check for level up
      const levelUp = newLevel > oldLevel;

      if (levelUp) {
        logger.info(`User ${discordId} leveled up from ${oldLevel} to ${newLevel}`);
      }

      return {
        levelUp,
        newLevel,
        oldLevel
      };
    } catch (error) {
      logger.error('Error adding XP:', error);
      return { levelUp: false };
    }
  }

  /**
   * Calculate level from XP
   * Formula: Level = floor(sqrt(XP / 100))
   */
  static calculateLevel(xp: number): number {
    return Math.floor(Math.sqrt(xp / XP_CONFIG.LEVEL_FORMULA_DIVISOR));
  }

  /**
   * Calculate XP needed for a specific level
   * Formula: XP = 100 * Level^2
   */
  static calculateXPForLevel(level: number): number {
    return XP_CONFIG.LEVEL_FORMULA_DIVISOR * level * level;
  }

  /**
   * Calculate XP progress to next level
   */
  static calculateLevelProgress(currentXP: number): {
    currentLevel: number;
    nextLevel: number;
    currentLevelXP: number;
    nextLevelXP: number;
    progressXP: number;
    progressPercent: number;
  } {
    const currentLevel = this.calculateLevel(currentXP);
    const nextLevel = currentLevel + 1;
    const currentLevelXP = this.calculateXPForLevel(currentLevel);
    const nextLevelXP = this.calculateXPForLevel(nextLevel);
    const progressXP = currentXP - currentLevelXP;
    const requiredXP = nextLevelXP - currentLevelXP;
    const progressPercent = Math.floor((progressXP / requiredXP) * 100);

    return {
      currentLevel,
      nextLevel,
      currentLevelXP,
      nextLevelXP,
      progressXP,
      progressPercent
    };
  }

  /**
   * Get user's rank by XP
   */
  static async getUserRank(userId: number): Promise<number> {
    try {
      const result = await query('users')
        .select('COUNT(*) + 1 as rank')
        .where('xp', '>', function() {
          this.select('xp')
            .from('users')
            .where('id', '=', userId);
        })
        .executeOne<{ rank: number }>();

      return result?.rank || 0;
    } catch (error) {
      logger.error('Error getting user rank:', error);
      return 0;
    }
  }

  /**
   * Get leaderboard by type
   */
  static async getLeaderboard(
    type: 'xp' | 'coins' | 'reputation',
    limit: number = 10
  ): Promise<Array<{ user: User; rank: number }>> {
    try {
      let sortField: string;

      switch (type) {
        case 'xp':
          sortField = 'xp';
          break;
        case 'coins':
          sortField = 'coins';
          break;
        case 'reputation':
          sortField = 'reputation_score';
          break;
        default:
          sortField = 'xp';
      }

      const users = await query('users')
        .orderBy(sortField, 'DESC')
        .orderBy('level', 'DESC')
        .limit(limit)
        .execute<User>();

      return users.map((user, index) => ({
        user,
        rank: index + 1
      }));
    } catch (error) {
      logger.error('Error getting leaderboard:', error);
      return [];
    }
  }

  /**
   * Update daily engagement stats
   */
  static async updateDailyEngagement(
    userId: number,
    data: {
      messages_sent?: number;
      reactions_given?: number;
      reactions_received?: number;
      voice_minutes?: number;
      helpful_actions?: number;
      solutions_provided?: number;
      tickets_helped?: number;
      xp_gained?: number;
    }
  ): Promise<void> {
    try {
      const today = new Date().toISOString().split('T')[0];

      // Check if engagement record exists for today
      const existing = await query('user_engagement')
        .where('user_id', '=', userId)
        .where('date', '=', today)
        .executeOne<UserEngagement>();

      if (existing) {
        // Update existing record
        const updates: any = {};

        if (data.messages_sent) updates.messages_sent = existing.messages_sent + data.messages_sent;
        if (data.reactions_given) updates.reactions_given = existing.reactions_given + data.reactions_given;
        if (data.reactions_received) updates.reactions_received = existing.reactions_received + data.reactions_received;
        if (data.voice_minutes) updates.voice_minutes = existing.voice_minutes + data.voice_minutes;
        if (data.helpful_actions) updates.helpful_actions = existing.helpful_actions + data.helpful_actions;
        if (data.solutions_provided) updates.solutions_provided = existing.solutions_provided + data.solutions_provided;
        if (data.tickets_helped) updates.tickets_helped = existing.tickets_helped + data.tickets_helped;

        await update('user_engagement')
          .set(updates)
          .where('id', '=', existing.id)
          .execute();
      } else {
        // Create new record
        await insert('user_engagement')
          .data({
            user_id: userId,
            date: today,
            messages_sent: data.messages_sent || 0,
            reactions_given: data.reactions_given || 0,
            reactions_received: data.reactions_received || 0,
            voice_minutes: data.voice_minutes || 0,
            helpful_actions: data.helpful_actions || 0,
            solutions_provided: data.solutions_provided || 0,
            tickets_helped: data.tickets_helped || 0,
            daily_score: 0
          })
          .execute();
      }
    } catch (error) {
      logger.error('Error updating daily engagement:', error);
    }
  }

  /**
   * Track message activity
   */
  static async trackMessage(userId: string): Promise<void> {
    try {
      const user = await UserModel.getByDiscordId(userId);
      if (!user) return;

      await update('users')
        .set({
          total_messages: user.total_messages + 1,
          last_active: new Date()
        })
        .where('id', '=', user.id)
        .execute();

      await this.updateDailyEngagement(user.id, { messages_sent: 1 });
      await cacheService.invalidateUserProfile(userId);
    } catch (error) {
      logger.error('Error tracking message:', error);
    }
  }

  /**
   * Track voice activity (called when user disconnects)
   */
  static async trackVoiceActivity(userId: string, minutes: number): Promise<void> {
    try {
      const user = await UserModel.getByDiscordId(userId);
      if (!user) return;

      await update('users')
        .set({
          voice_minutes: user.voice_minutes + minutes,
          last_active: new Date()
        })
        .where('id', '=', user.id)
        .execute();

      await this.updateDailyEngagement(user.id, { voice_minutes: minutes });
      await cacheService.invalidateUserProfile(userId);
    } catch (error) {
      logger.error('Error tracking voice activity:', error);
    }
  }

  /**
   * Track helpful action
   */
  static async trackHelpfulAction(userId: string): Promise<void> {
    try {
      const user = await UserModel.getByDiscordId(userId);
      if (!user) return;

      await update('users')
        .set({
          helpful_messages: user.helpful_messages + 1,
          last_active: new Date()
        })
        .where('id', '=', user.id)
        .execute();

      await this.updateDailyEngagement(user.id, { helpful_actions: 1 });
      await cacheService.invalidateUserProfile(userId);
    } catch (error) {
      logger.error('Error tracking helpful action:', error);
    }
  }

  /**
   * Track solution marked
   */
  static async trackSolutionMarked(userId: string): Promise<void> {
    try {
      const user = await UserModel.getByDiscordId(userId);
      if (!user) return;

      await update('users')
        .set({
          solutions_marked: user.solutions_marked + 1,
          helpful_messages: user.helpful_messages + 1,
          last_active: new Date()
        })
        .where('id', '=', user.id)
        .execute();

      await this.updateDailyEngagement(user.id, {
        solutions_provided: 1,
        helpful_actions: 1
      });

      await cacheService.invalidateUserProfile(userId);
    } catch (error) {
      logger.error('Error tracking solution marked:', error);
    }
  }
}

// Voice activity tracking
const voiceJoinTimes = new Map<string, number>();

/**
 * Handle voice state updates for XP tracking
 */
export async function handleVoiceStateUpdate(oldState: VoiceState, newState: VoiceState): Promise<void> {
  try {
    const userId = newState.member?.user.id;
    if (!userId || newState.member?.user.bot) return;

    // User joined voice channel
    if (!oldState.channelId && newState.channelId) {
      voiceJoinTimes.set(userId, Date.now());
    }

    // User left voice channel
    if (oldState.channelId && !newState.channelId) {
      const joinTime = voiceJoinTimes.get(userId);
      if (joinTime) {
        const duration = Date.now() - joinTime;
        const minutes = Math.floor(duration / 60000);

        if (minutes > 0) {
          // Track voice activity
          await GamificationService.trackVoiceActivity(userId, minutes);

          // Award XP
          await GamificationService.awardVoiceXP(userId, minutes);
        }

        voiceJoinTimes.delete(userId);
      }
    }
  } catch (error) {
    logger.error('Error handling voice state update:', error);
  }
}

/**
 * Handle message for XP tracking
 */
export async function handleMessageForXP(message: Message): Promise<void> {
  try {
    if (message.author.bot) return;

    // Track message
    await GamificationService.trackMessage(message.author.id);

    // Award XP
    const result = await GamificationService.awardMessageXP(message.author.id, message.guildId || '');

    // Notify on level up
    if (result.levelUp && result.newLevel) {
      const user = await UserModel.getByDiscordId(message.author.id);
      if (user) {
        const coinsReward = 100; // 100 coins per level
        await update('users')
          .set({ coins: user.coins + coinsReward })
          .where('id', '=', user.id)
          .execute();

        // Send level up notification
        try {
          await message.reply({
            content: `Congratulations! You've reached **Level ${result.newLevel}**! You earned **${coinsReward} Lokus Coins**!`
          });
        } catch (error) {
          // Ignore if can't send message
        }
      }
    }
  } catch (error) {
    logger.error('Error handling message for XP:', error);
  }
}
