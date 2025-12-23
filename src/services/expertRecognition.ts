/**
 * Expert Recognition Service - Manages expert badge system
 * Tracks user expertise and awards expert status based on criteria
 */

import { ForumModel } from '../database/models/forum';
import { UserModel } from '../database/models/user';
import { query } from '../database/utils';
import logger from '../utils/logger';
import { Client, Guild, Role, TextChannel, EmbedBuilder } from 'discord.js';

export interface ExpertCriteria {
  solutionsCount: number;
  positiveFeedbackRate: number;
  monthsActive: number;
  minimumPosts: number;
}

export interface ExpertBadge {
  id: number;
  userId: number;
  badgeType: string;
  category: string;
  solutionsCount: number;
  positiveFeedbackRate: number;
  monthsActive: number;
  earnedAt: Date;
  active: boolean;
}

export interface ExpertStats {
  userId: number;
  username: string;
  solutionsCount: number;
  totalPosts: number;
  averageQualityScore: number;
  positiveFeedbackRate: number;
  monthsActive: number;
  isExpert: boolean;
  badges: ExpertBadge[];
}

class ExpertRecognitionService {
  // Expert criteria requirements
  private readonly EXPERT_CRITERIA: ExpertCriteria = {
    solutionsCount: 50,
    positiveFeedbackRate: 90, // 90%+
    monthsActive: 3,
    minimumPosts: 20,
  };

  // Expert role configuration
  private readonly EXPERT_ROLE_NAME = '🎖️ Expert';
  private readonly EXPERT_ROLE_COLOR = 0xffd700; // Gold
  private readonly EXPERT_LOUNGE_CHANNEL = 'expert-lounge';

  /**
   * Check if user meets expert criteria
   */
  async checkExpertEligibility(userId: number): Promise<{
    eligible: boolean;
    criteria: {
      solutionsCount: { current: number; required: number; met: boolean };
      positiveFeedbackRate: { current: number; required: number; met: boolean };
      monthsActive: { current: number; required: number; met: boolean };
      minimumPosts: { current: number; required: number; met: boolean };
    };
  }> {
    try {
      // Get user's forum posts
      const posts = await ForumModel.getByUserId(userId);
      const user = await UserModel.getById(userId);

      if (!user || posts.length === 0) {
        return this.getIneligibleResponse(0, 0, 0, 0);
      }

      // Calculate metrics
      const solutionsCount = posts.filter(
        (p: any) => p.marked_as_solution
      ).length;

      const totalPosts = posts.length;

      // Calculate positive feedback rate
      // (reactions + helpful_count) / total posts
      const totalReactions = posts.reduce(
        (sum: number, p: any) => sum + p.reaction_count + p.helpful_count,
        0
      );
      const positiveFeedbackRate =
        totalPosts > 0 ? (totalReactions / totalPosts) * 10 : 0; // Scale to percentage

      // Calculate months active
      const firstPost = posts.reduce(
        (earliest: any, p: any) =>
          !earliest || new Date(p.created_at) < new Date(earliest.created_at)
            ? p
            : earliest,
        null
      );
      const monthsActive = firstPost
        ? this.calculateMonthsActive(new Date(firstPost.created_at))
        : 0;

      const criteria = {
        solutionsCount: {
          current: solutionsCount,
          required: this.EXPERT_CRITERIA.solutionsCount,
          met: solutionsCount >= this.EXPERT_CRITERIA.solutionsCount,
        },
        positiveFeedbackRate: {
          current: Math.round(positiveFeedbackRate),
          required: this.EXPERT_CRITERIA.positiveFeedbackRate,
          met: positiveFeedbackRate >= this.EXPERT_CRITERIA.positiveFeedbackRate,
        },
        monthsActive: {
          current: monthsActive,
          required: this.EXPERT_CRITERIA.monthsActive,
          met: monthsActive >= this.EXPERT_CRITERIA.monthsActive,
        },
        minimumPosts: {
          current: totalPosts,
          required: this.EXPERT_CRITERIA.minimumPosts,
          met: totalPosts >= this.EXPERT_CRITERIA.minimumPosts,
        },
      };

      const eligible = Object.values(criteria).every((c) => c.met);

      logger.info('Expert eligibility check', {
        userId,
        eligible,
        criteria,
      });

      return { eligible, criteria };
    } catch (error) {
      logger.error('Error checking expert eligibility:', error);
      throw error;
    }
  }

