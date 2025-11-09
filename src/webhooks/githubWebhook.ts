import express from 'express';
import crypto from 'crypto';
import { EmbedBuilder, TextChannel, ButtonBuilder, ActionRowBuilder, ButtonStyle } from 'discord.js';
import { GitHubService } from '../services/githubService';
import { GitHubWebhookPayload } from '../types';
import { ExtendedClient } from '../types';
import logger from '../utils/logger';
import { config } from '../utils/config';

export class GitHubWebhookHandler {
  private githubService: GitHubService;
  private client: ExtendedClient;
  private app: express.Application;
  private webhookSecret: string;

  constructor(client: ExtendedClient, githubService: GitHubService) {
    this.client = client;
    this.githubService = githubService;
    this.app = express();
    this.webhookSecret = process.env.GITHUB_WEBHOOK_SECRET || '';

    this.setupMiddleware();
    this.setupRoutes();
  }

  private setupMiddleware(): void {
    // Raw body parser for webhook signature verification
    this.app.use('/webhook/github', express.raw({ type: 'application/json' }));
    this.app.use(express.json());
  }

  private setupRoutes(): void {
    // GitHub webhook endpoint
    this.app.post('/webhook/github', async (req, res) => {
      try {
        const signature = req.headers['x-hub-signature-256'] as string;
        const event = req.headers['x-github-event'] as string;
        const deliveryId = req.headers['x-github-delivery'] as string;

        if (!this.verifySignature(req.body, signature)) {
          logger.warn(`Invalid webhook signature for delivery ${deliveryId}`);
          return res.status(401).json({ error: 'Unauthorized' });
        }

        const payload: GitHubWebhookPayload = JSON.parse(req.body.toString());
        
        logger.info(`Received GitHub webhook: ${event} (${deliveryId})`);
        
        await this.handleWebhookEvent(event, payload);
        
        res.status(200).json({ success: true });
      } catch (error) {
        logger.error('Error processing GitHub webhook:', error);
        res.status(500).json({ error: 'Internal server error' });
      }
    });

    // Health check endpoint
    this.app.get('/webhook/health', (req, res) => {
      res.status(200).json({ 
        status: 'healthy', 
        timestamp: new Date().toISOString(),
        github_service: this.githubService.isServiceEnabled()
      });
    });
  }

