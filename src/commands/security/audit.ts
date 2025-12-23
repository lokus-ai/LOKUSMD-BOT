/**
 * Security Audit Command
 * Generate comprehensive security reports
 */

import { SlashCommandBuilder, CommandInteraction, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import { securityService } from '../../services/securityService';
import logger from '../../utils/logger';

export default {
  data: new SlashCommandBuilder()
    .setName('security')
    .setDescription('Security auditing and monitoring commands')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addSubcommand(subcommand =>
      subcommand
        .setName('audit')
        .setDescription('Generate a security audit report')
        .addIntegerOption(option =>
          option
            .setName('days')
            .setDescription('Number of days to include in the report (default: 7)')
            .setRequired(false)
            .setMinValue(1)
            .setMaxValue(90)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('logs')
        .setDescription('View recent security audit logs')
        .addIntegerOption(option =>
          option
            .setName('limit')
            .setDescription('Number of logs to display (default: 20)')
            .setRequired(false)
            .setMinValue(5)
            .setMaxValue(50)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('alerts')
        .setDescription('View active security alerts')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('resolve')
        .setDescription('Resolve a security alert')
        .addStringOption(option =>
          option
            .setName('alert_id')
            .setDescription('The ID of the alert to resolve')
            .setRequired(true)
        )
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
        case 'audit':
          await this.handleAudit(interaction);
          break;
        case 'logs':
          await this.handleLogs(interaction);
          break;
        case 'alerts':
          await this.handleAlerts(interaction);
          break;
        case 'resolve':
          await this.handleResolve(interaction);
          break;
        default:
          await interaction.editReply('Unknown subcommand');
      }
    } catch (error) {
      logger.error('Error in security command:', error);
      await interaction.editReply({
        content: 'An error occurred while executing the security command.'
      });
    }
  },

  async handleAudit(interaction: CommandInteraction) {
    try {
      const days = (interaction.options.data[0].options?.find(opt => opt.name === 'days')?.value as number) || 7;

      const report = await securityService.generateSecurityReport(interaction.guildId!, days);
      const embed = securityService.formatSecurityReportEmbed(report);

      await interaction.editReply({
        content: `Security Audit Report generated successfully!`,
        embeds: [embed]
      });

      // Send detailed breakdown in follow-up if there are critical alerts
      if (report.criticalAlerts.length > 0) {
        const alertEmbed = new EmbedBuilder()
          .setTitle('Critical Security Alerts - Details')
          .setColor(0xff0000)
          .setDescription(`Found ${report.criticalAlerts.length} critical alerts requiring attention`);

        report.criticalAlerts.forEach((alert, index) => {
          if (index < 10) { // Limit to 10 alerts
            alertEmbed.addFields({
              name: `Alert ${index + 1}: ${alert.type}`,
              value: [
                `**Severity**: ${alert.severity.toUpperCase()}`,
                `**Description**: ${alert.description}`,
                `**Time**: ${new Date(alert.timestamp).toLocaleString()}`,
                `**Status**: ${alert.resolved ? 'Resolved' : 'Active'}`,
                `**Alert ID**: ${alert.id}`
              ].join('\n'),
              inline: false
            });
          }
        });

        await interaction.followUp({ embeds: [alertEmbed], ephemeral: true });
      }
    } catch (error) {
      logger.error('Error generating security audit:', error);
      await interaction.editReply('Failed to generate security audit report.');
    }
  },

  async handleLogs(interaction: CommandInteraction) {
    try {
      const limit = (interaction.options.data[0].options?.find(opt => opt.name === 'limit')?.value as number) || 20;

      const logs = await securityService.getRecentAuditLogs(interaction.guildId!, limit);

      if (logs.length === 0) {
        await interaction.editReply('No audit logs found.');
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle('Recent Security Audit Logs')
        .setColor(0x00ff00)
        .setDescription(`Showing ${logs.length} most recent audit logs`)
        .setTimestamp();

      logs.slice(0, 10).forEach((log, index) => {
        const severityEmoji = {
          low: '🟢',
          medium: '🟡',
          high: '🟠',
          critical: '🔴'
        };

        embed.addFields({
          name: `${severityEmoji[log.severity]} ${log.action}`,
          value: [
            `**User**: <@${log.userId}>`,
            `**Executor**: <@${log.executorId}>`,
            `**Target**: ${log.targetType} (${log.targetId})`,
            `**Time**: ${new Date(log.timestamp).toLocaleString()}`,
            log.reason ? `**Reason**: ${log.reason}` : ''
          ].filter(Boolean).join('\n'),
          inline: false
        });
      });

      if (logs.length > 10) {
        embed.setFooter({ text: `Showing 10 of ${logs.length} logs. Use a smaller limit to see specific entries.` });
      }

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      logger.error('Error fetching audit logs:', error);
      await interaction.editReply('Failed to fetch audit logs.');
    }
  },

  async handleAlerts(interaction: CommandInteraction) {
    try {
      const alerts = await securityService.getActiveAlerts(interaction.guildId!);

      if (alerts.length === 0) {
        await interaction.editReply('No active security alerts. All systems normal! ✅');
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle('🚨 Active Security Alerts')
        .setColor(0xff0000)
        .setDescription(`Found ${alerts.length} active security alerts`)
        .setTimestamp();

      alerts.forEach((alert, index) => {
        if (index < 10) {
          const severityEmoji = {
            low: '🟢',
            medium: '🟡',
            high: '🟠',
            critical: '🔴'
          };

          embed.addFields({
            name: `${severityEmoji[alert.severity]} ${alert.type.toUpperCase()}`,
            value: [
              `**Description**: ${alert.description}`,
              `**Severity**: ${alert.severity.toUpperCase()}`,
              alert.userId ? `**User**: <@${alert.userId}>` : '',
              `**Time**: ${new Date(alert.timestamp).toLocaleString()}`,
              `**Alert ID**: \`${alert.id}\``
            ].filter(Boolean).join('\n'),
            inline: false
          });
        }
      });

      if (alerts.length > 10) {
        embed.setFooter({ text: `Showing 10 of ${alerts.length} active alerts` });
      }

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      logger.error('Error fetching security alerts:', error);
      await interaction.editReply('Failed to fetch security alerts.');
    }
  },

  async handleResolve(interaction: CommandInteraction) {
    try {
      const alertId = interaction.options.data[0].options?.find(opt => opt.name === 'alert_id')?.value as string;

      await securityService.resolveAlert(alertId, interaction.user.id);

      const embed = new EmbedBuilder()
        .setTitle('✅ Alert Resolved')
        .setDescription(`Security alert \`${alertId}\` has been marked as resolved.`)
        .setColor(0x00ff00)
        .setTimestamp()
        .addFields(
          { name: 'Resolved By', value: `<@${interaction.user.id}>`, inline: true },
          { name: 'Alert ID', value: alertId, inline: true }
        );

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Security alert ${alertId} resolved by ${interaction.user.tag}`);
    } catch (error) {
      logger.error('Error resolving security alert:', error);
      await interaction.editReply('Failed to resolve security alert. Please check the alert ID and try again.');
    }
  }
};
