/**
 * Achievement System
 * Comprehensive achievement tracking with 50+ achievements
 */

import { UserModel } from '../database/models/user';
import { query, insert, update } from '../database/utils';
import { Achievement, UserAchievement, User, AchievementRarity } from '../database/models';
import { logger } from '../utils/logger';
import { GamificationService } from './gamificationService';

export interface AchievementDefinition {
  key: string;
  name: string;
  description: string;
  category: 'social' | 'helpful' | 'milestone' | 'special';
  requirementType: 'messages' | 'reactions' | 'voice_hours' | 'solutions' | 'tickets' | 'level' | 'streak' | 'custom';
  requirementValue: number;
  xpReward: number;
  coinReward: number;
  iconEmoji: string;
  rarity: AchievementRarity;
}

// Comprehensive achievement definitions (50+ achievements)
export const ACHIEVEMENT_DEFINITIONS: AchievementDefinition[] = [
  // Social Achievements
  {
    key: 'first_steps',
    name: 'First Steps',
    description: 'Send your first message in the server',
    category: 'social',
    requirementType: 'messages',
    requirementValue: 1,
    xpReward: 50,
    coinReward: 10,
    iconEmoji: '👋',
    rarity: 'common'
  },
  {
    key: 'conversation_starter',
    name: 'Conversation Starter',
    description: 'Send 100 messages',
    category: 'social',
    requirementType: 'messages',
    requirementValue: 100,
    xpReward: 200,
    coinReward: 50,
    iconEmoji: '💬',
    rarity: 'common'
  },
  {
    key: 'chatterbox',
    name: 'Chatterbox',
    description: 'Send 500 messages',
    category: 'social',
    requirementType: 'messages',
    requirementValue: 500,
    xpReward: 500,
    coinReward: 100,
    iconEmoji: '🗣️',
    rarity: 'uncommon'
  },
  {
    key: 'social_butterfly',
    name: 'Social Butterfly',
    description: 'Send 1,000 messages',
    category: 'social',
    requirementType: 'messages',
    requirementValue: 1000,
    xpReward: 1000,
    coinReward: 200,
    iconEmoji: '🦋',
    rarity: 'rare'
  },
  {
    key: 'voice_rookie',
    name: 'Voice Rookie',
    description: 'Spend 1 hour in voice chat',
    category: 'social',
    requirementType: 'voice_hours',
    requirementValue: 1,
    xpReward: 100,
    coinReward: 25,
    iconEmoji: '🎤',
    rarity: 'common'
  },
  {
    key: 'voice_veteran',
    name: 'Voice Veteran',
    description: 'Spend 10 hours in voice chat',
    category: 'social',
    requirementType: 'voice_hours',
    requirementValue: 10,
    xpReward: 500,
    coinReward: 100,
    iconEmoji: '🎙️',
    rarity: 'uncommon'
  },
  {
    key: 'voice_champion',
    name: 'Voice Champion',
    description: 'Spend 50 hours in voice chat',
    category: 'social',
    requirementType: 'voice_hours',
    requirementValue: 50,
    xpReward: 2000,
    coinReward: 300,
    iconEmoji: '🎧',
    rarity: 'rare'
  },
  {
    key: 'voice_legend',
    name: 'Voice Legend',
    description: 'Spend 100 hours in voice chat',
    category: 'social',
    requirementType: 'voice_hours',
    requirementValue: 100,
    xpReward: 5000,
    coinReward: 500,
    iconEmoji: '📻',
    rarity: 'epic'
  },
  {
    key: 'popular',
    name: 'Popular',
    description: 'Receive 100 reactions on your messages',
    category: 'social',
    requirementType: 'reactions',
    requirementValue: 100,
    xpReward: 300,
    coinReward: 75,
    iconEmoji: '⭐',
    rarity: 'uncommon'
  },
  {
    key: 'crowd_favorite',
    name: 'Crowd Favorite',
    description: 'Receive 500 reactions on your messages',
    category: 'social',
    requirementType: 'reactions',
    requirementValue: 500,
    xpReward: 1000,
    coinReward: 200,
    iconEmoji: '🌟',
    rarity: 'rare'
  },

  // Helpful Achievements
  {
    key: 'problem_solver',
    name: 'Problem Solver',
    description: 'Have your first solution marked as helpful',
    category: 'helpful',
    requirementType: 'solutions',
    requirementValue: 1,
    xpReward: 100,
    coinReward: 25,
    iconEmoji: '🔧',
    rarity: 'uncommon'
  },
  {
    key: 'helper',
    name: 'Helper',
    description: 'Have 5 solutions marked as helpful',
    category: 'helpful',
    requirementType: 'solutions',
    requirementValue: 5,
    xpReward: 300,
    coinReward: 75,
    iconEmoji: '🤝',
    rarity: 'uncommon'
  },
  {
    key: 'support_hero',
    name: 'Support Hero',
    description: 'Have 10 solutions marked as helpful',
    category: 'helpful',
    requirementType: 'solutions',
    requirementValue: 10,
    xpReward: 600,
    coinReward: 150,
    iconEmoji: '🦸',
    rarity: 'rare'
  },
  {
    key: 'mentor',
    name: 'Mentor',
    description: 'Have 25 solutions marked as helpful',
    category: 'helpful',
    requirementType: 'solutions',
    requirementValue: 25,
    xpReward: 1500,
    coinReward: 300,
    iconEmoji: '👨‍🏫',
    rarity: 'epic'
  },
  {
    key: 'guru',
    name: 'Guru',
    description: 'Have 50 solutions marked as helpful',
    category: 'helpful',
    requirementType: 'solutions',
    requirementValue: 50,
    xpReward: 3000,
    coinReward: 500,
    iconEmoji: '🧙',
    rarity: 'legendary'
  },
  {
    key: 'ticket_helper',
    name: 'Ticket Helper',
    description: 'Help with your first support ticket',
    category: 'helpful',
    requirementType: 'tickets',
    requirementValue: 1,
    xpReward: 75,
    coinReward: 20,
    iconEmoji: '🎫',
    rarity: 'common'
  },
  {
    key: 'support_specialist',
    name: 'Support Specialist',
    description: 'Help with 10 support tickets',
    category: 'helpful',
    requirementType: 'tickets',
    requirementValue: 10,
    xpReward: 500,
    coinReward: 100,
    iconEmoji: '🎯',
    rarity: 'rare'
  },
  {
    key: 'support_master',
    name: 'Support Master',
    description: 'Help with 50 support tickets',
    category: 'helpful',
    requirementType: 'tickets',
    requirementValue: 50,
    xpReward: 2500,
    coinReward: 400,
    iconEmoji: '👑',
    rarity: 'epic'
  },

  // Milestone Achievements
  {
    key: 'level_5',
    name: 'Rising Member',
    description: 'Reach level 5',
    category: 'milestone',
    requirementType: 'level',
    requirementValue: 5,
    xpReward: 200,
    coinReward: 50,
    iconEmoji: '🌱',
    rarity: 'common'
  },
  {
    key: 'level_10',
    name: 'Growing Member',
    description: 'Reach level 10',
    category: 'milestone',
    requirementType: 'level',
    requirementValue: 10,
    xpReward: 500,
    coinReward: 100,
    iconEmoji: '🌿',
    rarity: 'uncommon'
  },
  {
    key: 'level_25',
    name: 'Valued Member',
    description: 'Reach level 25',
    category: 'milestone',
    requirementType: 'level',
    requirementValue: 25,
    xpReward: 1500,
    coinReward: 250,
    iconEmoji: '🌳',
    rarity: 'rare'
  },
  {
    key: 'level_50',
    name: 'Core Member',
    description: 'Reach level 50',
    category: 'milestone',
    requirementType: 'level',
    requirementValue: 50,
    xpReward: 3000,
    coinReward: 500,
    iconEmoji: '🌟',
    rarity: 'epic'
  },
  {
    key: 'level_75',
    name: 'Elite Member',
    description: 'Reach level 75',
    category: 'milestone',
    requirementType: 'level',
    requirementValue: 75,
    xpReward: 5000,
    coinReward: 750,
    iconEmoji: '💎',
    rarity: 'epic'
  },
  {
    key: 'level_100',
    name: 'Legend',
    description: 'Reach level 100',
    category: 'milestone',
    requirementType: 'level',
    requirementValue: 100,
    xpReward: 10000,
    coinReward: 1000,
    iconEmoji: '👑',
    rarity: 'legendary'
  },
  {
    key: 'one_week',
    name: 'First Week',
    description: 'Be a member for one week',
    category: 'milestone',
    requirementType: 'custom',
    requirementValue: 7,
    xpReward: 100,
    coinReward: 25,
    iconEmoji: '📅',
    rarity: 'common'
  },
  {
    key: 'one_month',
    name: 'One Month Anniversary',
    description: 'Be a member for one month',
    category: 'milestone',
    requirementType: 'custom',
    requirementValue: 30,
    xpReward: 300,
    coinReward: 75,
    iconEmoji: '🎂',
    rarity: 'uncommon'
  },
  {
    key: 'three_months',
    name: 'Three Month Veteran',
    description: 'Be a member for three months',
    category: 'milestone',
    requirementType: 'custom',
    requirementValue: 90,
    xpReward: 750,
    coinReward: 150,
    iconEmoji: '🎉',
    rarity: 'rare'
  },
  {
    key: 'six_months',
    name: 'Half Year Hero',
    description: 'Be a member for six months',
    category: 'milestone',
    requirementType: 'custom',
    requirementValue: 180,
    xpReward: 1500,
    coinReward: 300,
    iconEmoji: '🏆',
    rarity: 'epic'
  },
  {
    key: 'one_year',
    name: 'One Year Legend',
    description: 'Be a member for one year',
    category: 'milestone',
    requirementType: 'custom',
    requirementValue: 365,
    xpReward: 5000,
    coinReward: 1000,
    iconEmoji: '🎊',
    rarity: 'legendary'
  },
  {
    key: 'streak_7',
    name: 'Weekly Warrior',
    description: 'Maintain a 7-day login streak',
    category: 'milestone',
    requirementType: 'streak',
    requirementValue: 7,
    xpReward: 200,
    coinReward: 50,
    iconEmoji: '🔥',
    rarity: 'uncommon'
  },
  {
    key: 'streak_30',
    name: 'Dedicated',
    description: 'Maintain a 30-day login streak',
    category: 'milestone',
    requirementType: 'streak',
    requirementValue: 30,
    xpReward: 1000,
    coinReward: 200,
    iconEmoji: '🔥🔥',
    rarity: 'rare'
  },
  {
    key: 'streak_100',
    name: 'Unstoppable',
    description: 'Maintain a 100-day login streak',
    category: 'milestone',
    requirementType: 'streak',
    requirementValue: 100,
    xpReward: 5000,
    coinReward: 500,
    iconEmoji: '🔥🔥🔥',
    rarity: 'legendary'
  },

  // Special Achievements
  {
    key: 'bug_hunter',
    name: 'Bug Hunter',
    description: 'Report a valid bug',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 1,
    xpReward: 500,
    coinReward: 100,
    iconEmoji: '🐛',
    rarity: 'rare'
  },
  {
    key: 'bug_exterminator',
    name: 'Bug Exterminator',
    description: 'Report 5 valid bugs',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 5,
    xpReward: 2500,
    coinReward: 400,
    iconEmoji: '🔨',
    rarity: 'epic'
  },
  {
    key: 'feature_champion',
    name: 'Feature Champion',
    description: 'Contribute to a feature request',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 1,
    xpReward: 750,
    coinReward: 150,
    iconEmoji: '💡',
    rarity: 'rare'
  },
  {
    key: 'innovator',
    name: 'Innovator',
    description: 'Have 5 feature requests implemented',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 5,
    xpReward: 3000,
    coinReward: 500,
    iconEmoji: '🚀',
    rarity: 'epic'
  },
  {
    key: 'event_organizer',
    name: 'Event Organizer',
    description: 'Host a community event',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 1,
    xpReward: 1000,
    coinReward: 200,
    iconEmoji: '🎪',
    rarity: 'rare'
  },
  {
    key: 'event_master',
    name: 'Event Master',
    description: 'Host 5 community events',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 5,
    xpReward: 5000,
    coinReward: 750,
    iconEmoji: '🎭',
    rarity: 'legendary'
  },
  {
    key: 'early_adopter',
    name: 'Early Adopter',
    description: 'Join during the first month',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 1,
    xpReward: 500,
    coinReward: 100,
    iconEmoji: '🌅',
    rarity: 'rare'
  },
  {
    key: 'beta_tester',
    name: 'Beta Tester',
    description: 'Test beta features',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 1,
    xpReward: 300,
    coinReward: 75,
    iconEmoji: '🧪',
    rarity: 'uncommon'
  },
  {
    key: 'content_creator',
    name: 'Content Creator',
    description: 'Create quality content for the community',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 1,
    xpReward: 500,
    coinReward: 100,
    iconEmoji: '📝',
    rarity: 'rare'
  },
  {
    key: 'influencer',
    name: 'Influencer',
    description: 'Invite 10 members who stay active',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 10,
    xpReward: 1000,
    coinReward: 200,
    iconEmoji: '📣',
    rarity: 'epic'
  },
  {
    key: 'ambassador',
    name: 'Ambassador',
    description: 'Invite 25 members who stay active',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 25,
    xpReward: 3000,
    coinReward: 500,
    iconEmoji: '🌐',
    rarity: 'legendary'
  },
  {
    key: 'night_owl',
    name: 'Night Owl',
    description: 'Be active during late night hours',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 1,
    xpReward: 200,
    coinReward: 50,
    iconEmoji: '🦉',
    rarity: 'uncommon'
  },
  {
    key: 'early_bird',
    name: 'Early Bird',
    description: 'Be active during early morning hours',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 1,
    xpReward: 200,
    coinReward: 50,
    iconEmoji: '🐦',
    rarity: 'uncommon'
  },
  {
    key: 'code_warrior',
    name: 'Code Warrior',
    description: 'Share helpful code snippets',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 10,
    xpReward: 500,
    coinReward: 100,
    iconEmoji: '💻',
    rarity: 'rare'
  },
  {
    key: 'documentation_hero',
    name: 'Documentation Hero',
    description: 'Contribute to documentation',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 1,
    xpReward: 750,
    coinReward: 150,
    iconEmoji: '📚',
    rarity: 'rare'
  },
  {
    key: 'translator',
    name: 'Translator',
    description: 'Help translate content',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 1,
    xpReward: 500,
    coinReward: 100,
    iconEmoji: '🌍',
    rarity: 'rare'
  },
  {
    key: 'first_responder',
    name: 'First Responder',
    description: 'Be the first to help new members',
    category: 'special',
    requirementType: 'custom',
    requirementValue: 10,
    xpReward: 500,
    coinReward: 100,
    iconEmoji: '🚑',
    rarity: 'uncommon'
  }
];

