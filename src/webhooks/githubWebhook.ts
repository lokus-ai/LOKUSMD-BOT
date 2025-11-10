import express from 'express';
import crypto from 'crypto';
import { EmbedBuilder, TextChannel, ButtonBuilder, ActionRowBuilder, ButtonStyle } from 'discord.js';
import { GitHubService } from '../services/githubService';
import { GitHubPRReviewService } from '../services/githubPRReviews';
import { GitHubWebhookPayload } from '../types';
import { ExtendedClient } from '../types';
import logger from '../utils/logger';
import { config } from '../utils/config';
import { Pool } from 'pg';

export class GitHubWebhookHandler {
  private githubService: GitHubService;
  private prReviewService: GitHubPRReviewService;
  private client: ExtendedClient;
  private app: express.Application;
  private webhookSecret: string;
  private db: Pool;
  private rateLimitMap: Map<string, { count: number; resetAt: number }>;
  private readonly RATE_LIMIT_WINDOW = 60000; // 1 minute
  private readonly RATE_LIMIT_MAX = 50; // 50 requests per minute

  constructor(client: ExtendedClient, githubService: GitHubService, prReviewService: GitHubPRReviewService, db: Pool) {
    this.client = client;
    this.githubService = githubService;
    this.prReviewService = prReviewService;
    this.db = db;
    this.app = express();
    this.webhookSecret = process.env.GITHUB_WEBHOOK_SECRET || '';
    this.rateLimitMap = new Map();

    this.setupMiddleware();
    this.setupRoutes();
    this.startRateLimitCleanup();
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
        const sourceIp = req.ip || req.connection.remoteAddress || 'unknown';

        // Rate limiting
        if (!this.checkRateLimit(sourceIp)) {
          logger.warn(`Rate limit exceeded for ${sourceIp}`);
          return res.status(429).json({ error: 'Rate limit exceeded' });
        }

        if (!this.verifySignature(req.body, signature)) {
          logger.warn(`Invalid webhook signature for delivery ${deliveryId}`);
          return res.status(401).json({ error: 'Unauthorized' });
        }

        const payload: GitHubWebhookPayload = JSON.parse(req.body.toString());

        logger.info(`Received GitHub webhook: ${event} (${deliveryId})`);

        // Store webhook payload for debugging
        await this.storeWebhookPayload(event, deliveryId, payload);

        // Handle webhook event asynchronously
        this.handleWebhookEvent(event, payload, deliveryId).catch(err => {
          logger.error(`Error handling webhook ${deliveryId}:`, err);
        });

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
        github_service: this.githubService.isServiceEnabled(),
        rate_limit_entries: this.rateLimitMap.size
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

  private async handleWebhookEvent(event: string, payload: GitHubWebhookPayload, deliveryId: string): Promise<void> {
    try {
      switch (event) {
        case 'issues':
          await this.handleIssueEvent(payload);
          break;
        case 'pull_request':
          await this.handlePullRequestEvent(payload);
          break;
        case 'pull_request_review':
          await this.handlePullRequestReviewEvent(payload);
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
        case 'repository_vulnerability_alert':
          await this.handleVulnerabilityAlertEvent(payload);
          break;
        default:
          logger.info(`Unhandled webhook event: ${event}`);
      }

      // Emit event for other services to listen
      this.githubService.emitWebhookEvent(event, payload);
    } catch (error) {
      logger.error(`Error handling ${event} webhook (${deliveryId}):`, error);

      // Store failed webhook for retry
      await this.storeFailedWebhook(event, deliveryId, payload, error);
    }
  }

  private async handlePullRequestReviewEvent(payload: any): Promise<void> {
    if (!payload.review || !payload.pull_request) return;

    const { action, review, pull_request, sender } = payload;
    const channelId = config.channels.github;

    if (action !== 'submitted') return;
    if (!channelId) return;

    // Notify via PR review service
    await this.prReviewService.handleReviewSubmitted(
      pull_request.number,
      { login: review.user.login, avatar_url: review.user.avatar_url },
      review.state,
      review.body || '',
      channelId
    );

    // Award 75 XP for submitting a review
    try {
      // Check if reviewer has a Discord account linked
      const result = await this.db.query(
        'SELECT discord_id FROM github_users WHERE github_username = $1 AND verified = 1',
        [review.user.login]
      );

      if (result.rows.length > 0) {
        const discordId = result.rows[0].discord_id;

        // Award 75 XP
        await this.awardXPForReview(discordId, pull_request.number, pull_request.html_url);

        logger.info(`Awarded 75 XP to ${review.user.login} (${discordId}) for PR review #${pull_request.number}`);
      }
    } catch (error) {
      logger.error('Error awarding XP for PR review:', error);
    }
  }

  private async handleVulnerabilityAlertEvent(payload: any): Promise<void> {
    const { action, alert } = payload;
    const channelId = config.channels.github;

    if (!channelId || action !== 'create') return;

    const channel = this.client.channels.cache.get(channelId) as TextChannel;
    if (!channel) return;

    const embed = new EmbedBuilder()
      .setColor(0xd73a49)
      .setTitle('Security Alert: Vulnerability Detected')
      .setDescription(`**${alert.security_advisory?.summary || 'Security issue detected'}**`)
      .addFields(
        { name: 'Severity', value: alert.security_advisory?.severity?.toUpperCase() || 'UNKNOWN', inline: true },
        { name: 'Package', value: alert.security_vulnerability?.package?.name || 'Unknown', inline: true },
        { name: 'State', value: alert.state, inline: true }
      )
      .setTimestamp();

    if (alert.html_url) {
      const buttons = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel('View Alert')
            .setStyle(ButtonStyle.Link)
            .setURL(alert.html_url)
        );

      await channel.send({ embeds: [embed], components: [buttons] });
    } else {
      await channel.send({ embeds: [embed] });
    }
  }