  private verifySignature(payload: Buffer, signature: string): boolean {
    if (!this.webhookSecret) {
      logger.warn('Webhook secret not configured, skipping signature verification');
      return true; // Allow in development
    }

    const expectedSignature = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(payload)
      .digest('hex');

    const computedSignature = `sha256=${expectedSignature}`;
    
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(computedSignature)
    );
  }

  private async handleWebhookEvent(event: string, payload: GitHubWebhookPayload): Promise<void> {
    try {
      switch (event) {
        case 'issues':
          await this.handleIssueEvent(payload);
          break;
        case 'pull_request':
          await this.handlePullRequestEvent(payload);
          break;
        case 'push':
          await this.handlePushEvent(payload);
          break;
        case 'release':
          await this.handleReleaseEvent(payload);
          break;
        case 'star':
          await this.handleStarEvent(payload);
          break;
        case 'fork':
          await this.handleForkEvent(payload);
          break;
        case 'workflow_run':
          await this.handleWorkflowRunEvent(payload);
          break;
        case 'discussion':
          await this.handleDiscussionEvent(payload);
          break;
        case 'milestone':
          await this.handleMilestoneEvent(payload);
          break;
        default:
          logger.info(`Unhandled webhook event: ${event}`);
      }

      // Emit event for other services to listen
      this.githubService.emitWebhookEvent(event, payload);
    } catch (error) {
      logger.error(`Error handling ${event} webhook:`, error);
    }
  }

  private async handleIssueEvent(payload: GitHubWebhookPayload): Promise<void> {
    if (!payload.issue) return;

    const { action, issue, sender } = payload;
    const channelId = config.channels.github;

    if (!channelId) return;

    const channel = this.client.channels.cache.get(channelId) as TextChannel;
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setTimestamp()
      .setFooter({ text: `#${issue.number}` });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View Issue')
          .setStyle(ButtonStyle.Link)
          .setURL(issue.html_url)
      );

    switch (action) {
      case 'opened':
        embed
          .setColor(0x28a745)
          .setTitle(`🐛 New Issue: ${issue.title}`)
          .setURL(issue.html_url)
          .setDescription(this.truncateText(issue.body, 300))
          .setAuthor({
            name: `${sender.login} opened an issue`,
            iconURL: sender.avatar_url,
            url: sender.html_url
          })
          .addFields(
            { name: '📊 State', value: issue.state, inline: true },
            { name: '👤 Author', value: issue.user.login, inline: true }
          );

        if (issue.labels.length > 0) {
          const labels = issue.labels.map(label => `\`${label.name}\``).join(' ');
          embed.addFields({ name: '🏷️ Labels', value: labels, inline: false });
        }
        break;

      case 'closed':
        embed
          .setColor(0x6f42c1)
          .setTitle(`✅ Issue Closed: ${issue.title}`)
          .setURL(issue.html_url)
          .setAuthor({
            name: `${sender.login} closed an issue`,
            iconURL: sender.avatar_url,
            url: sender.html_url
          });
        break;

      case 'reopened':
        embed
          .setColor(0x28a745)
          .setTitle(`🔄 Issue Reopened: ${issue.title}`)
          .setURL(issue.html_url)
          .setAuthor({
            name: `${sender.login} reopened an issue`,
            iconURL: sender.avatar_url,
            url: sender.html_url
          });
        break;

      case 'labeled':
      case 'unlabeled':
        // Only notify for important labels
        const importantLabels = ['bug', 'critical', 'security', 'breaking-change'];
        const hasImportantLabel = issue.labels.some(label => 
          importantLabels.includes(label.name.toLowerCase())
        );
        
        if (!hasImportantLabel) return;

        embed
          .setColor(0xff9500)
          .setTitle(`🏷️ Issue ${action}: ${issue.title}`)
          .setURL(issue.html_url)
          .setAuthor({
            name: `${sender.login} ${action} an issue`,
            iconURL: sender.avatar_url,
            url: sender.html_url
          });
        break;

      default:
        return; // Don't send notification for other actions
    }

    await channel.send({ embeds: [embed], components: [buttons] });
  }

  private async handlePullRequestEvent(payload: GitHubWebhookPayload): Promise<void> {
    if (!payload.pull_request) return;

    const { action, pull_request, sender } = payload;
    const channelId = config.channels.github;

    if (!channelId) return;

    const channel = this.client.channels.cache.get(channelId) as TextChannel;
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setTimestamp()
      .setFooter({ text: `#${pull_request.number}` });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View PR')
          .setStyle(ButtonStyle.Link)
          .setURL(pull_request.html_url),
        new ButtonBuilder()
          .setLabel('View Files')
          .setStyle(ButtonStyle.Link)
          .setURL(`${pull_request.html_url}/files`)
      );

    switch (action) {
      case 'opened':
        embed
          .setColor(0x28a745)
          .setTitle(`🔄 New Pull Request: ${pull_request.title}`)
          .setURL(pull_request.html_url)
          .setDescription(this.truncateText(pull_request.body, 300))
          .setAuthor({
            name: `${sender.login} opened a pull request`,
            iconURL: sender.avatar_url,
            url: sender.html_url
          })
          .addFields(
            { name: '📊 State', value: pull_request.state, inline: true },
            { name: '👤 Author', value: pull_request.user.login, inline: true },
            { name: '🚧 Draft', value: pull_request.draft ? 'Yes' : 'No', inline: true }
          );
        break;

      case 'closed':
        const isMerged = pull_request.merged_at !== null;
        embed
          .setColor(isMerged ? 0x8b5cf6 : 0x6f42c1)
          .setTitle(`${isMerged ? '✅ PR Merged' : '❌ PR Closed'}: ${pull_request.title}`)
          .setURL(pull_request.html_url)
          .setAuthor({
            name: `${sender.login} ${isMerged ? 'merged' : 'closed'} a pull request`,
            iconURL: sender.avatar_url,
            url: sender.html_url
          });
        break;

      case 'reopened':
        embed
          .setColor(0x28a745)
          .setTitle(`🔄 PR Reopened: ${pull_request.title}`)
          .setURL(pull_request.html_url)
          .setAuthor({
            name: `${sender.login} reopened a pull request`,
            iconURL: sender.avatar_url,
            url: sender.html_url
          });
        break;

      case 'ready_for_review':
        embed
          .setColor(0x0366d6)
          .setTitle(`👀 PR Ready for Review: ${pull_request.title}`)
          .setURL(pull_request.html_url)
          .setAuthor({
            name: `${sender.login} marked PR as ready for review`,
            iconURL: sender.avatar_url,
            url: sender.html_url
          });
        break;

      default:
        return; // Don't send notification for other actions
    }

    await channel.send({ embeds: [embed], components: [buttons] });
  }

  private async handlePushEvent(payload: GitHubWebhookPayload): Promise<void> {
    if (!payload.commits || payload.commits.length === 0) return;

    const { ref, commits, sender, repository } = payload;
    const branch = ref?.replace('refs/heads/', '') || 'unknown';
    
    // Only notify for main/master branch pushes or if it's a large push
    const isMainBranch = ['main', 'master', 'develop'].includes(branch.toLowerCase());
    const isLargePush = commits.length > 3;
    
    if (!isMainBranch && !isLargePush) return;

    const channelId = config.channels.github;
    if (!channelId) return;

    const channel = this.client.channels.cache.get(channelId) as TextChannel;
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setColor(0x0366d6)
      .setTitle(`📤 ${commits.length} new commit${commits.length > 1 ? 's' : ''} to ${branch}`)
      .setURL(`${repository.html_url}/commits/${branch}`)
      .setAuthor({
        name: `${sender.login} pushed to ${branch}`,
        iconURL: sender.avatar_url,
        url: sender.html_url
      })
      .setTimestamp();

    // Show first few commits
    const commitList = commits.slice(0, 5).map(commit => {
      const shortSha = commit.id.substring(0, 7);
      const message = this.truncateText(commit.message.split('\n')[0], 50);
      return `[\`${shortSha}\`](${commit.url}) ${message}`;
    }).join('\n');

    embed.setDescription(commitList);

    if (commits.length > 5) {
      embed.setFooter({ text: `... and ${commits.length - 5} more commits` });
    }

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View Commits')
          .setStyle(ButtonStyle.Link)
          .setURL(`${repository.html_url}/commits/${branch}`)
      );

    await channel.send({ embeds: [embed], components: [buttons] });
  }

  private async handleReleaseEvent(payload: GitHubWebhookPayload): Promise<void> {
    if (!payload.release) return;

    const { action, release, sender } = payload;
    
    if (action !== 'published') return;

    const channelId = config.channels.github;
    if (!channelId) return;

    const channel = this.client.channels.cache.get(channelId) as TextChannel;
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setColor(0x28a745)
      .setTitle(`🚀 New Release: ${release.name || release.tag_name}`)
      .setURL(release.html_url)
      .setDescription(this.truncateText(release.body, 500))
      .setAuthor({
        name: `${sender.login} published a release`,
        iconURL: sender.avatar_url,
        url: sender.html_url
      })
      .addFields(
        { name: '🏷️ Tag', value: release.tag_name, inline: true },
        { name: '⚡ Type', value: release.prerelease ? '🧪 Pre-release' : '✅ Stable', inline: true },
        { name: '📦 Assets', value: release.assets.length.toString(), inline: true }
      )
      .setTimestamp();

    if (release.assets.length > 0) {
      const assetList = release.assets.slice(0, 3).map(asset => {
        const sizeInMB = (asset.size / 1024 / 1024).toFixed(1);
        return `📦 [${asset.name}](${asset.browser_download_url}) (${sizeInMB}MB)`;
      }).join('\n');
      
      embed.addFields({ name: '📥 Downloads', value: assetList, inline: false });
    }

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View Release')
          .setStyle(ButtonStyle.Link)
          .setURL(release.html_url),
        new ButtonBuilder()
          .setLabel('Download')
          .setStyle(ButtonStyle.Link)
          .setURL(`${release.html_url}/archive/${release.tag_name}.zip`)
      );

    await channel.send({ embeds: [embed], components: [buttons] });
  }

  private async handleStarEvent(payload: GitHubWebhookPayload): Promise<void> {
    const { action, sender, repository } = payload;
    
    if (action !== 'created') return;

    // Only notify for milestone stars (every 10, 25, 50, 100, etc.)
    const starCount = repository.stars;
    const milestones = [10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000];
    
    if (!milestones.includes(starCount)) return;

    const channelId = config.channels.github;
    if (!channelId) return;

    const channel = this.client.channels.cache.get(channelId) as TextChannel;
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setColor(0xffd700)
      .setTitle(`⭐ Milestone Reached: ${starCount} Stars!`)
      .setURL(repository.html_url)
      .setDescription(`Thanks to ${sender.login} for starring the repository!`)
      .setAuthor({
        name: sender.login,
        iconURL: sender.avatar_url,
        url: sender.html_url
      })
      .setThumbnail('https://github.githubassets.com/images/modules/site/icons/star.svg')
      .setTimestamp();

    await channel.send({ embeds: [embed] });
  }

  private async handleForkEvent(payload: GitHubWebhookPayload): Promise<void> {
    const { sender, repository } = payload;
    
    // Only notify for fork milestones
    const forkCount = repository.forks;
    const milestones = [5, 10, 25, 50, 100, 250, 500];
    
    if (!milestones.includes(forkCount)) return;

    const channelId = config.channels.github;
    if (!channelId) return;

    const channel = this.client.channels.cache.get(channelId) as TextChannel;
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setColor(0x6f42c1)
      .setTitle(`🍴 Fork Milestone: ${forkCount} Forks!`)
      .setURL(repository.html_url)
      .setDescription(`${sender.login} forked the repository!`)
      .setAuthor({
        name: sender.login,
        iconURL: sender.avatar_url,
        url: sender.html_url
      })
      .setTimestamp();

    await channel.send({ embeds: [embed] });
  }

  private async handleWorkflowRunEvent(payload: any): Promise<void> {
    const { action, workflow_run, sender, repository } = payload;
    
    if (action !== 'completed') return;

    // Only notify for failed workflows on main branches
    const isMainBranch = ['main', 'master', 'develop'].includes(workflow_run.head_branch?.toLowerCase() || '');
    const isFailed = workflow_run.conclusion === 'failure';
    
    if (!isMainBranch || !isFailed) return;

    const channelId = config.channels.github;
    if (!channelId) return;

    const channel = this.client.channels.cache.get(channelId) as TextChannel;
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setColor(0xd73a49)
      .setTitle(`❌ Workflow Failed: ${workflow_run.name}`)
      .setURL(workflow_run.html_url)
      .setDescription(`Workflow failed on ${workflow_run.head_branch} branch`)
      .setAuthor({
        name: `Triggered by ${sender.login}`,
        iconURL: sender.avatar_url,
        url: sender.html_url
      })
      .addFields(
        { name: '🌿 Branch', value: workflow_run.head_branch, inline: true },
        { name: '🔧 SHA', value: workflow_run.head_sha.substring(0, 7), inline: true },
        { name: '⏱️ Duration', value: this.calculateDuration(workflow_run.created_at, workflow_run.updated_at), inline: true }
      )
      .setTimestamp();

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View Workflow')
          .setStyle(ButtonStyle.Link)
          .setURL(workflow_run.html_url)
      );

    await channel.send({ embeds: [embed], components: [buttons] });
  }

  private async handleDiscussionEvent(payload: any): Promise<void> {
    const { action, discussion, sender } = payload;
    
    if (action !== 'created') return;

    const channelId = config.channels.github;
    if (!channelId) return;

    const channel = this.client.channels.cache.get(channelId) as TextChannel;
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setColor(0x8b5cf6)
      .setTitle(`💬 New Discussion: ${discussion.title}`)
      .setURL(discussion.html_url)
      .setDescription(this.truncateText(discussion.body, 300))
      .setAuthor({
        name: `${sender.login} started a discussion`,
        iconURL: sender.avatar_url,
        url: sender.html_url
      })
      .addFields(
        { name: '📂 Category', value: discussion.category.name, inline: true },
        { name: '💬 Comments', value: discussion.comments.toString(), inline: true }
      )
      .setTimestamp();

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('Join Discussion')
          .setStyle(ButtonStyle.Link)
          .setURL(discussion.html_url)
      );

    await channel.send({ embeds: [embed], components: [buttons] });
  }

  private async handleMilestoneEvent(payload: any): Promise<void> {
    const { action, milestone, sender } = payload;
    
    if (!['created', 'closed'].includes(action)) return;

    const channelId = config.channels.github;
    if (!channelId) return;

    const channel = this.client.channels.cache.get(channelId) as TextChannel;
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setTimestamp()
      .setAuthor({
        name: `${sender.login} ${action} a milestone`,
        iconURL: sender.avatar_url,
        url: sender.html_url
      });

    if (action === 'created') {
      embed
        .setColor(0x28a745)
        .setTitle(`🎯 New Milestone: ${milestone.title}`)
        .setDescription(milestone.description || 'No description provided')
        .addFields(
          { name: '📊 Progress', value: `0/${milestone.open_issues + milestone.closed_issues} issues`, inline: true }
        );
      
      if (milestone.due_on) {
        embed.addFields({ name: '📅 Due Date', value: `<t:${Math.floor(new Date(milestone.due_on).getTime() / 1000)}:D>`, inline: true });
      }
    } else {
      embed
        .setColor(0x6f42c1)
        .setTitle(`🎯 Milestone Completed: ${milestone.title}`)
        .addFields(
          { name: '✅ Completed Issues', value: milestone.closed_issues.toString(), inline: true },
          { name: '📅 Closed', value: `<t:${Math.floor(new Date(milestone.closed_at).getTime() / 1000)}:D>`, inline: true }
        );
    }

    await channel.send({ embeds: [embed] });
  }

  private truncateText(text: string, maxLength: number): string {
    if (!text) return 'No description provided';
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength - 3) + '...';
  }

  private calculateDuration(start: string, end: string): string {
    const startTime = new Date(start).getTime();
    const endTime = new Date(end).getTime();
    const durationMs = endTime - startTime;
    
    const minutes = Math.floor(durationMs / 60000);
    const seconds = Math.floor((durationMs % 60000) / 1000);
    
    if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    } else {
      return `${seconds}s`;
    }
  }

  public startServer(port: number = 3000): void {
    this.app.listen(port, () => {
      logger.info(`GitHub webhook server listening on port ${port}`);
    });
  }

  public getApp(): express.Application {
    return this.app;
  }
}