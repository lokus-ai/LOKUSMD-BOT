/**
 * Gamification Model Operations
 * Database operations for achievements, leaderboards, and transactions
 */

import { query, insert, update } from '../utils';
import { cacheService, CachePrefix, CacheTTL } from '../cache';
import {
  Achievement,
  UserAchievement,
  Leaderboard,
  Transaction,
  AchievementRarity
} from './index';

export class AchievementModel {
  /**
   * Get achievement by ID
   */
  static async getById(id: number): Promise<Achievement | null> {
    return await query('achievements')
      .where('id', '=', id)
      .executeOne<Achievement>();
  }

  /**
   * Get achievement by key
   */
  static async getByKey(key: string): Promise<Achievement | null> {
    return await query('achievements')
      .where('achievement_key', '=', key)
      .executeOne<Achievement>();
  }

  /**
   * Get all active achievements
   */
  static async getAllActive(): Promise<Achievement[]> {
    return await query('achievements')
      .where('active', '=', true)
      .orderBy('category')
      .orderBy('requirement_value')
      .execute<Achievement>();
  }

  /**
   * Get achievements by category
   */
  static async getByCategory(category: string): Promise<Achievement[]> {
    return await query('achievements')
      .where('category', '=', category)
      .where('active', '=', true)
      .orderBy('requirement_value')
      .execute<Achievement>();
  }

  /**
   * Get achievements by rarity
   */
  static async getByRarity(rarity: AchievementRarity): Promise<Achievement[]> {
    return await query('achievements')
      .where('rarity', '=', rarity)
      .where('active', '=', true)
      .execute<Achievement>();
  }

  /**
   * Create new achievement
   */
  static async create(data: Partial<Achievement>): Promise<Achievement> {
    return await insert('achievements')
      .data(data)
      .execute<Achievement>();
  }

  /**
   * Update achievement
   */
  static async update(id: number, data: Partial<Achievement>): Promise<Achievement | null> {
    return await update('achievements')
      .set(data)
      .where('id', '=', id)
      .execute<Achievement>();
  }

  /**
   * Deactivate achievement
   */
  static async deactivate(id: number): Promise<boolean> {
    const result = await update('achievements')
      .set({ active: false })
      .where('id', '=', id)
      .execute<Achievement>();

    return result !== null;
  }
}

export class UserAchievementModel {
  /**
   * Get user achievement
   */
  static async getUserAchievement(userId: number, achievementId: number): Promise<UserAchievement | null> {
    return await query('user_achievements')
      .where('user_id', '=', userId)
      .where('achievement_id', '=', achievementId)
      .executeOne<UserAchievement>();
  }

  /**
   * Get all user achievements
   */
  static async getUserAchievements(userId: number, completedOnly: boolean = false): Promise<UserAchievement[]> {
    const queryBuilder = query('user_achievements')
      .where('user_id', '=', userId);

    if (completedOnly) {
      queryBuilder.where('completed', '=', true);
    }

    return await queryBuilder
      .orderBy('completed_at', 'DESC')
      .execute<UserAchievement>();
  }

  /**
   * Get user achievements with full achievement data
   */
  static async getUserAchievementsWithDetails(userId: number): Promise<Array<UserAchievement & { achievement: Achievement }>> {
    return await query('user_achievements')
      .join('achievements', 'achievements.id', '=', 'user_achievements.achievement_id')
      .where('user_achievements.user_id', '=', userId)
      .where('user_achievements.completed', '=', true)
      .orderBy('user_achievements.completed_at', 'DESC')
      .execute<any>();
  }

  /**
   * Create or update user achievement
   */
  static async upsert(userId: number, achievementId: number, data: Partial<UserAchievement>): Promise<UserAchievement> {
    const existing = await this.getUserAchievement(userId, achievementId);

    if (existing) {
      return await update('user_achievements')
        .set(data)
        .where('id', '=', existing.id)
        .execute<UserAchievement>() as UserAchievement;
    } else {
      return await insert('user_achievements')
        .data({
          user_id: userId,
          achievement_id: achievementId,
          ...data
        })
        .execute<UserAchievement>();
    }
  }

