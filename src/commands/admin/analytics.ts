import {
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  EmbedBuilder,
  PermissionFlagsBits,
  AttachmentBuilder,
  User
} from 'discord.js';
import { AnalyticsService } from '../../services/analyticsService';
import { engagementScoringService } from '../../services/engagementScoring';
import { getAnalyticsScheduler } from '../../services/analyticsScheduler';
import { checkAdminPermission, logAdminCommand } from '../../utils/permissions';
import logger from '../../utils/logger';

const analyticsService = new AnalyticsService();

export default {
  data: new SlashCommandBuilder()
    .setName('analytics')
    .setDescription('View server analytics and statistics')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(subcommand =>
      subcommand
        .setName('dashboard')
        .setDescription('Show live metrics dashboard')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('user')
        .setDescription('View individual user statistics')
        .addUserOption(option =>
          option
            .setName('user')
            .setDescription('The user to view stats for')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('channel')
        .setDescription('View channel-specific statistics')
        .addChannelOption(option =>
          option
            .setName('channel')
            .setDescription('The channel to analyze')
            .setRequired(true)
        )
        .addIntegerOption(option =>
          option
            .setName('days')
            .setDescription('Number of days to analyze (1-90)')
            .setMinValue(1)
            .setMaxValue(90)
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('export')
        .setDescription('Export analytics data as CSV')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('overview')
        .setDescription('View overall server statistics')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('activity')
        .setDescription('View server activity metrics')
        .addStringOption(option =>
          option
            .setName('timeframe')
            .setDescription('Time period to analyze')
            .addChoices(
              { name: 'Last 24 Hours', value: '24h' },
              { name: 'Last 7 Days', value: '7d' },
              { name: 'Last 30 Days', value: '30d' },
              { name: 'All Time', value: 'all' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('leaderboard')
        .setDescription('View top contributors')
        .addIntegerOption(option =>
          option
            .setName('limit')
            .setDescription('Number of users to show (1-25)')
            .setMinValue(1)
            .setMaxValue(25)
            .setRequired(false)
        )
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    // Check admin permissions
    if (!await checkAdminPermission(interaction)) {
      return;
    }

    if (!interaction.guild) {
      await interaction.reply({
        content: 'This command can only be used in a server.',
        ephemeral: true
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();
    logAdminCommand(interaction, `analytics ${subcommand}`);

    await interaction.deferReply({ ephemeral: true });

    try {
      switch (subcommand) {
        case 'dashboard':
          await this.handleDashboard(interaction);
          break;
        case 'user':
          await this.handleUser(interaction);
          break;
        case 'channel':
          await this.handleChannel(interaction);
          break;
        case 'export':
          await this.handleExport(interaction);
          break;
        case 'overview':
          await this.handleOverview(interaction);
          break;
        case 'activity':
          await this.handleActivity(interaction);
          break;
        case 'leaderboard':
          await this.handleLeaderboard(interaction);
          break;
      }
    } catch (error) {
      logger.error('Error executing analytics command:', error);
      await interaction.editReply({
        content: 'An error occurred while fetching analytics data. Please try again later.'
      });
    }
  },

  /**
   * Handle /analytics dashboard - Show live metrics
   */
  async handleDashboard(interaction: ChatInputCommandInteraction) {
    const guildId = interaction.guild!.id;
    const metrics = await analyticsService.getLiveMetrics(guildId);

    if (!metrics) {
      await interaction.editReply({
        content: 'Unable to fetch live metrics. The analytics system may not be fully configured.'
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('LOKUS COMMUNITY METRICS - LIVE')
      .setDescription('Real-time analytics dashboard');

    // Members section
    const membersChange = metrics.membersTodayChange > 0
      ? `(+${metrics.membersTodayChange} today)`
      : metrics.membersTodayChange < 0
      ? `(${metrics.membersTodayChange} today)`
      : '';

    const membersTrend = metrics.membersTodayChange > 0 ? ' 📈' : '';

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

    // Growth trends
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

    // Top channels
    if (metrics.topChannels.length > 0) {
      const channelsText = metrics.topChannels
        .map(ch => `#${ch.name}: ${ch.messages.toLocaleString()} messages`)
        .join('\n');

      embed.addFields({
        name: '**Top Channels** (24h)',
        value: channelsText,
        inline: false
      });
    }

    // Top contributors
    if (metrics.topContributors.length > 0) {
      const contributorsText = metrics.topContributors
        .map(user => `@${user.username}: ${user.count} helpful messages`)
        .join('\n');

      embed.addFields({
        name: '**Top Contributors**',
        value: contributorsText,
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

    embed.setFooter({
      text: 'Data refreshes every 2 minutes'
    });
    embed.setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },

  /**
   * Handle /analytics user - Individual user stats
   */
  async handleUser(interaction: ChatInputCommandInteraction) {
    const targetUser = interaction.options.getUser('user', true);
    const metrics = await engagementScoringService.getUserEngagementMetrics(targetUser.id);

    if (!metrics) {
      await interaction.editReply({
        content: `No analytics data available for ${targetUser.tag}. User may not be tracked in the database yet.`
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0xf59e0b)
      .setTitle(`User Analytics: ${metrics.username}`)
      .setThumbnail(targetUser.displayAvatarURL())
      .setDescription(`Comprehensive engagement metrics for ${targetUser.tag}`);

    // Overall scores
    embed.addFields({
      name: '**Overall Reputation**',
      value: [
        `**Score**: ${metrics.overallReputation.toLocaleString()}`,
        `**Server Rank**: #${metrics.rank}`,
        `**Level**: ${Math.floor(Math.sqrt(metrics.overallReputation / 100)) + 1}`
      ].join('\n'),
      inline: false
    });

    // Activity score
    embed.addFields({
      name: '**Activity Score**: ' + metrics.activityScore.toLocaleString(),
      value: [
        `Messages: ${metrics.messages.toLocaleString()}`,
        `Reactions: ${metrics.reactions.toLocaleString()}`,
        `Voice Time: ${Math.floor(metrics.voiceMinutes / 60)}h ${metrics.voiceMinutes % 60}m`
      ].join('\n'),
      inline: true
    });

    // Helpfulness score
    embed.addFields({
      name: '**Helpfulness Score**: ' + metrics.helpfulnessScore.toLocaleString(),
      value: [
        `Solutions Marked: ${metrics.solutionsMarked}`,
        `Positive Feedback: ${metrics.positiveFeedback}`,
        `Help Rating: ${metrics.solutionsMarked > 0 ? 'Expert' : 'Active'}`
      ].join('\n'),
      inline: true
    });

    // Community score
    embed.addFields({
      name: '**Community Score**: ' + metrics.communityScore.toLocaleString(),
      value: [
        `Events Attended: ${metrics.eventsAttended}`,
        `Invites Sent: ${metrics.invitesSent}`,
        `Participation: ${metrics.communityScore > 100 ? 'High' : 'Moderate'}`
      ].join('\n'),
      inline: true
    });

    // Score breakdown chart (visual)
    const totalScore = metrics.activityScore + metrics.helpfulnessScore + metrics.communityScore;
    const activityPct = Math.round((metrics.activityScore / totalScore) * 100);
    const helpfulPct = Math.round((metrics.helpfulnessScore / totalScore) * 100);
    const communityPct = Math.round((metrics.communityScore / totalScore) * 100);

    embed.addFields({
      name: '**Score Breakdown**',
      value: [
        `Activity: ${engagementScoringService.generateProgressBar(activityPct)} ${activityPct}%`,
        `Helpful: ${engagementScoringService.generateProgressBar(helpfulPct)} ${helpfulPct}%`,
        `Community: ${engagementScoringService.generateProgressBar(communityPct)} ${communityPct}%`
      ].join('\n'),
      inline: false
    });

    embed.setFooter({
      text: 'Stats based on last 30 days of activity'
    });
    embed.setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },

  /**
   * Handle /analytics channel - Channel-specific stats
   */
  async handleChannel(interaction: ChatInputCommandInteraction) {
    const channel = interaction.options.getChannel('channel', true);
    const days = interaction.options.getInteger('days') || 7;

    const analytics = await analyticsService.getChannelAnalytics(channel.id, days);

    if (!analytics) {
      await interaction.editReply({
        content: `No analytics data available for ${channel.name}. The channel may not have enough activity yet.`
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x8b5cf6)
      .setTitle(`Channel Analytics: #${analytics.channelName}`)
      .setDescription(`Statistics for the last ${days} day(s)`);

    // Overview metrics
    embed.addFields({
      name: '**Overview**',
      value: [
        `**Total Messages**: ${analytics.totalMessages.toLocaleString()}`,
        `**Avg Daily Messages**: ${Math.round(analytics.totalMessages / days).toLocaleString()}`,
        `**Unique Users**: ${analytics.avgUniqueUsers}`,
        `**Engagement Rate**: ${analytics.engagementRate} msg/user`
      ].join('\n'),
      inline: false
    });

    // Engagement metrics
    embed.addFields(
      {
        name: '**Reactions**',
        value: analytics.totalReactions.toLocaleString(),
        inline: true
      },
      {
        name: '**Threads**',
        value: analytics.totalThreads.toLocaleString(),
        inline: true
      },
      {
        name: '**Activity Level**',
        value: analytics.totalMessages > 1000 ? 'Very High' : analytics.totalMessages > 500 ? 'High' : 'Moderate',
        inline: true
      }
    );

    // Daily trend (last 7 days)
    if (analytics.dailyBreakdown && analytics.dailyBreakdown.length > 0) {
      const trendData = analytics.dailyBreakdown.slice(0, 7).reverse();
      const trendText = trendData
        .map((day: any) => {
          const date = new Date(day.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
          const bar = engagementScoringService.generateProgressBar(
            Math.min((day.message_count / analytics.totalMessages) * 100, 100),
            5
          );
          return `${date}: ${bar} ${day.message_count} msgs`;
        })
        .join('\n');

      embed.addFields({
        name: '**Daily Activity Trend**',
        value: trendText || 'No trend data',
        inline: false
      });
    }

    embed.setFooter({
      text: `Channel ID: ${channel.id}`
    });
    embed.setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },

  /**
   * Handle /analytics export - Export data as CSV
   */
  async handleExport(interaction: ChatInputCommandInteraction) {
    const guildId = interaction.guild!.id;
    const csv = await analyticsService.exportAnalyticsCSV(guildId);

    if (!csv || csv === 'Database not available' || csv === 'No data available') {
      await interaction.editReply({
        content: 'Unable to export analytics data. The system may not be fully configured.'
      });
      return;
    }

    // Create attachment
    const buffer = Buffer.from(csv, 'utf-8');
    const timestamp = new Date().toISOString().split('T')[0];
    const attachment = new AttachmentBuilder(buffer, {
      name: `analytics-export-${timestamp}.csv`
    });

    await interaction.editReply({
      content: 'Analytics data exported successfully!',
      files: [attachment]
    });
  },

  /**
   * Handle /analytics overview - Overall server stats
   */
  async handleOverview(interaction: ChatInputCommandInteraction) {
    const guild = interaction.guild!;
    await guild.members.fetch();

    const totalMembers = guild.memberCount;
    const onlineMembers = guild.members.cache.filter(member =>
      member.presence?.status && member.presence.status !== 'offline'
    ).size;
    const botMembers = guild.members.cache.filter(member => member.user.bot).size;
    const humanMembers = totalMembers - botMembers;

    const textChannels = guild.channels.cache.filter(channel => channel.isTextBased()).size;
    const voiceChannels = guild.channels.cache.filter(channel => channel.isVoiceBased()).size;
    const categories = guild.channels.cache.filter(channel => channel.type === 4).size;

    const roles = guild.roles.cache.size;
    const emojis = guild.emojis.cache.size;

    const serverAge = Math.floor((Date.now() - guild.createdTimestamp) / (1000 * 60 * 60 * 24));
    const memberJoinedToday = guild.members.cache.filter(member =>
      member.joinedTimestamp && (Date.now() - member.joinedTimestamp) < 24 * 60 * 60 * 1000
    ).size;

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle(`${guild.name} - Server Overview`)
      .setThumbnail(guild.iconURL())
      .addFields(
        {
          name: '**Members**',
          value: [
            `Total: ${totalMembers.toLocaleString()}`,
            `Online: ${onlineMembers.toLocaleString()}`,
            `Humans: ${humanMembers.toLocaleString()}`,
            `Bots: ${botMembers.toLocaleString()}`,
            `Joined Today: ${memberJoinedToday}`
          ].join('\n'),
          inline: true
        },
        {
          name: '**Channels**',
          value: [
            `Text: ${textChannels}`,
            `Voice: ${voiceChannels}`,
            `Categories: ${categories}`,
            `Total: ${textChannels + voiceChannels}`
          ].join('\n'),
          inline: true
        },
        {
          name: '**Server Info**',
          value: [
            `Roles: ${roles}`,
            `Emojis: ${emojis}`,
            `Boost Level: ${guild.premiumTier}`,
            `Boosts: ${guild.premiumSubscriptionCount || 0}`,
            `Server Age: ${serverAge} days`
          ].join('\n'),
          inline: true
        }
      )
      .setFooter({
        text: `Server ID: ${guild.id}`
      })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },

  /**
   * Handle /analytics activity - Activity metrics
   */
  async handleActivity(interaction: ChatInputCommandInteraction) {
    const timeframe = interaction.options.getString('timeframe') || '7d';
    const activityData = await analyticsService.getActivityMetrics(interaction.guild!.id, timeframe as any);

    const timeframeLabel = {
      '24h': 'Last 24 Hours',
      '7d': 'Last 7 Days',
      '30d': 'Last 30 Days',
      'all': 'All Time'
    }[timeframe];

    const embed = new EmbedBuilder()
      .setColor(0x28a745)
      .setTitle(`Server Activity - ${timeframeLabel}`)
      .setDescription(`Activity statistics for ${interaction.guild!.name}`)
      .addFields(
        {
          name: '**Messages**',
          value: [
            `Total: ${activityData.messages.toLocaleString()}`,
            `Active Users: ${activityData.activeUsers}`,
            `Avg/User: ${Math.round(activityData.messages / activityData.activeUsers)}`
          ].join('\n'),
          inline: true
        },
        {
          name: '**Reactions**',
          value: [
            `Total: ${activityData.reactions.toLocaleString()}`,
            `Engagement: ${((activityData.reactions / activityData.messages) * 100).toFixed(1)}%`,
            `Avg/Message: ${(activityData.reactions / activityData.messages).toFixed(2)}`
          ].join('\n'),
          inline: true
        },
        {
          name: '**Member Changes**',
          value: [
            `Joins: ${activityData.joins}`,
            `Leaves: ${activityData.leaves}`,
            `Net Change: ${activityData.joins - activityData.leaves >= 0 ? '+' : ''}${activityData.joins - activityData.leaves}`
          ].join('\n'),
          inline: true
        }
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },

  /**
   * Handle /analytics leaderboard - Top contributors
   */
  async handleLeaderboard(interaction: ChatInputCommandInteraction) {
    const limit = interaction.options.getInteger('limit') || 10;
    const topContributors = await engagementScoringService.getTopContributors(limit);

    if (topContributors.length === 0) {
      await interaction.editReply({
        content: 'No contributor data available yet. The analytics system may still be gathering data.'
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0xf59e0b)
      .setTitle(`Top ${limit} Contributors`)
      .setDescription('Most active and helpful community members')
      .setTimestamp();

    topContributors.forEach((contributor, index) => {
      const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}.`;

      embed.addFields({
        name: `${medal} ${contributor.username}`,
        value: [
          `Reputation: ${contributor.overallReputation.toLocaleString()}`,
          `Messages: ${contributor.messages.toLocaleString()}`,
          `Solutions: ${contributor.solutionsMarked}`,
          `Activity: ${contributor.activityScore.toLocaleString()}`
        ].join('\n'),
        inline: true
      });
    });

    await interaction.editReply({ embeds: [embed] });
  },

  cooldown: 30,
};