  /**
   * Award expert badge to user
   */
  async awardExpertBadge(
    userId: number,
    category: string = 'general'
  ): Promise<ExpertBadge | null> {
    try {
      // Check eligibility first
      const eligibility = await this.checkExpertEligibility(userId);
      if (!eligibility.eligible) {
        logger.warn('User not eligible for expert badge', { userId });
        return null;
      }

      // Check if badge already exists
      const existingBadge = await this.getExpertBadge(userId, category);
      if (existingBadge) {
        logger.info('User already has expert badge', { userId, category });
        return existingBadge;
      }

      // Create expert badge
      const result = await query(`
        INSERT INTO expert_badges (
          user_id,
          badge_type,
          category,
          solutions_count,
          positive_feedback_rate,
          months_active,
          active
        ) VALUES ($1, $2, $3, $4, $5, $6, TRUE)
        RETURNING *
      `).execute(
        userId,
        'expert',
        category,
        eligibility.criteria.solutionsCount.current,
        eligibility.criteria.positiveFeedbackRate.current,
        eligibility.criteria.monthsActive.current
      );

      const badge = result.rows[0];

      logger.info('Expert badge awarded', { userId, category, badge });

      return badge as ExpertBadge;
    } catch (error) {
      logger.error('Error awarding expert badge:', error);
      throw error;
    }
  }

  /**
   * Grant expert role in Discord
   */
  async grantExpertRole(
    client: Client,
    guildId: string,
    discordId: string
  ): Promise<void> {
    try {
      const guild = await client.guilds.fetch(guildId);
      if (!guild) {
        logger.error('Guild not found', { guildId });
        return;
      }

      const member = await guild.members.fetch(discordId);
      if (!member) {
        logger.error('Member not found', { discordId, guildId });
        return;
      }

      // Find or create expert role
      let expertRole = guild.roles.cache.find(
        (role: Role) => role.name === this.EXPERT_ROLE_NAME
      );

      if (!expertRole) {
        expertRole = await guild.roles.create({
          name: this.EXPERT_ROLE_NAME,
          color: this.EXPERT_ROLE_COLOR,
          permissions: [],
          reason: 'Expert recognition system',
        });
        logger.info('Expert role created', { guildId, roleId: expertRole.id });
      }

      // Grant role to member
      await member.roles.add(expertRole);

      logger.info('Expert role granted', { discordId, guildId });
    } catch (error) {
      logger.error('Error granting expert role:', error);
      throw error;
    }
  }

