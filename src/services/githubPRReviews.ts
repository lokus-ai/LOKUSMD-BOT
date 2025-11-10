import { EmbedBuilder, ButtonBuilder, ActionRowBuilder, ButtonStyle, TextChannel, User } from 'discord.js';
import { GitHubService } from './githubService';
import { ExtendedClient } from '../types';
import logger from '../utils/logger';
import { Pool } from 'pg';

/**
 * GitHub PR Review Service
 * Handles PR review requests, notifications, and interactive review workflows
 */
export class GitHubPRReviewService {
  private githubService: GitHubService;
  private client: ExtendedClient;
  private db: Pool;

  constructor(client: ExtendedClient, githubService: GitHubService, db: Pool) {
    this.client = client;
    this.githubService = githubService;
    this.db = db;
  }

  /**
   * Handle PR marked as "ready for review"
   * - Parse CODEOWNERS
   * - Identify relevant reviewers
   * - Send DMs to Discord users
   * - Create interactive review buttons
   */
  async handleReadyForReview(prNumber: number, channelId: string): Promise<void> {
    try {
      logger.info(`Processing ready for review: PR #${prNumber}`);

      const prDetails = await this.githubService.getPullRequestDetails(prNumber);
      const suggestedReviewers = await this.githubService.getSuggestedReviewers(prNumber);

      logger.info(`Suggested reviewers for PR #${prNumber}:`, suggestedReviewers);

      // Get Discord users mapped to GitHub usernames
      const discordUsers = await this.getDiscordUsersFromGithubUsernames(suggestedReviewers);

      // Create review notification embed
      const embed = this.createReviewRequestEmbed(prDetails);
      const buttons = this.createReviewButtons(prNumber);

      // Post to channel
      const channel = this.client.channels.cache.get(channelId) as TextChannel;
      if (channel) {
        const mentions = discordUsers.map(userId => `<@${userId}>`).join(' ');
        const message = discordUsers.length > 0
          ? `${mentions} - Your review is requested!`
          : 'Review requested for this PR';

        await channel.send({
          content: message,
          embeds: [embed],
          components: [buttons],
        });
      }

      // Send DMs to reviewers
      await this.sendReviewDMs(discordUsers, prDetails);

      // Request reviewers on GitHub if not already requested
      if (suggestedReviewers.length > 0) {
        try {
          await this.githubService.requestReviewers(prNumber, suggestedReviewers);
        } catch (error) {
          logger.warn(`Could not request reviewers on GitHub: ${error}`);
        }
      }
    } catch (error) {
      logger.error(`Error handling ready for review for PR #${prNumber}:`, error);
    }
  }

  /**
   * Handle PR review submission
   */
  async handleReviewSubmitted(
    prNumber: number,
    reviewer: { login: string; avatar_url: string },
    reviewState: string,
    reviewBody: string,
    channelId: string
  ): Promise<void> {
    try {
      const prDetails = await this.githubService.getPullRequestDetails(prNumber);

      const embed = new EmbedBuilder()
        .setColor(this.getReviewStateColor(reviewState))
        .setTitle(`${this.getReviewStateEmoji(reviewState)} Review on PR #${prNumber}`)
        .setURL(prDetails.html_url)
        .setDescription(`**${prDetails.title}**\n\n${reviewBody || 'No comment provided'}`)
        .setAuthor({
          name: `${reviewer.login} submitted a review`,
          iconURL: reviewer.avatar_url,
        })
        .addFields(
          { name: 'Review State', value: reviewState, inline: true },
          { name: 'PR Author', value: prDetails.user.login, inline: true }
        )
        .setTimestamp();

      const channel = this.client.channels.cache.get(channelId) as TextChannel;
      if (channel) {
        await channel.send({ embeds: [embed] });
      }

      // Notify PR author
      const authorDiscordId = await this.getDiscordIdFromGithubUsername(prDetails.user.login);
      if (authorDiscordId) {
        await this.sendReviewNotificationDM(authorDiscordId, prDetails, reviewer, reviewState);
      }
    } catch (error) {
      logger.error(`Error handling review submission for PR #${prNumber}:`, error);
    }
  }

