import { Octokit } from '@octokit/rest';
import { Client, EmbedBuilder, TextChannel } from 'discord.js';
import { database } from '../utils/database';
import logger from '../utils/logger';
import dotenv from 'dotenv';

dotenv.config();

export class GitHubUpdatesService {
  private octokit: Octokit;
  private owner: string;
  private repo: string;
  private updatesChannelName: string = 'github-updates';

  constructor() {
    this.octokit = new Octokit({
      auth: process.env.GITHUB_TOKEN
    });

    // Get repository info from environment
    this.owner = process.env.GITHUB_REPO_OWNER || 'owner';
    this.repo = process.env.GITHUB_REPO_NAME || 'repo';
  }

  /**
   * Main method to check for all updates and post to Discord
   */
  async checkAndPostUpdates(client: Client): Promise<void> {
    logger.info('Checking GitHub for updates...');

    try {
      // Get or create the updates channel
      const channel = await this.getOrCreateUpdatesChannel(client);
      if (!channel) {
        logger.error('Could not find or create updates channel');
        return;
      }

      // Check for new events
      const newPRs = await this.checkPullRequests();
      const newReleases = await this.checkReleases();
      const newIssues = await this.checkIssues();
      const newCommits = await this.checkCommits();

      // Post updates to channel
      for (const pr of newPRs) {
        await this.postUpdate(channel, pr);
      }

      for (const release of newReleases) {
        await this.postUpdate(channel, release);
      }

      for (const issue of newIssues) {
        await this.postUpdate(channel, issue);
      }

      for (const commit of newCommits) {
        await this.postUpdate(channel, commit);
      }

      const totalUpdates = newPRs.length + newReleases.length + newIssues.length + newCommits.length;
      if (totalUpdates > 0) {
        logger.info(`Posted ${totalUpdates} GitHub updates`);
      } else {
        logger.info('No new GitHub updates');
      }

    } catch (error) {
      logger.error('Error checking GitHub updates:', error);
    }
  }

  /**
   * Get or create the #github-updates channel
   */
  private async getOrCreateUpdatesChannel(client: Client): Promise<TextChannel | null> {
    const guild = client.guilds.cache.first();
    if (!guild) return null;

    // Try to find existing channel
    let channel = guild.channels.cache.find(
      ch => ch.name === this.updatesChannelName && ch.isTextBased()
    ) as TextChannel;

    // Create if doesn't exist
    if (!channel) {
      try {
        channel = await guild.channels.create({
          name: this.updatesChannelName,
          topic: 'Automated GitHub repository updates - PRs, releases, issues, and commits',
        }) as TextChannel;

        // Send welcome message
        const welcomeEmbed = new EmbedBuilder()
          .setColor(0x238636)
          .setTitle('🚀 GitHub Updates Channel')
          .setDescription(`This channel will automatically post updates from **${this.owner}/${this.repo}**`)
          .addFields(
            { name: '📢 What\'s Posted', value: '• Pull Requests\n• Releases\n• Issues\n• Commits to main/master', inline: true },
            { name: '⏱️ Frequency', value: 'Every 2 hours', inline: true }
          )
          .setFooter({ text: 'Stay up-to-date with all repository activity!' })
          .setTimestamp();

        await channel.send({ embeds: [welcomeEmbed] });
        logger.info(`Created ${this.updatesChannelName} channel`);
      } catch (error) {
        logger.error('Failed to create updates channel:', error);
        return null;
      }
    }

    return channel;
  }

  /**
   * Check for new pull requests
   */
  private async checkPullRequests(): Promise<any[]> {
    try {
      const { data: prs } = await this.octokit.pulls.list({
        owner: this.owner,
        repo: this.repo,
        state: 'all',
        sort: 'created',
        direction: 'desc',
        per_page: 10
      });

      const newUpdates: any[] = [];

      for (const pr of prs) {
        const eventId = `pr-${pr.number}`;
        const hasUpdate = await database.hasGitHubUpdate('pull_request', eventId);

        if (!hasUpdate) {
          const state = pr.merged_at ? 'merged' : pr.state;
          const color = state === 'merged' ? 0x8957E5 : state === 'open' ? 0x238636 : 0xDA3633;
          const emoji = state === 'merged' ? '🟣' : state === 'open' ? '🟢' : '🔴';

          newUpdates.push({
            type: 'pull_request',
            id: eventId,
            title: pr.title,
            description: pr.body?.substring(0, 200) || 'No description',
            url: pr.html_url,
            author: pr.user?.login || 'Unknown',
            createdAt: pr.created_at,
            embed: new EmbedBuilder()
              .setColor(color)
              .setTitle(`${emoji} Pull Request ${state === 'merged' ? 'Merged' : state === 'open' ? 'Opened' : 'Closed'}: #${pr.number}`)
              .setDescription(`**${pr.title}**\n\n${pr.body?.substring(0, 300) || 'No description provided'}`)
              .addFields(
                { name: '👤 Author', value: pr.user?.login || 'Unknown', inline: true },
                { name: '🔗 Link', value: `[View PR](${pr.html_url})`, inline: true }
              )
              .setTimestamp(new Date(pr.created_at))
          });

          await database.logGitHubUpdate('pull_request', eventId, pr.title, pr.body || '', pr.html_url, pr.user?.login || 'Unknown', pr.created_at);
        }
      }

      return newUpdates;
    } catch (error) {
      logger.error('Error checking pull requests:', error);
      return [];
    }
  }

