/**
 * User Model Operations
 * Database operations for user management
 */

import { query, insert, update } from '../utils';
import { cacheService, CachePrefix, CacheTTL } from '../cache';
import { User, CreateUserInput, UpdateUserInput } from './index';

export class UserModel {
  /**
   * Get user by ID
   */
  static async getById(id: number): Promise<User | null> {
    return await cacheService.getOrSet(
      CachePrefix.USER,
      async () => {
        return await query('users')
          .where('id', '=', id)
          .executeOne<User>();
      },
      CacheTTL.USER_PROFILE,
      'id',
      id
    );
  }

  /**
   * Get user by Discord ID
   */
  static async getByDiscordId(discordId: string): Promise<User | null> {
    return await cacheService.getOrSet(
      CachePrefix.USER,
      async () => {
        return await query('users')
          .where('discord_id', '=', discordId)
          .executeOne<User>();
      },
      CacheTTL.USER_PROFILE,
      'discord',
      discordId
    );
  }

  /**
   * Create new user
   */
  static async create(data: CreateUserInput): Promise<User> {
    const user = await insert('users')
      .data(data)
      .execute<User>();

    // Cache the user
    await cacheService.setUserProfile(user.discord_id, user);

    return user;
  }

  /**
   * Update user
   */
  static async update(id: number, data: UpdateUserInput): Promise<User | null> {
    const user = await update('users')
      .set(data)
      .where('id', '=', id)
      .execute<User>();

    if (user) {
      // Invalidate cache
      await cacheService.invalidateUserProfile(user.discord_id);
    }

    return user;
  }

  /**
   * Add XP and update level
   */
  static async addXP(userId: number, xp: number): Promise<User | null> {
    const user = await this.getById(userId);
    if (!user) return null;

    const newXP = user.xp + xp;
    const newLevel = Math.floor(Math.sqrt(newXP / 100));

    return await this.update(userId, {
      xp: newXP,
      level: newLevel
    });
  }

  /**
   * Add reputation
   */
  static async addReputation(userId: number, points: number): Promise<User | null> {
    const user = await this.getById(userId);
    if (!user) return null;

    return await this.update(userId, {
      reputation_score: user.reputation_score + points
    });
  }

  /**
   * Get top users by level
   */
  static async getTopByLevel(limit: number = 10): Promise<User[]> {
    return await query('users')
      .orderBy('level', 'DESC')
      .orderBy('xp', 'DESC')
      .limit(limit)
      .execute<User>();
  }

  /**
   * Get top users by reputation
   */
  static async getTopByReputation(limit: number = 10): Promise<User[]> {
    return await query('users')
      .orderBy('reputation_score', 'DESC')
      .limit(limit)
      .execute<User>();
  }
}
