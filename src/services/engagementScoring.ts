/**
 * User Engagement Scoring Service
 * Calculates comprehensive engagement metrics for users and server-wide analytics
 */

import logger from '../utils/logger';
import { Pool } from 'pg';

export interface UserEngagementMetrics {
  userId: string;
  username: string;
  activityScore: number;
  helpfulnessScore: number;
  communityScore: number;
  overallReputation: number;
  rank: number;

  // Raw metrics
  messages: number;
  reactions: number;
  voiceMinutes: number;
  solutionsMarked: number;
  positiveFeedback: number;
  eventsAttended: number;
  invitesSent: number;
}

export interface ServerAnalytics {
  totalMembers: number;
  onlineMembers: number;
  messagesToday: number;
  messagesTrend: string;
  openTickets: number;
  avgResponseTime: string;
  retentionRate: number;
  weeklyActivity: number;
  communityHealth: 'POOR' | 'FAIR' | 'GOOD' | 'EXCELLENT';
  topChannels: Array<{ name: string; messages: number }>;
  topContributors: Array<{ username: string; helpfulMessages: number }>;
}

export interface PeakHoursData {
  hour: number;
  dayOfWeek: number;
  messageCount: number;
}

export class EngagementScoringService {
  private db?: Pool;

  constructor(db?: Pool) {
    this.db = db;
  }

  /**
   * Set database connection
   */
  setDatabase(db: Pool): void {
    this.db = db;
    logger.info('EngagementScoringService: Database connection set');
  }

  /**
   * Calculate individual user activity score
   * Formula: messages * 1 + reactions * 0.5 + voice_minutes * 0.1
   */
  calculateActivityScore(messages: number, reactions: number, voiceMinutes: number): number {
    return Math.round(messages * 1 + reactions * 0.5 + voiceMinutes * 0.1);
  }

  /**
   * Calculate user helpfulness score
   * Formula: solutions_marked * 50 + positive_feedback * 10
   */
  calculateHelpfulnessScore(solutionsMarked: number, positiveFeedback: number): number {
    return solutionsMarked * 50 + positiveFeedback * 10;
  }

  /**
   * Calculate community involvement score
   * Formula: events_attended * 20 + invites_sent * 5
   */
  calculateCommunityScore(eventsAttended: number, invitesSent: number): number {
    return eventsAttended * 20 + invitesSent * 5;
  }

  /**
   * Calculate overall reputation score
   * Weighted combination: 40% activity, 40% helpful, 20% community
   */
  calculateOverallReputation(
    activityScore: number,
    helpfulnessScore: number,
    communityScore: number
  ): number {
    return Math.round(
      activityScore * 0.4 +
      helpfulnessScore * 0.4 +
      communityScore * 0.2
    );
  }

  /**
   * Get user engagement metrics from database
   */
  async getUserEngagementMetrics(userId: string): Promise<UserEngagementMetrics | null> {
    if (!this.db) {
      logger.warn('Database not initialized for engagement scoring');
      return null;
    }

    try {
      // Get user data
      const userResult = await this.db.query(
        `SELECT
          discord_id,
          username,
          total_messages,
          helpful_messages,
          solutions_marked,
          voice_minutes
        FROM users
        WHERE discord_id = $1`,
        [userId]
      );

      if (userResult.rows.length === 0) {
        return null;
      }

      const user = userResult.rows[0];

      // Get aggregated engagement data
      const engagementResult = await this.db.query(
        `SELECT
          COALESCE(SUM(reactions_given), 0) as reactions_given,
          COALESCE(SUM(reactions_received), 0) as reactions_received,
          COALESCE(SUM(helpful_actions), 0) as helpful_actions,
          COALESCE(SUM(tickets_helped), 0) as tickets_helped
        FROM user_engagement
        WHERE user_id = (SELECT id FROM users WHERE discord_id = $1)
        AND date >= CURRENT_DATE - INTERVAL '30 days'`,
        [userId]
      );

      const engagement = engagementResult.rows[0];

      // Calculate scores
      const activityScore = this.calculateActivityScore(
        user.total_messages || 0,
        engagement.reactions_given || 0,
        user.voice_minutes || 0
      );

      const helpfulnessScore = this.calculateHelpfulnessScore(
        user.solutions_marked || 0,
        user.helpful_messages || 0
      );

      const communityScore = this.calculateCommunityScore(
        0, // events_attended - would need separate tracking
        0  // invites_sent - would need separate tracking
      );

      const overallReputation = this.calculateOverallReputation(
        activityScore,
        helpfulnessScore,
        communityScore
      );

      // Get user rank
      const rankResult = await this.db.query(
        `SELECT COUNT(*) + 1 as rank
        FROM users
        WHERE reputation_score > $1`,
        [overallReputation]
      );

      return {
        userId: user.discord_id,
        username: user.username,
        activityScore,
        helpfulnessScore,
        communityScore,
        overallReputation,
        rank: rankResult.rows[0].rank,
        messages: user.total_messages || 0,
        reactions: engagement.reactions_given || 0,
        voiceMinutes: user.voice_minutes || 0,
        solutionsMarked: user.solutions_marked || 0,
        positiveFeedback: user.helpful_messages || 0,
        eventsAttended: 0,
        invitesSent: 0
      };
    } catch (error) {
      logger.error('Error calculating user engagement metrics:', error);
      return null;
    }
  }

