import {
  SlashCommandBuilder,
  CommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  GuildMember,
  User,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  StringSelectMenuBuilder
} from 'discord.js';
import database from '../../utils/database';
import logger from '../../utils/logger';
import ModerationUtils from '../../utils/moderationUtils';
import moderationService from '../../services/moderationService';

export const logsCommand = {
  data: new SlashCommandBuilder()
    .setName('logs')
    .setDescription('View comprehensive moderation logs and analytics')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand(subcommand =>
      subcommand
        .setName('recent')
        .setDescription('View recent moderation actions')
        .addIntegerOption(option =>
          option.setName('limit')
            .setDescription('Number of entries to show (1-50)')
            .setMinValue(1)
            .setMaxValue(50)
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('user')
        .setDescription('View moderation history for a specific user')
        .addUserOption(option =>
          option.setName('target')
            .setDescription('User to view history for')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('moderator')
        .setDescription('View actions performed by a specific moderator')
        .addUserOption(option =>
          option.setName('moderator')
            .setDescription('Moderator to view actions for')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('stats')
        .setDescription('View moderation statistics and trends')
        .addIntegerOption(option =>
          option.setName('days')
            .setDescription('Number of days to analyze (1-90)')
            .setMinValue(1)
            .setMaxValue(90)
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('search')
        .setDescription('Search moderation logs by criteria')
        .addStringOption(option =>
          option.setName('action')
            .setDescription('Filter by action type')
            .setRequired(false)
            .addChoices(
              { name: 'Warnings', value: 'WARNING' },
              { name: 'Timeouts', value: 'TIMEOUT' },
              { name: 'Kicks', value: 'KICK' },
              { name: 'Bans', value: 'BAN' },
              { name: 'Unbans', value: 'UNBAN' },
              { name: 'Purges', value: 'PURGE' },
              { name: 'Auto-actions', value: 'AUTO_%' }
            )
        )
        .addStringOption(option =>
          option.setName('reason')
            .setDescription('Search by reason content')
            .setRequired(false)
            .setMaxLength(100)
        )
        .addIntegerOption(option =>
          option.setName('days_back')
            .setDescription('Search within last X days (1-30)')
            .setMinValue(1)
            .setMaxValue(30)
            .setRequired(false)
        )
    ),

  async execute(interaction: CommandInteraction) {
    if (!interaction.guild) {
      await interaction.reply({
        content: '❌ This command can only be used in a server!',
        ephemeral: true
      });
      return;
    }

    const moderator = interaction.member as GuildMember;

    // Permission checks
    const permissionCheck = ModerationUtils.checkPermissions(moderator, 'logs');
    if (!permissionCheck.hasPermission) {
      await interaction.reply({
        content: `❌ Missing permissions: ${permissionCheck.missingPermissions.join(', ')}`,
        ephemeral: true
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();

    switch (subcommand) {
      case 'recent':
        await this.handleRecentLogs(interaction);
        break;
      case 'user':
        await this.handleUserHistory(interaction);
        break;
      case 'moderator':
        await this.handleModeratorActions(interaction);
        break;
      case 'stats':
        await this.handleStats(interaction);
        break;
      case 'search':
        await this.handleSearch(interaction);
        break;
    }
  },

  async handleRecentLogs(interaction: CommandInteraction) {
    const limit = interaction.options.get('limit')?.value as number || 10;

    await interaction.deferReply({ ephemeral: true });

    try {
      const logs = await database.getModerationLogs(interaction.guild!.id, limit);

      if (logs.length === 0) {
        const noLogsEmbed = new EmbedBuilder()
          .setTitle('📋 Recent Moderation Logs')
          .setDescription('No moderation actions found.')
          .setColor(0x6c757d)
          .setTimestamp();

        await interaction.editReply({ embeds: [noLogsEmbed] });
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle(`📋 Recent Moderation Logs (${logs.length})`)
        .setColor(0x17a2b8)
        .setTimestamp();

      // Group logs by recent timeframes
      const now = new Date();
      const today = logs.filter(log => {
        const logDate = new Date(log.createdAt);
        return logDate.toDateString() === now.toDateString();
      });

      const yesterday = logs.filter(log => {
        const logDate = new Date(log.createdAt);
        const yesterdayDate = new Date(now);
        yesterdayDate.setDate(yesterdayDate.getDate() - 1);
        return logDate.toDateString() === yesterdayDate.toDateString();
      });

      const older = logs.filter(log => {
        const logDate = new Date(log.createdAt);
        const twoDaysAgo = new Date(now);
        twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);
        return logDate < twoDaysAgo;
      });

      if (today.length > 0) {
        embed.addFields({
          name: '📅 Today',
          value: today.slice(0, 5).map(log => this.formatLogEntry(log)).join('\n'),
          inline: false
        });
      }

      if (yesterday.length > 0) {
        embed.addFields({
          name: '📅 Yesterday',
          value: yesterday.slice(0, 5).map(log => this.formatLogEntry(log)).join('\n'),
          inline: false
        });
      }

      if (older.length > 0) {
        embed.addFields({
          name: '📅 Earlier',
          value: older.slice(0, 5).map(log => this.formatLogEntry(log)).join('\n'),
          inline: false
        });
      }

      // Add navigation if there are more logs
      const components = [];
      if (logs.length >= limit) {
        const viewMoreButton = new ActionRowBuilder<ButtonBuilder>()
          .addComponents(
            new ButtonBuilder()
              .setCustomId('view_more_logs')
              .setLabel('View More Logs')
              .setStyle(ButtonStyle.Primary)
              .setEmoji('📋'),
            new ButtonBuilder()
              .setCustomId('export_logs')
              .setLabel('Export Logs')
              .setStyle(ButtonStyle.Secondary)
              .setEmoji('📊')
          );
        components.push(viewMoreButton);
      }

      await interaction.editReply({ embeds: [embed], components });

    } catch (error) {
      logger.error('Failed to fetch recent logs', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id
      });

      await interaction.editReply({
        content: '❌ Failed to fetch recent logs. Please try again.'
      });
    }
  },

  async handleUserHistory(interaction: CommandInteraction) {
    const targetUser = interaction.options.getUser('target', true);

    await interaction.deferReply({ ephemeral: true });

    try {
      const [moderationHistory, warnings, violations] = await Promise.all([
        database.getUserModerationHistory(targetUser.id, interaction.guild!.id),
        database.getUserWarnings(targetUser.id, interaction.guild!.id),
        database.getUserViolations(targetUser.id, interaction.guild!.id)
      ]);

      const embed = new EmbedBuilder()
        .setTitle(`📋 Moderation History: ${targetUser.tag}`)
        .setThumbnail(targetUser.displayAvatarURL())
        .setColor(moderationHistory.length > 0 ? 0xff6b35 : 0x28a745)
        .addFields(
          { name: 'User ID', value: targetUser.id, inline: true },
          { name: 'Total Actions', value: `${moderationHistory.length}`, inline: true },
          { name: 'Active Warnings', value: `${warnings.length}`, inline: true }
        );

      // Warning summary
      if (warnings.length > 0) {
        const totalPoints = await database.getWarningPoints(targetUser.id, interaction.guild!.id);
        embed.addFields({
          name: '⚠️ Warning Summary',
          value: `Active Warnings: ${warnings.length}\nTotal Points: ${totalPoints}`,
          inline: true
        });
      }

      // Recent actions
      if (moderationHistory.length > 0) {
        const recentActions = moderationHistory.slice(0, 10);
        embed.addFields({
          name: '📋 Recent Actions',
          value: recentActions.map(log => this.formatLogEntry(log)).join('\n'),
          inline: false
        });
      } else {
        embed.addFields({
          name: '✅ Clean Record',
          value: 'No moderation actions on record.',
          inline: false
        });
      }

      // Auto-mod violations
      if (violations.length > 0) {
        const recentViolations = violations.slice(0, 5);
        embed.addFields({
          name: '🤖 Auto-Mod Violations',
          value: recentViolations.map(v => 
            `\`${v.violationType}\` - <t:${Math.floor(new Date(v.createdAt).getTime() / 1000)}:R>`
          ).join('\n'),
          inline: false
        });
      }

      embed.setTimestamp();

      await interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Failed to fetch user history', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id,
        targetUser: targetUser.id
      });

      await interaction.editReply({
        content: '❌ Failed to fetch user history. Please try again.'
      });
    }
  },

  async handleModeratorActions(interaction: CommandInteraction) {
    const moderatorUser = interaction.options.getUser('moderator', true);

    await interaction.deferReply({ ephemeral: true });

    try {
      // Get all logs and filter by moderator
      const allLogs = await database.getModerationLogs(interaction.guild!.id, 1000);
      const moderatorLogs = allLogs.filter(log => log.moderatorId === moderatorUser.id);

      const embed = new EmbedBuilder()
        .setTitle(`📋 Actions by ${moderatorUser.tag}`)
        .setThumbnail(moderatorUser.displayAvatarURL())
        .setColor(0x17a2b8);

      if (moderatorLogs.length === 0) {
        embed.setDescription('No moderation actions found for this moderator.')
          .setColor(0x6c757d);
      } else {
        // Action breakdown
        const actionCounts: Record<string, number> = {};
        moderatorLogs.forEach(log => {
          actionCounts[log.action] = (actionCounts[log.action] || 0) + 1;
        });

        const actionSummary = Object.entries(actionCounts)
          .map(([action, count]) => `${action}: ${count}`)
          .join('\n');

        embed.addFields(
          { name: 'Total Actions', value: `${moderatorLogs.length}`, inline: true },
          { name: 'Action Breakdown', value: actionSummary, inline: true }
        );

        // Recent actions
        const recentActions = moderatorLogs.slice(0, 10);
        embed.addFields({
          name: 'Recent Actions',
          value: recentActions.map(log => this.formatLogEntry(log)).join('\n'),
          inline: false
        });

        // Activity timeline
        const last7Days = moderatorLogs.filter(log => {
          const logDate = new Date(log.createdAt);
          const weekAgo = new Date();
          weekAgo.setDate(weekAgo.getDate() - 7);
          return logDate > weekAgo;
        });

        embed.addFields({
          name: 'Recent Activity',
          value: `${last7Days.length} actions in the last 7 days`,
          inline: true
        });
      }

      embed.setTimestamp();

      await interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Failed to fetch moderator actions', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id,
        moderatorUser: moderatorUser.id
      });

      await interaction.editReply({
        content: '❌ Failed to fetch moderator actions. Please try again.'
      });
    }
  },

  async handleStats(interaction: CommandInteraction) {
    const days = interaction.options.get('days')?.value as number || 30;

    await interaction.deferReply({ ephemeral: true });

    try {
      const stats = await moderationService.getModerationStats(interaction.guild!.id, days);

      if (!stats) {
        await interaction.editReply({
          content: '❌ Failed to generate moderation statistics.'
        });
        return;
      }

      const embed = new EmbedBuilder()
        .setTitle(`📊 Moderation Statistics (Last ${days} days)`)
        .setColor(0x17a2b8)
        .addFields(
          { name: 'Total Actions', value: `${stats.totalActions}`, inline: true },
          { name: 'Average per Day', value: `${Math.round(stats.totalActions / days)}`, inline: true }
        );

      // Action breakdown
      if (Object.keys(stats.actionBreakdown).length > 0) {
        const actionList = Object.entries(stats.actionBreakdown)
          .sort(([,a], [,b]) => b - a)
          .map(([action, count]) => `${action}: ${count}`)
          .join('\n');

        embed.addFields({
          name: 'Action Breakdown',
          value: actionList || 'No actions',
          inline: true
        });
      }

      // Top moderators
      if (Object.keys(stats.topModerators).length > 0) {
        const topMods = await Promise.all(
          Object.entries(stats.topModerators)
            .sort(([,a], [,b]) => b - a)
            .slice(0, 5)
            .map(async ([modId, count]) => {
              try {
                const user = await interaction.client.users.fetch(modId);
                return `${user.tag}: ${count}`;
              } catch {
                return `Unknown User: ${count}`;
              }
            })
        );

        embed.addFields({
          name: 'Most Active Moderators',
          value: topMods.join('\n') || 'No data',
          inline: true
        });
      }

      // Daily activity chart (simplified)
      if (Object.keys(stats.dailyActions).length > 0) {
        const dailyData = Object.entries(stats.dailyActions)
          .sort(([a], [b]) => new Date(a).getTime() - new Date(b).getTime())
          .slice(-7) // Last 7 days
          .map(([date, count]) => {
            const shortDate = new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
            const bar = '█'.repeat(Math.min(Math.ceil(count / 2), 10));
            return `${shortDate}: ${bar} (${count})`;
          });

        if (dailyData.length > 0) {
          embed.addFields({
            name: 'Daily Activity (Last 7 Days)',
            value: dailyData.join('\n'),
            inline: false
          });
        }
      }

      embed.setTimestamp();

      await interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Failed to generate moderation stats', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id,
        days
      });

      await interaction.editReply({
        content: '❌ Failed to generate moderation statistics. Please try again.'
      });
    }
  },

  async handleSearch(interaction: CommandInteraction) {
    const action = interaction.options.get('action')?.value as string;
    const reason = interaction.options.get('reason')?.value as string;
    const daysBack = interaction.options.get('days_back')?.value as number || 7;

    await interaction.deferReply({ ephemeral: true });

    try {
      let logs = await database.getModerationLogs(interaction.guild!.id, 1000);

      // Filter by date
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysBack);
      logs = logs.filter(log => new Date(log.createdAt) > cutoffDate);

      // Filter by action
      if (action) {
        if (action.includes('%')) {
          // Wildcard search for auto-actions
          const pattern = action.replace('%', '');
          logs = logs.filter(log => log.action.includes(pattern));
        } else {
          logs = logs.filter(log => log.action === action);
        }
      }

      // Filter by reason
      if (reason) {
        const searchTerm = reason.toLowerCase();
        logs = logs.filter(log => 
          log.reason?.toLowerCase().includes(searchTerm) ||
          log.details?.toLowerCase().includes(searchTerm)
        );
      }

      const embed = new EmbedBuilder()
        .setTitle('🔍 Moderation Log Search Results')
        .setColor(0x17a2b8)
        .addFields(
          { name: 'Results Found', value: `${logs.length}`, inline: true },
          { name: 'Search Period', value: `Last ${daysBack} days`, inline: true }
        );

      if (action) {
        embed.addFields({ name: 'Action Filter', value: action, inline: true });
      }

      if (reason) {
        embed.addFields({ name: 'Reason Filter', value: reason, inline: true });
      }

      if (logs.length === 0) {
        embed.setDescription('No logs found matching your search criteria.');
        embed.setColor(0x6c757d);
      } else {
        const displayLogs = logs.slice(0, 15); // Limit display
        embed.addFields({
          name: 'Matching Logs',
          value: displayLogs.map(log => this.formatLogEntry(log)).join('\n'),
          inline: false
        });

        if (logs.length > 15) {
          embed.setFooter({ text: `Showing first 15 of ${logs.length} results` });
        }
      }

      embed.setTimestamp();

      await interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Failed to search moderation logs', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id,
        action,
        reason,
        daysBack
      });

      await interaction.editReply({
        content: '❌ Failed to search moderation logs. Please try again.'
      });
    }
  },

  formatLogEntry(log: any): string {
    const action = this.getActionEmoji(log.action);
    const timestamp = `<t:${Math.floor(new Date(log.createdAt).getTime() / 1000)}:R>`;
    const reason = log.reason ? ` - ${log.reason.substring(0, 30)}${log.reason.length > 30 ? '...' : ''}` : '';
    
    return `${action} \`${log.action}\` <@${log.targetId}> ${timestamp}${reason}`;
  },

  getActionEmoji(action: string): string {
    const emojis: Record<string, string> = {
      'WARNING': '⚠️',
      'TIMEOUT': '⏰',
      'KICK': '👢',
      'BAN': '🔨',
      'UNBAN': '🔓',
      'PURGE': '🧹',
      'AUTO_WARN': '🤖',
      'AUTO_TIMEOUT': '🤖⏰',
      'AUTO_KICK': '🤖👢',
      'AUTO_BAN': '🤖🔨'
    };
    
    return emojis[action] || '📋';
  },

  cooldown: 3,
};

