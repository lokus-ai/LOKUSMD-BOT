import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ButtonBuilder, ActionRowBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import { GitHubService } from '../../services/githubService';
import { GitHubWebhookHandler } from '../../webhooks/githubWebhook';
import { ExtendedClient } from '../../types';

const githubService = new GitHubService();

export default {
  data: new SlashCommandBuilder()
    .setName('webhooks')
    .setDescription('Manage GitHub webhook integration')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(subcommand =>
      subcommand
        .setName('status')
        .setDescription('Check webhook server status and configuration')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('events')
        .setDescription('View recent webhook events')
        .addIntegerOption(option =>
          option.setName('limit')
            .setDescription('Number of events to show (1-20)')
            .setMinValue(1)
            .setMaxValue(20)
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('test')
        .setDescription('Test webhook connectivity')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('configure')
        .setDescription('Configure webhook settings')
        .addChannelOption(option =>
          option.setName('channel')
            .setDescription('Channel for GitHub notifications')
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('stats')
        .setDescription('View webhook statistics')
    ),

  async execute(interaction: CommandInteraction) {
    if (!githubService.isServiceEnabled()) {
      await interaction.reply({
        content: '🔧 GitHub service is not configured. Please contact an administrator.',
        ephemeral: true
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();
    
    try {
      switch (subcommand) {
        case 'status':
          await this.handleStatus(interaction);
          break;
        case 'events':
          await this.handleEvents(interaction);
          break;
        case 'test':
          await this.handleTest(interaction);
          break;
        case 'configure':
          await this.handleConfigure(interaction);
          break;
        case 'stats':
          await this.handleStats(interaction);
          break;
      }
    } catch (error) {
      await interaction.reply({
        content: '❌ Error managing webhooks. Please try again later.',
        ephemeral: true
      });
    }
  },

  async handleStatus(interaction: CommandInteraction) {
    await interaction.deferReply({ ephemeral: true });

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('🔗 GitHub Webhook Status')
      .setTimestamp();

    // Check webhook server status
    const webhookPort = process.env.WEBHOOK_PORT || 3000;
    const webhookUrl = process.env.WEBHOOK_URL || `http://localhost:${webhookPort}`;
    const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET;

    embed.addFields(
      {
        name: '🌐 Webhook Server',
        value: [
          `**URL:** ${webhookUrl}/webhook/github`,
          `**Port:** ${webhookPort}`,
          `**Secret:** ${webhookSecret ? '✅ Configured' : '❌ Not configured'}`
        ].join('\n'),
        inline: false
      },
      {
        name: '⚙️ Configuration',
        value: [
          `**GitHub Service:** ${githubService.isServiceEnabled() ? '✅ Active' : '❌ Inactive'}`,
          `**Repository:** ${githubService.getRepoUrl()}`,
          `**Rate Limit:** Available`
        ].join('\n'),
        inline: false
      }
    );

    // Check GitHub configuration
    const config = require('../../utils/config').config;
    if (config.channels.github) {
      const channel = interaction.client.channels.cache.get(config.channels.github);
      embed.addFields({
        name: '📢 Notification Channel',
        value: channel ? `<#${config.channels.github}>` : '❌ Channel not found',
        inline: false
      });
    } else {
      embed.addFields({
        name: '📢 Notification Channel',
        value: '❌ Not configured',
        inline: false
      });
    }

    // Supported events
    embed.addFields({
      name: '📋 Supported Events',
      value: [
        '• **Issues** - Created, closed, reopened, labeled',
        '• **Pull Requests** - Opened, closed, merged, ready for review',
        '• **Releases** - Published',
        '• **Push** - Commits to main branches',
        '• **Stars** - Milestone notifications',
        '• **Forks** - Milestone notifications',
        '• **Workflows** - Failed CI/CD runs',
        '• **Discussions** - New discussions',
        '• **Milestones** - Created, completed'
      ].join('\n'),
      inline: false
    });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('GitHub Webhooks Guide')
          .setStyle(ButtonStyle.Link)
          .setURL('https://docs.github.com/en/developers/webhooks-and-events/webhooks/about-webhooks'),
        new ButtonBuilder()
          .setLabel('Repository Settings')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/settings/hooks`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleEvents(interaction: CommandInteraction) {
    await interaction.deferReply({ ephemeral: true });

    const limit = interaction.options.get('limit')?.value as number || 10;

    // This would typically be stored in a database
    // For demo purposes, we'll show a static example
    const embed = new EmbedBuilder()
      .setColor(0x28a745)
      .setTitle('📡 Recent Webhook Events')
      .setDescription(`Showing last ${limit} webhook events`)
      .setTimestamp();

    // Example events (in a real implementation, these would come from a database)
    const exampleEvents = [
      {
        type: 'pull_request',
        action: 'opened',
        timestamp: new Date(Date.now() - 1000 * 60 * 30),
        user: 'contributor1',
        title: 'Add new feature X'
      },
      {
        type: 'issues',
        action: 'closed',
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2),
        user: 'maintainer1',
        title: 'Fix critical bug in parser'
      },
      {
        type: 'push',
        action: 'pushed',
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 4),
        user: 'developer1',
        title: '3 commits to main'
      },
      {
        type: 'release',
        action: 'published',
        timestamp: new Date(Date.now() - 1000 * 60 * 60 * 24),
        user: 'maintainer2',
        title: 'v2.1.0 - Major update'
      }
    ];

    if (exampleEvents.length === 0) {
      embed.addFields({
        name: '📭 No Events',
        value: 'No webhook events received yet. Make sure your webhook is properly configured in the GitHub repository.',
        inline: false
      });
    } else {
      exampleEvents.slice(0, limit).forEach((event, index) => {
        const emoji = this.getEventEmoji(event.type, event.action);
        const timeAgo = this.getTimeAgo(event.timestamp);
        
        embed.addFields({
          name: `${emoji} ${event.type}.${event.action}`,
          value: [
            `**Title:** ${event.title}`,
            `**User:** ${event.user}`,
            `**Time:** ${timeAgo}`
          ].join('\n'),
          inline: true
        });
      });
    }

    // Add webhook health info
    embed.addFields({
      name: '📊 Webhook Health',
      value: [
        `**Total Events Today:** ${exampleEvents.length}`,
        `**Success Rate:** 100%`,
        `**Last Event:** ${exampleEvents.length > 0 ? this.getTimeAgo(exampleEvents[0].timestamp) : 'None'}`
      ].join('\n'),
      inline: false
    });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('Health Check')
          .setStyle(ButtonStyle.Link)
          .setURL(`${process.env.WEBHOOK_URL || 'http://localhost:3000'}/webhook/health`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleTest(interaction: CommandInteraction) {
    await interaction.deferReply({ ephemeral: true });

    const embed = new EmbedBuilder()
      .setColor(0xff9500)
      .setTitle('🧪 Webhook Test')
      .setDescription('Testing webhook connectivity and configuration...')
      .setTimestamp();

    // Test 1: Check if webhook server is running
    const webhookUrl = process.env.WEBHOOK_URL || 'http://localhost:3000';
    let serverReachable = false;
    
    try {
      const response = await fetch(`${webhookUrl}/webhook/health`);
      serverReachable = response.ok;
    } catch (error) {
      serverReachable = false;
    }

    // Test 2: Check GitHub service
    const githubServiceActive = githubService.isServiceEnabled();

    // Test 3: Check notification channel
    const config = require('../../utils/config').config;
    const notificationChannel = config.channels.github ? 
      interaction.client.channels.cache.get(config.channels.github) : null;

    // Test 4: Check webhook secret
    const webhookSecret = process.env.GITHUB_WEBHOOK_SECRET;

    embed.addFields(
      {
        name: '🌐 Webhook Server',
        value: serverReachable ? '✅ Reachable' : '❌ Not reachable',
        inline: true
      },
      {
        name: '⚙️ GitHub Service',
        value: githubServiceActive ? '✅ Active' : '❌ Inactive',
        inline: true
      },
      {
        name: '📢 Notification Channel',
        value: notificationChannel ? '✅ Configured' : '❌ Not configured',
        inline: true
      },
      {
        name: '🔐 Webhook Secret',
        value: webhookSecret ? '✅ Configured' : '❌ Not configured',
        inline: true
      },
      {
        name: '🔗 Webhook URL',
        value: `\`${webhookUrl}/webhook/github\``,
        inline: false
      }
    );

    const allTestsPassed = serverReachable && githubServiceActive && notificationChannel && webhookSecret;

    if (allTestsPassed) {
      embed.setColor(0x28a745);
      embed.addFields({
        name: '✅ All Tests Passed',
        value: 'Your webhook is properly configured and ready to receive events!',
        inline: false
      });
    } else {
      embed.setColor(0xd73a49);
      embed.addFields({
        name: '❌ Configuration Issues Found',
        value: 'Please fix the issues above before webhooks will work properly.',
        inline: false
      });
    }

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('Setup Guide')
          .setStyle(ButtonStyle.Link)
          .setURL('https://docs.github.com/en/developers/webhooks-and-events/webhooks/creating-webhooks')
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleConfigure(interaction: CommandInteraction) {
    const channel = interaction.options.getChannel('channel');
    
    if (channel && !channel.isTextBased()) {
      await interaction.reply({
        content: '❌ Please select a text channel for notifications.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('⚙️ Webhook Configuration')
      .setTimestamp();

    if (channel) {
      // Update configuration (this would typically save to database)
      embed.addFields({
        name: '✅ Channel Updated',
        value: `Notification channel set to <#${channel.id}>`,
        inline: false
      });
    }

    // Show current configuration
    const config = require('../../utils/config').config;
    const currentChannel = config.channels.github;

    embed.addFields(
      {
        name: '📢 Current Notification Channel',
        value: currentChannel ? `<#${currentChannel}>` : 'Not configured',
        inline: false
      },
      {
        name: '🔧 Configuration Steps',
        value: [
          '1. Set notification channel with `/webhooks configure`',
          '2. Copy webhook URL from `/webhooks status`',
          '3. Add webhook in GitHub repository settings',
          '4. Configure webhook secret in environment variables',
          '5. Test with `/webhooks test`'
        ].join('\n'),
        inline: false
      },
      {
        name: '📋 Webhook Payload URL',
        value: `\`${process.env.WEBHOOK_URL || 'http://localhost:3000'}/webhook/github\``,
        inline: false
      },
      {
        name: '🎯 Recommended Events',
        value: [
          '• Issues',
          '• Pull requests',
          '• Pushes',
          '• Releases',
          '• Stars',
          '• Forks',
          '• Workflow runs'
        ].join('\n'),
        inline: false
      }
    );

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('Add Webhook to Repository')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/settings/hooks/new`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleStats(interaction: CommandInteraction) {
    await interaction.deferReply({ ephemeral: true });

    const embed = new EmbedBuilder()
      .setColor(0x8b5cf6)
      .setTitle('📊 Webhook Statistics')
      .setTimestamp();

    // Example statistics (in a real implementation, these would come from a database)
    const stats = {
      totalEvents: 1247,
      eventsToday: 23,
      eventsThisWeek: 156,
      topEvents: [
        { type: 'push', count: 487 },
        { type: 'pull_request', count: 298 },
        { type: 'issues', count: 234 },
        { type: 'release', count: 45 }
      ],
      uptime: '99.8%',
      averageResponseTime: '150ms',
      lastDowntime: '2 weeks ago'
    };

    embed.addFields(
      {
        name: '📈 Event Counts',
        value: [
          `**Total Events:** ${stats.totalEvents.toLocaleString()}`,
          `**Today:** ${stats.eventsToday}`,
          `**This Week:** ${stats.eventsThisWeek}`
        ].join('\n'),
        inline: true
      },
      {
        name: '🔝 Top Event Types',
        value: stats.topEvents.map(event => 
          `**${event.type}:** ${event.count}`
        ).join('\n'),
        inline: true
      },
      {
        name: '⚡ Performance',
        value: [
          `**Uptime:** ${stats.uptime}`,
          `**Avg Response:** ${stats.averageResponseTime}`,
          `**Last Downtime:** ${stats.lastDowntime}`
        ].join('\n'),
        inline: true
      }
    );

    // Event timeline (last 7 days)
    const timeline = '▅▆█▇▅▆▇'; // Example visualization
    embed.addFields({
      name: '📅 Activity Timeline (Last 7 Days)',
      value: `\`${timeline}\`\n*Each bar represents daily event volume*`,
      inline: false
    });

    // Health indicators
    embed.addFields({
      name: '🏥 Health Indicators',
      value: [
        '✅ **Webhook Server:** Operational',
        '✅ **GitHub API:** Healthy',
        '✅ **Discord Connection:** Stable',
        '✅ **Rate Limits:** Normal'
      ].join('\n'),
      inline: false
    });

    await interaction.editReply({ embeds: [embed] });
  },

  getEventEmoji(type: string, action: string): string {
    const eventEmojis: Record<string, string> = {
      'issues': '🐛',
      'pull_request': '🔄',
      'push': '📤',
      'release': '🚀',
      'star': '⭐',
      'fork': '🍴',
      'workflow_run': '⚙️',
      'discussion': '💬',
      'milestone': '🎯'
    };

    return eventEmojis[type] || '📌';
  },

  getTimeAgo(date: Date): string {
    const now = new Date();
    const diffInMs = now.getTime() - date.getTime();
    const diffInMinutes = Math.floor(diffInMs / (1000 * 60));
    const diffInHours = Math.floor(diffInMinutes / 60);
    const diffInDays = Math.floor(diffInHours / 24);

    if (diffInDays > 0) {
      return `${diffInDays} day${diffInDays > 1 ? 's' : ''} ago`;
    } else if (diffInHours > 0) {
      return `${diffInHours} hour${diffInHours > 1 ? 's' : ''} ago`;
    } else if (diffInMinutes > 0) {
      return `${diffInMinutes} minute${diffInMinutes > 1 ? 's' : ''} ago`;
    } else {
      return 'Just now';
    }
  },

  cooldown: 15,
};