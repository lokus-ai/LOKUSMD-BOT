import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, StringSelectMenuOptionBuilder } from 'discord.js';
import { Command } from '../../types';
import { MonitoringService } from '../../services/monitoringService';
import { MonitoringUtils } from '../../utils/monitoringUtils';
import logger from '../../utils/logger';

// Initialize monitoring service
const monitoringService = new MonitoringService();

export const command: Command = {
  data: new SlashCommandBuilder()
    .setName('uptime')
    .setDescription('View uptime statistics and historical data for monitored services')
    .addSubcommand(subcommand =>
      subcommand
        .setName('service')
        .setDescription('Show uptime statistics for a specific service')
        .addStringOption(option =>
          option
            .setName('service')
            .setDescription('Service name or ID')
            .setRequired(true)
            .setAutocomplete(true)
        )
        .addStringOption(option =>
          option
            .setName('period')
            .setDescription('Time period for statistics')
            .addChoices(
              { name: 'Last Hour', value: '1h' },
              { name: 'Last 24 Hours', value: '24h' },
              { name: 'Last 7 Days', value: '7d' },
              { name: 'Last 30 Days', value: '30d' },
              { name: 'Last 90 Days', value: '90d' },
              { name: 'All Time', value: 'all' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('summary')
        .setDescription('Show uptime summary for all monitored services')
        .addStringOption(option =>
          option
            .setName('period')
            .setDescription('Time period for statistics')
            .addChoices(
              { name: 'Last Hour', value: '1h' },
              { name: 'Last 24 Hours', value: '24h' },
              { name: 'Last 7 Days', value: '7d' },
              { name: 'Last 30 Days', value: '30d' },
              { name: 'Last 90 Days', value: '90d' },
              { name: 'All Time', value: 'all' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('compare')
        .setDescription('Compare uptime statistics between multiple services')
        .addStringOption(option =>
          option
            .setName('period')
            .setDescription('Time period for comparison')
            .addChoices(
              { name: 'Last 24 Hours', value: '24h' },
              { name: 'Last 7 Days', value: '7d' },
              { name: 'Last 30 Days', value: '30d' }
            )
            .setRequired(false)
        )
    ),

  async execute(interaction: CommandInteraction) {
    try {
      await interaction.deferReply();

      const subcommand = interaction.options.data[0]?.name;

      switch (subcommand) {
        case 'service':
          await handleServiceUptime(interaction);
          break;
        case 'summary':
          await handleUptimeSummary(interaction);
          break;
        case 'compare':
          await handleUptimeComparison(interaction);
          break;
        default:
          await interaction.editReply({
            content: '❌ Invalid subcommand. Use `/uptime service`, `/uptime summary`, or `/uptime compare`.'
          });
      }
    } catch (error) {
      logger.error('Error in uptime command:', error);
      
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
 * Handle service uptime subcommand
 */
async function handleServiceUptime(interaction: CommandInteraction): Promise<void> {
  const serviceName = interaction.options.get('service')?.value as string;
  const period = (interaction.options.get('period')?.value as string) || '24h';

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

    // Get uptime statistics
    const stats = await monitoringService.getUptimeStats(config.id, period as any);
    
    // Create uptime report embed
    const embed = MonitoringUtils.createUptimeEmbed(config, stats);

    // Add trend analysis
    const trendData = await getUptimeTrend(config.id, period as any);
    if (trendData) {
      embed.addFields({
        name: '📈 Trend Analysis',
        value: trendData,
        inline: false
      });
    }

    // Get recent incidents
    const recentIncidents = await getRecentIncidents(config.id, period as any);
    if (recentIncidents.length > 0) {
      let incidentList = '';
      for (const incident of recentIncidents.slice(0, 3)) {
        const duration = MonitoringUtils.formatDuration(incident.duration_minutes || 0);
        const timestamp = `<t:${Math.floor(new Date(incident.start_time).getTime() / 1000)}:R>`;
        incidentList += `• ${timestamp} - ${duration} (${incident.severity})\n`;
      }
      
      if (recentIncidents.length > 3) {
        incidentList += `*...and ${recentIncidents.length - 3} more incidents*\n`;
      }

      embed.addFields({
        name: '🚨 Recent Incidents',
        value: incidentList,
        inline: false
      });
    }

    // Create period selection menu
    const row = new ActionRowBuilder<StringSelectMenuBuilder>()
      .addComponents(
        new StringSelectMenuBuilder()
          .setCustomId(`uptime_period_${config.id}`)
          .setPlaceholder('Select time period')
          .addOptions(
            new StringSelectMenuOptionBuilder()
              .setLabel('Last Hour')
              .setValue('1h')
              .setDefault(period === '1h'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Last 24 Hours')
              .setValue('24h')
              .setDefault(period === '24h'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Last 7 Days')
              .setValue('7d')
              .setDefault(period === '7d'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Last 30 Days')
              .setValue('30d')
              .setDefault(period === '30d'),
            new StringSelectMenuOptionBuilder()
              .setLabel('Last 90 Days')
              .setValue('90d')
              .setDefault(period === '90d'),
            new StringSelectMenuOptionBuilder()
              .setLabel('All Time')
              .setValue('all')
              .setDefault(period === 'all')
          )
      );

    await interaction.editReply({
      embeds: [embed],
      components: [row]
    });

  } catch (error) {
    logger.error(`Error getting uptime for service ${serviceName}:`, error);
    await interaction.editReply({
      content: `❌ Error retrieving uptime data for "${serviceName}": ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
}

/**
 * Handle uptime summary subcommand
 */
async function handleUptimeSummary(interaction: CommandInteraction): Promise<void> {
  const period = (interaction.options.get('period')?.value as string) || '24h';

  try {
    const configs = await monitoringService.getAllConfigs();
    
    if (configs.length === 0) {
      await interaction.editReply({
        content: '📊 No services are currently being monitored. Use `/monitor add` to add services.'
      });
      return;
    }

    // Get uptime stats for all services
    const allStats = await Promise.allSettled(
      configs.map(config => monitoringService.getUptimeStats(config.id, period as any))
    );

    const validStats = allStats
      .filter((result): result is PromiseFulfilledResult<any> => result.status === 'fulfilled')
      .map(result => result.value);

    if (validStats.length === 0) {
      await interaction.editReply({
        content: '❌ No uptime data available for the selected period.'
      });
      return;
    }

    // Create summary embed
    const embed = new EmbedBuilder()
      .setTitle(`📊 Uptime Summary - ${getPeriodName(period)}`)
      .setColor(0x0099ff)
      .setTimestamp();

    // Overall statistics
    const avgUptime = validStats.reduce((sum, stat) => sum + stat.uptime, 0) / validStats.length;
    const totalIncidents = validStats.reduce((sum, stat) => sum + stat.incidents, 0);
    const avgResponseTime = validStats.reduce((sum, stat) => sum + stat.averageResponseTime, 0) / validStats.length;
    const totalChecks = validStats.reduce((sum, stat) => sum + stat.totalChecks, 0);

    embed.addFields(
      {
        name: '📈 Average Uptime',
        value: `${avgUptime.toFixed(2)}%`,
        inline: true
      },
      {
        name: '🚨 Total Incidents',
        value: totalIncidents.toString(),
        inline: true
      },
      {
        name: '⚡ Avg Response Time',
        value: `${Math.round(avgResponseTime)}ms`,
        inline: true
      }
    );

    // Service breakdown
    let serviceList = '';
    const sortedStats = validStats
      .map((stat, index) => ({ stat, config: configs[index] }))
      .sort((a, b) => b.stat.uptime - a.stat.uptime);

    for (const { stat, config } of sortedStats.slice(0, 10)) {
      const emoji = stat.uptime >= 99 ? '🟢' : stat.uptime >= 95 ? '🟡' : '🔴';
      serviceList += `${emoji} **${config.name}**: ${stat.uptime.toFixed(1)}% (${stat.averageResponseTime}ms)\n`;
    }

    if (sortedStats.length > 10) {
      serviceList += `*...and ${sortedStats.length - 10} more services*\n`;
    }

    embed.addFields({
      name: '📋 Service Performance',
      value: serviceList || 'No services found',
      inline: false
    });

    // Performance categories
    const excellent = validStats.filter(s => s.uptime >= 99.9).length;
    const good = validStats.filter(s => s.uptime >= 99 && s.uptime < 99.9).length;
    const poor = validStats.filter(s => s.uptime >= 95 && s.uptime < 99).length;
    const critical = validStats.filter(s => s.uptime < 95).length;

    embed.addFields(
      {
        name: '🟢 Excellent (99.9%+)',
        value: excellent.toString(),
        inline: true
      },
      {
        name: '🟡 Good (99%+)',
        value: good.toString(),
        inline: true
      },
      {
        name: '🟠 Poor (95%+)',
        value: poor.toString(),
        inline: true
      },
      {
        name: '🔴 Critical (<95%)',
        value: critical.toString(),
        inline: true
      },
      {
        name: '📊 Total Checks',
        value: totalChecks.toString(),
        inline: true
      },
      {
        name: '📅 Period',
        value: getPeriodName(period),
        inline: true
      }
    );

    await interaction.editReply({ embeds: [embed] });

  } catch (error) {
    logger.error('Error creating uptime summary:', error);
    await interaction.editReply({
      content: `❌ Error creating uptime summary: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
}

/**
 * Handle uptime comparison subcommand
 */
async function handleUptimeComparison(interaction: CommandInteraction): Promise<void> {
  const period = (interaction.options.get('period')?.value as string) || '24h';

  try {
    const configs = await monitoringService.getAllConfigs();
    
    if (configs.length < 2) {
      await interaction.editReply({
        content: '📊 Need at least 2 monitored services for comparison. Use `/monitor add` to add more services.'
      });
      return;
    }

    // Get stats for all services
    const allStats = await Promise.allSettled(
      configs.map(async config => ({
        config,
        stats: await monitoringService.getUptimeStats(config.id, period as any)
      }))
    );

    const validData = allStats
      .filter((result): result is PromiseFulfilledResult<any> => result.status === 'fulfilled')
      .map(result => result.value);

    // Create comparison embed
    const embed = new EmbedBuilder()
      .setTitle(`📊 Service Comparison - ${getPeriodName(period)}`)
      .setColor(0x0099ff)
      .setTimestamp();

    // Sort by uptime
    const sorted = validData.sort((a, b) => b.stats.uptime - a.stats.uptime);

    // Top performers
    const topPerformers = sorted.slice(0, 5);
    let topList = '';
    topPerformers.forEach((item, index) => {
      const medal = ['🥇', '🥈', '🥉', '🏅', '🏅'][index] || '•';
      topList += `${medal} **${item.config.name}**: ${item.stats.uptime.toFixed(2)}%\n`;
    });

    embed.addFields({
      name: '🏆 Top Performers',
      value: topList,
      inline: false
    });

    // Bottom performers (if more than 5 services)
    if (sorted.length > 5) {
      const bottomPerformers = sorted.slice(-3);
      let bottomList = '';
      bottomPerformers.forEach(item => {
        bottomList += `🔴 **${item.config.name}**: ${item.stats.uptime.toFixed(2)}%\n`;
      });

      embed.addFields({
        name: '⚠️ Needs Attention',
        value: bottomList,
        inline: false
      });
    }

    // Response time comparison
    const responseTimeSorted = validData.sort((a, b) => a.stats.averageResponseTime - b.stats.averageResponseTime);
    let responseList = '';
    responseTimeSorted.slice(0, 5).forEach((item, index) => {
      const emoji = item.stats.averageResponseTime < 500 ? '🟢' : 
                   item.stats.averageResponseTime < 1000 ? '🟡' : '🔴';
      responseList += `${emoji} **${item.config.name}**: ${item.stats.averageResponseTime}ms\n`;
    });

    embed.addFields({
      name: '⚡ Fastest Response Times',
      value: responseList,
      inline: false
    });

    // Incident comparison
    const incidentSorted = validData.sort((a, b) => a.stats.incidents - b.stats.incidents);
    let incidentList = '';
    incidentSorted.slice(0, 5).forEach(item => {
      const emoji = item.stats.incidents === 0 ? '🟢' : 
                   item.stats.incidents <= 2 ? '🟡' : '🔴';
      incidentList += `${emoji} **${item.config.name}**: ${item.stats.incidents} incidents\n`;
    });

    embed.addFields({
      name: '🚨 Incident Count',
      value: incidentList,
      inline: false
    });

    // Summary stats
    const avgUptime = validData.reduce((sum, item) => sum + item.stats.uptime, 0) / validData.length;
    const avgResponseTime = validData.reduce((sum, item) => sum + item.stats.averageResponseTime, 0) / validData.length;
    const totalIncidents = validData.reduce((sum, item) => sum + item.stats.incidents, 0);

    embed.addFields(
      {
        name: '📈 Average Uptime',
        value: `${avgUptime.toFixed(2)}%`,
        inline: true
      },
      {
        name: '⚡ Average Response',
        value: `${Math.round(avgResponseTime)}ms`,
        inline: true
      },
      {
        name: '🚨 Total Incidents',
        value: totalIncidents.toString(),
        inline: true
      }
    );

    await interaction.editReply({ embeds: [embed] });

  } catch (error) {
    logger.error('Error creating uptime comparison:', error);
    await interaction.editReply({
      content: `❌ Error creating comparison: ${error instanceof Error ? error.message : 'Unknown error'}`
    });
  }
}

/**
 * Get uptime trend analysis
 */
async function getUptimeTrend(configId: string, period: string): Promise<string | null> {
  try {
    // Get current period stats
    const currentStats = await monitoringService.getUptimeStats(configId, period as any);
    
    // Get previous period for comparison
    let previousPeriod: string;
    switch (period) {
      case '1h': previousPeriod = '1h'; break;
      case '24h': previousPeriod = '24h'; break;
      case '7d': previousPeriod = '7d'; break;
      case '30d': previousPeriod = '30d'; break;
      default: return null;
    }
    
    // For now, just show the current trend
    let trend = '';
    if (currentStats.uptime >= 99.9) {
      trend = '📈 Excellent - Consistently stable';
    } else if (currentStats.uptime >= 99) {
      trend = '📊 Good - Minor fluctuations';
    } else if (currentStats.uptime >= 95) {
      trend = '📉 Concerning - Multiple issues detected';
    } else {
      trend = '🚨 Critical - Frequent outages';
    }

    if (currentStats.incidents > 0) {
      trend += `\n• ${currentStats.incidents} incident${currentStats.incidents === 1 ? '' : 's'} in period`;
    }

    if (currentStats.longestOutage && currentStats.longestOutage > 0) {
      trend += `\n• Longest outage: ${MonitoringUtils.formatDuration(currentStats.longestOutage)}`;
    }

    return trend;
  } catch {
    return null;
  }
}

/**
 * Get recent incidents for a service
 */
async function getRecentIncidents(configId: string, period: string): Promise<any[]> {
  try {
    // This would need to be implemented in the database
    // For now, return empty array
    return [];
  } catch {
    return [];
  }
}

/**
 * Get period display name
 */
function getPeriodName(period: string): string {
  const periodNames: Record<string, string> = {
    '1h': 'Last Hour',
    '24h': 'Last 24 Hours',
    '7d': 'Last 7 Days',
    '30d': 'Last 30 Days',
    '90d': 'Last 90 Days',
    'all': 'All Time'
  };
  return periodNames[period] || period;
}

// Set the monitoring service client when the command is loaded
export function setMonitoringClient(client: any): void {
  monitoringService.setClient(client);
}