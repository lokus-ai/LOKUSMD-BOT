/**
 * User Progression Service
 * Automated role progression based on XP and activity
 */

import { GuildMember, Role, Guild } from 'discord.js';
import { UserModel } from '../database/models/user';
import { User } from '../database/models';
import { logger } from '../utils/logger';

export interface RoleProgression {
  name: string;
  emoji: string;
  minXP: number;
  maxXP: number;
  color: number;
  permissions?: string[];
}

// Automated Role Progression System
export const PROGRESSION_ROLES: RoleProgression[] = [
  {
    name: 'New Member',
    emoji: '🌱',
    minXP: 0,
    maxXP: 99,
    color: 0x95a5a6, // Gray
    permissions: ['VIEW_CHANNEL', 'SEND_MESSAGES', 'READ_MESSAGE_HISTORY']
  },
  {
    name: 'Active Member',
    emoji: '🌿',
    minXP: 100,
    maxXP: 499,
    color: 0x2ecc71, // Green
    permissions: ['VIEW_CHANNEL', 'SEND_MESSAGES', 'READ_MESSAGE_HISTORY', 'ADD_REACTIONS', 'EMBED_LINKS']
  },
  {
    name: 'Valued Member',
    emoji: '🌳',
    minXP: 500,
    maxXP: 1499,
    color: 0x27ae60, // Dark Green
    permissions: ['VIEW_CHANNEL', 'SEND_MESSAGES', 'READ_MESSAGE_HISTORY', 'ADD_REACTIONS', 'EMBED_LINKS', 'ATTACH_FILES', 'USE_EXTERNAL_EMOJIS']
  },
  {
    name: 'Core Member',
    emoji: '🌟',
    minXP: 1500,
    maxXP: 2999,
    color: 0xf39c12, // Orange
    permissions: ['VIEW_CHANNEL', 'SEND_MESSAGES', 'READ_MESSAGE_HISTORY', 'ADD_REACTIONS', 'EMBED_LINKS', 'ATTACH_FILES', 'USE_EXTERNAL_EMOJIS', 'CONNECT', 'SPEAK']
  },
  {
    name: 'Elite Member',
    emoji: '👑',
    minXP: 3000,
    maxXP: 999999999,
    color: 0xe74c3c, // Red/Gold
    permissions: ['VIEW_CHANNEL', 'SEND_MESSAGES', 'READ_MESSAGE_HISTORY', 'ADD_REACTIONS', 'EMBED_LINKS', 'ATTACH_FILES', 'USE_EXTERNAL_EMOJIS', 'CONNECT', 'SPEAK', 'USE_VAD', 'CHANGE_NICKNAME']
  }
];

export class UserProgressionService {
  /**
   * Get appropriate role for user's XP
   */
  static getRoleForXP(xp: number): RoleProgression | null {
    for (const role of PROGRESSION_ROLES) {
      if (xp >= role.minXP && xp <= role.maxXP) {
        return role;
      }
    }
    return null;
  }

  /**
   * Get next role in progression
   */
  static getNextRole(currentXP: number): RoleProgression | null {
    for (const role of PROGRESSION_ROLES) {
      if (currentXP < role.minXP) {
        return role;
      }
    }
    return null;
  }

  /**
   * Check and update user's progression roles
   */
  static async updateUserRoles(member: GuildMember, user: User): Promise<{ updated: boolean; newRole?: RoleProgression; oldRole?: RoleProgression }> {
    try {
      const guild = member.guild;
      const currentRole = this.getRoleForXP(user.xp);

      if (!currentRole) {
        logger.warn(`No role found for XP: ${user.xp}`);
        return { updated: false };
      }

      // Find or create the role in Discord
      let discordRole = guild.roles.cache.find(r => r.name === `${currentRole.emoji} ${currentRole.name}`);

      if (!discordRole) {
        try {
          discordRole = await guild.roles.create({
            name: `${currentRole.emoji} ${currentRole.name}`,
            color: currentRole.color,
            reason: 'Auto-created progression role',
            position: 1
          });
          logger.info(`Created progression role: ${discordRole.name}`);
        } catch (error) {
          logger.error('Error creating role:', error);
          return { updated: false };
        }
      }

      // Check if user already has this role
      if (member.roles.cache.has(discordRole.id)) {
        return { updated: false };
      }

      // Remove old progression roles
      const oldProgressionRoles = member.roles.cache.filter(r => {
        return PROGRESSION_ROLES.some(pr => r.name === `${pr.emoji} ${pr.name}`);
      });

      const oldRole = PROGRESSION_ROLES.find(pr =>
        oldProgressionRoles.some(r => r.name === `${pr.emoji} ${pr.name}`)
      );

      if (oldProgressionRoles.size > 0) {
        await member.roles.remove(oldProgressionRoles);
      }

      // Add new role
      await member.roles.add(discordRole);

      logger.info(`Updated roles for ${member.user.tag}: ${oldRole?.name || 'None'} -> ${currentRole.name}`);

      return {
        updated: true,
        newRole: currentRole,
        oldRole
      };
    } catch (error) {
      logger.error('Error updating user roles:', error);
      return { updated: false };
    }
  }