  /**
   * Get top contributors (leaderboard)
   */
  async getTopContributors(limit: number = 10): Promise<UserEngagementMetrics[]> {
    if (!this.db) {
      logger.warn('Database not initialized for engagement scoring');
      return [];
    }

    try {
      const result = await this.db.query(
        `SELECT
          u.discord_id,
          u.username,
          u.total_messages,
          u.helpful_messages,
          u.solutions_marked,
          u.voice_minutes,
          u.reputation_score,
          COALESCE(SUM(ue.reactions_given), 0) as reactions_given
        FROM users u
        LEFT JOIN user_engagement ue ON u.id = ue.user_id
          AND ue.date >= CURRENT_DATE - INTERVAL '30 days'
        WHERE u.ban_status = FALSE
        GROUP BY u.id, u.discord_id, u.username, u.total_messages,
                 u.helpful_messages, u.solutions_marked, u.voice_minutes, u.reputation_score
        ORDER BY u.reputation_score DESC
        LIMIT $1`,
        [limit]
      );

      return result.rows.map((row, index) => {
        const activityScore = this.calculateActivityScore(
          row.total_messages || 0,
          row.reactions_given || 0,
          row.voice_minutes || 0
        );

        const helpfulnessScore = this.calculateHelpfulnessScore(
          row.solutions_marked || 0,
          row.helpful_messages || 0
        );

        const communityScore = this.calculateCommunityScore(0, 0);

        return {
          userId: row.discord_id,
          username: row.username,
          activityScore,
          helpfulnessScore,
          communityScore,
          overallReputation: row.reputation_score || 0,
          rank: index + 1,
          messages: row.total_messages || 0,
          reactions: row.reactions_given || 0,
          voiceMinutes: row.voice_minutes || 0,
          solutionsMarked: row.solutions_marked || 0,
          positiveFeedback: row.helpful_messages || 0,
          eventsAttended: 0,
          invitesSent: 0
        };
      });
    } catch (error) {
      logger.error('Error getting top contributors:', error);
      return [];
    }
  }

  /**
   * Calculate server-wide analytics
   */
  async getServerAnalytics(guildId: string): Promise<ServerAnalytics | null> {
    if (!this.db) {
      logger.warn('Database not initialized for engagement scoring');
      return null;
    }

    try {
      // Get latest server metrics
      const metricsResult = await this.db.query(
        `SELECT * FROM server_metrics
        ORDER BY recorded_at DESC
        LIMIT 2`
      );

      if (metricsResult.rows.length === 0) {
        return null;
      }

      const current = metricsResult.rows[0];
      const previous = metricsResult.rows[1];

      // Calculate trend
      const messageTrend = previous
        ? ((current.total_messages_today - previous.total_messages_today) / previous.total_messages_today * 100).toFixed(1)
        : '0.0';

      // Get open tickets count
      const ticketsResult = await this.db.query(
        `SELECT COUNT(*) as count,
         AVG(EXTRACT(EPOCH FROM (COALESCE(first_response_at, NOW()) - created_at)) / 60) as avg_response
        FROM tickets
        WHERE status = 'open'`
      );

      const tickets = ticketsResult.rows[0];
      const avgResponseMinutes = Math.round(tickets.avg_response || 0);

      // Get top channels
      const channelsResult = await this.db.query(
        `SELECT channel_name, message_count
        FROM channel_activity
        WHERE date >= CURRENT_DATE - INTERVAL '1 day'
        ORDER BY message_count DESC
        LIMIT 3`
      );

      const topChannels = channelsResult.rows.map(row => ({
        name: row.channel_name,
        messages: row.message_count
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
        helpfulMessages: row.helpful_messages || 0
      }));

      // Determine community health
      const retentionRate = current.retention_rate || 0;
      const weeklyActivity = current.engagement_score || 0;

      let communityHealth: 'POOR' | 'FAIR' | 'GOOD' | 'EXCELLENT';
      if (retentionRate >= 80 && weeklyActivity >= 75) {
        communityHealth = 'EXCELLENT';
      } else if (retentionRate >= 60 && weeklyActivity >= 60) {
        communityHealth = 'GOOD';
      } else if (retentionRate >= 40 && weeklyActivity >= 40) {
        communityHealth = 'FAIR';
      } else {
        communityHealth = 'POOR';
      }

      return {
        totalMembers: current.total_members,
        onlineMembers: current.online_members,
        messagesToday: current.total_messages_today,
        messagesTrend: `${messageTrend > 0 ? '+' : ''}${messageTrend}%`,
        openTickets: tickets.count,
        avgResponseTime: `${avgResponseMinutes}m`,
        retentionRate,
        weeklyActivity,
        communityHealth,
        topChannels,
        topContributors
      };
    } catch (error) {
      logger.error('Error calculating server analytics:', error);
      return null;
    }
  }

