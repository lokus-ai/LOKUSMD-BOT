/**
 * Analytics Scheduler Service
 * Auto-updates analytics dashboard embed every 2 minutes
 */

import { Client, TextChannel, EmbedBuilder, Message } from 'discord.js';
import { AnalyticsService, LiveMetrics } from './analyticsService';
import { engagementScoringService } from './engagementScoring';
import logger from '../utils/logger';

export class AnalyticsScheduler {
  private client: Client;
  private analyticsService: AnalyticsService;
  private dashboardChannelId?: string;
  private dashboardMessageId?: string;
  private intervalId?: NodeJS.Timeout;
  private updateIntervalMs: number = 2 * 60 * 1000; // 2 minutes
  private isRunning: boolean = false;

  constructor(client: Client, analyticsService: AnalyticsService) {
    this.client = client;
    this.analyticsService = analyticsService;
  }

  /**
   * Start the auto-update scheduler
   */
  async start(dashboardChannelId: string): Promise<void> {
    if (this.isRunning) {
      logger.warn('Analytics scheduler already running');
      return;
    }

    this.dashboardChannelId = dashboardChannelId;

    try {
      // Initial update
      await this.updateDashboard();

      // Schedule regular updates every 2 minutes
      this.intervalId = setInterval(async () => {
        try {
          await this.updateDashboard();
        } catch (error) {
          logger.error('Error in scheduled dashboard update:', error);
        }
      }, this.updateIntervalMs);

      this.isRunning = true;
      logger.info('Analytics dashboard scheduler started');
    } catch (error) {
      logger.error('Failed to start analytics scheduler:', error);
      throw error;
    }
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = undefined;
    }
    this.isRunning = false;
    logger.info('Analytics dashboard scheduler stopped');
  }

  /**
   * Update the dashboard embed
   */
  private async updateDashboard(): Promise<void> {
    if (!this.dashboardChannelId) {
      logger.warn('Dashboard channel ID not set');
      return;
    }

    try {
      const channel = await this.client.channels.fetch(this.dashboardChannelId) as TextChannel;
      if (!channel || !channel.isTextBased()) {
        logger.error('Invalid dashboard channel');
        return;
      }

      const guildId = channel.guild.id;
      const metrics = await this.analyticsService.getLiveMetrics(guildId);

      if (!metrics) {
        logger.warn('No metrics available for dashboard update');
        return;
      }

      const embed = this.createDashboardEmbed(metrics);

      // Update existing message or create new one
      if (this.dashboardMessageId) {
        try {
          const message = await channel.messages.fetch(this.dashboardMessageId);
          await message.edit({ embeds: [embed] });
        } catch (error) {
          // Message not found, create new one
          logger.warn('Dashboard message not found, creating new one');
          this.dashboardMessageId = undefined;
        }
      }

      if (!this.dashboardMessageId) {
        const message = await channel.send({ embeds: [embed] });
        this.dashboardMessageId = message.id;
      }

      logger.debug('Analytics dashboard updated successfully');
    } catch (error) {
      logger.error('Error updating analytics dashboard:', error);
    }
  }

  /**
   * Create the live dashboard embed
   */
  private createDashboardEmbed(metrics: LiveMetrics): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('LOKUS COMMUNITY METRICS - LIVE')
      .setDescription('');

    // Members section
    const membersChange = metrics.membersTodayChange > 0
      ? `(+${metrics.membersTodayChange} today)`
      : metrics.membersTodayChange < 0
      ? `(${metrics.membersTodayChange} today)`
      : '';

    const membersTrend = metrics.membersTodayChange > 0 ? ' 📈' : metrics.membersTodayChange < 0 ? ' 📉' : '';

    embed.addFields({
      name: '\u200B',
      value: [
        `**Members**: ${metrics.totalMembers.toLocaleString()} ${membersChange}${membersTrend}`,
        `**Online**: ${metrics.onlineMembers.toLocaleString()} (${metrics.onlinePercentage}% of total)`,
        `**Messages Today**: ${metrics.messagesToday.toLocaleString()} (${metrics.messagesTrend} vs yesterday)`,
        `**Open Tickets**: ${metrics.openTickets} (avg response: ${metrics.avgResponseTime})`,
      ].join('\n'),
      inline: false
    });

    // Growth trends section
    const retentionBar = engagementScoringService.generateProgressBar(metrics.retentionRate);
    const activityBar = engagementScoringService.generateProgressBar(metrics.weeklyActivity);

    embed.addFields({
      name: '**Growth Trends** (7 days)',
      value: [
        `${retentionBar} ${metrics.retentionRate}% retention rate`,
        `${activityBar} ${metrics.weeklyActivity}% weekly activity`
      ].join('\n'),
      inline: false
    });

    // Top channels section
    if (metrics.topChannels.length > 0) {
      const channelsText = metrics.topChannels
        .map(ch => `#${ch.name}: ${ch.messages.toLocaleString()} messages`)
        .join('\n');

      embed.addFields({
        name: '**Top Channels** (24h)',
        value: channelsText || 'No data',
        inline: false
      });
    }

    // Top contributors section
    if (metrics.topContributors.length > 0) {
      const contributorsText = metrics.topContributors
        .map(user => `@${user.username}: ${user.count} helpful messages`)
        .join('\n');

      embed.addFields({
        name: '**Top Contributors**',
        value: contributorsText || 'No data',
        inline: false
      });
    }

    // Community health
    const healthEmoji = {
      'EXCELLENT': '✅',
      'GOOD': '👍',
      'FAIR': '⚠️',
      'POOR': '❌'
    }[metrics.communityHealth] || '❓';

    embed.addFields({
      name: '**Community Health**',
      value: `${metrics.communityHealth} ${healthEmoji}`,
      inline: false
    });

    // Footer with last updated time
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });

    embed.setFooter({
      text: `Last updated: ${timeStr} | Updates every 2 minutes`
    });

    embed.setTimestamp();

    return embed;
  }

  /**
   * Force an immediate update
   */
  async forceUpdate(): Promise<void> {
    await this.updateDashboard();
  }

  /**
   * Set dashboard channel
   */
  setDashboardChannel(channelId: string): void {
    this.dashboardChannelId = channelId;
    this.dashboardMessageId = undefined; // Reset message ID when changing channel
  }

  /**
   * Get scheduler status
   */
  getStatus(): {
    isRunning: boolean;
    channelId?: string;
    messageId?: string;
    updateInterval: number;
  } {
    return {
      isRunning: this.isRunning,
      channelId: this.dashboardChannelId,
      messageId: this.dashboardMessageId,
      updateInterval: this.updateIntervalMs
    };
  }

  /**
   * Set update interval
   */
  setUpdateInterval(minutes: number): void {
    if (minutes < 1 || minutes > 60) {
      throw new Error('Update interval must be between 1 and 60 minutes');
    }

    this.updateIntervalMs = minutes * 60 * 1000;

    if (this.isRunning) {
      // Restart with new interval
      this.stop();
      if (this.dashboardChannelId) {
        this.start(this.dashboardChannelId);
      }
    }

    logger.info(`Analytics update interval set to ${minutes} minute(s)`);
  }
}

// Export singleton factory
let schedulerInstance: AnalyticsScheduler | null = null;

export function getAnalyticsScheduler(
  client: Client,
  analyticsService: AnalyticsService
): AnalyticsScheduler {
  if (!schedulerInstance) {
    schedulerInstance = new AnalyticsScheduler(client, analyticsService);
  }
  return schedulerInstance;
}

export default AnalyticsScheduler;