export const casesCommand = {
  data: new SlashCommandBuilder()
    .setName('cases')
    .setDescription('View and manage moderation cases')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addStringOption(option =>
      option.setName('case_id')
        .setDescription('Specific case ID to view details for')
        .setRequired(false)
    )
    .addUserOption(option =>
      option.setName('user')
        .setDescription('View all cases for a specific user')
        .setRequired(false)
    )
    .addIntegerOption(option =>
      option.setName('limit')
        .setDescription('Number of cases to show (1-25)')
        .setMinValue(1)
        .setMaxValue(25)
        .setRequired(false)
    ),

  async execute(interaction: CommandInteraction) {
    if (!interaction.guild) {
      await interaction.reply({
        content: '❌ This command can only be used in a server!',
        ephemeral: true
      });
      return;
    }

    const moderator = interaction.member as GuildMember;

    // Permission checks
    const permissionCheck = ModerationUtils.checkPermissions(moderator, 'logs');
    if (!permissionCheck.hasPermission) {
      await interaction.reply({
        content: `❌ Missing permissions: ${permissionCheck.missingPermissions.join(', ')}`,
        ephemeral: true
      });
      return;
    }

    const caseId = interaction.options.get('case_id')?.value as string;
    const user = interaction.options.getUser('user');
    const limit = interaction.options.get('limit')?.value as number || 10;

    await interaction.deferReply({ ephemeral: true });

    try {
      if (caseId) {
        await this.viewSpecificCase(interaction, caseId);
      } else if (user) {
        await this.viewUserCases(interaction, user, limit);
      } else {
        await this.viewRecentCases(interaction, limit);
      }
    } catch (error) {
      logger.error('Failed to fetch cases', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id,
        caseId,
        user: user?.id
      });

      await interaction.editReply({
        content: '❌ Failed to fetch cases. Please try again.'
      });
    }
  },

  async viewSpecificCase(interaction: CommandInteraction, caseId: string) {
    const logs = await database.getModerationLogs(interaction.guild!.id, 1000);
    const caseLog = logs.find(log => {
      try {
        const details = log.details ? JSON.parse(log.details) : {};
        return details.caseId === caseId;
      } catch {
        return false;
      }
    });

    if (!caseLog) {
      await interaction.editReply({
        content: '❌ Case not found. Please verify the case ID.'
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setTitle(`📋 Case Details: ${caseId}`)
      .setColor(logsCommand.getActionColor(caseLog.action))
      .addFields(
        { name: 'Case ID', value: caseId, inline: true },
        { name: 'Action', value: caseLog.action, inline: true },
        { name: 'Date', value: `<t:${Math.floor(new Date(caseLog.createdAt).getTime() / 1000)}:F>`, inline: true }
      );

    try {
      const targetUser = await interaction.client.users.fetch(caseLog.targetId);
      const moderatorUser = await interaction.client.users.fetch(caseLog.moderatorId);
      
      embed.setThumbnail(targetUser.displayAvatarURL());
      embed.addFields(
        { name: 'Target User', value: `${targetUser.tag} (${targetUser.id})`, inline: true },
        { name: 'Moderator', value: `${moderatorUser.tag} (${moderatorUser.id})`, inline: true }
      );
    } catch {
      embed.addFields(
        { name: 'Target User ID', value: caseLog.targetId, inline: true },
        { name: 'Moderator ID', value: caseLog.moderatorId, inline: true }
      );
    }

    if (caseLog.reason) {
      embed.addFields({ name: 'Reason', value: caseLog.reason, inline: false });
    }

    if (caseLog.duration) {
      embed.addFields({ 
        name: 'Duration', 
        value: ModerationUtils.formatDuration(caseLog.duration), 
        inline: true 
      });
    }

    if (caseLog.details) {
      try {
        const details = JSON.parse(caseLog.details);
        const detailsText = Object.entries(details)
          .filter(([key, value]) => key !== 'caseId' && value !== undefined)
          .map(([key, value]) => `${key}: ${value}`)
          .join('\n');

        if (detailsText) {
          embed.addFields({ name: 'Additional Details', value: detailsText, inline: false });
        }
      } catch {
        // Invalid JSON in details
      }
    }

    embed.setTimestamp(new Date(caseLog.createdAt));

    await interaction.editReply({ embeds: [embed] });
  },

  async viewUserCases(interaction: CommandInteraction, user: User, limit: number) {
    const userHistory = await database.getUserModerationHistory(user.id, interaction.guild!.id);
    const limitedHistory = userHistory.slice(0, limit);

    const embed = new EmbedBuilder()
      .setTitle(`📋 Cases for ${user.tag}`)
      .setThumbnail(user.displayAvatarURL())
      .setColor(0x17a2b8)
      .addFields(
        { name: 'Total Cases', value: `${userHistory.length}`, inline: true },
        { name: 'User ID', value: user.id, inline: true }
      );

    if (limitedHistory.length === 0) {
      embed.setDescription('No cases found for this user.')
        .setColor(0x28a745);
    } else {
      embed.addFields({
        name: `Recent Cases (${limitedHistory.length})`,
        value: limitedHistory.map(log => logsCommand.formatLogEntry(log)).join('\n'),
        inline: false
      });

      if (userHistory.length > limit) {
        embed.setFooter({ text: `Showing ${limit} of ${userHistory.length} total cases` });
      }
    }

    embed.setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },

  async viewRecentCases(interaction: CommandInteraction, limit: number) {
    const logs = await database.getModerationLogs(interaction.guild!.id, limit);

    const embed = new EmbedBuilder()
      .setTitle('📋 Recent Moderation Cases')
      .setColor(0x17a2b8)
      .addFields(
        { name: 'Total Cases', value: `${logs.length}`, inline: true }
      );

    if (logs.length === 0) {
      embed.setDescription('No recent cases found.')
        .setColor(0x6c757d);
    } else {
      embed.addFields({
        name: 'Recent Cases',
        value: logs.map(log => logsCommand.formatLogEntry(log)).join('\n'),
        inline: false
      });
    }

    embed.setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },

  getActionColor(action: string): number {
    const colors: Record<string, number> = {
      'WARNING': 0xffc107,
      'TIMEOUT': 0xff6b35,
      'KICK': 0xff4757,
      'BAN': 0xff3838,
      'UNBAN': 0x28a745,
      'PURGE': 0x17a2b8
    };
    return colors[action] || 0x6c757d;
  },

  cooldown: 3,
};