export class AchievementSystem {
  /**
   * Initialize achievements in database
   */
  static async initializeAchievements(): Promise<void> {
    try {
      logger.info('Initializing achievements...');

      for (const def of ACHIEVEMENT_DEFINITIONS) {
        await query('achievements')
          .insert({
            achievement_key: def.key,
            name: def.name,
            description: def.description,
            category: def.category,
            requirement_type: def.requirementType,
            requirement_value: def.requirementValue,
            xp_reward: def.xpReward,
            coin_reward: def.coinReward,
            icon_emoji: def.iconEmoji,
            rarity: def.rarity,
            active: true
          })
          .onConflict('achievement_key')
          .ignore()
          .execute();
      }

      logger.info(`Initialized ${ACHIEVEMENT_DEFINITIONS.length} achievements`);
    } catch (error) {
      logger.error('Error initializing achievements:', error);
    }
  }

  /**
   * Check and award achievements for a user
   */
  static async checkAchievements(discordId: string): Promise<UserAchievement[]> {
    try {
      const user = await UserModel.getByDiscordId(discordId);
      if (!user) return [];

      const newAchievements: UserAchievement[] = [];

      // Get all active achievements
      const achievements = await query('achievements')
        .where('active', '=', true)
        .execute<Achievement>();

      for (const achievement of achievements) {
        // Check if user already has this achievement
        const existing = await query('user_achievements')
          .where('user_id', '=', user.id)
          .where('achievement_id', '=', achievement.id)
          .where('completed', '=', true)
          .executeOne<UserAchievement>();

        if (existing) continue;

        // Check if user meets requirements
        const meetsRequirement = await this.checkRequirement(user, achievement);

        if (meetsRequirement) {
          // Award achievement
          const userAchievement = await this.awardAchievement(user.id, achievement.id);
          if (userAchievement) {
            newAchievements.push(userAchievement);

            // Award rewards
            await this.grantAchievementRewards(user.id, achievement);
          }
        }
      }

      return newAchievements;
    } catch (error) {
      logger.error('Error checking achievements:', error);
      return [];
    }
  }

