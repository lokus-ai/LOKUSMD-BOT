/**
 * Virtual Economy Service
 * Lokus Coins system with shop, transactions, and rewards
 */

import { UserModel } from '../database/models/user';
import { query, insert, update } from '../database/utils';
import { User, Transaction } from '../database/models';
import { logger } from '../utils/logger';
import { cacheService } from '../database/cache';
import { GuildMember, Role, VoiceChannel } from 'discord.js';

export interface ShopItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: 'roles' | 'channels' | 'perks' | 'badges';
  emoji: string;
  duration?: number; // in hours, for temporary items
  stock?: number; // -1 for unlimited
  requirementLevel?: number;
  metadata?: Record<string, any>;
}

export const SHOP_ITEMS: ShopItem[] = [
  // Custom Role Colors
  {
    id: 'custom_color_red',
    name: 'Custom Color: Red',
    description: 'Get a custom red role color',
    price: 500,
    category: 'roles',
    emoji: '🔴',
    metadata: { color: '#FF0000' }
  },
  {
    id: 'custom_color_blue',
    name: 'Custom Color: Blue',
    description: 'Get a custom blue role color',
    price: 500,
    category: 'roles',
    emoji: '🔵',
    metadata: { color: '#0000FF' }
  },
  {
    id: 'custom_color_green',
    name: 'Custom Color: Green',
    description: 'Get a custom green role color',
    price: 500,
    category: 'roles',
    emoji: '🟢',
    metadata: { color: '#00FF00' }
  },
  {
    id: 'custom_color_purple',
    name: 'Custom Color: Purple',
    description: 'Get a custom purple role color',
    price: 500,
    category: 'roles',
    emoji: '🟣',
    metadata: { color: '#800080' }
  },
  {
    id: 'custom_color_gold',
    name: 'Custom Color: Gold',
    description: 'Get a custom gold role color',
    price: 750,
    category: 'roles',
    emoji: '🟡',
    metadata: { color: '#FFD700' }
  },

  // Voice Channels
  {
    id: 'private_voice_24h',
    name: 'Private Voice Channel (24h)',
    description: 'Create your own private voice channel for 24 hours',
    price: 200,
    category: 'channels',
    emoji: '🎤',
    duration: 24
  },
  {
    id: 'private_voice_week',
    name: 'Private Voice Channel (7 days)',
    description: 'Create your own private voice channel for 7 days',
    price: 1000,
    category: 'channels',
    emoji: '🎙️',
    duration: 168
  },

  // Message Perks
  {
    id: 'highlight_message',
    name: 'Highlight Message',
    description: 'Highlight one of your messages in any channel',
    price: 100,
    category: 'perks',
    emoji: '✨',
    stock: -1
  },
  {
    id: 'pin_message',
    name: 'Pin Message',
    description: 'Pin one of your messages for 24 hours',
    price: 150,
    category: 'perks',
    emoji: '📌',
    duration: 24
  },

  // Profile Badges
  {
    id: 'badge_supporter',
    name: 'Supporter Badge',
    description: 'Show your support with a special badge',
    price: 300,
    category: 'badges',
    emoji: '💖'
  },
  {
    id: 'badge_contributor',
    name: 'Contributor Badge',
    description: 'Mark yourself as a community contributor',
    price: 500,
    category: 'badges',
    emoji: '🌟',
    requirementLevel: 10
  },
  {
    id: 'badge_vip',
    name: 'VIP Badge',
    description: 'Exclusive VIP status badge',
    price: 1000,
    category: 'badges',
    emoji: '👑',
    requirementLevel: 25
  },

  // Special Perks
  {
    id: 'server_boost_equivalent',
    name: 'Server Boost Equivalent',
    description: 'Get perks equivalent to a server boost for 30 days',
    price: 1000,
    category: 'perks',
    emoji: '🚀',
    duration: 720,
    requirementLevel: 15
  },
  {
    id: 'custom_status',
    name: 'Custom Status',
    description: 'Set a custom status that appears next to your name',
    price: 400,
    category: 'perks',
    emoji: '💬',
    duration: 168,
    requirementLevel: 5
  },
  {
    id: 'name_highlight',
    name: 'Name Highlight',
    description: 'Your name appears in a special color for 7 days',
    price: 600,
    category: 'perks',
    emoji: '🌈',
    duration: 168,
    requirementLevel: 10
  },
  {
    id: 'early_access',
    name: 'Early Access Pass',
    description: 'Get early access to new features and updates',
    price: 800,
    category: 'perks',
    emoji: '🎟️',
    duration: 720,
    requirementLevel: 20
  }
];

