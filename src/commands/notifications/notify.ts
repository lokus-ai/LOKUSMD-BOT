/**
 * Notification Management Commands
 * Subscribe, unsubscribe, manage preferences, and test notifications
 */

import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, Client } from 'discord.js';
import { notificationService } from '../../services/notificationService';
import logger from '../../utils/logger';

export default {
  data: new SlashCommandBuilder()
    .setName('notify')
    .setDescription('Manage your notification preferences and subscriptions')
    .addSubcommand(subcommand =>
      subcommand
        .setName('subscribe')
        .setDescription('Subscribe to notification triggers')
        .addStringOption(option =>
          option
            .setName('type')
            .setDescription('Type of notification to subscribe to')
            .setRequired(true)
            .addChoices(
              { name: 'GitHub Releases', value: 'github_release' },
              { name: 'GitHub Issues', value: 'github_issue' },
              { name: 'GitHub Pull Requests', value: 'github_pr' },
              { name: 'Security Alerts', value: 'security_alert' },
              { name: 'Server Updates', value: 'server_update' },
              { name: 'Event Reminders', value: 'event_reminder' }
            )
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('unsubscribe')
        .setDescription('Unsubscribe from notification triggers')
        .addStringOption(option =>
          option
            .setName('type')
            .setDescription('Type of notification to unsubscribe from')
            .setRequired(true)
            .addChoices(
              { name: 'GitHub Releases', value: 'github_release' },
              { name: 'GitHub Issues', value: 'github_issue' },
              { name: 'GitHub Pull Requests', value: 'github_pr' },
              { name: 'Security Alerts', value: 'security_alert' },
              { name: 'Server Updates', value: 'server_update' },
              { name: 'Event Reminders', value: 'event_reminder' }
            )
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('preferences')
        .setDescription('View and manage your notification preferences')
        .addStringOption(option =>
          option
            .setName('action')
            .setDescription('Action to perform')
            .setRequired(false)
            .addChoices(
              { name: 'View Current Settings', value: 'view' },
              { name: 'Enable All', value: 'enable_all' },
              { name: 'Disable All', value: 'disable_all' },
              { name: 'Set Quiet Hours', value: 'quiet_hours' }
            )
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('quiethours')
        .setDescription('Set your quiet hours (no notifications during this time)')
        .addIntegerOption(option =>
          option
            .setName('start')
            .setDescription('Start hour (0-23)')
            .setRequired(true)
            .setMinValue(0)
            .setMaxValue(23)
        )
        .addIntegerOption(option =>
          option
            .setName('end')
            .setDescription('End hour (0-23)')
            .setRequired(true)
            .setMinValue(0)
            .setMaxValue(23)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('channels')
        .setDescription('Configure notification channels (DM, mentions, etc.)')
        .addBooleanOption(option =>
          option
            .setName('dm')
            .setDescription('Receive notifications via DM')
            .setRequired(false)
        )
        .addBooleanOption(option =>
          option
            .setName('mentions')
            .setDescription('Receive @mentions for important notifications')
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('priority')
        .setDescription('Configure which priority levels you want to receive')
        .addBooleanOption(option =>
          option
            .setName('critical')
            .setDescription('Critical notifications (always recommended)')
            .setRequired(false)
        )
        .addBooleanOption(option =>
          option
            .setName('high')
            .setDescription('High priority notifications')
            .setRequired(false)
        )
        .addBooleanOption(option =>
          option
            .setName('medium')
            .setDescription('Medium priority notifications')
            .setRequired(false)
        )
        .addBooleanOption(option =>
          option
            .setName('low')
            .setDescription('Low priority notifications')
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('digest')
        .setDescription('Configure daily/weekly digest for low-priority notifications')
        .addBooleanOption(option =>
          option
            .setName('enabled')
            .setDescription('Enable digest mode')
            .setRequired(true)
        )
        .addStringOption(option =>
          option
            .setName('frequency')
            .setDescription('Digest frequency')
            .setRequired(false)
            .addChoices(
              { name: 'Daily', value: 'daily' },
              { name: 'Weekly', value: 'weekly' }
            )
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('test')
        .setDescription('Send a test notification to verify your settings')
    ),

  async execute(interaction: CommandInteraction) {
    try {
      if (!interaction.guildId) {
        await interaction.reply({
          content: 'This command can only be used in a server!',
          ephemeral: true
        });
        return;
      }

      await interaction.deferReply({ ephemeral: true });

      const subcommand = interaction.options.data[0].name;

      switch (subcommand) {
        case 'subscribe':
          await this.handleSubscribe(interaction);
          break;
        case 'unsubscribe':
          await this.handleUnsubscribe(interaction);
          break;
        case 'preferences':
          await this.handlePreferences(interaction);
          break;
        case 'quiethours':
          await this.handleQuietHours(interaction);
          break;
        case 'channels':
          await this.handleChannels(interaction);
          break;
        case 'priority':
          await this.handlePriority(interaction);
          break;
        case 'digest':
          await this.handleDigest(interaction);
          break;
        case 'test':
          await this.handleTest(interaction);
          break;
        default:
          await interaction.editReply('Unknown subcommand');
      }
    } catch (error) {
      logger.error('Error in notify command:', error);
      await interaction.editReply({
        content: 'An error occurred while managing your notifications.'
      });
    }
  },

  async handleSubscribe(interaction: CommandInteraction) {
    try {
      const type = interaction.options.data[0].options?.find(opt => opt.name === 'type')?.value as string;

      // Update user preferences to enable this notification type
      const currentPrefs = await notificationService.getUserPreferences(interaction.user.id, interaction.guildId!);
      currentPrefs.types[type] = true;

      await notificationService.updateUserPreferences(interaction.user.id, interaction.guildId!, {
        types: currentPrefs.types
      });

      const typeNames: Record<string, string> = {
        github_release: 'GitHub Releases',
        github_issue: 'GitHub Issues',
        github_pr: 'GitHub Pull Requests',
        security_alert: 'Security Alerts',
        server_update: 'Server Updates',
        event_reminder: 'Event Reminders'
      };

      const embed = new EmbedBuilder()
        .setTitle('✅ Subscription Added')
        .setColor(0x00ff00)
        .setDescription(`You have successfully subscribed to **${typeNames[type]}** notifications.`)
        .addFields(
          {
            name: 'What to expect',
            value: this.getNotificationDescription(type),
            inline: false
          },
          {
            name: 'Manage Subscriptions',
            value: 'Use `/notify unsubscribe` to unsubscribe from notifications.\nUse `/notify preferences` to view all your subscriptions.',
            inline: false
          }
        )
        .setFooter({ text: 'You can change this anytime' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      logger.info(`User ${interaction.user.tag} subscribed to ${type} notifications`);
    } catch (error) {
      logger.error('Error subscribing to notifications:', error);
      await interaction.editReply('Failed to subscribe to notifications. Please try again.');
    }
  },

  async handleUnsubscribe(interaction: CommandInteraction) {
    try {
      const type = interaction.options.data[0].options?.find(opt => opt.name === 'type')?.value as string;

      const currentPrefs = await notificationService.getUserPreferences(interaction.user.id, interaction.guildId!);
      currentPrefs.types[type] = false;

      await notificationService.updateUserPreferences(interaction.user.id, interaction.guildId!, {
        types: currentPrefs.types
      });

      const typeNames: Record<string, string> = {
        github_release: 'GitHub Releases',
        github_issue: 'GitHub Issues',
        github_pr: 'GitHub Pull Requests',
        security_alert: 'Security Alerts',
        server_update: 'Server Updates',
        event_reminder: 'Event Reminders'
      };

      const embed = new EmbedBuilder()
        .setTitle('🔕 Unsubscribed')
        .setColor(0xff9900)
        .setDescription(`You have unsubscribed from **${typeNames[type]}** notifications.`)
        .addFields({
          name: 'Re-subscribe',
          value: `You can re-subscribe anytime using \`/notify subscribe type:${type}\``,
          inline: false
        })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      logger.info(`User ${interaction.user.tag} unsubscribed from ${type} notifications`);
    } catch (error) {
      logger.error('Error unsubscribing from notifications:', error);
      await interaction.editReply('Failed to unsubscribe. Please try again.');
    }
  },

  async handlePreferences(interaction: CommandInteraction) {
    try {
      const action = interaction.options.data[0].options?.find(opt => opt.name === 'action')?.value as string;
      const prefs = await notificationService.getUserPreferences(interaction.user.id, interaction.guildId!);

      if (action === 'enable_all') {
        await notificationService.updateUserPreferences(interaction.user.id, interaction.guildId!, {
          enabled: true
        });
        await interaction.editReply('✅ All notifications enabled!');
        return;
      }

      if (action === 'disable_all') {
        await notificationService.updateUserPreferences(interaction.user.id, interaction.guildId!, {
          enabled: false
        });
        await interaction.editReply('🔕 All notifications disabled. Use `/notify preferences enable_all` to re-enable.');
        return;
      }

      // View preferences
      const embed = new EmbedBuilder()
        .setTitle('🔔 Your Notification Preferences')
        .setColor(0x0099ff)
        .setDescription(prefs.enabled ? 'Notifications are **enabled**' : 'Notifications are **disabled**')
        .addFields(
          {
            name: '📱 Delivery Channels',
            value: [
              `Direct Messages: ${prefs.channels.dm ? '✅' : '❌'}`,
              `Mentions: ${prefs.channels.mentions ? '✅' : '❌'}`,
              `Email: ${prefs.channels.email ? '✅' : '❌'}`
            ].join('\n'),
            inline: true
          },
          {
            name: '⚠️ Priority Levels',
            value: [
              `Critical: ${prefs.priorities.critical ? '✅' : '❌'}`,
              `High: ${prefs.priorities.high ? '✅' : '❌'}`,
              `Medium: ${prefs.priorities.medium ? '✅' : '❌'}`,
              `Low: ${prefs.priorities.low ? '✅' : '❌'}`
            ].join('\n'),
            inline: true
          }
        );

      if (prefs.quietHoursStart !== undefined && prefs.quietHoursEnd !== undefined) {
        embed.addFields({
          name: '🌙 Quiet Hours',
          value: `${prefs.quietHoursStart}:00 - ${prefs.quietHoursEnd}:00`,
          inline: true
        });
      }

      if (prefs.digestEnabled) {
        embed.addFields({
          name: '📋 Digest Mode',
          value: `Enabled (${prefs.digestFrequency})`,
          inline: true
        });
      }

      const subscribedTypes = Object.entries(prefs.types)
        .filter(([, enabled]) => enabled)
        .map(([type]) => type);

      if (subscribedTypes.length > 0) {
        embed.addFields({
          name: '📬 Subscriptions',
          value: subscribedTypes.map(t => `• ${t.replace(/_/g, ' ')}`).join('\n') || 'None',
          inline: false
        });
      }

      embed.addFields({
        name: '⚙️ Manage Settings',
        value: [
          '• `/notify channels` - Configure delivery channels',
          '• `/notify priority` - Set priority preferences',
          '• `/notify quiethours` - Set quiet hours',
          '• `/notify digest` - Configure digest mode'
        ].join('\n'),
        inline: false
      });

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      logger.error('Error viewing preferences:', error);
      await interaction.editReply('Failed to load your preferences.');
    }
  },

  async handleQuietHours(interaction: CommandInteraction) {
    try {
      const start = interaction.options.data[0].options?.find(opt => opt.name === 'start')?.value as number;
      const end = interaction.options.data[0].options?.find(opt => opt.name === 'end')?.value as number;

      await notificationService.updateUserPreferences(interaction.user.id, interaction.guildId!, {
        quietHoursStart: start,
        quietHoursEnd: end
      });

      const embed = new EmbedBuilder()
        .setTitle('🌙 Quiet Hours Set')
        .setColor(0x0099ff)
        .setDescription('Your quiet hours have been configured.')
        .addFields(
          { name: 'Start', value: `${start}:00`, inline: true },
          { name: 'End', value: `${end}:00`, inline: true },
          {
            name: 'ℹ️ Note',
            value: 'During quiet hours, only **critical** priority notifications will be delivered. All other notifications will be held until your quiet hours end.',
            inline: false
          }
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      logger.info(`User ${interaction.user.tag} set quiet hours: ${start}:00 - ${end}:00`);
    } catch (error) {
      logger.error('Error setting quiet hours:', error);
      await interaction.editReply('Failed to set quiet hours. Please try again.');
    }
  },

  async handleChannels(interaction: CommandInteraction) {
    try {
      const dm = interaction.options.data[0].options?.find(opt => opt.name === 'dm')?.value as boolean | undefined;
      const mentions = interaction.options.data[0].options?.find(opt => opt.name === 'mentions')?.value as boolean | undefined;

      const updates: any = { channels: {} };
      if (dm !== undefined) updates.channels.dm = dm;
      if (mentions !== undefined) updates.channels.mentions = mentions;

      if (Object.keys(updates.channels).length > 0) {
        const prefs = await notificationService.getUserPreferences(interaction.user.id, interaction.guildId!);
        prefs.channels = { ...prefs.channels, ...updates.channels };
        await notificationService.updateUserPreferences(interaction.user.id, interaction.guildId!, { channels: prefs.channels });
      }

      const prefs = await notificationService.getUserPreferences(interaction.user.id, interaction.guildId!);

      const embed = new EmbedBuilder()
        .setTitle('📱 Notification Channels Updated')
        .setColor(0x00ff00)
        .setDescription('Your notification delivery preferences have been updated.')
        .addFields(
          {
            name: 'Current Settings',
            value: [
              `Direct Messages: ${prefs.channels.dm ? '✅ Enabled' : '❌ Disabled'}`,
              `Mentions: ${prefs.channels.mentions ? '✅ Enabled' : '❌ Disabled'}`,
              `Email: ${prefs.channels.email ? '✅ Enabled' : '❌ Disabled'}`
            ].join('\n'),
            inline: false
          }
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      logger.error('Error updating channel preferences:', error);
      await interaction.editReply('Failed to update channel preferences.');
    }
  },

  async handlePriority(interaction: CommandInteraction) {
    try {
      const critical = interaction.options.data[0].options?.find(opt => opt.name === 'critical')?.value as boolean | undefined;
      const high = interaction.options.data[0].options?.find(opt => opt.name === 'high')?.value as boolean | undefined;
      const medium = interaction.options.data[0].options?.find(opt => opt.name === 'medium')?.value as boolean | undefined;
      const low = interaction.options.data[0].options?.find(opt => opt.name === 'low')?.value as boolean | undefined;

      const updates: any = { priorities: {} };
      if (critical !== undefined) updates.priorities.critical = critical;
      if (high !== undefined) updates.priorities.high = high;
      if (medium !== undefined) updates.priorities.medium = medium;
      if (low !== undefined) updates.priorities.low = low;

      if (Object.keys(updates.priorities).length > 0) {
        const prefs = await notificationService.getUserPreferences(interaction.user.id, interaction.guildId!);
        prefs.priorities = { ...prefs.priorities, ...updates.priorities };
        await notificationService.updateUserPreferences(interaction.user.id, interaction.guildId!, { priorities: prefs.priorities });
      }

      const prefs = await notificationService.getUserPreferences(interaction.user.id, interaction.guildId!);

      const embed = new EmbedBuilder()
        .setTitle('⚠️ Priority Preferences Updated')
        .setColor(0x00ff00)
        .setDescription('Your notification priority preferences have been updated.')
        .addFields(
          {
            name: 'Current Settings',
            value: [
              `🔴 Critical: ${prefs.priorities.critical ? '✅ Enabled' : '❌ Disabled'}`,
              `🟠 High: ${prefs.priorities.high ? '✅ Enabled' : '❌ Disabled'}`,
              `🟡 Medium: ${prefs.priorities.medium ? '✅ Enabled' : '❌ Disabled'}`,
              `🟢 Low: ${prefs.priorities.low ? '✅ Enabled' : '❌ Disabled'}`
            ].join('\n'),
            inline: false
          },
          {
            name: '⚠️ Warning',
            value: critical === false ? '**Warning**: Disabling critical notifications is not recommended. You may miss important security alerts.' : 'We recommend keeping critical notifications enabled.',
            inline: false
          }
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      logger.error('Error updating priority preferences:', error);
      await interaction.editReply('Failed to update priority preferences.');
    }
  },

  async handleDigest(interaction: CommandInteraction) {
    try {
      const enabled = interaction.options.data[0].options?.find(opt => opt.name === 'enabled')?.value as boolean;
      const frequency = (interaction.options.data[0].options?.find(opt => opt.name === 'frequency')?.value as string) || 'daily';

      await notificationService.updateUserPreferences(interaction.user.id, interaction.guildId!, {
        digestEnabled: enabled,
        digestFrequency: frequency as 'daily' | 'weekly'
      });

      const embed = new EmbedBuilder()
        .setTitle(enabled ? '📋 Digest Mode Enabled' : '📋 Digest Mode Disabled')
        .setColor(enabled ? 0x00ff00 : 0xff9900)
        .setDescription(
          enabled
            ? `Low-priority notifications will be batched and sent as a ${frequency} digest.`
            : 'All notifications will be sent immediately based on their priority.'
        )
        .setTimestamp();

      if (enabled) {
        embed.addFields({
          name: 'How it works',
          value: [
            '• Low-priority notifications are collected',
            `• You receive a summary ${frequency}`,
            '• High and critical notifications are still sent immediately',
            '• Reduces notification fatigue'
          ].join('\n'),
          inline: false
        });
      }

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      logger.error('Error updating digest settings:', error);
      await interaction.editReply('Failed to update digest settings.');
    }
  },

  async handleTest(interaction: CommandInteraction) {
    try {
      const client = interaction.client as Client;
      await notificationService.sendTestNotification(client, interaction.user.id, interaction.guildId!);

      const embed = new EmbedBuilder()
        .setTitle('✉️ Test Notification Sent')
        .setColor(0x0099ff)
        .setDescription('A test notification has been queued and should arrive shortly.')
        .addFields(
          {
            name: 'What to check',
            value: [
              '• Check your DMs if DM notifications are enabled',
              '• Verify the notification format',
              '• Ensure it respects your quiet hours',
              '• Confirm priority settings work correctly'
            ].join('\n'),
            inline: false
          },
          {
            name: 'Not received?',
            value: 'Make sure:\n• Your DMs are open\n• You\'re not in quiet hours\n• Notifications are enabled in `/notify preferences`',
            inline: false
          }
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Test notification sent to ${interaction.user.tag}`);
    } catch (error) {
      logger.error('Error sending test notification:', error);
      await interaction.editReply('Failed to send test notification.');
    }
  },

  getNotificationDescription(type: string): string {
    const descriptions: Record<string, string> = {
      github_release: 'You\'ll be notified when new releases are published to the GitHub repository.',
      github_issue: 'You\'ll receive updates about new issues and issue activity.',
      github_pr: 'You\'ll be notified about new pull requests and reviews.',
      security_alert: 'You\'ll receive critical security alerts and warnings.',
      server_update: 'You\'ll be notified about important server updates and changes.',
      event_reminder: 'You\'ll receive reminders about upcoming events.'
    };
    return descriptions[type] || 'You will receive notifications for this category.';
  }
};
