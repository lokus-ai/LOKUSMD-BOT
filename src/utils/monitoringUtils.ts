import { EmbedBuilder, TextChannel } from 'discord.js';
import { MonitoringConfig, MonitoringResult, UptimeStats, MonitoringAlert, PerformanceMetrics, StatusPageEntry } from '../types';
import logger from './logger';

/**
 * Utility functions for website monitoring and status tracking
 */
export class MonitoringUtils {
  /**
   * Calculate uptime percentage from monitoring results
   */
  static calculateUptime(results: MonitoringResult[], period?: string): number {
    if (results.length === 0) return 100;

    const upResults = results.filter(r => r.status === 'up');
    return Math.round((upResults.length / results.length) * 10000) / 100;
  }

  /**
   * Calculate response time statistics
   */
  static calculateResponseStats(results: MonitoringResult[]): {
    average: number;
    p95: number;
    p99: number;
    min: number;
    max: number;
  } {
    if (results.length === 0) {
      return { average: 0, p95: 0, p99: 0, min: 0, max: 0 };
    }

    const responseTimes = results.map(r => r.responseTime).sort((a, b) => a - b);
    
    const average = Math.round(responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length);
    const p95Index = Math.ceil(responseTimes.length * 0.95) - 1;
    const p99Index = Math.ceil(responseTimes.length * 0.99) - 1;
    
    return {
      average,
      p95: responseTimes[p95Index] || 0,
      p99: responseTimes[p99Index] || 0,
      min: responseTimes[0] || 0,
      max: responseTimes[responseTimes.length - 1] || 0
    };
  }

  /**
   * Determine service status based on recent results
   */
  static determineServiceStatus(recentResults: MonitoringResult[]): 'operational' | 'degraded' | 'partial-outage' | 'major-outage' {
    if (recentResults.length === 0) return 'major-outage';

    const upCount = recentResults.filter(r => r.status === 'up').length;
    const degradedCount = recentResults.filter(r => r.status === 'degraded').length;
    const downCount = recentResults.filter(r => r.status === 'down').length;

    const upPercentage = (upCount / recentResults.length) * 100;

    if (upPercentage >= 99) return 'operational';
    if (upPercentage >= 80) return 'degraded';
    if (upPercentage >= 50) return 'partial-outage';
    return 'major-outage';
  }

  /**
   * Format duration in human-readable format
   */
  static formatDuration(minutes: number): string {
    if (minutes < 1) return '< 1 minute';
    if (minutes < 60) return `${Math.round(minutes)} minutes`;
    if (minutes < 1440) return `${Math.round(minutes / 60)} hours`;
    return `${Math.round(minutes / 1440)} days`;
  }

  /**
   * Get status emoji for service status
   */
  static getStatusEmoji(status: string): string {
    switch (status) {
      case 'operational':
      case 'up':
        return '🟢';
      case 'degraded':
        return '🟡';
      case 'partial-outage':
      case 'down':
        return '🔴';
      case 'major-outage':
        return '🚨';
      default:
        return '⚪';
    }
  }

  /**
   * Get color for embed based on status
   */
  static getStatusColor(status: string): number {
    switch (status) {
      case 'operational':
      case 'up':
        return 0x28a745; // Green
      case 'degraded':
        return 0xffc107; // Yellow
      case 'partial-outage':
      case 'down':
        return 0xfd7e14; // Orange
      case 'major-outage':
        return 0xdc3545; // Red
      default:
        return 0x6c757d; // Gray
    }
  }

  /**
   * Create status embed for a service
   */
  static createStatusEmbed(config: MonitoringConfig, result: MonitoringResult, stats?: UptimeStats): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setTitle(`📊 ${config.name} Status`)
      .setColor(this.getStatusColor(result.status))
      .setTimestamp();

    // Status field
    embed.addFields({
      name: '🔍 Current Status',
      value: `${this.getStatusEmoji(result.status)} ${result.status.toUpperCase()}`,
      inline: true
    });

    // Response time
    embed.addFields({
      name: '⚡ Response Time',
      value: `${result.responseTime}ms`,
      inline: true
    });

    // Status code if available
    if (result.statusCode) {
      embed.addFields({
        name: '📈 Status Code',
        value: result.statusCode.toString(),
        inline: true
      });
    }

    // Uptime stats if available
    if (stats) {
      embed.addFields({
        name: '📊 Uptime (24h)',
        value: `${stats.uptime.toFixed(2)}%`,
        inline: true
      });

      embed.addFields({
        name: '📉 Avg Response',
        value: `${stats.averageResponseTime}ms`,
        inline: true
      });

      embed.addFields({
        name: '🎯 Incidents',
        value: stats.incidents.toString(),
        inline: true
      });
    }