  /**
   * Send congratulations message
   */
  async sendCongratulationsMessage(
    client: Client,
    guildId: string,
    discordId: string,
    channelId: string
  ): Promise<void> {
    try {
      const guild = await client.guilds.fetch(guildId);
      const channel = await guild.channels.fetch(channelId);

      if (!channel || !channel.isTextBased()) {
        logger.error('Channel not found or not text-based', { channelId });
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(this.EXPERT_ROLE_COLOR)
        .setTitle('🎉 New Expert Recognized! 🎉')
        .setDescription(
          `Congratulations <@${discordId}>! You've been awarded **Expert** status!`
        )
        .addFields(
          {
            name: '🏆 Achievement Unlocked',
            value:
              'You have demonstrated exceptional knowledge and helpfulness in our community.',
            inline: false,
          },
          {
            name: '🎖️ Expert Benefits',
            value: `
• **${this.EXPERT_ROLE_NAME}** role with special color
• Access to exclusive **#${this.EXPERT_LOUNGE_CHANNEL}** channel
• Priority in Discord events
• Direct line to development team
• Special badge on your profile
            `.trim(),
            inline: false,
          },
          {
            name: '📊 Your Stats',
            value: `
• 50+ solutions marked
• 90%+ positive feedback rating
• 3+ months active
• Demonstrated deep product knowledge
            `.trim(),
            inline: false,
          }
        )
        .setFooter({
          text: 'Thank you for being an amazing community member!',
        })
        .setTimestamp();

      await (channel as TextChannel).send({ embeds: [embed] });

      logger.info('Congratulations message sent', { discordId, channelId });
    } catch (error) {
      logger.error('Error sending congratulations message:', error);
    }
  }

  /**
   * Get expert badge for user
   */
  async getExpertBadge(
    userId: number,
    category: string = 'general'
  ): Promise<ExpertBadge | null> {
    try {
      const result = await query(`
        SELECT * FROM expert_badges
        WHERE user_id = $1 AND category = $2 AND active = TRUE
        LIMIT 1
      `).execute(userId, category);

      return result.rows[0] || null;
    } catch (error) {
      logger.error('Error getting expert badge:', error);
      return null;
    }
  }

  /**
   * Get all expert users
   */
  async getAllExperts(limit: number = 50): Promise<ExpertStats[]> {
    try {
      const result = await query(`
        SELECT
          u.id as user_id,
          u.username,
          u.discord_id,
          COUNT(DISTINCT eb.id) as badge_count,
          COUNT(DISTINCT fp.id) FILTER (WHERE fp.marked_as_solution = TRUE) as solutions_count,
          COUNT(DISTINCT fp.id) as total_posts,
          ROUND(AVG(fp.quality_score)) as average_quality_score,
          ROUND(
            (SUM(fp.reaction_count + fp.helpful_count)::DECIMAL / NULLIF(COUNT(fp.id), 0)) * 10
          ) as positive_feedback_rate
        FROM users u
        INNER JOIN expert_badges eb ON u.id = eb.user_id AND eb.active = TRUE
        LEFT JOIN forum_posts fp ON u.id = fp.user_id
        GROUP BY u.id, u.username, u.discord_id
        ORDER BY solutions_count DESC, average_quality_score DESC
        LIMIT $1
      `).execute(limit);

      const experts: ExpertStats[] = [];

      for (const row of result.rows) {
        const badges = await this.getUserBadges(row.user_id);

        experts.push({
          userId: row.user_id,
          username: row.username,
          solutionsCount: parseInt(row.solutions_count) || 0,
          totalPosts: parseInt(row.total_posts) || 0,
          averageQualityScore: parseInt(row.average_quality_score) || 0,
          positiveFeedbackRate: parseInt(row.positive_feedback_rate) || 0,
          monthsActive: 0, // Would need to calculate from first post
          isExpert: true,
          badges,
        });
      }

      return experts;
    } catch (error) {
      logger.error('Error getting all experts:', error);
      throw error;
    }
  }

  /**
   * Get user's expert badges
   */
  async getUserBadges(userId: number): Promise<ExpertBadge[]> {
    try {
      const result = await query(`
        SELECT * FROM expert_badges
        WHERE user_id = $1 AND active = TRUE
        ORDER BY earned_at DESC
      `).execute(userId);

      return result.rows as ExpertBadge[];
    } catch (error) {
      logger.error('Error getting user badges:', error);
      return [];
    }
  }

  /**
   * Get user expert stats
   */
  async getUserExpertStats(userId: number): Promise<ExpertStats | null> {
    try {
      const user = await UserModel.getById(userId);
      if (!user) return null;

      const posts = await ForumModel.getByUserId(userId);
      const badges = await this.getUserBadges(userId);

      const solutionsCount = posts.filter(
        (p: any) => p.marked_as_solution
      ).length;
      const totalPosts = posts.length;

      const totalQuality = posts.reduce(
        (sum: number, p: any) => sum + (p.quality_score || 0),
        0
      );
      const averageQualityScore =
        totalPosts > 0 ? Math.round(totalQuality / totalPosts) : 0;

      const totalReactions = posts.reduce(
        (sum: number, p: any) => sum + p.reaction_count + p.helpful_count,
        0
      );
      const positiveFeedbackRate =
        totalPosts > 0 ? Math.round((totalReactions / totalPosts) * 10) : 0;

      const firstPost = posts[0];
      const monthsActive = firstPost
        ? this.calculateMonthsActive(new Date(firstPost.created_at))
        : 0;

      return {
        userId,
        username: user.username,
        solutionsCount,
        totalPosts,
        averageQualityScore,
        positiveFeedbackRate,
        monthsActive,
        isExpert: badges.length > 0,
        badges,
      };
    } catch (error) {
      logger.error('Error getting user expert stats:', error);
      return null;
    }
  }

  /**
   * Calculate months active since first post
   */
  private calculateMonthsActive(firstPostDate: Date): number {
    const now = new Date();
    const months =
      (now.getFullYear() - firstPostDate.getFullYear()) * 12 +
      (now.getMonth() - firstPostDate.getMonth());
    return Math.max(0, months);
  }

  /**
   * Get ineligible response
   */
  private getIneligibleResponse(
    solutionsCount: number,
    positiveFeedbackRate: number,
    monthsActive: number,
    totalPosts: number
  ) {
    return {
      eligible: false,
      criteria: {
        solutionsCount: {
          current: solutionsCount,
          required: this.EXPERT_CRITERIA.solutionsCount,
          met: false,
        },
        positiveFeedbackRate: {
          current: positiveFeedbackRate,
          required: this.EXPERT_CRITERIA.positiveFeedbackRate,
          met: false,
        },
        monthsActive: {
          current: monthsActive,
          required: this.EXPERT_CRITERIA.monthsActive,
          met: false,
        },
        minimumPosts: {
          current: totalPosts,
          required: this.EXPERT_CRITERIA.minimumPosts,
          met: false,
        },
      },
    };
  }

  /**
   * Auto-check and award expert status if eligible
   */
  async autoCheckAndAward(
    client: Client,
    userId: number,
    discordId: string,
    guildId: string,
    announcementChannelId: string
  ): Promise<boolean> {
    try {
      const eligibility = await this.checkExpertEligibility(userId);

      if (eligibility.eligible) {
        // Award badge
        const badge = await this.awardExpertBadge(userId);

        if (badge) {
          // Grant Discord role
          await this.grantExpertRole(client, guildId, discordId);

          // Send congratulations
          await this.sendCongratulationsMessage(
            client,
            guildId,
            discordId,
            announcementChannelId
          );

          return true;
        }
      }

      return false;
    } catch (error) {
      logger.error('Error in auto check and award:', error);
      return false;
    }
  }
}

export const expertRecognition = new ExpertRecognitionService();
