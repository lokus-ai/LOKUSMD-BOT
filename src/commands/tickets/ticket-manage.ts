import { 
  CommandInteraction, 
  EmbedBuilder, 
  ActionRowBuilder, 
  ButtonBuilder, 
  ButtonStyle, 
  StringSelectMenuBuilder, 
  StringSelectMenuOptionBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ComponentType,
  GuildMember
} from 'discord.js';
import { TicketService } from '../../services/ticketService';
import { TicketUtils } from '../../utils/ticketUtils';
import { TicketConfig, TicketStats } from '../../types';
import logger from '../../utils/logger';

export class TicketManager {
  private ticketService: TicketService;

  constructor(ticketService: TicketService) {
    this.ticketService = ticketService;
  }

  /**
   * Show the main ticket management dashboard
   */
  async showManagementDashboard(interaction: CommandInteraction): Promise<void> {
    if (!interaction.guild || !interaction.member) {
      await interaction.reply({
        content: '❌ This command can only be used in a server.',
        ephemeral: true
      });
      return;
    }

    const member = interaction.member as GuildMember;
    if (!TicketUtils.isStaffMember(member)) {
      await interaction.reply({
        content: '❌ You do not have permission to access the ticket management dashboard.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      // Get current stats
      const stats = await this.ticketService.getTicketStats('today');
      const config = await this.ticketService.getTicketConfig();

      // Create dashboard embed
      const dashboardEmbed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle('🎛️ Ticket Management Dashboard')
        .setDescription('Comprehensive ticket system management panel')
        .addFields(
          {
            name: '📊 Today\'s Statistics',
            value: [
              `🆕 New: ${stats.total - stats.closed}`,
              `📋 Total: ${stats.total}`,
              `🟢 Open: ${stats.open}`,
              `🔒 Closed: ${stats.closed}`,
              `🔺 Escalated: ${stats.escalated}`
            ].join(' | '),
            inline: false
          },
          {
            name: '⚡ Performance Metrics',
            value: [
              `📈 Avg Response: ${TicketUtils.formatDuration(stats.averageResponseTime)}`,
              `🏁 Avg Resolution: ${TicketUtils.formatDuration(stats.averageResolutionTime)}`,
              `⚠️ SLA Breaches: ${stats.slaBreaches}`,
              `⭐ Satisfaction: ${stats.satisfactionRating.toFixed(1)}/5.0`
            ].join('\n'),
            inline: true
          },
          {
            name: '⚙️ Configuration Status',
            value: [
              `📂 Categories: ${config.categories.length}`,
              `👥 Staff Roles: ${config.staffRoles.length}`,
              `🤖 Auto-Close: ${config.autoClose.enabled ? '✅' : '❌'}`,
              `⏰ SLA Tracking: ${config.sla.enabled ? '✅' : '❌'}`
            ].join('\n'),
            inline: true
          }
        )
        .setFooter({ text: 'Select an action below to manage tickets' })
        .setTimestamp();

      // Create action buttons
      const actionRow1 = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId('ticket_mgmt_active')
            .setLabel('📋 Active Tickets')
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId('ticket_mgmt_stats')
            .setLabel('📊 Detailed Stats')
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId('ticket_mgmt_config')
            .setLabel('⚙️ Configuration')
            .setStyle(ButtonStyle.Secondary)
        );

      const actionRow2 = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId('ticket_mgmt_archive')
            .setLabel('📦 Archive')
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId('ticket_mgmt_export')
            .setLabel('📤 Export Data')
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId('ticket_mgmt_refresh')
            .setLabel('🔄 Refresh')
            .setStyle(ButtonStyle.Success)
        );

      await interaction.editReply({
        embeds: [dashboardEmbed],
        components: [actionRow1, actionRow2]
      });

    } catch (error) {
      logger.error('Error showing management dashboard:', error);
      
      const errorEmbed = new EmbedBuilder()
        .setColor(0xFF4757)
        .setTitle('❌ Dashboard Error')
        .setDescription('Failed to load the management dashboard. Please try again.')
        .setTimestamp();

      await interaction.editReply({ embeds: [errorEmbed] });
    }
  }