    // URL
    embed.addFields({
      name: '🌐 URL',
      value: config.url,
      inline: false
    });

    // Error message if down
    if (result.errorMessage) {
      embed.addFields({
        name: '❌ Error',
        value: `\`\`\`${result.errorMessage.substring(0, 1000)}\`\`\``,
        inline: false
      });
    }

    return embed;
  }

  /**
   * Create comprehensive dashboard embed
   */
  static createDashboardEmbed(services: StatusPageEntry[]): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setTitle('🖥️ Service Status Dashboard')
      .setColor(0x0099ff)
      .setTimestamp();

    if (services.length === 0) {
      embed.setDescription('No services are currently being monitored.');
      return embed;
    }

    // Overall status
    const allOperational = services.every(s => s.status === 'operational');
    const overallStatus = allOperational ? 'All Systems Operational' : 'Some Systems Experiencing Issues';
    const overallEmoji = allOperational ? '🟢' : '🟡';

    embed.setDescription(`${overallEmoji} **${overallStatus}**\n\n`);

    // Service list
    let serviceList = '';
    services.forEach(service => {
      const emoji = this.getStatusEmoji(service.status);
      const uptime = service.uptime.toFixed(1);
      const responseTime = service.responseTime;
      
      serviceList += `${emoji} **${service.service}**\n`;
      serviceList += `   └ ${uptime}% uptime • ${responseTime}ms avg\n`;
      
      if (service.description) {
        serviceList += `   └ ${service.description}\n`;
      }
      serviceList += '\n';
    });

    embed.addFields({
      name: '📋 Services',
      value: serviceList || 'No services monitored',
      inline: false
    });

    // Summary stats
    const totalServices = services.length;
    const operationalServices = services.filter(s => s.status === 'operational').length;
    const avgUptime = services.reduce((sum, s) => sum + s.uptime, 0) / services.length;
    const avgResponseTime = services.reduce((sum, s) => sum + s.responseTime, 0) / services.length;

    embed.addFields(
      {
        name: '📊 Summary',
        value: `${operationalServices}/${totalServices} operational`,
        inline: true
      },
      {
        name: '📈 Avg Uptime',
        value: `${avgUptime.toFixed(1)}%`,
        inline: true
      },
      {
        name: '⚡ Avg Response',
        value: `${Math.round(avgResponseTime)}ms`,
        inline: true
      }
    );

    return embed;
  }

  /**
   * Create uptime report embed
   */
  static createUptimeEmbed(config: MonitoringConfig, stats: UptimeStats): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setTitle(`📊 Uptime Report - ${config.name}`)
      .setColor(this.getStatusColor(stats.uptime >= 99 ? 'operational' : stats.uptime >= 95 ? 'degraded' : 'down'))
      .setTimestamp();

    // Period
    const periodName = {
      '1h': 'Last Hour',
      '24h': 'Last 24 Hours',
      '7d': 'Last 7 Days',
      '30d': 'Last 30 Days',
      '90d': 'Last 90 Days',
      'all': 'All Time'
    };

    embed.setDescription(`**Period:** ${periodName[stats.period] || stats.period}`);

    // Main stats
    embed.addFields(
      {
        name: '📈 Uptime',
        value: `${stats.uptime.toFixed(2)}%`,
        inline: true
      },
      {
        name: '📉 Downtime',
        value: this.formatDuration(stats.downtime),
        inline: true
      },
      {
        name: '🚨 Incidents',
        value: stats.incidents.toString(),
        inline: true
      }
    );

    // Response time stats
    embed.addFields(
      {
        name: '⚡ Avg Response',
        value: `${stats.averageResponseTime}ms`,
        inline: true
      },
      {
        name: '📊 95th Percentile',
        value: `${stats.p95ResponseTime}ms`,
        inline: true
      },
      {
        name: '🎯 99th Percentile',
        value: `${stats.p99ResponseTime}ms`,
        inline: true
      }
    );

    // Check stats
    embed.addFields(
      {
        name: '✅ Successful Checks',
        value: `${stats.successfulChecks}/${stats.totalChecks}`,
        inline: true
      },
      {
        name: '❌ Failed Checks',
        value: stats.failedChecks.toString(),
        inline: true
      },
      {
        name: '🔄 Success Rate',
        value: `${((stats.successfulChecks / stats.totalChecks) * 100).toFixed(1)}%`,
        inline: true
      }
    );

    // Additional info
    if (stats.lastIncident) {
      embed.addFields({
        name: '🕐 Last Incident',
        value: `<t:${Math.floor(stats.lastIncident.getTime() / 1000)}:R>`,
        inline: true
      });
    }

    if (stats.longestOutage && stats.longestOutage > 0) {
      embed.addFields({
        name: '⏱️ Longest Outage',
        value: this.formatDuration(stats.longestOutage),
        inline: true
      });
    }

    return embed;
  }

  /**
   * Send alert to specified channels
   */
  static async sendAlert(
    client: any,
    alert: MonitoringAlert,
    config: MonitoringConfig,
    result?: MonitoringResult
  ): Promise<void> {
    const embed = new EmbedBuilder()
      .setColor(this.getAlertColor(alert.severity))
      .setTimestamp(alert.timestamp);

    // Set title and description based on alert type
    switch (alert.type) {
      case 'down':
        embed.setTitle('🚨 Service Down Alert')
          .setDescription(`**${config.name}** is currently down.`);
        break;
      case 'up':
        embed.setTitle('✅ Service Recovery Alert')
          .setDescription(`**${config.name}** has recovered and is back online.`);
        break;
      case 'degraded':
        embed.setTitle('⚠️ Service Degradation Alert')
          .setDescription(`**${config.name}** is experiencing performance issues.`);
        break;
      case 'certificate':
        embed.setTitle('🔒 Certificate Alert')
          .setDescription(`SSL certificate issue detected for **${config.name}**.`);
        break;
      case 'performance':
        embed.setTitle('📈 Performance Alert')
          .setDescription(`**${config.name}** response time is above normal thresholds.`);
        break;
    }

    // Add common fields
    embed.addFields(
      {
        name: '🌐 Service',
        value: config.name,
        inline: true
      },
      {
        name: '🔗 URL',
        value: config.url,
        inline: true
      },
      {
        name: '🚨 Severity',
        value: alert.severity.toUpperCase(),
        inline: true
      }
    );

    if (result) {
      embed.addFields(
        {
          name: '⚡ Response Time',
          value: `${result.responseTime}ms`,
          inline: true
        }
      );

      if (result.statusCode) {
        embed.addFields({
          name: '📈 Status Code',
          value: result.statusCode.toString(),
          inline: true
        });
      }
    }

    embed.addFields({
      name: '📝 Message',
      value: alert.message,
      inline: false
    });

    // Send to all configured alert channels
    for (const channelId of config.alertChannels) {
      try {
        const channel = client.channels.cache.get(channelId) as TextChannel;
        if (channel) {
          await channel.send({ embeds: [embed] });
          logger.info(`Alert sent to channel ${channelId} for ${config.name}`);
        }
      } catch (error) {
        logger.error(`Failed to send alert to channel ${channelId}:`, error);
      }
    }
  }

  /**
   * Get alert color based on severity
   */
  private static getAlertColor(severity: string): number {
    switch (severity) {
      case 'low':
        return 0x28a745; // Green
      case 'medium':
        return 0xffc107; // Yellow
      case 'high':
        return 0xfd7e14; // Orange
      case 'critical':
        return 0xdc3545; // Red
      default:
        return 0x6c757d; // Gray
    }
  }

  /**
   * Validate URL format
   */
  static isValidUrl(url: string): boolean {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Clean URL for display
   */
  static cleanUrl(url: string): string {
    try {
      const urlObj = new URL(url);
      return `${urlObj.protocol}//${urlObj.host}${urlObj.pathname}`;
    } catch {
      return url;
    }
  }

  /**
   * Generate monitoring report data
   */
  static generateReport(services: StatusPageEntry[], period: string): {
    summary: string;
    details: string;
    recommendations: string[];
  } {
    const totalServices = services.length;
    const operationalServices = services.filter(s => s.status === 'operational').length;
    const avgUptime = services.reduce((sum, s) => sum + s.uptime, 0) / services.length;
    const totalIncidents = services.reduce((sum, s) => sum + s.incidents, 0);

    const summary = `${operationalServices}/${totalServices} services operational with ${avgUptime.toFixed(1)}% average uptime`;
    
    let details = `**Period:** ${period}\n`;
    details += `**Services:** ${totalServices}\n`;
    details += `**Operational:** ${operationalServices}\n`;
    details += `**Average Uptime:** ${avgUptime.toFixed(1)}%\n`;
    details += `**Total Incidents:** ${totalIncidents}\n`;

    const recommendations: string[] = [];
    
    if (avgUptime < 99) {
      recommendations.push('Consider investigating services with low uptime');
    }
    
    if (totalIncidents > 5) {
      recommendations.push('High incident count detected - review monitoring thresholds');
    }

    const slowServices = services.filter(s => s.responseTime > 2000);
    if (slowServices.length > 0) {
      recommendations.push(`${slowServices.length} services have slow response times (>2s)`);
    }

    return { summary, details, recommendations };
  }
}