  /**
   * Initialize all progression roles in a guild
   */
  static async initializeProgressionRoles(guild: Guild): Promise<void> {
    try {
      logger.info(`Initializing progression roles for guild: ${guild.name}`);

      for (const roleConfig of PROGRESSION_ROLES) {
        const roleName = `${roleConfig.emoji} ${roleConfig.name}`;
        let role = guild.roles.cache.find(r => r.name === roleName);

        if (!role) {
          role = await guild.roles.create({
            name: roleName,
            color: roleConfig.color,
            reason: 'Progression role initialization',
            position: 1
          });
          logger.info(`Created role: ${roleName}`);
        } else {
          // Update existing role color if needed
          if (role.color !== roleConfig.color) {
            await role.edit({ color: roleConfig.color });
            logger.info(`Updated role color: ${roleName}`);
          }
        }
      }

      logger.info('Progression roles initialized successfully');
    } catch (error) {
      logger.error('Error initializing progression roles:', error);
    }
  }

  /**
   * Update all users' roles in a guild (bulk operation)
   */
  static async updateAllUserRoles(guild: Guild): Promise<{ updated: number; errors: number }> {
    try {
      logger.info(`Updating all user roles in guild: ${guild.name}`);

      const members = await guild.members.fetch();
      let updated = 0;
      let errors = 0;

      for (const [, member] of members) {
        if (member.user.bot) continue;

        try {
          const user = await UserModel.getByDiscordId(member.user.id);
          if (!user) continue;

          const result = await this.updateUserRoles(member, user);
          if (result.updated) updated++;
        } catch (error) {
          logger.error(`Error updating roles for ${member.user.tag}:`, error);
          errors++;
        }
      }

      logger.info(`Role update complete. Updated: ${updated}, Errors: ${errors}`);

      return { updated, errors };
    } catch (error) {
      logger.error('Error updating all user roles:', error);
      return { updated: 0, errors: 0 };
    }
  }

  /**
   * Get user's progression statistics
   */
  static getProgressionStats(user: User): {
    currentRole: RoleProgression | null;
    nextRole: RoleProgression | null;
    progress: number;
    xpToNext: number;
  } {
    const currentRole = this.getRoleForXP(user.xp);
    const nextRole = this.getNextRole(user.xp);

    let progress = 0;
    let xpToNext = 0;

    if (currentRole && nextRole) {
      const currentRoleXP = user.xp - currentRole.minXP;
      const requiredXP = nextRole.minXP - currentRole.minXP;
      progress = Math.floor((currentRoleXP / requiredXP) * 100);
      xpToNext = nextRole.minXP - user.xp;
    }

    return {
      currentRole,
      nextRole,
      progress,
      xpToNext
    };
  }

  /**
   * Get all users at a specific progression level
   */
  static async getUsersByRole(roleName: string): Promise<User[]> {
    try {
      const role = PROGRESSION_ROLES.find(r => r.name === roleName);
      if (!role) return [];

      const users = await UserModel.getUsersByXPRange(role.minXP, role.maxXP);
      return users;
    } catch (error) {
      logger.error('Error getting users by role:', error);
      return [];
    }
  }

  /**
   * Check if user meets requirements for special perks based on role
   */
  static hasRolePerk(user: User, perk: 'custom_emoji' | 'nickname' | 'voice_channel' | 'private_channel'): boolean {
    const currentRole = this.getRoleForXP(user.xp);
    if (!currentRole) return false;

    switch (perk) {
      case 'custom_emoji':
        // Level 5+ (Active Member)
        return user.xp >= 100;

      case 'nickname':
        // Level 10+ (Valued Member)
        return user.xp >= 500;

      case 'voice_channel':
        // Level 25+ (Core Member)
        return user.xp >= 1500;

      case 'private_channel':
        // Level 50+ (Elite Member)
        return user.xp >= 3000;

      default:
        return false;
    }
  }

  /**
   * Get role distribution statistics
   */
  static async getRoleDistribution(): Promise<Map<string, number>> {
    try {
      const distribution = new Map<string, number>();

      for (const role of PROGRESSION_ROLES) {
        const count = await UserModel.countUsersByXPRange(role.minXP, role.maxXP);
        distribution.set(role.name, count);
      }

      return distribution;
    } catch (error) {
      logger.error('Error getting role distribution:', error);
      return new Map();
    }
  }

  /**
   * Notify user of role progression
   */
  static async notifyRoleProgression(
    member: GuildMember,
    newRole: RoleProgression,
    oldRole?: RoleProgression
  ): Promise<void> {
    try {
      const message = oldRole
        ? `Congratulations! You've progressed from **${oldRole.emoji} ${oldRole.name}** to **${newRole.emoji} ${newRole.name}**!`
        : `Welcome! You've been assigned the role **${newRole.emoji} ${newRole.name}**!`;

      await member.send(message).catch(() => {
        logger.debug(`Could not send DM to ${member.user.tag}`);
      });
    } catch (error) {
      logger.error('Error notifying role progression:', error);
    }
  }
}

// Extension to UserModel for XP range queries
declare module '../database/models/user' {
  namespace UserModel {
    function getUsersByXPRange(minXP: number, maxXP: number): Promise<User[]>;
    function countUsersByXPRange(minXP: number, maxXP: number): Promise<number>;
  }
}

// Implement the extension methods
(UserModel as any).getUsersByXPRange = async function(minXP: number, maxXP: number): Promise<User[]> {
  const { query } = await import('../database/utils');
  return await query('users')
    .where('xp', '>=', minXP)
    .where('xp', '<=', maxXP)
    .execute<User>();
};

(UserModel as any).countUsersByXPRange = async function(minXP: number, maxXP: number): Promise<number> {
  const { query } = await import('../database/utils');
  const result = await query('users')
    .select('COUNT(*) as count')
    .where('xp', '>=', minXP)
    .where('xp', '<=', maxXP)
    .executeOne<{ count: number }>();

  return result?.count || 0;
};