  /**
   * Show ticket configuration interface
   */
  async showTicketConfiguration(interaction: any): Promise<void> {
    const config = await this.ticketService.getTicketConfig();

    const configEmbed = new EmbedBuilder()
      .setColor(0x74B9FF)
      .setTitle('⚙️ Ticket System Configuration')
      .setDescription('Current ticket system settings and configuration options')
      .addFields(
        {
          name: '📂 Categories & Channels',
          value: [
            `**Ticket Category:** ${config.ticketCategoryId ? `<#${config.ticketCategoryId}>` : 'Not Set'}`,
            `**Archive Category:** ${config.archiveCategoryId ? `<#${config.archiveCategoryId}>` : 'Not Set'}`,
            `**Log Channel:** ${config.logChannelId ? `<#${config.logChannelId}>` : 'Not Set'}`,
            `**Available Categories:** ${config.categories.length}`
          ].join('\n'),
          inline: false
        },
        {
          name: '👥 Staff & Permissions',
          value: [
            `**Staff Roles:** ${config.staffRoles.length > 0 ? config.staffRoles.map(id => `<@&${id}>`).join(', ') : 'None'}`,
            `**Max Tickets/User:** ${config.maxTicketsPerUser}`,
            `**Require Reason:** ${config.requireReason ? 'Yes' : 'No'}`
          ].join('\n'),
          inline: false
        },
        {
          name: '🤖 Automation Settings',
          value: [
            `**Auto-Close:** ${config.autoClose.enabled ? 'Enabled' : 'Disabled'}`,
            `**Inactivity Period:** ${config.autoClose.inactivityHours}h`,
            `**Warning Period:** ${config.autoClose.warningHours}h`
          ].join('\n'),
          inline: true
        },
        {
          name: '⏰ SLA Configuration',
          value: [
            `**SLA Tracking:** ${config.sla.enabled ? 'Enabled' : 'Disabled'}`,
            `**Critical:** ${config.sla.responseTimeMinutes.critical}m`,
            `**High:** ${config.sla.responseTimeMinutes.high}m`,
            `**Medium:** ${config.sla.responseTimeMinutes.medium}m`,
            `**Low:** ${config.sla.responseTimeMinutes.low}m`
          ].join('\n'),
          inline: true
        },
        {
          name: '📋 Feature Settings',
          value: [
            `**Transcripts:** ${config.enableTranscripts ? 'Enabled' : 'Disabled'}`,
            `**Ratings:** ${config.enableRatings ? 'Enabled' : 'Disabled'}`
          ].join('\n'),
          inline: false
        }
      )
      .setFooter({ text: 'Use the buttons below to modify configuration' })
      .setTimestamp();

    const configRow1 = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('config_channels')
          .setLabel('📂 Channels')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('config_staff')
          .setLabel('👥 Staff Roles')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('config_categories')
          .setLabel('🏷️ Categories')
          .setStyle(ButtonStyle.Primary)
      );

