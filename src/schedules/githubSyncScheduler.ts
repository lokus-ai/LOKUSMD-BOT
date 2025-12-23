import * as cron from 'node-cron';
import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import * as Database from 'better-sqlite3';
import axios from 'axios';
import logger from '../utils/logger';

/**
 * GitHub Sync Scheduler
 * Daily synchronization of GitHub contributions for all verified users
 * Runs at 2 AM daily
 */
export class GitHubSyncScheduler {
  private db: Database.Database;
  private client: Client;
  private scheduledTask?: cron.ScheduledTask;
  private isRunning: boolean = false;
  private githubToken?: string;
  private adminChannelId?: string;

  constructor(db: Database.Database, client: Client, githubToken?: string, adminChannelId?: string) {
    this.db = db;
    this.client = client;
    this.githubToken = githubToken || process.env.GITHUB_TOKEN;
    this.adminChannelId = adminChannelId || process.env.ADMIN_CHANNEL_ID;
  }

  /**
   * Start the GitHub sync scheduler
   * Runs daily at 2 AM (0 2 * * *)
   */
  start(): void {
    if (this.isRunning) {
      logger.warn('GitHub sync scheduler is already running');
      return;
    }

    // Schedule for 2 AM daily
    this.scheduledTask = cron.schedule('0 2 * * *', async () => {
      await this.performDailySync();
    });

    this.isRunning = true;
    logger.info('GitHub sync scheduler started (runs daily at 2 AM)');
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (!this.isRunning) {
      logger.warn('GitHub sync scheduler is not running');
      return;
    }

    if (this.scheduledTask) {
      this.scheduledTask.stop();
      this.scheduledTask = undefined;
    }

    this.isRunning = false;
    logger.info('GitHub sync scheduler stopped');
  }

  /**
   * Perform daily GitHub contribution sync for all verified users
   */
  async performDailySync(): Promise<void> {
    const startTime = Date.now();
    logger.info('Starting daily GitHub sync...');

    const summary = {
      totalUsers: 0,
      successCount: 0,
      failureCount: 0,
      totalXPAwarded: 0,
      newContributions: 0,
      errors: [] as string[]
    };

    try {
      // Fetch all verified users
      const verifiedUsers = this.db
        .prepare('SELECT discord_id, github_username, verified FROM github_users WHERE verified = 1')
        .all() as Array<{ discord_id: string; github_username: string; verified: number }>;

      summary.totalUsers = verifiedUsers.length;
      logger.info(`Found ${verifiedUsers.length} verified users to sync`);

      if (verifiedUsers.length === 0) {
        logger.info('No verified users to sync');
        await this.sendSummaryToAdmin(summary, startTime);
        return;
      }

      // Sync each user's contributions
      for (const user of verifiedUsers) {
        try {
          const result = await this.syncUserContributions(user.discord_id, user.github_username);

          if (result.success) {
            summary.successCount++;
            summary.totalXPAwarded += result.xpAwarded || 0;
            summary.newContributions += result.newContributions || 0;
          } else {
            summary.failureCount++;
            summary.errors.push(`${user.github_username}: ${result.error}`);
          }

          // Small delay to avoid rate limiting
          await this.delay(1000);
        } catch (error) {
          summary.failureCount++;
          const errorMsg = error instanceof Error ? error.message : String(error);
          summary.errors.push(`${user.github_username}: ${errorMsg}`);
          logger.error(`Error syncing user ${user.github_username}:`, error);
        }
      }

      logger.info(`Daily GitHub sync completed: ${summary.successCount} succeeded, ${summary.failureCount} failed`);

      // Send summary to admin channel
      await this.sendSummaryToAdmin(summary, startTime);

    } catch (error) {
      logger.error('Fatal error during daily GitHub sync:', error);
      summary.errors.push(`Fatal error: ${error instanceof Error ? error.message : String(error)}`);
      await this.sendSummaryToAdmin(summary, startTime);
    }
  }

