import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import { Command } from '../../types';
import { MonitoringService } from '../../services/monitoringService';
import { MonitoringUtils } from '../../utils/monitoringUtils';
import logger from '../../utils/logger';

// Initialize monitoring service
const monitoringService = new MonitoringService();

export const command: Command = {
  data: new SlashCommandBuilder()
    .setName('monitor')
    .setDescription('Manage website monitoring configurations')
    .addSubcommand(subcommand =>
      subcommand
        .setName('add')
        .setDescription('Add a new website to monitor')
        .addStringOption(option =>
          option
            .setName('url')
            .setDescription('URL to monitor')
            .setRequired(true)
        )
        .addStringOption(option =>
          option
            .setName('name')
            .setDescription('Friendly name for the service')
            .setRequired(false)
        )
        .addIntegerOption(option =>
          option
            .setName('interval')
            .setDescription('Check interval in minutes (default: 5)')
            .setMinValue(1)
            .setMaxValue(60)
            .setRequired(false)
        )
        .addIntegerOption(option =>
          option
            .setName('timeout')
            .setDescription('Timeout in seconds (default: 30)')
            .setMinValue(5)
            .setMaxValue(120)
            .setRequired(false)
        )
        .addChannelOption(option =>
          option
            .setName('alert_channel')
            .setDescription('Channel to send alerts to')
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('remove')
        .setDescription('Remove a website from monitoring')
        .addStringOption(option =>
          option
            .setName('service')
            .setDescription('Service name or ID to remove')
            .setRequired(true)
            .setAutocomplete(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('List all monitored websites')
        .addBooleanOption(option =>
          option
            .setName('detailed')
            .setDescription('Show detailed information')
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('edit')
        .setDescription('Edit monitoring configuration')
        .addStringOption(option =>
          option
            .setName('service')
            .setDescription('Service name or ID to edit')
            .setRequired(true)
            .setAutocomplete(true)
        )
        .addStringOption(option =>
          option
            .setName('name')
            .setDescription('New name for the service')
            .setRequired(false)
        )
        .addIntegerOption(option =>
          option
            .setName('interval')
            .setDescription('New check interval in minutes')
            .setMinValue(1)
            .setMaxValue(60)
            .setRequired(false)
        )
        .addIntegerOption(option =>
          option
            .setName('timeout')
            .setDescription('New timeout in seconds')
            .setMinValue(5)
            .setMaxValue(120)
            .setRequired(false)
        )
        .addBooleanOption(option =>
          option
            .setName('enabled')
            .setDescription('Enable or disable monitoring')
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('test')
        .setDescription('Test a monitoring configuration')
        .addStringOption(option =>
          option
            .setName('service')
            .setDescription('Service name or ID to test')
            .setRequired(true)
            .setAutocomplete(true)
        )
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  async execute(interaction: CommandInteraction) {
    try {
      await interaction.deferReply();

      const subcommand = interaction.options.data[0]?.name;

      switch (subcommand) {
        case 'add':
          await handleAddMonitor(interaction);
          break;
        case 'remove':
          await handleRemoveMonitor(interaction);
          break;
        case 'list':
          await handleListMonitors(interaction);
          break;
        case 'edit':
          await handleEditMonitor(interaction);
          break;
        case 'test':
          await handleTestMonitor(interaction);
          break;
        default:
          await interaction.editReply({
            content: '❌ Invalid subcommand. Use `/monitor add`, `/monitor remove`, `/monitor list`, `/monitor edit`, or `/monitor test`.'
          });
      }
    } catch (error) {
      logger.error('Error in monitor command:', error);
      
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      
      try {
        await interaction.editReply({
          content: `❌ **Error:** ${errorMessage}`
        });
      } catch (editError) {
        logger.error('Failed to edit reply with error message:', editError);
      }
    }
  },
  cooldown: 5
};

/**
 * Handle add monitor subcommand
 */
async function handleAddMonitor(interaction: CommandInteraction): Promise<void> {
  const url = interaction.options.get('url')?.value as string;
  const name = interaction.options.get('name')?.value as string;
  const interval = (interaction.options.get('interval')?.value as number) || 5;
  const timeout = (interaction.options.get('timeout')?.value as number) || 30;
  const alertChannel = interaction.options.get('alert_channel')?.channel;

  // Validate URL
  if (!MonitoringUtils.isValidUrl(url)) {
    await interaction.editReply({
      content: '❌ Invalid URL format. Please provide a valid HTTP/HTTPS URL.'
    });
    return;
  }

  try {
    // Check if URL is already being monitored
    const existingConfigs = await monitoringService.getAllConfigs();
    const existing = existingConfigs.find(config => config.url === url);

    if (existing) {
      await interaction.editReply({
        content: `❌ URL "${url}" is already being monitored as "${existing.name}".`
      });
      return;
    }

    // Create monitoring configuration
    const alertChannels = alertChannel ? [alertChannel.id] : [];
    
    const configId = await monitoringService.addMonitor({
      url,
      name: name || MonitoringUtils.cleanUrl(url),
      interval,
      timeout,
      alertChannels,
      enabled: true,
      notifyOnRecovery: true,
      notifyOnDegradation: true
    });

    // Test the configuration
    const testResult = await monitoringService.checkUrl(url, timeout);

    // Create success embed
    const embed = new EmbedBuilder()
      .setTitle('✅ Monitor Added Successfully')
      .setColor(0x28a745)
      .addFields(
        {
          name: '🌐 Service',
          value: name || MonitoringUtils.cleanUrl(url),
          inline: true
        },
        {
          name: '🔗 URL',
          value: url,
          inline: true
        },
        {
          name: '⏰ Interval',
          value: `${interval} minutes`,
          inline: true
        },
        {
          name: '⏱️ Timeout',
          value: `${timeout} seconds`,
          inline: true
        },
        {
          name: '📊 Initial Status',
          value: `${MonitoringUtils.getStatusEmoji(testResult.status)} ${testResult.status.toUpperCase()}`,
          inline: true
        },
        {
          name: '⚡ Response Time',
          value: `${testResult.responseTime}ms`,
          inline: true
        }
      )
      .setTimestamp();

    if (alertChannel) {
      embed.addFields({
        name: '📢 Alert Channel',
        value: `<#${alertChannel.id}>`,
        inline: true
      });
    }

    if (testResult.errorMessage) {
      embed.addFields({
        name: '⚠️ Initial Check Warning',
        value: `\`\`\`${testResult.errorMessage.substring(0, 500)}\`\`\``,
        inline: false
      });
    }

    embed.setFooter({ text: `Monitor ID: ${configId}` });

    await interaction.editReply({ embeds: [embed] });

    logger.info(`Added monitoring for ${url} (ID: ${configId})`);

  } catch (error) {
    logger.error(`Error adding monitor for ${url}:`, error);
    await interaction.editReply({
      content: `❌ Failed to add monitor for "${url}": ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
}

/**
 * Handle remove monitor subcommand
 */
async function handleRemoveMonitor(interaction: CommandInteraction): Promise<void> {
  const serviceName = interaction.options.get('service')?.value as string;

  try {
    // Find the service
    const configs = await monitoringService.getAllConfigs();
    const config = configs.find(c => 
      c.name.toLowerCase().includes(serviceName.toLowerCase()) || 
      c.id === serviceName ||
      c.url.includes(serviceName)
    );

    if (!config) {
      await interaction.editReply({
        content: `❌ Service "${serviceName}" not found. Use \`/monitor list\` to see available services.`
      });
      return;
    }

    // Remove the monitor
    await monitoringService.removeMonitor(config.id);

    // Create success embed
    const embed = new EmbedBuilder()
      .setTitle('🗑️ Monitor Removed')
      .setColor(0xdc3545)
      .setDescription(`Successfully removed monitoring for **${config.name}**`)
      .addFields(
        {
          name: '🔗 URL',
          value: config.url,
          inline: false
        },
        {
          name: '📊 Final Status',
          value: 'Monitoring stopped',
          inline: true
        }
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });

    logger.info(`Removed monitoring for ${config.name} (ID: ${config.id})`);

  } catch (error) {
    logger.error(`Error removing monitor for ${serviceName}:`, error);
    await interaction.editReply({
      content: `❌ Failed to remove monitor: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
}

/**
 * Handle list monitors subcommand
 */
async function handleListMonitors(interaction: CommandInteraction): Promise<void> {
  const detailed = interaction.options.get('detailed')?.value as boolean;

  try {
    const configs = await monitoringService.getAllConfigs();

    if (configs.length === 0) {
      await interaction.editReply({
        content: '📊 No services are currently being monitored. Use `/monitor add` to add services.'
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle('📊 Monitored Services')
      .setColor(0x0099ff)
      .setTimestamp();

    if (detailed) {
      // Detailed view with current status
      let serviceList = '';
      const maxServices = 10; // Limit to prevent embed size issues
      
      for (const [index, config] of configs.slice(0, maxServices).entries()) {
        try {
          // Get recent status
          const recentResults = await monitoringService.getConfig(config.id);
          const statusEmoji = config.enabled ? '🟢' : '⏸️';
          
          serviceList += `${statusEmoji} **${config.name}**\n`;
          serviceList += `   └ URL: ${config.url}\n`;
          serviceList += `   └ Interval: ${config.interval}min | Timeout: ${config.timeout}s\n`;
          serviceList += `   └ Alerts: ${config.alertChannels.length > 0 ? `${config.alertChannels.length} channel(s)` : 'None'}\n`;
          serviceList += `   └ ID: \`${config.id.substring(0, 8)}...\`\n\n`;
        } catch (error) {
          serviceList += `❌ **${config.name}** (Error loading status)\n\n`;
        }
      }

      if (configs.length > maxServices) {
        serviceList += `*...and ${configs.length - maxServices} more services*\n`;
      }

      embed.setDescription(serviceList);
    } else {
      // Simple list view
      let serviceList = '';
      configs.forEach((config, index) => {
        const statusEmoji = config.enabled ? '🟢' : '⏸️';
        serviceList += `${statusEmoji} **${config.name}** - ${MonitoringUtils.cleanUrl(config.url)}\n`;
      });

      embed.setDescription(serviceList);
    }

    // Summary stats
    const enabledCount = configs.filter(c => c.enabled).length;
    const disabledCount = configs.length - enabledCount;

    embed.addFields(
      {
        name: '📊 Summary',
        value: `Total: ${configs.length}\nEnabled: ${enabledCount}\nDisabled: ${disabledCount}`,
        inline: true
      }
    );

    // Add management buttons
    const row = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('refresh_monitors')
          .setLabel('Refresh')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🔄'),
        new ButtonBuilder()
          .setCustomId('add_monitor')
          .setLabel('Add Monitor')
          .setStyle(ButtonStyle.Success)
          .setEmoji('➕'),
        new ButtonBuilder()
          .setCustomId('bulk_actions')
          .setLabel('Bulk Actions')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('⚙️')
      );

    await interaction.editReply({
      embeds: [embed],
      components: [row]
    });

  } catch (error) {
    logger.error('Error listing monitors:', error);
    await interaction.editReply({
      content: `❌ Error retrieving monitor list: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
}

/**
 * Handle edit monitor subcommand
 */
async function handleEditMonitor(interaction: CommandInteraction): Promise<void> {
  const serviceName = interaction.options.get('service')?.value as string;
  const newName = interaction.options.get('name')?.value as string;
  const newInterval = interaction.options.get('interval')?.value as number;
  const newTimeout = interaction.options.get('timeout')?.value as number;
  const enabled = interaction.options.get('enabled')?.value as boolean;

  try {
    // Find the service
    const configs = await monitoringService.getAllConfigs();
    const config = configs.find(c => 
      c.name.toLowerCase().includes(serviceName.toLowerCase()) || 
      c.id === serviceName ||
      c.url.includes(serviceName)
    );

    if (!config) {
      await interaction.editReply({
        content: `❌ Service "${serviceName}" not found. Use \`/monitor list\` to see available services.`
      });
      return;
    }

    // Prepare updates
    const updates: any = {};
    if (newName) updates.name = newName;
    if (newInterval) updates.interval_minutes = newInterval;
    if (newTimeout) updates.timeout_seconds = newTimeout;
    if (enabled !== undefined) updates.enabled = enabled;

    if (Object.keys(updates).length === 0) {
      await interaction.editReply({
        content: '❌ No changes specified. Please provide at least one field to update.'
      });
      return;
    }

    // Update the configuration
    await monitoringService.updateMonitor(config.id, updates);

    // Get updated config
    const updatedConfig = await monitoringService.getConfig(config.id);

    // Create success embed
    const embed = new EmbedBuilder()
      .setTitle('✅ Monitor Updated')
      .setColor(0x28a745)
      .setDescription(`Successfully updated monitoring configuration for **${updatedConfig?.name || config.name}**`)
      .addFields(
        {
          name: '🔗 URL',
          value: config.url,
          inline: false
        }
      )
      .setTimestamp();

    // Show what changed
    let changes = '';
    if (newName) changes += `• Name: ${config.name} → ${newName}\n`;
    if (newInterval) changes += `• Interval: ${config.interval}min → ${newInterval}min\n`;
    if (newTimeout) changes += `• Timeout: ${config.timeout}s → ${newTimeout}s\n`;
    if (enabled !== undefined) changes += `• Status: ${config.enabled ? 'Enabled' : 'Disabled'} → ${enabled ? 'Enabled' : 'Disabled'}\n`;

    embed.addFields({
      name: '📝 Changes Made',
      value: changes,
      inline: false
    });

    await interaction.editReply({ embeds: [embed] });

    logger.info(`Updated monitoring configuration for ${config.name} (ID: ${config.id})`);

  } catch (error) {
    logger.error(`Error editing monitor for ${serviceName}:`, error);
    await interaction.editReply({
      content: `❌ Failed to edit monitor: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
}

/**
 * Handle test monitor subcommand
 */
async function handleTestMonitor(interaction: CommandInteraction): Promise<void> {
  const serviceName = interaction.options.get('service')?.value as string;

  try {
    // Find the service
    const configs = await monitoringService.getAllConfigs();
    const config = configs.find(c => 
      c.name.toLowerCase().includes(serviceName.toLowerCase()) || 
      c.id === serviceName ||
      c.url.includes(serviceName)
    );

    if (!config) {
      await interaction.editReply({
        content: `❌ Service "${serviceName}" not found. Use \`/monitor list\` to see available services.`
      });
      return;
    }

    // Perform test check
    const result = await monitoringService.performCheck(config);

    // Create test result embed
    const embed = MonitoringUtils.createStatusEmbed(config, result);
    embed.setTitle(`🧪 Test Results - ${config.name}`);
    embed.setColor(MonitoringUtils.getStatusColor(result.status));

    // Add test-specific information
    embed.addFields({
      name: '🔬 Test Details',
      value: `Configuration ID: \`${config.id.substring(0, 8)}...\`\nTest performed at: <t:${Math.floor(Date.now() / 1000)}:F>`,
      inline: false
    });

    // Add configuration details
    embed.addFields(
      {
        name: '⚙️ Configuration',
        value: `Interval: ${config.interval}min\nTimeout: ${config.timeout}s\nEnabled: ${config.enabled ? 'Yes' : 'No'}`,
        inline: true
      },
      {
        name: '📢 Alerts',
        value: config.alertChannels.length > 0 ? `${config.alertChannels.length} channel(s)` : 'None configured',
        inline: true
      }
    );

    await interaction.editReply({ embeds: [embed] });

    logger.info(`Performed test check for ${config.name} (ID: ${config.id})`);

  } catch (error) {
    logger.error(`Error testing monitor for ${serviceName}:`, error);
    await interaction.editReply({
      content: `❌ Failed to test monitor: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
}

// Set the monitoring service client when the command is loaded
export function setMonitoringClient(client: any): void {
  monitoringService.setClient(client);
}