export class VirtualEconomy {
  /**
   * Get user's coin balance
   */
  static async getBalance(discordId: string): Promise<number> {
    try {
      const user = await UserModel.getByDiscordId(discordId);
      return user?.coins || 0;
    } catch (error) {
      logger.error('Error getting balance:', error);
      return 0;
    }
  }

  /**
   * Add coins to user
   */
  static async addCoins(
    discordId: string,
    amount: number,
    reason: string,
    metadata?: Record<string, any>
  ): Promise<boolean> {
    try {
      const user = await UserModel.getByDiscordId(discordId);
      if (!user) return false;

      const newBalance = user.coins + amount;

      await update('users')
        .set({ coins: newBalance })
        .where('id', '=', user.id)
        .execute();

      // Log transaction
      await insert('transactions')
        .data({
          user_id: user.id,
          transaction_type: 'earn',
          amount,
          balance_after: newBalance,
          reason,
          metadata: metadata || {}
        })
        .execute();

      await cacheService.invalidateUserProfile(discordId);

      logger.info(`Added ${amount} coins to user ${discordId}. Reason: ${reason}`);

      return true;
    } catch (error) {
      logger.error('Error adding coins:', error);
      return false;
    }
  }

  /**
   * Deduct coins from user
   */
  static async deductCoins(
    discordId: string,
    amount: number,
    reason: string,
    metadata?: Record<string, any>
  ): Promise<boolean> {
    try {
      const user = await UserModel.getByDiscordId(discordId);
      if (!user) return false;

      if (user.coins < amount) {
        logger.warn(`User ${discordId} has insufficient coins. Required: ${amount}, Available: ${user.coins}`);
        return false;
      }

      const newBalance = user.coins - amount;

      await update('users')
        .set({ coins: newBalance })
        .where('id', '=', user.id)
        .execute();

      // Log transaction
      await insert('transactions')
        .data({
          user_id: user.id,
          transaction_type: 'spend',
          amount: -amount,
          balance_after: newBalance,
          reason,
          metadata: metadata || {}
        })
        .execute();

      await cacheService.invalidateUserProfile(discordId);

      logger.info(`Deducted ${amount} coins from user ${discordId}. Reason: ${reason}`);

      return true;
    } catch (error) {
      logger.error('Error deducting coins:', error);
      return false;
    }
  }

  /**
   * Transfer coins between users
   */
  static async transferCoins(
    fromDiscordId: string,
    toDiscordId: string,
    amount: number,
    reason?: string
  ): Promise<boolean> {
    try {
      const fromUser = await UserModel.getByDiscordId(fromDiscordId);
      const toUser = await UserModel.getByDiscordId(toDiscordId);

      if (!fromUser || !toUser) return false;

      if (fromUser.coins < amount) return false;

      // Deduct from sender
      await this.deductCoins(fromDiscordId, amount, `Transfer to ${toUser.username}`, {
        to_user_id: toUser.id,
        transfer: true
      });

      // Add to receiver
      await this.addCoins(toDiscordId, amount, `Transfer from ${fromUser.username}`, {
        from_user_id: fromUser.id,
        transfer: true
      });

      logger.info(`Transferred ${amount} coins from ${fromDiscordId} to ${toDiscordId}`);

      return true;
    } catch (error) {
      logger.error('Error transferring coins:', error);
      return false;
    }
  }

  /**
   * Get user's transaction history
   */
  static async getTransactionHistory(
    discordId: string,
    limit: number = 20
  ): Promise<Transaction[]> {
    try {
      const user = await UserModel.getByDiscordId(discordId);
      if (!user) return [];

      const transactions = await query('transactions')
        .where('user_id', '=', user.id)
        .orderBy('created_at', 'DESC')
        .limit(limit)
        .execute<Transaction>();

      return transactions;
    } catch (error) {
      logger.error('Error getting transaction history:', error);
      return [];
    }
  }