  /**
   * Sync contributions for a single user
   */
  private async syncUserContributions(
    discordId: string,
    githubUsername: string
  ): Promise<{ success: boolean; xpAwarded?: number; newContributions?: number; error?: string }> {
    try {
      logger.info(`Syncing contributions for ${githubUsername} (${discordId})`);

      if (!this.githubToken) {
        return { success: false, error: 'GitHub token not configured' };
      }

      // Fetch user's recent activity (last 24 hours)
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

      // Fetch commits, PRs, issues, and reviews
      const [commits, prs, issues, reviews] = await Promise.all([
        this.fetchUserCommits(githubUsername, yesterday),
        this.fetchUserPRs(githubUsername, yesterday),
        this.fetchUserIssues(githubUsername, yesterday),
        this.fetchUserReviews(githubUsername, yesterday)
      ]);

      let xpAwarded = 0;
      let newContributions = 0;

      // Process commits (10 XP each)
      for (const commit of commits) {
        const exists = this.db
          .prepare('SELECT id FROM github_contributions WHERE discord_id = ? AND url = ?')
          .get(discordId, commit.html_url);

        if (!exists) {
          this.db
            .prepare(`
              INSERT INTO github_contributions
              (discord_id, type, repo, title, url, additions, deletions, xp_awarded, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
              discordId,
              'commit',
              commit.repo,
              commit.message,
              commit.html_url,
              commit.additions || 0,
              commit.deletions || 0,
              10,
              Date.now()
            );
          xpAwarded += 10;
          newContributions++;
        }
      }

      // Process PRs (50 XP each)
      for (const pr of prs) {
        const exists = this.db
          .prepare('SELECT id FROM github_contributions WHERE discord_id = ? AND url = ?')
          .get(discordId, pr.html_url);

        if (!exists) {
          this.db
            .prepare(`
              INSERT INTO github_contributions
              (discord_id, type, repo, title, url, additions, deletions, xp_awarded, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
              discordId,
              'pull_request',
              pr.repo,
              pr.title,
              pr.html_url,
              pr.additions || 0,
              pr.deletions || 0,
              50,
              Date.now()
            );
          xpAwarded += 50;
          newContributions++;
        }
      }

      // Process issues (25 XP each)
      for (const issue of issues) {
        const exists = this.db
          .prepare('SELECT id FROM github_contributions WHERE discord_id = ? AND url = ?')
          .get(discordId, issue.html_url);

        if (!exists) {
          this.db
            .prepare(`
              INSERT INTO github_contributions
              (discord_id, type, repo, title, url, additions, deletions, xp_awarded, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
              discordId,
              'issue',
              issue.repo,
              issue.title,
              issue.html_url,
              0,
              0,
              25,
              Date.now()
            );
          xpAwarded += 25;
          newContributions++;
        }
      }

      // Process reviews (75 XP each)
      for (const review of reviews) {
        const exists = this.db
          .prepare('SELECT id FROM github_contributions WHERE discord_id = ? AND url = ?')
          .get(discordId, review.html_url);

        if (!exists) {
          this.db
            .prepare(`
              INSERT INTO github_contributions
              (discord_id, type, repo, title, url, additions, deletions, xp_awarded, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `)
            .run(
              discordId,
              'review',
              review.repo,
              review.title,
              review.html_url,
              0,
              0,
              75,
              Date.now()
            );
          xpAwarded += 75;
          newContributions++;
        }
      }

      // Award XP to user
      if (xpAwarded > 0) {
        const user = this.db.prepare('SELECT xp, level FROM users WHERE user_id = ?').get(discordId) as any;

        if (user) {
          const newXP = user.xp + xpAwarded;
          const newLevel = this.calculateLevel(newXP);

          this.db
            .prepare('UPDATE users SET xp = ?, level = ? WHERE user_id = ?')
            .run(newXP, newLevel, discordId);

          // Update role if level changed
          if (newLevel > user.level) {
            await this.updateUserRoles(discordId, newLevel);
          }
        }
      }

      // Update GitHub stats
      this.updateGitHubStats(discordId, commits.length, prs.length, issues.length, reviews.length);

      return { success: true, xpAwarded, newContributions };
    } catch (error) {
      logger.error(`Error syncing ${githubUsername}:`, error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Fetch user's recent commits
   */
  private async fetchUserCommits(username: string, since: string): Promise<any[]> {
    try {
      const response = await axios.get(
        `https://api.github.com/search/commits?q=author:${username}+committer-date:>${since.split('T')[0]}&sort=committer-date&per_page=100`,
        {
          headers: {
            Authorization: `Bearer ${this.githubToken}`,
            Accept: 'application/vnd.github.cloak-preview+json'
          }
        }
      );

      return response.data.items.map((item: any) => ({
        html_url: item.html_url,
        repo: item.repository.full_name,
        message: item.commit.message.split('\n')[0],
        additions: item.stats?.additions || 0,
        deletions: item.stats?.deletions || 0
      }));
    } catch (error) {
      logger.error(`Error fetching commits for ${username}:`, error);
      return [];
    }
  }

  /**
   * Fetch user's recent PRs
   */
  private async fetchUserPRs(username: string, since: string): Promise<any[]> {
    try {
      const response = await axios.get(
        `https://api.github.com/search/issues?q=author:${username}+type:pr+created:>${since.split('T')[0]}&sort=created&per_page=100`,
        {
          headers: {
            Authorization: `Bearer ${this.githubToken}`,
            Accept: 'application/vnd.github.v3+json'
          }
        }
      );

      return response.data.items.map((item: any) => ({
        html_url: item.html_url,
        repo: item.repository_url.split('/').slice(-2).join('/'),
        title: item.title,
        additions: 0,
        deletions: 0
      }));
    } catch (error) {
      logger.error(`Error fetching PRs for ${username}:`, error);
      return [];
    }
  }

  /**
   * Fetch user's recent issues
   */
  private async fetchUserIssues(username: string, since: string): Promise<any[]> {
    try {
      const response = await axios.get(
        `https://api.github.com/search/issues?q=author:${username}+type:issue+created:>${since.split('T')[0]}&sort=created&per_page=100`,
        {
          headers: {
            Authorization: `Bearer ${this.githubToken}`,
            Accept: 'application/vnd.github.v3+json'
          }
        }
      );

      return response.data.items.map((item: any) => ({
        html_url: item.html_url,
        repo: item.repository_url.split('/').slice(-2).join('/'),
        title: item.title
      }));
    } catch (error) {
      logger.error(`Error fetching issues for ${username}:`, error);
      return [];
    }
  }

  /**
   * Fetch user's recent reviews
   */
  private async fetchUserReviews(username: string, since: string): Promise<any[]> {
    try {
      // GitHub doesn't have a direct search API for reviews, so we return empty
      // In production, you'd need to search for PRs and check review comments
      return [];
    } catch (error) {
      logger.error(`Error fetching reviews for ${username}:`, error);
      return [];
    }
  }

  /**
   * Update GitHub stats for a user
   */
  private updateGitHubStats(
    discordId: string,
    commits: number,
    prs: number,
    issues: number,
    reviews: number
  ): void {
    try {
      const stats = this.db
        .prepare('SELECT * FROM github_stats WHERE discord_id = ?')
        .get(discordId) as any;

      if (stats) {
        this.db
          .prepare(`
            UPDATE github_stats
            SET total_commits = total_commits + ?,
                total_prs = total_prs + ?,
                total_issues = total_issues + ?,
                total_reviews = total_reviews + ?,
                last_synced = ?
            WHERE discord_id = ?
          `)
          .run(commits, prs, issues, reviews, Date.now(), discordId);
      } else {
        this.db
          .prepare(`
            INSERT INTO github_stats
            (discord_id, total_commits, total_prs, total_issues, total_reviews, last_synced)
            VALUES (?, ?, ?, ?, ?, ?)
          `)
          .run(discordId, commits, prs, issues, reviews, Date.now());
      }
    } catch (error) {
      logger.error('Error updating GitHub stats:', error);
    }
  }

  /**
   * Calculate level from XP
   */
  private calculateLevel(xp: number): number {
    let level = 0;
    let requiredXP = 0;
    while (requiredXP <= xp) {
      level++;
      requiredXP += level * 100 + Math.pow(level, 2) * 50;
    }
    return level - 1;
  }

  /**
   * Update user's Discord roles based on level
   */
  private async updateUserRoles(discordId: string, level: number): Promise<void> {
    try {
      const guild = this.client.guilds.cache.first();
      if (!guild) return;

      const member = await guild.members.fetch(discordId).catch(() => null);
      if (!member) return;

      const LEVEL_ROLES: Record<number, string> = {
        5: 'Level 5',
        10: 'Level 10',
        20: 'Level 20',
        30: 'Level 30',
        50: 'Level 50'
      };

      for (const [lvl, roleName] of Object.entries(LEVEL_ROLES)) {
        const levelThreshold = parseInt(lvl);
        const role = guild.roles.cache.find((r) => r.name === roleName);

        if (role) {
          if (level >= levelThreshold && !member.roles.cache.has(role.id)) {
            await member.roles.add(role).catch(() => {});
          } else if (level < levelThreshold && member.roles.cache.has(role.id)) {
            await member.roles.remove(role).catch(() => {});
          }
        }
      }
    } catch (error) {
      logger.error('Error updating user roles:', error);
    }
  }

  /**
   * Send sync summary to admin channel
   */
  private async sendSummaryToAdmin(summary: any, startTime: number): Promise<void> {
    try {
      if (!this.adminChannelId) {
        logger.info('Admin channel not configured, skipping summary');
        return;
      }

      const channel = this.client.channels.cache.get(this.adminChannelId) as TextChannel;
      if (!channel) {
        logger.warn(`Admin channel ${this.adminChannelId} not found`);
        return;
      }

      const duration = Math.round((Date.now() - startTime) / 1000);
      const successRate = summary.totalUsers > 0
        ? Math.round((summary.successCount / summary.totalUsers) * 100)
        : 0;

      const embed = new EmbedBuilder()
        .setColor(summary.failureCount === 0 ? 0x00FF00 : 0xFFA500)
        .setTitle('📊 Daily GitHub Sync Report')
        .setDescription(`Completed synchronization of GitHub contributions`)
        .addFields(
          { name: '👥 Total Users', value: summary.totalUsers.toString(), inline: true },
          { name: '✅ Succeeded', value: summary.successCount.toString(), inline: true },
          { name: '❌ Failed', value: summary.failureCount.toString(), inline: true },
          { name: '✨ Total XP Awarded', value: summary.totalXPAwarded.toString(), inline: true },
          { name: '🎯 New Contributions', value: summary.newContributions.toString(), inline: true },
          { name: '⏱️ Duration', value: `${duration}s`, inline: true },
          { name: '📈 Success Rate', value: `${successRate}%`, inline: false }
        )
        .setTimestamp()
        .setFooter({ text: 'GitHub Sync Scheduler' });

      // Add errors if any
      if (summary.errors.length > 0) {
        const errorList = summary.errors.slice(0, 5).join('\n');
        embed.addFields({
          name: '⚠️ Errors',
          value: `\`\`\`${errorList}\`\`\``,
          inline: false
        });

        if (summary.errors.length > 5) {
          embed.addFields({
            name: '📝 Note',
            value: `... and ${summary.errors.length - 5} more errors`,
            inline: false
          });
        }
      }

      await channel.send({ embeds: [embed] });
    } catch (error) {
      logger.error('Error sending summary to admin:', error);
    }
  }

  /**
   * Utility delay function
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Manual trigger for testing
   */
  async runNow(): Promise<void> {
    logger.info('Manually triggering GitHub sync...');
    await this.performDailySync();
  }

  /**
   * Get scheduler status
   */
  getStatus(): { running: boolean; nextRun: string } {
    return {
      running: this.isRunning,
      nextRun: this.isRunning ? 'Daily at 2:00 AM' : 'Not scheduled'
    };
  }
}