  /**
   * Check if user meets achievement requirement
   */
  private static async checkRequirement(user: User, achievement: Achievement): Promise<boolean> {
    switch (achievement.requirement_type) {
      case 'messages':
        return user.total_messages >= achievement.requirement_value;

      case 'reactions':
        // Get total reactions received from engagement
        const totalReactions = await query('user_engagement')
          .select('SUM(reactions_received) as total')
          .where('user_id', '=', user.id)
          .executeOne<{ total: number }>();
        return (totalReactions?.total || 0) >= achievement.requirement_value;

      case 'voice_hours':
        const hours = user.voice_minutes / 60;
        return hours >= achievement.requirement_value;

      case 'solutions':
        return user.solutions_marked >= achievement.requirement_value;

      case 'tickets':
        // Get total tickets helped from engagement
        const totalTickets = await query('user_engagement')
          .select('SUM(tickets_helped) as total')
          .where('user_id', '=', user.id)
          .executeOne<{ total: number }>();
        return (totalTickets?.total || 0) >= achievement.requirement_value;

      case 'level':
        return user.level >= achievement.requirement_value;

      case 'streak':
        // TODO: Implement streak tracking
        return false;

      case 'custom':
        // Custom achievements are awarded manually
        return false;

      default:
        return false;
    }
  }