  /**
   * Check for new releases
   */
  private async checkReleases(): Promise<any[]> {
    try {
      const { data: releases } = await this.octokit.repos.listReleases({
        owner: this.owner,
        repo: this.repo,
        per_page: 5
      });

      const newUpdates: any[] = [];

      for (const release of releases) {
        const eventId = `release-${release.id}`;
        const hasUpdate = await database.hasGitHubUpdate('release', eventId);

        if (!hasUpdate) {
          newUpdates.push({
            type: 'release',
            id: eventId,
            title: release.name || release.tag_name,
            description: release.body?.substring(0, 200) || 'No release notes',
            url: release.html_url,
            author: release.author?.login || 'Unknown',
            createdAt: release.created_at,
            embed: new EmbedBuilder()
              .setColor(0xF97316)
              .setTitle(`🎉 New Release: ${release.name || release.tag_name}`)
              .setDescription(release.body?.substring(0, 1000) || 'No release notes provided')
              .addFields(
                { name: '🏷️ Tag', value: release.tag_name, inline: true },
                { name: '👤 Published by', value: release.author?.login || 'Unknown', inline: true },
                { name: '🔗 Link', value: `[View Release](${release.html_url})`, inline: true }
              )
              .setTimestamp(new Date(release.created_at))
          });

          await database.logGitHubUpdate('release', eventId, release.name || release.tag_name, release.body || '', release.html_url, release.author?.login || 'Unknown', release.created_at);
        }
      }

      return newUpdates;
    } catch (error) {
      logger.error('Error checking releases:', error);
      return [];
    }
  }

  /**
   * Check for new issues
   */
  private async checkIssues(): Promise<any[]> {
    try {
      const { data: issues } = await this.octokit.issues.listForRepo({
        owner: this.owner,
        repo: this.repo,
        state: 'all',
        sort: 'created',
        direction: 'desc',
        per_page: 10
      });

      const newUpdates: any[] = [];

      for (const issue of issues) {
        // Skip pull requests (they show up in issues API)
        if (issue.pull_request) continue;

        const eventId = `issue-${issue.number}`;
        const hasUpdate = await database.hasGitHubUpdate('issue', eventId);

        if (!hasUpdate) {
          const state = issue.state;
          const color = state === 'open' ? 0x238636 : 0x8957E5;
          const emoji = state === 'open' ? '🟢' : '🟣';

          newUpdates.push({
            type: 'issue',
            id: eventId,
            title: issue.title,
            description: issue.body?.substring(0, 200) || 'No description',
            url: issue.html_url,
            author: issue.user?.login || 'Unknown',
            createdAt: issue.created_at,
            embed: new EmbedBuilder()
              .setColor(color)
              .setTitle(`${emoji} Issue ${state === 'open' ? 'Opened' : 'Closed'}: #${issue.number}`)
              .setDescription(`**${issue.title}**\n\n${issue.body?.substring(0, 300) || 'No description provided'}`)
              .addFields(
                { name: '👤 Author', value: issue.user?.login || 'Unknown', inline: true },
                { name: '🏷️ Labels', value: issue.labels.map((l: any) => l.name).join(', ') || 'None', inline: true },
                { name: '🔗 Link', value: `[View Issue](${issue.html_url})`, inline: true }
              )
              .setTimestamp(new Date(issue.created_at))
          });

          await database.logGitHubUpdate('issue', eventId, issue.title, issue.body || '', issue.html_url, issue.user?.login || 'Unknown', issue.created_at);
        }
      }

      return newUpdates;
    } catch (error) {
      logger.error('Error checking issues:', error);
      return [];
    }
  }

  /**
   * Check for new commits to main/master branch
   */
  private async checkCommits(): Promise<any[]> {
    try {
      // Try main branch first, then master
      let branch = 'main';
      try {
        await this.octokit.repos.getBranch({
          owner: this.owner,
          repo: this.repo,
          branch: 'main'
        });
      } catch {
        branch = 'master';
      }

      const { data: commits } = await this.octokit.repos.listCommits({
        owner: this.owner,
        repo: this.repo,
        sha: branch,
        per_page: 5
      });

      const newUpdates: any[] = [];

      for (const commit of commits) {
        const eventId = `commit-${commit.sha}`;
        const hasUpdate = await database.hasGitHubUpdate('commit', eventId);

        if (!hasUpdate) {
          newUpdates.push({
            type: 'commit',
            id: eventId,
            title: commit.commit.message.split('\n')[0],
            description: commit.commit.message,
            url: commit.html_url,
            author: commit.commit.author?.name || commit.author?.login || 'Unknown',
            createdAt: commit.commit.author?.date || new Date().toISOString(),
            embed: new EmbedBuilder()
              .setColor(0x0969DA)
              .setTitle(`💾 New Commit to ${branch}`)
              .setDescription(`**${commit.commit.message.split('\n')[0]}**\n\n\`\`\`${commit.commit.message.substring(0, 500)}\`\`\``)
              .addFields(
                { name: '👤 Author', value: commit.commit.author?.name || 'Unknown', inline: true },
                { name: '🔑 SHA', value: commit.sha.substring(0, 7), inline: true },
                { name: '🔗 Link', value: `[View Commit](${commit.html_url})`, inline: true }
              )
              .setTimestamp(new Date(commit.commit.author?.date || Date.now()))
          });

          await database.logGitHubUpdate('commit', eventId, commit.commit.message.split('\n')[0], commit.commit.message, commit.html_url, commit.commit.author?.name || 'Unknown', commit.commit.author?.date || new Date().toISOString());
        }
      }

      return newUpdates;
    } catch (error) {
      logger.error('Error checking commits:', error);
      return [];
    }
  }

  /**
   * Post an update to the Discord channel
   */
  private async postUpdate(channel: TextChannel, update: any): Promise<void> {
    try {
      await channel.send({ embeds: [update.embed] });
    } catch (error) {
      logger.error('Error posting update:', error);
    }
  }
}