  /**
   * Award daily coins
   */
  static async awardDailyCoins(discordId: string): Promise<{ success: boolean; amount?: number; nextClaim?: Date }> {
    try {
      const user = await UserModel.getByDiscordId(discordId);
      if (!user) return { success: false };

      // Check last daily claim
      const lastClaim = await query('transactions')
        .where('user_id', '=', user.id)
        .where('transaction_type', '=', 'daily_reward')
        .orderBy('created_at', 'DESC')
        .limit(1)
        .executeOne<Transaction>();

      if (lastClaim) {
        const lastClaimDate = new Date(lastClaim.created_at);
        const now = new Date();
        const hoursSinceLastClaim = (now.getTime() - lastClaimDate.getTime()) / (1000 * 60 * 60);

        if (hoursSinceLastClaim < 24) {
          const nextClaim = new Date(lastClaimDate.getTime() + 24 * 60 * 60 * 1000);
          return { success: false, nextClaim };
        }
      }

      // Calculate daily reward based on level and streak
      const baseReward = 10;
      const levelBonus = Math.floor(user.level * 2);
      const amount = baseReward + levelBonus + Math.floor(Math.random() * 30);

      await this.addCoins(discordId, amount, 'Daily reward', { daily: true });

      return { success: true, amount };
    } catch (error) {
      logger.error('Error awarding daily coins:', error);
      return { success: false };
    }
  }

  /**
   * Purchase shop item
   */
  static async purchaseItem(
    discordId: string,
    itemId: string
  ): Promise<{ success: boolean; message: string; item?: ShopItem }> {
    try {
      const user = await UserModel.getByDiscordId(discordId);
      if (!user) {
        return { success: false, message: 'User not found' };
      }

      const item = SHOP_ITEMS.find(i => i.id === itemId);
      if (!item) {
        return { success: false, message: 'Item not found' };
      }

      // Check level requirement
      if (item.requirementLevel && user.level < item.requirementLevel) {
        return {
          success: false,
          message: `You need to be level ${item.requirementLevel} to purchase this item`
        };
      }

      // Check balance
      if (user.coins < item.price) {
        return {
          success: false,
          message: `Insufficient coins. You need ${item.price} coins but have ${user.coins}`
        };
      }

      // Deduct coins
      const deducted = await this.deductCoins(
        discordId,
        item.price,
        `Purchased: ${item.name}`,
        { item_id: item.id, item_name: item.name }
      );

      if (!deducted) {
        return { success: false, message: 'Failed to process payment' };
      }

      // Handle item delivery based on category
      // Note: Actual implementation would require guild/member context
      // This is a simplified version

      return {
        success: true,
        message: `Successfully purchased ${item.name}!`,
        item
      };
    } catch (error) {
      logger.error('Error purchasing item:', error);
      return { success: false, message: 'An error occurred during purchase' };
    }
  }

  /**
   * Get shop items by category
   */
  static getShopItems(category?: string): ShopItem[] {
    if (category) {
      return SHOP_ITEMS.filter(item => item.category === category);
    }
    return SHOP_ITEMS;
  }

  /**
   * Get item by ID
   */
  static getItem(itemId: string): ShopItem | undefined {
    return SHOP_ITEMS.find(item => item.id === itemId);
  }

  /**
   * Get richest users leaderboard
   */
  static async getCoinLeaderboard(limit: number = 10): Promise<User[]> {
    try {
      const users = await query('users')
        .orderBy('coins', 'DESC')
        .limit(limit)
        .execute<User>();

      return users;
    } catch (error) {
      logger.error('Error getting coin leaderboard:', error);
      return [];
    }
  }

  /**
   * Calculate net worth (coins + estimated value of items)
   */
  static async calculateNetWorth(discordId: string): Promise<number> {
    try {
      const balance = await this.getBalance(discordId);

      // Get all purchase transactions
      const user = await UserModel.getByDiscordId(discordId);
      if (!user) return balance;

      const purchases = await query('transactions')
        .where('user_id', '=', user.id)
        .where('transaction_type', '=', 'spend')
        .execute<Transaction>();

      // Calculate value of items (70% of purchase price for resale value)
      const itemsValue = Math.floor(purchases.reduce((sum, t) => {
        if (t.metadata && (t.metadata as any).item_id) {
          return sum + Math.abs(t.amount) * 0.7;
        }
        return sum;
      }, 0));

      return balance + itemsValue;
    } catch (error) {
      logger.error('Error calculating net worth:', error);
      return 0;
    }
  }
}