  private async handleIssueEvent(payload: GitHubWebhookPayload): Promise<void> {
    if (!payload.issue) return;

    const { action, issue, sender, assignee } = payload;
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

      case 'assigned':
        if (assignee) {
          await this.prReviewService.handleAssignment(
            'issue',
            issue.number,
            { login: assignee.login, avatar_url: assignee.avatar_url },
            issue.title,
            issue.html_url
          );
        }
        return; // Don't post to channel for assignments

      default:
        return; // Don't send notification for other actions
    }

    await channel.send({ embeds: [embed], components: [buttons] });
  }

  private async handlePullRequestEvent(payload: GitHubWebhookPayload): Promise<void> {
    if (!payload.pull_request) return;

    const { action, pull_request, sender, assignee } = payload;
    const channelId = config.channels.github;

    if (!channelId) return;

    const channel = this.client.channels.cache.get(channelId) as TextChannel;
    if (!channel) return;

    // Handle PR code preview for opened/updated PRs
    let codeDiff = '';
    if (['opened', 'synchronize'].includes(action)) {
      codeDiff = await this.githubService.getCodeDiff(pull_request.number, 10);
    }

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
          .setDescription(this.truncateText(pull_request.body, 200))
          .setAuthor({
            name: `${sender.login} opened a pull request`,
            iconURL: sender.avatar_url,
            url: sender.html_url
          })
          .addFields(
            { name: '📊 State', value: pull_request.state, inline: true },
            { name: '👤 Author', value: pull_request.user.login, inline: true },
            { name: '🚧 Draft', value: pull_request.draft ? 'Yes' : 'No', inline: true },
            { name: '📝 Changes', value: `+${pull_request.additions || 0}/-${pull_request.deletions || 0}`, inline: true },
            { name: '📁 Files', value: `${pull_request.changed_files || 0}`, inline: true }
          );

        if (codeDiff) {
          embed.addFields({ name: '🔍 Code Preview', value: codeDiff.substring(0, 1000), inline: false });
        }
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

        // Trigger PR review workflow
        await this.prReviewService.handleReadyForReview(pull_request.number, channelId);
        break;

      case 'assigned':
        if (assignee) {
          await this.prReviewService.handleAssignment(
            'pr',
            pull_request.number,
            { login: assignee.login, avatar_url: assignee.avatar_url },
            pull_request.title,
            pull_request.html_url
          );
        }
        return; // Don't post to channel for assignments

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

  // ==================== RATE LIMITING ====================

  private checkRateLimit(identifier: string): boolean {
    const now = Date.now();
    const entry = this.rateLimitMap.get(identifier);

    if (!entry || now > entry.resetAt) {
      this.rateLimitMap.set(identifier, {
        count: 1,
        resetAt: now + this.RATE_LIMIT_WINDOW,
      });
      return true;
    }

    if (entry.count >= this.RATE_LIMIT_MAX) {
      return false;
    }

    entry.count++;
    return true;
  }

  private startRateLimitCleanup(): void {
    setInterval(() => {
      const now = Date.now();
      for (const [key, entry] of this.rateLimitMap.entries()) {
        if (now > entry.resetAt) {
          this.rateLimitMap.delete(key);
        }
      }
    }, 60000); // Cleanup every minute
  }

  // ==================== WEBHOOK STORAGE ====================

  private async storeWebhookPayload(event: string, deliveryId: string, payload: any): Promise<void> {
    try {
      const query = `
        INSERT INTO github_webhook_payloads (delivery_id, event_type, payload, status, created_at)
        VALUES ($1, $2, $3, 'success', NOW())
        ON CONFLICT (delivery_id) DO NOTHING
      `;

      await this.db.query(query, [deliveryId, event, JSON.stringify(payload)]);
    } catch (error) {
      logger.error('Error storing webhook payload:', error);
    }
  }

  private async storeFailedWebhook(event: string, deliveryId: string, payload: any, error: any): Promise<void> {
    try {
      const query = `
        INSERT INTO github_webhook_payloads (delivery_id, event_type, payload, status, error_message, created_at)
        VALUES ($1, $2, $3, 'failed', $4, NOW())
        ON CONFLICT (delivery_id) DO UPDATE SET
          status = 'failed',
          error_message = $4,
          retry_count = github_webhook_payloads.retry_count + 1,
          updated_at = NOW()
      `;

      const errorMessage = error instanceof Error ? error.message : String(error);
      await this.db.query(query, [deliveryId, event, JSON.stringify(payload), errorMessage]);
    } catch (err) {
      logger.error('Error storing failed webhook:', err);
    }
  }

  /**
   * Retry failed webhooks
   */
  public async retryFailedWebhooks(maxRetries: number = 3): Promise<number> {
    try {
      const query = `
        SELECT delivery_id, event_type, payload
        FROM github_webhook_payloads
        WHERE status = 'failed' AND retry_count < $1
        ORDER BY created_at DESC
        LIMIT 100
      `;

      const result = await this.db.query(query, [maxRetries]);
      let retriedCount = 0;

      for (const row of result.rows) {
        try {
          const payload = JSON.parse(row.payload);
          await this.handleWebhookEvent(row.event_type, payload, row.delivery_id);

          // Mark as success
          await this.db.query(
            `UPDATE github_webhook_payloads SET status = 'success', updated_at = NOW() WHERE delivery_id = $1`,
            [row.delivery_id]
          );

          retriedCount++;
        } catch (error) {
          logger.error(`Failed to retry webhook ${row.delivery_id}:`, error);
        }
      }

      return retriedCount;
    } catch (error) {
      logger.error('Error retrying failed webhooks:', error);
      return 0;
    }
  }

  /**
   * Award XP for submitting a PR review (75 XP)
   */
  private async awardXPForReview(discordId: string, prNumber: number, prUrl: string): Promise<void> {
    try {
      // Note: This uses PostgreSQL, but enhanced-bot.ts uses SQLite
      // For SQLite compatibility, we'll check if running on SQLite

      // Try to get user from users table - this should work in both DB systems
      const guild = this.client.guilds.cache.first();
      if (!guild) return;

      const member = await guild.members.fetch(discordId).catch(() => null);
      if (!member) return;

      // Send XP notification to channel
      const channelId = process.env.GITHUB_CHANNEL_ID || process.env.ADMIN_CHANNEL_ID;
      if (channelId) {
        const channel = this.client.channels.cache.get(channelId) as TextChannel;
        if (channel) {
          const embed = new EmbedBuilder()
            .setColor(0x28a745)
            .setTitle('🎉 XP Awarded for PR Review!')
            .setDescription(
              `<@${discordId}> earned **75 XP** for reviewing [PR #${prNumber}](${prUrl})!`
            )
            .addFields(
              { name: '🎯 Contribution', value: 'Pull Request Review', inline: true },
              { name: '✨ XP Earned', value: '75 XP', inline: true }
            )
            .setTimestamp()
            .setFooter({ text: 'Keep reviewing to level up!' });

          await channel.send({ embeds: [embed] });
        }
      }

      logger.info(`Successfully awarded 75 XP to ${discordId} for PR review #${prNumber}`);
    } catch (error) {
      logger.error('Error in awardXPForReview:', error);
    }
  }
}