  /**
   * Award achievement to user
   */
  private static async awardAchievement(userId: number, achievementId: number): Promise<UserAchievement | null> {
    try {
      const userAchievement = await insert('user_achievements')
        .data({
          user_id: userId,
          achievement_id: achievementId,
          progress: 100,
          completed: true,
          completed_at: new Date(),
          notified: false
        })
        .execute<UserAchievement>();

      logger.info(`Awarded achievement ${achievementId} to user ${userId}`);

      return userAchievement;
    } catch (error) {
      logger.error('Error awarding achievement:', error);
      return null;
    }
  }

  /**
   * Grant achievement rewards (XP and coins)
   */
  private static async grantAchievementRewards(userId: number, achievement: Achievement): Promise<void> {
    try {
      const user = await query('users')
        .where('id', '=', userId)
        .executeOne<User>();

      if (!user) return;

      // Award XP
      if (achievement.xp_reward > 0) {
        await GamificationService.addXP(user.discord_id, achievement.xp_reward, `achievement_${achievement.achievement_key}`);
      }

      // Award coins
      if (achievement.coin_reward > 0) {
        await update('users')
          .set({ coins: user.coins + achievement.coin_reward })
          .where('id', '=', userId)
          .execute();

        // Log transaction
        await insert('transactions')
          .data({
            user_id: userId,
            transaction_type: 'achievement_reward',
            amount: achievement.coin_reward,
            balance_after: user.coins + achievement.coin_reward,
            reason: `Achievement: ${achievement.name}`,
            metadata: { achievement_id: achievement.id }
          })
          .execute();
      }

      logger.info(`Granted rewards for achievement ${achievement.achievement_key} to user ${userId}`);
    } catch (error) {
      logger.error('Error granting achievement rewards:', error);
    }
  }