    const configRow2 = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('config_autoclose')
          .setLabel('🤖 Auto-Close')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('config_sla')
          .setLabel('⏰ SLA Settings')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('config_features')
          .setLabel('📋 Features')
          .setStyle(ButtonStyle.Secondary)
      );

    const configRow3 = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('config_reset')
          .setLabel('🔄 Reset to Defaults')
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId('config_export')
          .setLabel('📤 Export Config')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('config_back')
          .setLabel('⬅️ Back')
          .setStyle(ButtonStyle.Secondary)
      );

    await interaction.editReply({
      embeds: [configEmbed],
      components: [configRow1, configRow2, configRow3]
    });
  }

  /**
   * Show active tickets management interface
   */
  async showActiveTickets(interaction: any): Promise<void> {
    const tickets = await this.ticketService.getTickets('open');
    
    if (tickets.length === 0) {
      const noTicketsEmbed = new EmbedBuilder()
        .setColor(0x00D166)
        .setTitle('📭 No Active Tickets')
        .setDescription('There are currently no active tickets.')
        .setTimestamp();

      await interaction.editReply({
        embeds: [noTicketsEmbed],
        components: [
          new ActionRowBuilder<ButtonBuilder>()
            .addComponents(
              new ButtonBuilder()
                .setCustomId('tickets_refresh')
                .setLabel('🔄 Refresh')
                .setStyle(ButtonStyle.Primary),
              new ButtonBuilder()
                .setCustomId('tickets_back')
                .setLabel('⬅️ Back')
                .setStyle(ButtonStyle.Secondary)
            )
        ]
      });
      return;
    }

    // Create paginated ticket list
    const itemsPerPage = 5;
    const totalPages = Math.ceil(tickets.length / itemsPerPage);
    const currentPage = 1;
    
    const startIndex = (currentPage - 1) * itemsPerPage;
    const endIndex = startIndex + itemsPerPage;
    const pageTickets = tickets.slice(startIndex, endIndex);

    const ticketsEmbed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle('📋 Active Tickets')
      .setDescription(`Showing ${pageTickets.length} of ${tickets.length} active tickets`)
      .setFooter({ text: `Page ${currentPage} of ${totalPages}` })
      .setTimestamp();

    for (const ticket of pageTickets) {
      const user = await interaction.client.users.fetch(ticket.userId).catch(() => null);
      const channel = interaction.guild.channels.cache.get(ticket.channelId);
      
      const priorityEmojis = {
        low: '🟢',
        medium: '🟡',
        high: '🟠',
        critical: '🔴'
      };

      const statusEmojis = {
        open: '🟢',
        awaiting_user: '⏳',
        awaiting_staff: '⌛',
        escalated: '🔺',
        resolved: '✅',
        closed: '🔒'
      };

      ticketsEmbed.addFields({
        name: `${priorityEmojis[ticket.priority]} #${ticket.id.slice(-8)} | ${ticket.type.toUpperCase()}`,
        value: [
          `**Title:** ${ticket.title}`,
          `**User:** ${user?.tag || 'Unknown'}`,
          `**Status:** ${statusEmojis[ticket.status]} ${ticket.status.replace('_', ' ').toUpperCase()}`,
          `**Priority:** ${ticket.priority.toUpperCase()}`,
          `**Channel:** ${channel ? `<#${channel.id}>` : 'Deleted'}`,
          `**Created:** <t:${Math.floor(new Date(ticket.createdAt).getTime() / 1000)}:R>`,
          `**Assigned:** ${ticket.assignedTo ? `<@${ticket.assignedTo}>` : 'Unassigned'}`
        ].join('\n'),
        inline: false
      });
    }

    // Navigation and action buttons
    const navigationRow = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId(`tickets_page_${Math.max(1, currentPage - 1)}`)
          .setLabel('⬅️ Previous')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(currentPage <= 1),
        new ButtonBuilder()
          .setCustomId('tickets_refresh')
          .setLabel('🔄 Refresh')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId(`tickets_page_${Math.min(totalPages, currentPage + 1)}`)
          .setLabel('Next ➡️')
          .setStyle(ButtonStyle.Secondary)
          .setDisabled(currentPage >= totalPages)
      );

    const actionRow = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('tickets_filter')
          .setLabel('🔍 Filter')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('tickets_bulk_action')
          .setLabel('📦 Bulk Actions')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('tickets_back')
          .setLabel('⬅️ Back')
          .setStyle(ButtonStyle.Secondary)
      );

    await interaction.editReply({
      embeds: [ticketsEmbed],
      components: [navigationRow, actionRow]
    });
  }

  /**
   * Show detailed statistics
   */
  async showDetailedStats(interaction: any): Promise<void> {
    const periods = ['today', 'week', 'month', 'all'] as const;
    const allStats = await Promise.all(
      periods.map(async period => ({
        period,
        stats: await this.ticketService.getTicketStats(period)
      }))
    );

    const statsEmbed = new EmbedBuilder()
      .setColor(0x6C5CE7)
      .setTitle('📊 Detailed Ticket Statistics')
      .setDescription('Comprehensive analytics across different time periods')
      .setTimestamp();

    for (const { period, stats } of allStats) {
      const periodName = period === 'all' ? 'All Time' : 
                        period === 'week' ? 'This Week' :
                        period === 'month' ? 'This Month' : 'Today';

      statsEmbed.addFields({
        name: `📈 ${periodName}`,
        value: [
          `**Total:** ${stats.total}`,
          `**Open:** ${stats.open}`,
          `**Closed:** ${stats.closed}`,
          `**Resolved:** ${stats.resolved}`,
          `**Escalated:** ${stats.escalated}`,
          `**Avg Response:** ${TicketUtils.formatDuration(stats.averageResponseTime)}`,
          `**Avg Resolution:** ${TicketUtils.formatDuration(stats.averageResolutionTime)}`,
          `**SLA Breaches:** ${stats.slaBreaches}`,
          `**Rating:** ${stats.satisfactionRating.toFixed(1)}/5.0`
        ].join('\n'),
        inline: true
      });
    }

    // Category and priority breakdown for all time
    const allTimeStats = allStats.find(s => s.period === 'all')!.stats;
    
    if (Object.keys(allTimeStats.categoryBreakdown).length > 0) {
      statsEmbed.addFields({
        name: '🏷️ Category Breakdown (All Time)',
        value: Object.entries(allTimeStats.categoryBreakdown)
          .map(([category, count]) => `**${category.toUpperCase()}:** ${count}`)
          .join('\n'),
        inline: true
      });
    }

    if (Object.keys(allTimeStats.priorityBreakdown).length > 0) {
      statsEmbed.addFields({
        name: '⚡ Priority Breakdown (All Time)',
        value: Object.entries(allTimeStats.priorityBreakdown)
          .map(([priority, count]) => `**${priority.toUpperCase()}:** ${count}`)
          .join('\n'),
        inline: true
      });
    }

    const actionRow = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('stats_export')
          .setLabel('📤 Export Report')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('stats_charts')
          .setLabel('📊 Generate Charts')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('stats_back')
          .setLabel('⬅️ Back')
          .setStyle(ButtonStyle.Secondary)
      );

    await interaction.editReply({
      embeds: [statsEmbed],
      components: [actionRow]
    });
  }

  /**
   * Show archive management interface
   */
  async showArchiveManagement(interaction: any): Promise<void> {
    const closedTickets = await this.ticketService.getTickets('closed');
    const oldTickets = closedTickets.filter(ticket => {
      const daysSinceClosed = Math.floor((Date.now() - new Date(ticket.closedAt!).getTime()) / (1000 * 60 * 60 * 24));
      return daysSinceClosed >= 30;
    });

    const archiveEmbed = new EmbedBuilder()
      .setColor(0xFDCB6E)
      .setTitle('📦 Archive Management')
      .setDescription('Manage ticket archiving and cleanup')
      .addFields(
        {
          name: '📊 Archive Statistics',
          value: [
            `**Total Closed Tickets:** ${closedTickets.length}`,
            `**Tickets 30+ Days Old:** ${oldTickets.length}`,
            `**Archivable:** ${oldTickets.length}`,
            `**Storage Used:** ${TicketUtils.calculateStorageSize(closedTickets)} MB`
          ].join('\n'),
          inline: true
        },
        {
          name: '⚙️ Archive Settings',
          value: [
            `**Auto-Archive:** ${oldTickets.length > 0 ? 'Available' : 'Not Available'}`,
            `**Retention Period:** 30 days`,
            `**Archive Location:** Database`,
            `**Transcript Backup:** Enabled`
          ].join('\n'),
          inline: true
        }
      )
      .setFooter({ text: 'Archiving helps maintain system performance' })
      .setTimestamp();

    const archiveRow1 = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('archive_auto_30')
          .setLabel('📦 Archive 30+ Days')
          .setStyle(ButtonStyle.Primary)
          .setDisabled(oldTickets.length === 0),
        new ButtonBuilder()
          .setCustomId('archive_custom')
          .setLabel('🎯 Custom Archive')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('archive_view')
          .setLabel('👁️ View Archived')
          .setStyle(ButtonStyle.Secondary)
      );

    const archiveRow2 = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('archive_export')
          .setLabel('📤 Export Archives')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('archive_cleanup')
          .setLabel('🗑️ Cleanup')
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId('archive_back')
          .setLabel('⬅️ Back')
          .setStyle(ButtonStyle.Secondary)
      );

    await interaction.editReply({
      embeds: [archiveEmbed],
      components: [archiveRow1, archiveRow2]
    });
  }

  /**
   * Handle configuration updates
   */
  async updateConfiguration(
    interaction: any, 
    configType: string, 
    updates: Partial<TicketConfig>
  ): Promise<void> {
    try {
      const success = await this.ticketService.updateTicketConfig(updates);
      
      if (success) {
        const successEmbed = new EmbedBuilder()
          .setColor(0x00D166)
          .setTitle('✅ Configuration Updated')
          .setDescription(`${configType} settings have been updated successfully.`)
          .setTimestamp();

        await interaction.editReply({ embeds: [successEmbed] });
        
        // Show updated configuration
        setTimeout(() => {
          this.showTicketConfiguration(interaction);
        }, 2000);
        
      } else {
        throw new Error('Failed to update configuration');
      }
      
    } catch (error) {
      logger.error('Error updating configuration:', error);
      
      const errorEmbed = new EmbedBuilder()
        .setColor(0xFF4757)
        .setTitle('❌ Configuration Error')
        .setDescription('Failed to update configuration. Please try again.')
        .setTimestamp();

      await interaction.editReply({ embeds: [errorEmbed] });
    }
  }

  /**
   * Export ticket data in various formats
   */
  async exportTicketData(
    interaction: any, 
    format: 'json' | 'csv',
    filter?: string
  ): Promise<void> {
    try {
      await interaction.deferReply({ ephemeral: true });
      
      const exportFile = await this.ticketService.exportTickets(format, filter);
      
      if (exportFile) {
        const exportEmbed = new EmbedBuilder()
          .setColor(0x00D166)
          .setTitle('📤 Data Export Complete')
          .setDescription(`Ticket data has been exported successfully in ${format.toUpperCase()} format.`)
          .addFields(
            { name: 'Format', value: format.toUpperCase(), inline: true },
            { name: 'Filter', value: filter || 'All Tickets', inline: true },
            { name: 'Generated', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true }
          )
          .setFooter({ text: 'Export file attached below' })
          .setTimestamp();

        await interaction.editReply({
          embeds: [exportEmbed],
          files: [exportFile]
        });
        
      } else {
        throw new Error('Export generation failed');
      }
      
    } catch (error) {
      logger.error('Error exporting ticket data:', error);
      
      const errorEmbed = new EmbedBuilder()
        .setColor(0xFF4757)
        .setTitle('❌ Export Error')
        .setDescription('Failed to export ticket data. Please try again.')
        .setTimestamp();

      await interaction.editReply({ embeds: [errorEmbed] });
    }
  }
}