  /**
   * Get peak hours analysis
   */
  async getPeakHours(): Promise<{ mostActive: string; leastActive: string }> {
    if (!this.db) {
      return { mostActive: '8-10 PM', leastActive: '3-5 AM' };
    }

    try {
      // This would require message timestamp tracking
      // For now, return typical patterns
      const result = await this.db.query(
        `SELECT
          EXTRACT(HOUR FROM created_at) as hour,
          COUNT(*) as count
        FROM tickets
        WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
        GROUP BY EXTRACT(HOUR FROM created_at)
        ORDER BY count DESC`
      );

      if (result.rows.length === 0) {
        return { mostActive: '8-10 PM', leastActive: '3-5 AM' };
      }

      const mostActiveHour = result.rows[0].hour;
      const leastActiveHour = result.rows[result.rows.length - 1].hour;

      const formatHour = (hour: number) => {
        const end = (hour + 2) % 24;
        const formatTime = (h: number) => h === 0 ? '12 AM' : h < 12 ? `${h} AM` : h === 12 ? '12 PM' : `${h - 12} PM`;
        return `${formatTime(hour)}-${formatTime(end)}`;
      };

      return {
        mostActive: formatHour(mostActiveHour),
        leastActive: formatHour(leastActiveHour)
      };
    } catch (error) {
      logger.error('Error calculating peak hours:', error);
      return { mostActive: '8-10 PM', leastActive: '3-5 AM' };
    }
  }

  /**
   * Get channel performance analytics
   */
  async getChannelPerformance(limit: number = 10): Promise<Array<{
    channelId: string;
    channelName: string;
    messageCount: number;
    uniqueUsers: number;
    growthRate: number;
    engagementRate: number;
  }>> {
    if (!this.db) {
      return [];
    }

    try {
      const result = await this.db.query(
        `SELECT
          channel_id,
          channel_name,
          SUM(message_count) as total_messages,
          AVG(unique_users) as avg_unique_users,
          MAX(message_count) - MIN(message_count) as growth
        FROM channel_activity
        WHERE date >= CURRENT_DATE - INTERVAL '7 days'
        GROUP BY channel_id, channel_name
        ORDER BY total_messages DESC
        LIMIT $1`,
        [limit]
      );

      return result.rows.map(row => ({
        channelId: row.channel_id,
        channelName: row.channel_name,
        messageCount: row.total_messages || 0,
        uniqueUsers: Math.round(row.avg_unique_users || 0),
        growthRate: Math.round((row.growth / row.total_messages) * 100) || 0,
        engagementRate: Math.round((row.total_messages / row.avg_unique_users) * 100) / 100 || 0
      }));
    } catch (error) {
      logger.error('Error getting channel performance:', error);
      return [];
    }
  }

  /**
   * Generate visual progress bar
   */
  generateProgressBar(percentage: number, length: number = 10): string {
    const filled = Math.round((percentage / 100) * length);
    const empty = length - filled;
    return '▓'.repeat(filled) + '░'.repeat(empty);
  }

  /**
   * Format large numbers with K/M suffix
   */
  formatNumber(num: number): string {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    } else if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num.toString();
  }
}

// Export singleton instance
export const engagementScoringService = new EngagementScoringService();
export default engagementScoringService;
