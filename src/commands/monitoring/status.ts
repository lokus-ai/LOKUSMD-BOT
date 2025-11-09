import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { Command } from '../../types';
import { MonitoringService } from '../../services/monitoringService';
import { MonitoringUtils } from '../../utils/monitoringUtils';
import logger from '../../utils/logger';

// Initialize monitoring service
const monitoringService = new MonitoringService();

export const command: Command = {
  data: new SlashCommandBuilder()
    .setName('status')
    .setDescription('Website monitoring and status commands')
    .addSubcommand(subcommand =>
      subcommand
        .setName('check')
        .setDescription('Check the status of a website or service')
        .addStringOption(option =>
          option
            .setName('url')
            .setDescription('URL to check (if not provided, shows all monitored services)')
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
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('dashboard')
        .setDescription('Show comprehensive status dashboard for all monitored services')
    ),

  async execute(interaction: CommandInteraction) {
    try {
      await interaction.deferReply();

      const subcommand = interaction.options.data[0]?.name;

      switch (subcommand) {
        case 'check':
          await handleStatusCheck(interaction);
          break;
        case 'dashboard':
          await handleStatusDashboard(interaction);
          break;
        default:
          await interaction.editReply({
            content: '❌ Invalid subcommand. Use `/status check` or `/status dashboard`.'
          });
      }
    } catch (error) {
      logger.error('Error in status command:', error);
      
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
  cooldown: 10
};

/**
 * Handle status check subcommand
 */
async function handleStatusCheck(interaction: CommandInteraction): Promise<void> {
  const url = interaction.options.get('url')?.value as string;
  const timeout = (interaction.options.get('timeout')?.value as number) || 30;

  if (url) {
    // Check specific URL
    await handleSingleUrlCheck(interaction, url, timeout);
  } else {
    // Show all monitored services
    await handleAllServicesCheck(interaction);
  }
}

/**
 * Check a single URL
 */
async function handleSingleUrlCheck(interaction: CommandInteraction, url: string, timeout: number): Promise<void> {
  // Validate URL
  if (!MonitoringUtils.isValidUrl(url)) {
    await interaction.editReply({
      content: '❌ Invalid URL format. Please provide a valid HTTP/HTTPS URL.'
    });
    return;
  }

  try {
    // Perform the check
    const result = await monitoringService.checkUrl(url, timeout);
    
    // Create embed
    const embed = new EmbedBuilder()
      .setTitle(`🔍 Status Check - ${MonitoringUtils.cleanUrl(url)}`)
      .setColor(MonitoringUtils.getStatusColor(result.status))
      .setTimestamp();

    // Status field
    embed.addFields({
      name: '📊 Status',
      value: `${MonitoringUtils.getStatusEmoji(result.status)} **${result.status.toUpperCase()}**`,
      inline: true
    });

    // Response time
    embed.addFields({
      name: '⚡ Response Time',
      value: `${result.responseTime}ms`,
      inline: true
    });

    // Status code
    if (result.statusCode) {
      embed.addFields({
        name: '📈 HTTP Status',
        value: result.statusCode.toString(),
        inline: true
      });
    }

    // Certificate info for HTTPS
    if (result.certificateExpiry) {
      const daysUntilExpiry = Math.ceil((result.certificateExpiry.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      const certStatus = result.certificateValid ? '✅ Valid' : '❌ Invalid';
      
      embed.addFields({
        name: '🔒 SSL Certificate',
        value: `${certStatus} (expires in ${daysUntilExpiry} days)`,
        inline: true
      });
    }

    // Error message if any
    if (result.errorMessage) {
      embed.addFields({
        name: '❌ Error Details',
        value: `\`\`\`${result.errorMessage.substring(0, 1000)}\`\`\``,
        inline: false
      });
    }

    // Redirect info
    if (result.redirectCount && result.redirectCount > 0) {
      embed.addFields({
        name: '🔄 Redirects',
        value: `${result.redirectCount} redirect(s)`,
        inline: true
      });
    }

    await interaction.editReply({ embeds: [embed] });

  } catch (error) {
    logger.error(`Error checking URL ${url}:`, error);
    await interaction.editReply({
      content: `❌ Failed to check ${url}: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
}

/**
 * Show status for all monitored services
 */
async function handleAllServicesCheck(interaction: CommandInteraction): Promise<void> {
  try {
    const configs = await monitoringService.getAllConfigs();
    
    if (configs.length === 0) {
      await interaction.editReply({
        content: '📊 No services are currently being monitored. Use `/monitor add` to add services.'
      });
      return;
    }

    // Get current status for each service
    const statusChecks = await Promise.allSettled(
      configs.map(async config => {
        try {
          const result = await monitoringService.performCheck(config);
          return { config, result };
        } catch (error) {
          return { 
            config, 
            result: {
              id: 'error',
              configId: config.id,
              status: 'down' as const,
              responseTime: 0,
              errorMessage: error instanceof Error ? error.message : 'Check failed',
              timestamp: new Date()
            }
          };
        }
      })
    );

    const services = statusChecks
      .filter((result): result is PromiseFulfilledResult<{ config: any; result: any }> => 
        result.status === 'fulfilled'
      )
      .map(result => result.value);

    // Create summary embed
    const embed = new EmbedBuilder()
      .setTitle('📊 Service Status Overview')
      .setColor(0x0099ff)
      .setTimestamp();

    // Overall status
    const operationalCount = services.filter(s => s.result.status === 'up').length;
    const degradedCount = services.filter(s => s.result.status === 'degraded').length;
    const downCount = services.filter(s => s.result.status === 'down').length;

    const overallStatus = downCount > 0 ? 'Some Services Down' : 
                         degradedCount > 0 ? 'Some Services Degraded' : 
                         'All Systems Operational';
    
    const overallEmoji = downCount > 0 ? '🔴' : 
                        degradedCount > 0 ? '🟡' : '🟢';

    embed.setDescription(`${overallEmoji} **${overallStatus}**\n\n`);

    // Service list
    let serviceList = '';
    for (const { config, result } of services) {
      const emoji = MonitoringUtils.getStatusEmoji(result.status);
      const statusText = result.status.toUpperCase();
      const responseTime = result.responseTime;
      
      serviceList += `${emoji} **${config.name}**\n`;
      serviceList += `   └ ${statusText} • ${responseTime}ms\n`;
      
      if (result.errorMessage) {
        serviceList += `   └ Error: ${result.errorMessage.substring(0, 50)}...\n`;
      }
      serviceList += '\n';
    }

    if (serviceList.length > 1024) {
      serviceList = serviceList.substring(0, 1000) + '...\n\n*Use `/status dashboard` for complete details*';
    }

    embed.addFields({
      name: '📋 Services',
      value: serviceList || 'No services found',
      inline: false
    });

    // Summary stats
    embed.addFields(
      {
        name: '✅ Operational',
        value: operationalCount.toString(),
        inline: true
      },
      {
        name: '🟡 Degraded',
        value: degradedCount.toString(),
        inline: true
      },
      {
        name: '🔴 Down',
        value: downCount.toString(),
        inline: true
      }
    );

    // Add buttons for actions
    const row = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('refresh_status')
          .setLabel('Refresh')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🔄'),
        new ButtonBuilder()
          .setCustomId('view_dashboard')
          .setLabel('Dashboard')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('📊'),
        new ButtonBuilder()
          .setCustomId('view_alerts')
          .setLabel('Active Alerts')
          .setStyle(ButtonStyle.Danger)
          .setEmoji('🚨')
      );

    await interaction.editReply({ 
      embeds: [embed],
      components: [row]
    });

  } catch (error) {
    logger.error('Error getting all services status:', error);
    await interaction.editReply({
      content: `❌ Error retrieving service status: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
}

/**
 * Show comprehensive status dashboard
 */
async function handleStatusDashboard(interaction: CommandInteraction): Promise<void> {
  try {
    const statusPageData = await monitoringService.getStatusPageData();
    
    if (statusPageData.length === 0) {
      await interaction.editReply({
        content: '📊 No services are currently being monitored. Use `/monitor add` to add services.'
      });
      return;
    }

    // Create dashboard embed
    const dashboardEmbed = MonitoringUtils.createDashboardEmbed(statusPageData);
    
    // Add monitoring service info
    const serviceStatus = monitoringService.getServiceStatus();
    dashboardEmbed.addFields({
      name: '🔧 Monitoring Service',
      value: `Status: ${serviceStatus.running ? '✅ Running' : '❌ Stopped'}\n` +
             `Active Monitors: ${serviceStatus.activeMonitors}\n` +
             `Active Incidents: ${serviceStatus.activeIncidents}`,
      inline: false
    });

    // Get active alerts
    const activeAlerts = await monitoringService.getActiveAlerts();
    if (activeAlerts.length > 0) {
      let alertList = '';
      for (const alert of activeAlerts.slice(0, 5)) {
        const config = await monitoringService.getConfig(alert.configId);
        if (config) {
          alertList += `🚨 **${config.name}**: ${alert.message}\n`;
        }
      }
      
      if (activeAlerts.length > 5) {
        alertList += `\n*...and ${activeAlerts.length - 5} more alerts*`;
      }

      dashboardEmbed.addFields({
        name: '🚨 Active Alerts',
        value: alertList,
        inline: false
      });
    }

    // Create performance summary
    const avgUptime = statusPageData.reduce((sum, s) => sum + s.uptime, 0) / statusPageData.length;
    const avgResponseTime = statusPageData.reduce((sum, s) => sum + s.responseTime, 0) / statusPageData.length;
    const totalIncidents = statusPageData.reduce((sum, s) => sum + s.incidents, 0);

    const performanceEmbed = new EmbedBuilder()
      .setTitle('📈 Performance Summary (24h)')
      .setColor(0x28a745)
      .addFields(
        {
          name: '📊 Average Uptime',
          value: `${avgUptime.toFixed(2)}%`,
          inline: true
        },
        {
          name: '⚡ Average Response Time',
          value: `${Math.round(avgResponseTime)}ms`,
          inline: true
        },
        {
          name: '🚨 Total Incidents',
          value: totalIncidents.toString(),
          inline: true
        }
      )
      .setTimestamp();

    // Create action buttons
    const row = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('refresh_dashboard')
          .setLabel('Refresh')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🔄'),
        new ButtonBuilder()
          .setCustomId('export_report')
          .setLabel('Export Report')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('📄'),
        new ButtonBuilder()
          .setCustomId('manage_monitors')
          .setLabel('Manage Monitors')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('⚙️')
      );

    await interaction.editReply({
      embeds: [dashboardEmbed, performanceEmbed],
      components: [row]
    });

  } catch (error) {
    logger.error('Error creating status dashboard:', error);
    await interaction.editReply({
      content: `❌ Error creating dashboard: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
}

// Set the monitoring service client when the command is loaded
export function setMonitoringClient(client: any): void {
  monitoringService.setClient(client);
}