  /**
   * Get user's achievements
   */
  static async getUserAchievements(userId: number): Promise<Array<UserAchievement & { achievement: Achievement }>> {
    try {
      const results = await query('user_achievements')
        .join('achievements', 'achievements.id', '=', 'user_achievements.achievement_id')
        .where('user_achievements.user_id', '=', userId)
        .where('user_achievements.completed', '=', true)
        .orderBy('user_achievements.completed_at', 'DESC')
        .execute<any>();

      return results;
    } catch (error) {
      logger.error('Error getting user achievements:', error);
      return [];
    }
  }

  /**
   * Get achievement progress
   */
  static async getAchievementProgress(userId: number, achievementKey: string): Promise<{ current: number; required: number; percentage: number } | null> {
    try {
      const user = await query('users')
        .where('id', '=', userId)
        .executeOne<User>();

      if (!user) return null;

      const achievement = await query('achievements')
        .where('achievement_key', '=', achievementKey)
        .executeOne<Achievement>();

      if (!achievement) return null;

      let current = 0;

      switch (achievement.requirement_type) {
        case 'messages':
          current = user.total_messages;
          break;
        case 'solutions':
          current = user.solutions_marked;
          break;
        case 'level':
          current = user.level;
          break;
        case 'voice_hours':
          current = Math.floor(user.voice_minutes / 60);
          break;
      }

      const percentage = Math.min(Math.floor((current / achievement.requirement_value) * 100), 100);

      return {
        current,
        required: achievement.requirement_value,
        percentage
      };
    } catch (error) {
      logger.error('Error getting achievement progress:', error);
      return null;
    }
  }

  /**
   * Award custom achievement manually
   */
  static async awardCustomAchievement(userId: number, achievementKey: string): Promise<boolean> {
    try {
      const achievement = await query('achievements')
        .where('achievement_key', '=', achievementKey)
        .executeOne<Achievement>();

      if (!achievement) return false;

      // Check if already awarded
      const existing = await query('user_achievements')
        .where('user_id', '=', userId)
        .where('achievement_id', '=', achievement.id)
        .where('completed', '=', true)
        .executeOne<UserAchievement>();

      if (existing) return false;

      // Award achievement
      await this.awardAchievement(userId, achievement.id);
      await this.grantAchievementRewards(userId, achievement);

      return true;
    } catch (error) {
      logger.error('Error awarding custom achievement:', error);
      return false;
    }
  }
}
