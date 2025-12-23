import * as cron from 'node-cron';
import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import * as Database from 'better-sqlite3';
import logger from '../utils/logger';

/**
 * Developer Showcase Scheduler
 * Weekly showcase of top contributors
 * Runs every Monday at 10 AM
 */
export class DeveloperShowcaseScheduler {
  private db: Database.Database;
  private client: Client;
  private scheduledTask?: cron.ScheduledTask;
  private isRunning: boolean = false;
  private showcaseChannelId?: string;

  constructor(db: Database.Database, client: Client, showcaseChannelId?: string) {
    this.db = db;
    this.client = client;
    this.showcaseChannelId = showcaseChannelId || process.env.SHOWCASE_CHANNEL_ID;
  }

  /**
   * Start the developer showcase scheduler
   * Runs every Monday at 10 AM (0 10 * * 1)
   */
  start(): void {
    if (this.isRunning) {
      logger.warn('Developer showcase scheduler is already running');
      return;
    }

    // Schedule for Monday at 10 AM
    this.scheduledTask = cron.schedule('0 10 * * 1', async () => {
      await this.performWeeklyShowcase();
    });

    this.isRunning = true;
    logger.info('Developer showcase scheduler started (runs every Monday at 10 AM)');
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (!this.isRunning) {
      logger.warn('Developer showcase scheduler is not running');
      return;
    }

    if (this.scheduledTask) {
      this.scheduledTask.stop();
      this.scheduledTask = undefined;
    }

    this.isRunning = false;
    logger.info('Developer showcase scheduler stopped');
  }

  /**
   * Perform weekly developer showcase
   */
  async performWeeklyShowcase(): Promise<void> {
    logger.info('Starting weekly developer showcase...');

    try {
      // Find top contributor of the past week
      const topContributor = await this.getTopContributor();

      if (!topContributor) {
        logger.info('No contributions found for this week');
        return;
      }

      // Post showcase to channel
      await this.postShowcase(topContributor);

      logger.info(`Weekly showcase posted for ${topContributor.username}`);
    } catch (error) {
      logger.error('Error performing weekly showcase:', error);
    }
  }

  /**
   * Get top contributor of the past week
   */
  private async getTopContributor(): Promise<any | null> {
    try {
      // Calculate date 7 days ago
      const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;

      // Get all contributions from the past week, grouped by user
      const contributions = this.db
        .prepare(`
          SELECT
            gc.discord_id,
            gu.github_username,
            COUNT(gc.id) as total_contributions,
            SUM(gc.xp_awarded) as total_xp,
            SUM(gc.additions) as total_additions,
            SUM(gc.deletions) as total_deletions,
            SUM(CASE WHEN gc.type = 'commit' THEN 1 ELSE 0 END) as commits,
            SUM(CASE WHEN gc.type = 'pull_request' THEN 1 ELSE 0 END) as pull_requests,
            SUM(CASE WHEN gc.type = 'issue' THEN 1 ELSE 0 END) as issues,
            SUM(CASE WHEN gc.type = 'review' THEN 1 ELSE 0 END) as reviews
          FROM github_contributions gc
          JOIN github_users gu ON gc.discord_id = gu.discord_id
          WHERE gc.created_at >= ?
            AND gu.verified = 1
          GROUP BY gc.discord_id, gu.github_username
          ORDER BY total_xp DESC, total_contributions DESC
          LIMIT 1
        `)
        .get(oneWeekAgo) as any;

      if (!contributions) {
        return null;
      }

      // Get user details
      const user = this.db
        .prepare('SELECT * FROM users WHERE user_id = ?')
        .get(contributions.discord_id) as any;

      // Get recent notable contributions
      const notableContributions = this.db
        .prepare(`
          SELECT type, repo, title, url, xp_awarded, additions, deletions, created_at
          FROM github_contributions
          WHERE discord_id = ? AND created_at >= ?
          ORDER BY xp_awarded DESC, created_at DESC
          LIMIT 5
        `)
        .all(contributions.discord_id, oneWeekAgo);

      // Get contribution streak
      const streak = this.db
        .prepare('SELECT current_streak, longest_streak FROM contribution_streaks WHERE discord_id = ?')
        .get(contributions.discord_id) as any;

      return {
        discordId: contributions.discord_id,
        username: contributions.github_username,
        totalContributions: contributions.total_contributions,
        totalXP: contributions.total_xp,
        totalAdditions: contributions.total_additions,
        totalDeletions: contributions.total_deletions,
        commits: contributions.commits,
        pullRequests: contributions.pull_requests,
        issues: contributions.issues,
        reviews: contributions.reviews,
        level: user?.level || 0,
        currentStreak: streak?.current_streak || 0,
        longestStreak: streak?.longest_streak || 0,
        notableContributions
      };
    } catch (error) {
      logger.error('Error getting top contributor:', error);
      return null;
    }
  }