  /**
   * Mark achievement as complete
   */
  static async complete(userId: number, achievementId: number): Promise<UserAchievement | null> {
    return await this.upsert(userId, achievementId, {
      completed: true,
      completed_at: new Date(),
      progress: 100
    });
  }

  /**
   * Update achievement progress
   */
  static async updateProgress(userId: number, achievementId: number, progress: number): Promise<UserAchievement | null> {
    return await this.upsert(userId, achievementId, {
      progress: Math.min(progress, 100)
    });
  }

  /**
   * Get achievement completion rate for user
   */
  static async getCompletionRate(userId: number): Promise<{ completed: number; total: number; percentage: number }> {
    const total = await query('achievements')
      .select('COUNT(*) as count')
      .where('active', '=', true)
      .executeOne<{ count: number }>();

    const completed = await query('user_achievements')
      .select('COUNT(*) as count')
      .where('user_id', '=', userId)
      .where('completed', '=', true)
      .executeOne<{ count: number }>();

    const totalCount = total?.count || 0;
    const completedCount = completed?.count || 0;
    const percentage = totalCount > 0 ? Math.floor((completedCount / totalCount) * 100) : 0;

    return {
      completed: completedCount,
      total: totalCount,
      percentage
    };
  }

  /**
   * Get recently completed achievements
   */
  static async getRecentCompletions(userId: number, limit: number = 5): Promise<UserAchievement[]> {
    return await query('user_achievements')
      .where('user_id', '=', userId)
      .where('completed', '=', true)
      .orderBy('completed_at', 'DESC')
      .limit(limit)
      .execute<UserAchievement>();
  }

  /**
   * Get unnotified achievements
   */
  static async getUnnotified(userId: number): Promise<UserAchievement[]> {
    return await query('user_achievements')
      .where('user_id', '=', userId)
      .where('completed', '=', true)
      .where('notified', '=', false)
      .execute<UserAchievement>();
  }

  /**
   * Mark achievements as notified
   */
  static async markNotified(achievementIds: number[]): Promise<void> {
    if (achievementIds.length === 0) return;

    await update('user_achievements')
      .set({ notified: true })
      .where('id', 'IN', achievementIds)
      .execute();
  }
}

export class LeaderboardModel {
  /**
   * Get leaderboard by type and period
   */
  static async getLeaderboard(
    type: string,
    period: string,
    periodStart: Date,
    periodEnd: Date
  ): Promise<Leaderboard | null> {
    return await query('leaderboards')
      .where('leaderboard_type', '=', type)
      .where('period', '=', period)
      .where('period_start', '=', periodStart.toISOString().split('T')[0])
      .where('period_end', '=', periodEnd.toISOString().split('T')[0])
      .executeOne<Leaderboard>();
  }

  /**
   * Create or update leaderboard
   */
  static async upsert(data: Partial<Leaderboard>): Promise<Leaderboard> {
    const existing = await this.getLeaderboard(
      data.leaderboard_type!,
      data.period!,
      new Date(data.period_start!),
      new Date(data.period_end!)
    );

    if (existing) {
      return await update('leaderboards')
        .set(data)
        .where('id', '=', existing.id)
        .execute<Leaderboard>() as Leaderboard;
    } else {
      return await insert('leaderboards')
        .data(data)
        .execute<Leaderboard>();
    }
  }

  /**
   * Get latest leaderboards by type
   */
  static async getLatest(type: string, limit: number = 1): Promise<Leaderboard[]> {
    return await query('leaderboards')
      .where('leaderboard_type', '=', type)
      .orderBy('period_start', 'DESC')
      .limit(limit)
      .execute<Leaderboard>();
  }

  /**
   * Delete old leaderboards
   */
  static async deleteOld(olderThan: Date): Promise<number> {
    const result = await query('leaderboards')
      .where('period_end', '<', olderThan.toISOString().split('T')[0])
      .delete()
      .execute();

    return result?.affectedRows || 0;
  }
}

