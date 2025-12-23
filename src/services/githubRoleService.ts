/**
 * GitHub Role Service
 * Manages automatic role assignment based on GitHub contribution stats
 *
 * USAGE EXAMPLE:
 *
 * // When syncing GitHub contributions (e.g., after webhook or manual sync):
 * import { awardGitHubXP, GitHubRoleService } from './enhanced-bot';
 *
 * // 1. Award XP for contribution
 * const result = await awardGitHubXP(
 *   discordId,
 *   'pr_merged',
 *   undefined,
 *   {
 *     repo: 'lokus-ai/lokus',
 *     title: 'Fix: Authentication bug',
 *     url: 'https://github.com/lokus-ai/lokus/pull/123',
 *     additions: 50,
 *     deletions: 10
 *   }
 * );
 *
 * // 2. Check and assign roles after XP is awarded
 * if (result.leveledUp) {
 *   console.log(`User leveled up to ${result.newLevel}!`);
 * }
 *
 * const assignedRoles = await GitHubRoleService.checkAndAssignRoles(
 *   guildId,
 *   discordId
 * );
 *
 * if (assignedRoles.length > 0) {
 *   console.log(`Assigned roles: ${assignedRoles.join(', ')}`);
 * }
 *
 * // 3. Get role thresholds
 * const thresholds = GitHubRoleService.getRoleThresholds();
 * console.log(thresholds);
 * // Output: {
 * //   Contributor: { threshold: 5, stat: 'merged_prs', description: '5+ merged PRs', color: '#57F287' },
 * //   ...
 * // }
 *
 * // 4. Check user's progress towards roles
 * const progress = GitHubRoleService.getRoleProgress(discordId);
 * console.log(progress);
 * // Output: [
 * //   { role: 'Contributor', qualified: true, current: 10, required: 5, percentage: 100 },
 * //   { role: 'Core Contributor', qualified: false, current: 10, required: 20, percentage: 50 },
 * //   ...
 * // ]
 */

import { Guild, GuildMember, ColorResolvable } from 'discord.js';
import Database from 'better-sqlite3';
import * as path from 'path';

// Database connection (using the same database as enhanced-bot)
const dbPath = path.join(__dirname, '../../bot-data.db');
const db = new Database(dbPath);

/**
 * Role thresholds and configurations
 */
interface RoleConfig {
  name: string;
  threshold: number;
  stat: 'merged_prs' | 'issues' | 'reviews';
  color: ColorResolvable;
  description: string;
}

const ROLE_CONFIGS: RoleConfig[] = [
  {
    name: 'Contributor',
    threshold: 5,
    stat: 'merged_prs',
    color: '#57F287',
    description: '5+ merged PRs'
  },
  {
    name: 'Core Contributor',
    threshold: 20,
    stat: 'merged_prs',
    color: '#5865F2',
    description: '20+ merged PRs'
  },
  {
    name: 'Maintainer',
    threshold: 50,
    stat: 'merged_prs',
    color: '#EB459E',
    description: '50+ merged PRs'
  },
  {
    name: 'Bug Hunter',
    threshold: 10,
    stat: 'issues',
    color: '#FEE75C',
    description: '10+ issues created'
  },
  {
    name: 'Code Reviewer',
    threshold: 25,
    stat: 'reviews',
    color: '#ED4245',
    description: '25+ PR reviews'
  }
];

export class GitHubRoleService {
  /**
   * Check GitHub stats and assign appropriate roles to a user
   * @param guildId Discord guild ID
   * @param discordId Discord user ID
   * @returns Array of role names that were assigned
   */
  static async checkAndAssignRoles(
    guildId: string,
    discordId: string
  ): Promise<string[]> {
    try {
      // Get guild
      const guild = await this.getGuild(guildId);
      if (!guild) {
        console.error('Guild not found');
        return [];
      }

      // Get member
      const member = await guild.members.fetch(discordId).catch(() => null);
      if (!member) {
        console.error('Member not found in guild');
        return [];
      }

      // Get GitHub stats from database
      const stats = db.prepare(`
        SELECT
          total_prs as merged_prs,
          total_issues as issues,
          total_reviews as reviews
        FROM github_stats
        WHERE discord_id = ?
      `).get(discordId) as { merged_prs: number; issues: number; reviews: number } | undefined;

      if (!stats) {
        console.log(`No GitHub stats found for user ${discordId}`);
        return [];
      }

      const assignedRoles: string[] = [];

      // Check each role config
      for (const roleConfig of ROLE_CONFIGS) {
        const statValue = stats[roleConfig.stat];

        // Check if user meets threshold
        if (statValue >= roleConfig.threshold) {
          // Check if user already has the role
          const existingRole = guild.roles.cache.find(r => r.name === roleConfig.name);

          if (existingRole && member.roles.cache.has(existingRole.id)) {
            // User already has this role
            continue;
          }

          // Create role if it doesn't exist
          let role = existingRole;
          if (!role) {
            console.log(`Creating role: ${roleConfig.name}`);
            role = await guild.roles.create({
              name: roleConfig.name,
              color: roleConfig.color,
              reason: `Auto-created for GitHub contribution tracking: ${roleConfig.description}`,
              mentionable: false,
              hoist: false
            });
          }

          // Assign role to member
          await member.roles.add(role, `Met GitHub contribution threshold: ${roleConfig.description}`);
          assignedRoles.push(roleConfig.name);

          console.log(`✅ Assigned role "${roleConfig.name}" to user ${discordId}`);

          // Send congratulations DM
          try {
            const user = await member.user;
            const colorHex = typeof roleConfig.color === 'string' ? roleConfig.color.replace('#', '') : '5865F2';
            await user.send({
              embeds: [{
                color: parseInt(colorHex, 16),
                title: `🎉 Congratulations! New Role Earned`,
                description: `You've been awarded the **${roleConfig.name}** role!`,
                fields: [
                  {
                    name: '📊 Achievement',
                    value: roleConfig.description,
                    inline: true
                  },
                  {
                    name: '🏆 Your Stats',
                    value: `${statValue} ${this.getStatLabel(roleConfig.stat)}`,
                    inline: true
                  },
                  {
                    name: '💡 What\'s Next?',
                    value: 'Keep contributing to unlock more roles and perks!',
                    inline: false
                  }
                ],
                footer: {
                  text: 'Lokus Community - GitHub Integration'
                },
                timestamp: new Date().toISOString()
              }]
            });
          } catch (dmError) {
            console.log(`Could not send DM to user ${discordId}:`, dmError);
          }
        }
      }

      return assignedRoles;
    } catch (error) {
      console.error('Error checking and assigning roles:', error);
      return [];
    }
  }