  /**
   * Post showcase to Discord channel
   */
  private async postShowcase(contributor: any): Promise<void> {
    try {
      // Determine channel (showcase or general)
      let channelId = this.showcaseChannelId;

      if (!channelId) {
        // Try to find #showcase or #general channel
        const guild = this.client.guilds.cache.first();
        if (guild) {
          const showcaseChannel = guild.channels.cache.find(
            (c) => c.name === 'showcase' || c.name === 'general'
          );
          channelId = showcaseChannel?.id;
        }
      }

      if (!channelId) {
        logger.warn('Showcase channel not found');
        return;
      }

      const channel = this.client.channels.cache.get(channelId) as TextChannel;
      if (!channel) {
        logger.warn(`Channel ${channelId} not found`);
        return;
      }

      // Fetch Discord user for avatar
      const guild = this.client.guilds.cache.first();
      let avatarUrl = '';
      let displayName = contributor.username;

      if (guild) {
        const member = await guild.members.fetch(contributor.discordId).catch(() => null);
        if (member) {
          avatarUrl = member.user.displayAvatarURL({ size: 256 });
          displayName = member.user.username;
        }
      }

      // Build contribution breakdown
      const breakdown = [];
      if (contributor.commits > 0) breakdown.push(`${contributor.commits} commit${contributor.commits > 1 ? 's' : ''}`);
      if (contributor.pullRequests > 0) breakdown.push(`${contributor.pullRequests} PR${contributor.pullRequests > 1 ? 's' : ''}`);
      if (contributor.issues > 0) breakdown.push(`${contributor.issues} issue${contributor.issues > 1 ? 's' : ''}`);
      if (contributor.reviews > 0) breakdown.push(`${contributor.reviews} review${contributor.reviews > 1 ? 's' : ''}`);

      const contributionSummary = breakdown.join(', ') || 'Various contributions';

      // Generate fun facts
      const funFacts = this.generateFunFacts(contributor);

      // Build notable contributions list
      const notableList = contributor.notableContributions
        .slice(0, 3)
        .map((contrib: any) => {
          const emoji = this.getContributionEmoji(contrib.type);
          const title = contrib.title.length > 60 ? contrib.title.substring(0, 57) + '...' : contrib.title;
          return `${emoji} [${title}](${contrib.url})`;
        })
        .join('\n');

      // Create beautiful embed
      const embed = new EmbedBuilder()
        .setColor(0xFFD700)
        .setTitle('🌟 Developer of the Week 🌟')
        .setDescription(
          `This week's spotlight shines on **${displayName}** (@${contributor.username} on GitHub)!\n\n` +
          `They've made an incredible **${contributor.totalContributions} contributions** this week, ` +
          `earning **${contributor.totalXP} XP** and cementing their place as a top contributor!`
        )
        .setThumbnail(avatarUrl || `https://github.com/${contributor.username}.png`)
        .addFields(
          {
            name: '📊 Weekly Stats',
            value:
              `🎯 **Total Contributions:** ${contributor.totalContributions}\n` +
              `✨ **XP Earned:** ${contributor.totalXP}\n` +
              `📈 **Level:** ${contributor.level}\n` +
              `🔥 **Current Streak:** ${contributor.currentStreak} days`,
            inline: false
          },
          {
            name: '💻 Contribution Breakdown',
            value: contributionSummary,
            inline: false
          },
          {
            name: '📝 Code Impact',
            value:
              `**+${contributor.totalAdditions}** additions / ` +
              `**-${contributor.totalDeletions}** deletions`,
            inline: true
          },
          {
            name: '🏆 Best Streak',
            value: `${contributor.longestStreak} days`,
            inline: true
          }
        )
        .setFooter({ text: 'Keep up the amazing work! 🚀' })
        .setTimestamp();

      // Add notable contributions if any
      if (notableList) {
        embed.addFields({
          name: '🌟 Notable Contributions',
          value: notableList,
          inline: false
        });
      }

      // Add fun facts
      if (funFacts) {
        embed.addFields({
          name: '🎉 Fun Facts',
          value: funFacts,
          inline: false
        });
      }

      // Post to channel with mention
      await channel.send({
        content: `<@${contributor.discordId}> Congratulations! 🎊`,
        embeds: [embed]
      });
    } catch (error) {
      logger.error('Error posting showcase:', error);
    }
  }

  /**
   * Generate fun facts about the contributor
   */
  private generateFunFacts(contributor: any): string {
    const facts = [];

    // Lines of code changed
    const totalChanges = contributor.totalAdditions + contributor.totalDeletions;
    if (totalChanges > 1000) {
      facts.push(`📊 Changed over **${Math.round(totalChanges / 1000)}K lines** of code this week!`);
    } else if (totalChanges > 0) {
      facts.push(`📊 Modified **${totalChanges} lines** of code`);
    }

    // PR to commit ratio
    if (contributor.pullRequests > 0 && contributor.commits > 0) {
      const ratio = (contributor.pullRequests / contributor.commits * 100).toFixed(0);
      facts.push(`🔄 **${ratio}%** of commits came with PRs`);
    }

    // Review activity
    if (contributor.reviews > 0) {
      facts.push(`👀 Reviewed **${contributor.reviews}** pull request${contributor.reviews > 1 ? 's' : ''}!`);
    }

    // Current streak
    if (contributor.currentStreak >= 7) {
      facts.push(`🔥 On a **${contributor.currentStreak}-day contribution streak**!`);
    }

    // Consistency check
    if (contributor.totalContributions >= 7) {
      facts.push(`💪 Contributed every day this week!`);
    }

    // If no facts, add a generic one
    if (facts.length === 0) {
      facts.push('🎯 Every contribution counts toward building something amazing!');
    }

    return facts.join('\n');
  }

  /**
   * Get emoji for contribution type
   */
  private getContributionEmoji(type: string): string {
    const emojis: Record<string, string> = {
      commit: '📝',
      pull_request: '🔄',
      issue: '🐛',
      review: '👀'
    };
    return emojis[type] || '✨';
  }

  /**
   * Manual trigger for testing
   */
  async runNow(): Promise<void> {
    logger.info('Manually triggering weekly showcase...');
    await this.performWeeklyShowcase();
  }

  /**
   * Get scheduler status
   */
  getStatus(): { running: boolean; nextRun: string } {
    return {
      running: this.isRunning,
      nextRun: this.isRunning ? 'Every Monday at 10:00 AM' : 'Not scheduled'
    };
  }
}
