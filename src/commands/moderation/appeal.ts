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
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  TextChannel
} from 'discord.js';
import database from '../../utils/database';
import logger from '../../utils/logger';
import ModerationUtils from '../../utils/moderationUtils';

interface Appeal {
  id: string;
  userId: string;
  guildId: string;
  caseId: string;
  reason: string;
  evidence?: string;
  status: 'pending' | 'approved' | 'denied' | 'withdrawn';
  reviewerId?: string;
  reviewReason?: string;
  createdAt: string;
  reviewedAt?: string;
}

export const appealCommand = {
  data: new SlashCommandBuilder()
    .setName('appeal')
    .setDescription('Appeal management system for moderation actions')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('View pending appeals')
        .addStringOption(option =>
          option.setName('status')
            .setDescription('Filter by appeal status')
            .setRequired(false)
            .addChoices(
              { name: 'Pending', value: 'pending' },
              { name: 'Approved', value: 'approved' },
              { name: 'Denied', value: 'denied' },
              { name: 'All', value: 'all' }
            )
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('review')
        .setDescription('Review a specific appeal')
        .addStringOption(option =>
          option.setName('appeal_id')
            .setDescription('Appeal ID to review')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('respond')
        .setDescription('Approve or deny an appeal')
        .addStringOption(option =>
          option.setName('appeal_id')
            .setDescription('Appeal ID to respond to')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('action')
            .setDescription('Action to take')
            .setRequired(true)
            .addChoices(
              { name: 'Approve', value: 'approve' },
              { name: 'Deny', value: 'deny' }
            )
        )
        .addStringOption(option =>
          option.setName('reason')
            .setDescription('Reason for the decision')
            .setRequired(true)
            .setMaxLength(500)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('setup')
        .setDescription('Configure appeal system settings')
        .addChannelOption(option =>
          option.setName('channel')
            .setDescription('Channel for appeal notifications')
            .setRequired(false)
        )
        .addBooleanOption(option =>
          option.setName('enabled')
            .setDescription('Enable/disable appeal system')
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
      case 'list':
        await this.handleListAppeals(interaction);
        break;
      case 'review':
        await this.handleReviewAppeal(interaction);
        break;
      case 'respond':
        await this.handleRespondToAppeal(interaction);
        break;
      case 'setup':
        await this.handleSetupAppeals(interaction);
        break;
    }
  },

  async handleListAppeals(interaction: CommandInteraction) {
    const status = interaction.options.get('status')?.value as string || 'pending';

    await interaction.deferReply({ ephemeral: true });

    try {
      const appeals = await this.getAppeals(interaction.guild!.id, status);

      const embed = new EmbedBuilder()
        .setTitle(`📋 ${status === 'all' ? 'All' : status.charAt(0).toUpperCase() + status.slice(1)} Appeals`)
        .setColor(status === 'pending' ? 0xffc107 : 0x17a2b8)
        .addFields(
          { name: 'Total Appeals', value: `${appeals.length}`, inline: true },
          { name: 'Status Filter', value: status, inline: true }
        );

      if (appeals.length === 0) {
        embed.setDescription(`No ${status === 'all' ? '' : status} appeals found.`);
      } else {
        const appealsList = appeals.slice(0, 10).map(appeal => {
          const timestamp = `<t:${Math.floor(new Date(appeal.createdAt).getTime() / 1000)}:R>`;
          const statusEmoji = this.getStatusEmoji(appeal.status);
          return `${statusEmoji} \`${appeal.id}\` - <@${appeal.userId}> - ${timestamp}`;
        }).join('\n');

        embed.addFields({
          name: 'Appeals',
          value: appealsList,
          inline: false
        });

        if (appeals.length > 10) {
          embed.setFooter({ text: `Showing first 10 of ${appeals.length} appeals` });
        }
      }

      embed.setTimestamp();

      await interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Failed to list appeals', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id,
        status
      });

      await interaction.editReply({
        content: '❌ Failed to fetch appeals. Please try again.'
      });
    }
  },

  async handleReviewAppeal(interaction: CommandInteraction) {
    const appealId = interaction.options.get('appeal_id', true).value as string;

    await interaction.deferReply({ ephemeral: true });

    try {
      const appeal = await this.getAppealById(appealId);

      if (!appeal) {
        await interaction.editReply({
          content: '❌ Appeal not found. Please verify the appeal ID.'
        });
        return;
      }

      if (appeal.guildId !== interaction.guild!.id) {
        await interaction.editReply({
          content: '❌ This appeal is not from this server.'
        });
        return;
      }

      const embed = await this.createAppealEmbed(appeal, interaction.client);

      const actionRow = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId(`approve_appeal_${appealId}`)
            .setLabel('Approve')
            .setStyle(ButtonStyle.Success)
            .setEmoji('✅')
            .setDisabled(appeal.status !== 'pending'),
          new ButtonBuilder()
            .setCustomId(`deny_appeal_${appealId}`)
            .setLabel('Deny')
            .setStyle(ButtonStyle.Danger)
            .setEmoji('❌')
            .setDisabled(appeal.status !== 'pending'),
          new ButtonBuilder()
            .setCustomId(`view_case_${appeal.caseId}`)
            .setLabel('View Original Case')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('📋')
        );

      await interaction.editReply({ embeds: [embed], components: [actionRow] });

      // Handle button interactions
      const filter = (i: any) => i.user.id === interaction.user.id && i.customId.includes('appeal');
      const collector = interaction.channel?.createMessageComponentCollector({
        filter,
        time: 300000 // 5 minutes
      });

      collector?.on('collect', async (buttonInteraction) => {
        if (buttonInteraction.customId === `approve_appeal_${appealId}`) {
          await this.showResponseModal(buttonInteraction, appealId, 'approve');
        } else if (buttonInteraction.customId === `deny_appeal_${appealId}`) {
          await this.showResponseModal(buttonInteraction, appealId, 'deny');
        }
      });

    } catch (error) {
      logger.error('Failed to review appeal', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id,
        appealId
      });

      await interaction.editReply({
        content: '❌ Failed to fetch appeal details. Please try again.'
      });
    }
  },

  async handleRespondToAppeal(interaction: CommandInteraction) {
    const appealId = interaction.options.get('appeal_id', true).value as string;
    const action = interaction.options.get('action', true).value as string;
    const reason = interaction.options.get('reason', true).value as string;

    await interaction.deferReply({ ephemeral: true });

    try {
      const appeal = await this.getAppealById(appealId);

      if (!appeal) {
        await interaction.editReply({
          content: '❌ Appeal not found. Please verify the appeal ID.'
        });
        return;
      }

      if (appeal.status !== 'pending') {
        await interaction.editReply({
          content: '❌ This appeal has already been reviewed.'
        });
        return;
      }

      // Update appeal status
      const newStatus = action === 'approve' ? 'approved' : 'denied';
      await this.updateAppeal(appealId, {
        status: newStatus,
        reviewerId: interaction.user.id,
        reviewReason: reason,
        reviewedAt: new Date().toISOString()
      });

      // If approved, attempt to reverse the action
      if (action === 'approve') {
        await this.reverseAction(appeal, interaction, reason);
      }

      // Create response embed
      const responseEmbed = new EmbedBuilder()
        .setTitle(`📋 Appeal ${action === 'approve' ? 'Approved' : 'Denied'}`)
        .setColor(action === 'approve' ? 0x28a745 : 0xdc3545)
        .addFields(
          { name: 'Appeal ID', value: appealId, inline: true },
          { name: 'Action', value: action === 'approve' ? 'Approved' : 'Denied', inline: true },
          { name: 'Reviewed By', value: interaction.user.tag, inline: true },
          { name: 'Review Reason', value: reason, inline: false }
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [responseEmbed] });

      // Notify the user
      await this.notifyUser(appeal, action, reason, interaction);

      logger.info('Appeal reviewed', {
        appealId,
        action,
        reviewerId: interaction.user.id,
        guild: interaction.guild!.id,
        userId: appeal.userId
      });

    } catch (error) {
      logger.error('Failed to respond to appeal', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id,
        appealId,
        action
      });

      await interaction.editReply({
        content: '❌ Failed to process appeal response. Please try again.'
      });
    }
  },

  async handleSetupAppeals(interaction: CommandInteraction) {
    const channel = interaction.options.getChannel('channel');
    const enabled = interaction.options.get('enabled')?.value as boolean;

    await interaction.deferReply({ ephemeral: true });

    try {
      const updates: any = {};

      if (channel) {
        updates.appealChannelId = channel.id;
      }

      if (enabled !== undefined) {
        updates.appealSystemEnabled = enabled;
      }

      // Save to database (you would need to add this to your database schema)
      // await database.updateGuildConfig(interaction.guild!.id, updates);

      const embed = new EmbedBuilder()
        .setTitle('📋 Appeal System Configuration Updated')
        .setColor(0x28a745)
        .setTimestamp();

      if (channel) {
        embed.addFields({ name: 'Appeal Channel', value: `${channel}`, inline: true });
      }

      if (enabled !== undefined) {
        embed.addFields({ 
          name: 'System Status', 
          value: enabled ? '✅ Enabled' : '❌ Disabled', 
          inline: true 
        });
      }

      await interaction.editReply({ embeds: [embed] });

    } catch (error) {
      logger.error('Failed to setup appeals', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id
      });

      await interaction.editReply({
        content: '❌ Failed to update appeal system configuration.'
      });
    }
  },

  async showResponseModal(interaction: any, appealId: string, action: string) {
    const modal = new ModalBuilder()
      .setCustomId(`appeal_response_${action}_${appealId}`)
      .setTitle(`${action === 'approve' ? 'Approve' : 'Deny'} Appeal`);

    const reasonInput = new TextInputBuilder()
      .setCustomId('review_reason')
      .setLabel('Reason for Decision')
      .setStyle(TextInputStyle.Paragraph)
      .setRequired(true)
      .setMaxLength(500)
      .setPlaceholder(
        action === 'approve' 
          ? 'Explain why this appeal was approved and what action will be taken...'
          : 'Explain why this appeal was denied...'
      );

    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(reasonInput)
    );

    await interaction.showModal(modal);

    try {
      const modalResponse = await interaction.awaitModalSubmit({ time: 300000 });
      const reason = modalResponse.fields.getTextInputValue('review_reason');

      await modalResponse.deferReply({ ephemeral: true });

      // Process the appeal response
      const appeal = await this.getAppealById(appealId);
      if (!appeal) {
        await modalResponse.editReply({ content: '❌ Appeal not found.' });
        return;
      }

      await this.updateAppeal(appealId, {
        status: action === 'approve' ? 'approved' : 'denied',
        reviewerId: modalResponse.user.id,
        reviewReason: reason,
        reviewedAt: new Date().toISOString()
      });

      if (action === 'approve') {
        await this.reverseAction(appeal, modalResponse, reason);
      }

      await modalResponse.editReply({
        content: `✅ Appeal has been ${action === 'approve' ? 'approved' : 'denied'}.`
      });

      await this.notifyUser(appeal, action, reason, modalResponse);

    } catch (error) {
      logger.error('Modal response error', {
        error: error instanceof Error ? error.message : 'Unknown error',
        appealId,
        action
      });
    }
  },

  async createAppealEmbed(appeal: Appeal, client: any): Promise<EmbedBuilder> {
    const embed = new EmbedBuilder()
      .setTitle(`📋 Appeal Review: ${appeal.id}`)
      .setColor(this.getStatusColor(appeal.status))
      .addFields(
        { name: 'Appeal ID', value: appeal.id, inline: true },
        { name: 'Status', value: `${this.getStatusEmoji(appeal.status)} ${appeal.status}`, inline: true },
        { name: 'Case ID', value: appeal.caseId || 'N/A', inline: true },
        { name: 'Submitted', value: `<t:${Math.floor(new Date(appeal.createdAt).getTime() / 1000)}:F>`, inline: true }
      );

    try {
      const user = await client.users.fetch(appeal.userId);
      embed.setThumbnail(user.displayAvatarURL());
      embed.addFields({ name: 'User', value: `${user.tag} (${user.id})`, inline: true });
    } catch {
      embed.addFields({ name: 'User ID', value: appeal.userId, inline: true });
    }

    embed.addFields({ name: 'Appeal Reason', value: appeal.reason, inline: false });

    if (appeal.evidence) {
      embed.addFields({ name: 'Evidence Provided', value: appeal.evidence, inline: false });
    }

    if (appeal.status !== 'pending') {
      if (appeal.reviewerId) {
        try {
          const reviewer = await client.users.fetch(appeal.reviewerId);
          embed.addFields({ name: 'Reviewed By', value: reviewer.tag, inline: true });
        } catch {
          embed.addFields({ name: 'Reviewer ID', value: appeal.reviewerId, inline: true });
        }
      }

      if (appeal.reviewReason) {
        embed.addFields({ name: 'Review Decision', value: appeal.reviewReason, inline: false });
      }

      if (appeal.reviewedAt) {
        embed.addFields({ 
          name: 'Reviewed At', 
          value: `<t:${Math.floor(new Date(appeal.reviewedAt).getTime() / 1000)}:F>`, 
          inline: true 
        });
      }
    }

    embed.setTimestamp();
    return embed;
  },

  async reverseAction(appeal: Appeal, interaction: any, reason: string) {
    try {
      const logs = await database.getModerationLogs(appeal.guildId, 1000);
      const originalCase = logs.find(log => {
        try {
          const details = log.details ? JSON.parse(log.details) : {};
          return details.caseId === appeal.caseId;
        } catch {
          return false;
        }
      });

      if (!originalCase) {
        logger.warn('Could not find original case for appeal reversal', {
          appealId: appeal.id,
          caseId: appeal.caseId
        });
        return;
      }

      const guild = interaction.guild;
      
      // Attempt to reverse the action based on type
      switch (originalCase.action) {
        case 'BAN':
          try {
            await guild.members.unban(appeal.userId, `Appeal approved: ${reason}`);
            await database.logModerationAction(
              appeal.guildId,
              appeal.userId,
              interaction.user.id,
              'APPEAL_UNBAN',
              `Appeal approved: ${reason}`,
              undefined,
              `Original case: ${appeal.caseId}, Appeal: ${appeal.id}`,
              undefined,
              undefined
            );
          } catch (error) {
            logger.warn('Failed to unban user on appeal approval', {
              userId: appeal.userId,
              error: error instanceof Error ? error.message : 'Unknown error'
            });
          }
          break;

        case 'WARNING':
          // Remove the specific warning
          try {
            const warnings = await database.getUserWarnings(appeal.userId, appeal.guildId);
            // This would require additional logic to identify and remove the specific warning
            // For now, we'll just log the reversal
            await database.logModerationAction(
              appeal.guildId,
              appeal.userId,
              interaction.user.id,
              'APPEAL_WARNING_REMOVED',
              `Appeal approved: ${reason}`,
              undefined,
              `Original case: ${appeal.caseId}, Appeal: ${appeal.id}`,
              undefined,
              undefined
            );
          } catch (error) {
            logger.warn('Failed to remove warning on appeal approval', {
              userId: appeal.userId,
              error: error instanceof Error ? error.message : 'Unknown error'
            });
          }
          break;

        case 'TIMEOUT':
          try {
            const member = await guild.members.fetch(appeal.userId);
            if (member.isCommunicationDisabled()) {
              await member.timeout(null, `Appeal approved: ${reason}`);
            }
            await database.logModerationAction(
              appeal.guildId,
              appeal.userId,
              interaction.user.id,
              'APPEAL_TIMEOUT_REMOVED',
              `Appeal approved: ${reason}`,
              undefined,
              `Original case: ${appeal.caseId}, Appeal: ${appeal.id}`,
              undefined,
              undefined
            );
          } catch (error) {
            logger.warn('Failed to remove timeout on appeal approval', {
              userId: appeal.userId,
              error: error instanceof Error ? error.message : 'Unknown error'
            });
          }
          break;

        default:
          // For other actions (kick, purge, etc.), just log the appeal approval
          await database.logModerationAction(
            appeal.guildId,
            appeal.userId,
            interaction.user.id,
            'APPEAL_APPROVED',
            `Appeal approved: ${reason}`,
            undefined,
            `Original case: ${appeal.caseId}, Appeal: ${appeal.id}`,
            undefined,
            undefined
          );
          break;
      }

    } catch (error) {
      logger.error('Failed to reverse action on appeal approval', {
        error: error instanceof Error ? error.message : 'Unknown error',
        appealId: appeal.id,
        caseId: appeal.caseId
      });
    }
  },

  async notifyUser(appeal: Appeal, action: string, reason: string, interaction: any) {
    try {
      const user = await interaction.client.users.fetch(appeal.userId);
      const guild = interaction.guild;

      const embed = new EmbedBuilder()
        .setTitle(`📋 Appeal ${action === 'approve' ? 'Approved' : 'Denied'}`)
        .setDescription(`Your appeal for **${guild.name}** has been ${action === 'approve' ? 'approved' : 'denied'}.`)
        .setColor(action === 'approve' ? 0x28a745 : 0xdc3545)
        .addFields(
          { name: 'Appeal ID', value: appeal.id, inline: true },
          { name: 'Decision', value: action === 'approve' ? 'Approved' : 'Denied', inline: true },
          { name: 'Staff Response', value: reason, inline: false }
        )
        .setFooter({ text: `Server: ${guild.name}` })
        .setTimestamp();

      if (action === 'approve') {
        embed.addFields({
          name: 'What happens next?',
          value: 'The moderation action has been reversed where possible. You may now rejoin the server if you were banned.',
          inline: false
        });
      } else {
        embed.addFields({
          name: 'Appeal Denied',
          value: 'Your appeal has been reviewed and denied. The original moderation action remains in effect.',
          inline: false
        });
      }

      await user.send({ embeds: [embed] });

    } catch (error) {
      logger.debug('Failed to notify user of appeal decision', {
        userId: appeal.userId,
        error: error instanceof Error ? error.message : 'Unknown error'
      });
    }
  },

  getStatusEmoji(status: string): string {
    const emojis: Record<string, string> = {
      'pending': '⏳',
      'approved': '✅',
      'denied': '❌',
      'withdrawn': '🚫'
    };
    return emojis[status] || '❓';
  },

  getStatusColor(status: string): number {
    const colors: Record<string, number> = {
      'pending': 0xffc107,
      'approved': 0x28a745,
      'denied': 0xdc3545,
      'withdrawn': 0x6c757d
    };
    return colors[status] || 0x6c757d;
  },

  // Database helper methods (you would implement these based on your database schema)
  async getAppeals(guildId: string, status: string): Promise<Appeal[]> {
    // This would query your database for appeals
    // For now, returning empty array
    return [];
  },

  async getAppealById(appealId: string): Promise<Appeal | null> {
    // This would query your database for a specific appeal
    // For now, returning null
    return null;
  },

  async updateAppeal(appealId: string, updates: Partial<Appeal>): Promise<void> {
    // This would update an appeal in your database
    // Implementation needed based on your database schema
  },

  cooldown: 5,
};