  /**
   * Handle issue/PR assignment
   */
  async handleAssignment(
    type: 'issue' | 'pr',
    number: number,
    assignee: { login: string; avatar_url: string },
    title: string,
    url: string
  ): Promise<void> {
    try {
      const discordId = await this.getDiscordIdFromGithubUsername(assignee.login);

      if (!discordId) {
        logger.info(`No Discord mapping found for GitHub user: ${assignee.login}`);
        return;
      }

      const user = await this.client.users.fetch(discordId);
      if (!user) return;

      const embed = new EmbedBuilder()
        .setColor(0x0366d6)
        .setTitle(`You've been assigned to ${type} #${number}`)
        .setURL(url)
        .setDescription(`**${title}**`)
        .setThumbnail(assignee.avatar_url)
        .addFields(
          { name: 'Type', value: type.toUpperCase(), inline: true },
          { name: 'Number', value: `#${number}`, inline: true }
        )
        .setTimestamp();

      const buttons = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel(`View ${type.toUpperCase()}`)
            .setStyle(ButtonStyle.Link)
            .setURL(url)
        );

      await user.send({ embeds: [embed], components: [buttons] });
      logger.info(`Sent assignment notification to Discord user ${discordId} for ${type} #${number}`);
    } catch (error) {
      logger.error(`Error handling assignment notification:`, error);
    }
  }

  /**
   * Create interactive review embed
   */
  private createReviewRequestEmbed(prDetails: any): EmbedBuilder {
    const codeDiff = prDetails.files
      .slice(0, 3)
      .map((f: any) => `\`${f.filename}\` (+${f.additions}/-${f.deletions})`)
      .join('\n');

    return new EmbedBuilder()
      .setColor(0x0366d6)
      .setTitle(`Review Requested: ${prDetails.title}`)
      .setURL(prDetails.html_url)
      .setDescription(prDetails.body.substring(0, 300) || 'No description provided')
      .setAuthor({
        name: `${prDetails.user.login} opened this PR`,
        iconURL: prDetails.user.avatar_url,
      })
      .addFields(
        { name: 'Changed Files', value: `${prDetails.changed_files} files`, inline: true },
        { name: 'Changes', value: `+${prDetails.additions}/-${prDetails.deletions}`, inline: true },
        { name: 'Commits', value: `${prDetails.commits}`, inline: true },
        { name: 'Files Modified', value: codeDiff || 'No files', inline: false }
      )
      .setTimestamp();
  }

  /**
   * Create review action buttons
   */
  private createReviewButtons(prNumber: number): ActionRowBuilder<ButtonBuilder> {
    return new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View PR')
          .setStyle(ButtonStyle.Link)
          .setURL(`${this.githubService.getRepoUrl()}/pull/${prNumber}`),
        new ButtonBuilder()
          .setLabel('View Files')
          .setStyle(ButtonStyle.Link)
          .setURL(`${this.githubService.getRepoUrl()}/pull/${prNumber}/files`),
        new ButtonBuilder()
          .setLabel('View Commits')
          .setStyle(ButtonStyle.Link)
          .setURL(`${this.githubService.getRepoUrl()}/pull/${prNumber}/commits`)
      );
  }

  /**
   * Send review request DMs to Discord users
   */
  private async sendReviewDMs(discordUserIds: string[], prDetails: any): Promise<void> {
    for (const userId of discordUserIds) {
      try {
        const user = await this.client.users.fetch(userId);
        if (!user) continue;

        const embed = new EmbedBuilder()
          .setColor(0x0366d6)
          .setTitle(`Your review is requested on PR #${prDetails.number}`)
          .setURL(prDetails.html_url)
          .setDescription(`**${prDetails.title}**\n\n${prDetails.body.substring(0, 200) || 'No description'}`)
          .setAuthor({
            name: `${prDetails.user.login} is requesting your review`,
            iconURL: prDetails.user.avatar_url,
          })
          .addFields(
            { name: 'Files Changed', value: `${prDetails.changed_files}`, inline: true },
            { name: 'Changes', value: `+${prDetails.additions}/-${prDetails.deletions}`, inline: true }
          )
          .setTimestamp();

        const buttons = new ActionRowBuilder<ButtonBuilder>()
          .addComponents(
            new ButtonBuilder()
              .setLabel('Review on GitHub')
              .setStyle(ButtonStyle.Link)
              .setURL(prDetails.html_url)
          );

        await user.send({ embeds: [embed], components: [buttons] });
        logger.info(`Sent review request DM to user ${userId}`);
      } catch (error) {
        logger.error(`Failed to send DM to user ${userId}:`, error);
      }
    }
  }

  /**
   * Send review notification DM to PR author
   */
  private async sendReviewNotificationDM(
    userId: string,
    prDetails: any,
    reviewer: { login: string; avatar_url: string },
    reviewState: string
  ): Promise<void> {
    try {
      const user = await this.client.users.fetch(userId);
      if (!user) return;

      const embed = new EmbedBuilder()
        .setColor(this.getReviewStateColor(reviewState))
        .setTitle(`${this.getReviewStateEmoji(reviewState)} Your PR received a review`)
        .setURL(prDetails.html_url)
        .setDescription(`**PR #${prDetails.number}: ${prDetails.title}**`)
        .setAuthor({
          name: `${reviewer.login} reviewed your PR`,
          iconURL: reviewer.avatar_url,
        })
        .addFields(
          { name: 'Review State', value: reviewState, inline: true }
        )
        .setTimestamp();

      const buttons = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel('View Review')
            .setStyle(ButtonStyle.Link)
            .setURL(prDetails.html_url)
        );

      await user.send({ embeds: [embed], components: [buttons] });
    } catch (error) {
      logger.error(`Failed to send review notification DM:`, error);
    }
  }

  /**
   * Get Discord user IDs from GitHub usernames
   */
  private async getDiscordUsersFromGithubUsernames(githubUsernames: string[]): Promise<string[]> {
    if (githubUsernames.length === 0) return [];

    try {
      const placeholders = githubUsernames.map((_, i) => `$${i + 1}`).join(',');
      const query = `
        SELECT discord_id
        FROM github_user_mappings
        WHERE github_username = ANY($1::text[])
      `;

      const result = await this.db.query(query, [githubUsernames]);
      return result.rows.map(row => row.discord_id);
    } catch (error) {
      logger.error('Error fetching Discord users from GitHub usernames:', error);
      return [];
    }
  }

  /**
   * Get Discord ID from single GitHub username
   */
  private async getDiscordIdFromGithubUsername(githubUsername: string): Promise<string | null> {
    try {
      const query = `
        SELECT discord_id
        FROM github_user_mappings
        WHERE github_username = $1
      `;

      const result = await this.db.query(query, [githubUsername]);
      return result.rows.length > 0 ? result.rows[0].discord_id : null;
    } catch (error) {
      logger.error(`Error fetching Discord ID for GitHub user ${githubUsername}:`, error);
      return null;
    }
  }

  /**
   * Map GitHub username to Discord ID
   */
  async mapGithubToDiscord(githubUsername: string, discordId: string): Promise<boolean> {
    try {
      const query = `
        INSERT INTO github_user_mappings (github_username, discord_id, created_at)
        VALUES ($1, $2, NOW())
        ON CONFLICT (github_username)
        DO UPDATE SET discord_id = $2, updated_at = NOW()
      `;

      await this.db.query(query, [githubUsername, discordId]);
      logger.info(`Mapped GitHub user ${githubUsername} to Discord ID ${discordId}`);
      return true;
    } catch (error) {
      logger.error('Error mapping GitHub user to Discord:', error);
      return false;
    }
  }

  /**
   * Remove GitHub to Discord mapping
   */
  async unmapGithubFromDiscord(githubUsername: string): Promise<boolean> {
    try {
      const query = `DELETE FROM github_user_mappings WHERE github_username = $1`;
      await this.db.query(query, [githubUsername]);
      logger.info(`Removed mapping for GitHub user ${githubUsername}`);
      return true;
    } catch (error) {
      logger.error('Error removing GitHub mapping:', error);
      return false;
    }
  }

  /**
   * Get all mappings for a guild
   */
  async getAllMappings(guildId: string): Promise<Array<{ github_username: string; discord_id: string }>> {
    try {
      const query = `
        SELECT github_username, discord_id
        FROM github_user_mappings
        WHERE guild_id = $1 OR guild_id IS NULL
        ORDER BY github_username
      `;

      const result = await this.db.query(query, [guildId]);
      return result.rows;
    } catch (error) {
      logger.error('Error fetching all mappings:', error);
      return [];
    }
  }

  /**
   * Helper methods for review states
   */
  private getReviewStateColor(state: string): number {
    switch (state.toLowerCase()) {
      case 'approved':
        return 0x28a745; // Green
      case 'changes_requested':
        return 0xd73a49; // Red
      case 'commented':
        return 0x6f42c1; // Purple
      default:
        return 0x7289da; // Blue
    }
  }

  private getReviewStateEmoji(state: string): string {
    switch (state.toLowerCase()) {
      case 'approved':
        return '✅';
      case 'changes_requested':
        return '❌';
      case 'commented':
        return '💬';
      default:
        return '👀';
    }
  }
}