export class TransactionModel {
  /**
   * Get transaction by ID
   */
  static async getById(id: number): Promise<Transaction | null> {
    return await query('transactions')
      .where('id', '=', id)
      .executeOne<Transaction>();
  }

  /**
   * Get user transactions
   */
  static async getUserTransactions(
    userId: number,
    limit: number = 50,
    offset: number = 0
  ): Promise<Transaction[]> {
    return await query('transactions')
      .where('user_id', '=', userId)
      .orderBy('created_at', 'DESC')
      .limit(limit)
      .offset(offset)
      .execute<Transaction>();
  }

  /**
   * Get transactions by type
   */
  static async getByType(
    userId: number,
    type: string,
    limit: number = 50
  ): Promise<Transaction[]> {
    return await query('transactions')
      .where('user_id', '=', userId)
      .where('transaction_type', '=', type)
      .orderBy('created_at', 'DESC')
      .limit(limit)
      .execute<Transaction>();
  }

  /**
   * Get total earned/spent
   */
  static async getTotals(userId: number): Promise<{ earned: number; spent: number; net: number }> {
    const earned = await query('transactions')
      .select('SUM(amount) as total')
      .where('user_id', '=', userId)
      .where('amount', '>', 0)
      .executeOne<{ total: number }>();

    const spent = await query('transactions')
      .select('SUM(ABS(amount)) as total')
      .where('user_id', '=', userId)
      .where('amount', '<', 0)
      .executeOne<{ total: number }>();

    const earnedTotal = earned?.total || 0;
    const spentTotal = spent?.total || 0;

    return {
      earned: earnedTotal,
      spent: spentTotal,
      net: earnedTotal - spentTotal
    };
  }

  /**
   * Create transaction
   */
  static async create(data: Partial<Transaction>): Promise<Transaction> {
    return await insert('transactions')
      .data(data)
      .execute<Transaction>();
  }

  /**
   * Get recent transactions
   */
  static async getRecent(limit: number = 100): Promise<Transaction[]> {
    return await query('transactions')
      .orderBy('created_at', 'DESC')
      .limit(limit)
      .execute<Transaction>();
  }

  /**
   * Get transaction statistics
   */
  static async getStats(userId: number, days: number = 30): Promise<{
    totalTransactions: number;
    totalEarned: number;
    totalSpent: number;
    averageTransaction: number;
    mostCommonType: string;
  }> {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const transactions = await query('transactions')
      .where('user_id', '=', userId)
      .where('created_at', '>=', since.toISOString())
      .execute<Transaction>();

    const totalTransactions = transactions.length;
    const totalEarned = transactions
      .filter(t => t.amount > 0)
      .reduce((sum, t) => sum + t.amount, 0);
    const totalSpent = Math.abs(
      transactions
        .filter(t => t.amount < 0)
        .reduce((sum, t) => sum + t.amount, 0)
    );
    const averageTransaction = totalTransactions > 0
      ? Math.floor((totalEarned + totalSpent) / totalTransactions)
      : 0;

    // Find most common transaction type
    const typeCounts = new Map<string, number>();
    transactions.forEach(t => {
      typeCounts.set(t.transaction_type, (typeCounts.get(t.transaction_type) || 0) + 1);
    });

    let mostCommonType = '';
    let maxCount = 0;
    typeCounts.forEach((count, type) => {
      if (count > maxCount) {
        maxCount = count;
        mostCommonType = type;
      }
    });

    return {
      totalTransactions,
      totalEarned,
      totalSpent,
      averageTransaction,
      mostCommonType: mostCommonType || 'none'
    };
  }

  /**
   * Delete old transactions (for cleanup)
   */
  static async deleteOld(olderThan: Date): Promise<number> {
    const result = await query('transactions')
      .where('created_at', '<', olderThan.toISOString())
      .delete()
      .execute();

    return result?.affectedRows || 0;
  }
}

// Export all models
export {
  Achievement,
  UserAchievement,
  Leaderboard,
  Transaction
};