  /**
   * Get all role thresholds and requirements
   * @returns Object with role requirements
   */
  static getRoleThresholds(): Record<string, { threshold: number; stat: string; description: string; color: string }> {
    const thresholds: Record<string, any> = {};

    for (const config of ROLE_CONFIGS) {
      thresholds[config.name] = {
        threshold: config.threshold,
        stat: config.stat,
        description: config.description,
        color: config.color
      };
    }

    return thresholds;
  }

  /**
   * Get formatted label for stat type
   */
  private static getStatLabel(stat: string): string {
    switch (stat) {
      case 'merged_prs':
        return 'merged PRs';
      case 'issues':
        return 'issues created';
      case 'reviews':
        return 'PR reviews';
      default:
        return stat;
    }
  }

  /**
   * Get guild by ID (helper method that can be overridden in tests)
   */
  private static async getGuild(guildId: string): Promise<Guild | null> {
    // This will be populated by the bot's client instance
    // For now, return null - this should be set via setClient method
    if (!(global as any).__discordClient) {
      console.error('Discord client not set. Call GitHubRoleService.setClient() first.');
      return null;
    }

    return (global as any).__discordClient.guilds.cache.get(guildId) || null;
  }

  /**
   * Set the Discord client instance (to be called from bot initialization)
   */
  static setClient(client: any): void {
    (global as any).__discordClient = client;
  }

  /**
   * Remove GitHub-related roles from a user (for unlinking)
   */
  static async removeAllGitHubRoles(guildId: string, discordId: string): Promise<string[]> {
    try {
      const guild = await this.getGuild(guildId);
      if (!guild) return [];

      const member = await guild.members.fetch(discordId).catch(() => null);
      if (!member) return [];

      const removedRoles: string[] = [];

      for (const roleConfig of ROLE_CONFIGS) {
        const role = guild.roles.cache.find(r => r.name === roleConfig.name);
        if (role && member.roles.cache.has(role.id)) {
          await member.roles.remove(role, 'GitHub account unlinked');
          removedRoles.push(roleConfig.name);
        }
      }

      return removedRoles;
    } catch (error) {
      console.error('Error removing GitHub roles:', error);
      return [];
    }
  }

  /**
   * Get user's current GitHub stats from database
   */
  static getGitHubStats(discordId: string): { merged_prs: number; issues: number; reviews: number } | null {
    try {
      const stats = db.prepare(`
        SELECT
          total_prs as merged_prs,
          total_issues as issues,
          total_reviews as reviews
        FROM github_stats
        WHERE discord_id = ?
      `).get(discordId) as { merged_prs: number; issues: number; reviews: number } | undefined;

      return stats || null;
    } catch (error) {
      console.error('Error fetching GitHub stats:', error);
      return null;
    }
  }

  /**
   * Calculate which roles a user qualifies for (without assigning them)
   */
  static getQualifiedRoles(discordId: string): string[] {
    try {
      const stats = this.getGitHubStats(discordId);
      if (!stats) return [];

      const qualifiedRoles: string[] = [];

      for (const roleConfig of ROLE_CONFIGS) {
        const statValue = stats[roleConfig.stat];
        if (statValue >= roleConfig.threshold) {
          qualifiedRoles.push(roleConfig.name);
        }
      }

      return qualifiedRoles;
    } catch (error) {
      console.error('Error calculating qualified roles:', error);
      return [];
    }
  }

  /**
   * Get progress towards next role for a user
   */
  static getRoleProgress(discordId: string): Array<{
    role: string;
    qualified: boolean;
    current: number;
    required: number;
    percentage: number;
  }> {
    try {
      const stats = this.getGitHubStats(discordId);
      if (!stats) return [];

      const progress: Array<any> = [];

      for (const roleConfig of ROLE_CONFIGS) {
        const current = stats[roleConfig.stat];
        const required = roleConfig.threshold;
        const qualified = current >= required;
        const percentage = Math.min(Math.floor((current / required) * 100), 100);

        progress.push({
          role: roleConfig.name,
          qualified,
          current,
          required,
          percentage
        });
      }

      return progress;
    } catch (error) {
      console.error('Error calculating role progress:', error);
      return [];
    }
  }
}
