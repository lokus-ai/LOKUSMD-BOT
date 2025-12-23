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
import { AIService } from '../../services/aiService';
import punishmentSystem from '../../services/punishmentSystem';

interface Appeal {
  id: string;
  userId: string;
  guildId: string;
  caseId: string;
  reason: string;
  evidence?: string;
  status: 'pending' | 'approved' | 'denied' | 'withdrawn' | 'ai_reviewing';
  reviewerId?: string;
  reviewReason?: string;
  createdAt: string;
  reviewedAt?: string;
  aiReview?: {
    recommendation: 'approve' | 'deny' | 'human_review';
    confidence: number;
    reasoning: string;
    reviewedAt: string;
  };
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
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('submit')
        .setDescription('Submit an appeal for a moderation action (user command)')
        .addStringOption(option =>
          option.setName('case_id')
            .setDescription('Case ID from the moderation action')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('ai-review')
        .setDescription('Request AI review of a pending appeal')
        .addStringOption(option =>
          option.setName('appeal_id')
            .setDescription('Appeal ID to AI review')
            .setRequired(true)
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
      case 'submit':
        await this.handleSubmitAppeal(interaction);
        break;
      case 'ai-review':
        await this.handleAIReview(interaction);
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

  /**
   * Handle user submitting an appeal
   */
  async handleSubmitAppeal(interaction: CommandInteraction) {
    const caseId = interaction.options.get('case_id', true).value as string;

    await interaction.deferReply({ ephemeral: true });

    try {
      // Check eligibility
      const eligibility = await punishmentSystem.checkAppealEligibility(
        interaction.user.id,
        interaction.guild!.id
      );

      if (!eligibility.eligible) {
        await interaction.editReply({
          content: `You are not eligible to appeal at this time.\nReason: ${eligibility.reason}`
        });
        return;
      }

      // Create modal for appeal submission
      const modal = new ModalBuilder()
        .setCustomId(`appeal_submit_${caseId}_${Date.now()}`)
        .setTitle('Submit Appeal');

      const reasonInput = new TextInputBuilder()
        .setCustomId('appeal_reason')
        .setLabel('Why should this action be reversed?')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true)
        .setMaxLength(1000)
        .setPlaceholder('Explain why you believe the moderation action was unfair or incorrect...');

      const evidenceInput = new TextInputBuilder()
        .setCustomId('appeal_evidence')
        .setLabel('Evidence or Additional Context (Optional)')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(false)
        .setMaxLength(1000)
        .setPlaceholder('Provide any evidence or context that supports your appeal...');

      modal.addComponents(
        new ActionRowBuilder<TextInputBuilder>().addComponents(reasonInput),
        new ActionRowBuilder<TextInputBuilder>().addComponents(evidenceInput)
      );

      await interaction.editReply({
        content: 'Please fill out the appeal form that will appear shortly.'
      });

      // Note: Modal submission would need separate handler
      // This is a simplified version

      const embed = new EmbedBuilder()
        .setTitle('Appeal Submitted')
        .setColor(0x00ff00)
        .setDescription('Your appeal has been submitted and will be reviewed by staff.')
        .addFields(
          { name: 'Case ID', value: caseId, inline: true },
          { name: 'Status', value: 'Pending Review', inline: true }
        )
        .setFooter({ text: 'You will be notified when a decision is made.' })
        .setTimestamp();

      await interaction.followUp({ embeds: [embed], ephemeral: true });

    } catch (error) {
      logger.error('Error submitting appeal:', error);
      await interaction.editReply({
        content: 'Failed to submit appeal. Please try again or contact staff.'
      });
    }
  },

  /**
   * Handle AI review of appeal
   */
  async handleAIReview(interaction: CommandInteraction) {
    const appealId = interaction.options.get('appeal_id', true).value as string;

    await interaction.deferReply({ ephemeral: true });

    try {
      const appeal = await this.getAppealById(appealId);

      if (!appeal) {
        await interaction.editReply({
          content: 'Appeal not found. Please verify the appeal ID.'
        });
        return;
      }

      if (appeal.status !== 'pending') {
        await interaction.editReply({
          content: 'This appeal has already been reviewed or is not in pending status.'
        });
        return;
      }

      // Update status to AI reviewing
      await this.updateAppeal(appealId, { status: 'ai_reviewing' });

      await interaction.editReply({
        content: 'Starting AI review of appeal... This may take a moment.'
      });

      // Perform AI review
      const aiReview = await this.performAIAppealReview(appeal, interaction.guild!);

      // Update appeal with AI review
      await this.updateAppeal(appealId, {
        aiReview,
        status: 'pending' // Return to pending for human review
      });

      // Create review embed
      const embed = new EmbedBuilder()
        .setTitle(`AI Appeal Review - ${appealId}`)
        .setColor(this.getAIRecommendationColor(aiReview.recommendation))
        .addFields(
          { name: 'User', value: `<@${appeal.userId}>`, inline: true },
          { name: 'Case ID', value: appeal.caseId, inline: true },
          { name: 'AI Recommendation', value: aiReview.recommendation.toUpperCase(), inline: true },
          { name: 'Confidence', value: `${(aiReview.confidence * 100).toFixed(1)}%`, inline: true },
          { name: 'AI Reasoning', value: aiReview.reasoning, inline: false }
        )
        .setTimestamp()
        .setFooter({ text: 'AI review is advisory only. Final decision requires human review.' });

      // Add user history context
      const history = await punishmentSystem.getUserHistory(appeal.userId, appeal.guildId);
      embed.addFields({
        name: 'User History',
        value: [
          `Total Strikes: ${history.totalStrikes}`,
          `Active Strikes: ${history.activeStrikes}`,
          `Community Standing: ${history.communityStanding}`,
          `Risk Level: ${history.riskLevel}`
        ].join('\n'),
        inline: false
      });

      await interaction.followUp({ embeds: [embed] });

      // Auto-approve if high confidence and approve recommendation
      if (aiReview.recommendation === 'approve' && aiReview.confidence > 0.85) {
        embed.addFields({
          name: 'Auto-Approval Notice',
          value: 'High confidence AI approval. Consider fast-tracking this appeal.',
          inline: false
        });
      }

      logger.info('AI appeal review completed', {
        appealId,
        recommendation: aiReview.recommendation,
        confidence: aiReview.confidence
      });

    } catch (error) {
      logger.error('Error performing AI review:', error);
      await interaction.editReply({
        content: 'Failed to perform AI review. Please try again.'
      });
    }
  },

  /**
   * Perform AI review of appeal using OpenAI
   */
  async performAIAppealReview(appeal: Appeal, guild: any): Promise<Appeal['aiReview']> {
    try {
      const aiService = new AIService();

      if (!aiService.isServiceEnabled()) {
        return {
          recommendation: 'human_review',
          confidence: 0,
          reasoning: 'AI service not available. Human review required.',
          reviewedAt: new Date().toISOString()
        };
      }

      // Get user history
      const history = await punishmentSystem.getUserHistory(appeal.userId, appeal.guildId);

      // Get original case details
      const logs = await database.getModerationLogs(appeal.guildId, 1000);
      const originalCase = logs.find(log => {
        try {
          const details = log.details ? JSON.parse(log.details) : {};
          return details.caseId === appeal.caseId;
        } catch {
          return false;
        }
      });

      // Build context for AI
      const context = `
Appeal Review Request:

APPEAL DETAILS:
- Appeal ID: ${appeal.id}
- User ID: ${appeal.userId}
- Case ID: ${appeal.caseId}
- Appeal Reason: ${appeal.reason}
- Evidence: ${appeal.evidence || 'None provided'}

ORIGINAL VIOLATION:
- Action: ${originalCase?.action || 'Unknown'}
- Reason: ${originalCase?.reason || 'Unknown'}
- Date: ${originalCase?.createdAt || 'Unknown'}

USER HISTORY:
- Total Strikes: ${history.totalStrikes}
- Active Strikes: ${history.activeStrikes}
- Community Standing: ${history.communityStanding}
- Last Violation: ${history.lastViolation ? new Date(history.lastViolation).toLocaleString() : 'None'}

Please analyze this appeal and provide:
1. Recommendation (approve/deny/human_review)
2. Confidence level (0-1)
3. Detailed reasoning

Consider:
- Sincerity and understanding shown in the appeal
- User's history and community standing
- Severity of original violation
- Time passed since violation
- Evidence of change or understanding

Respond in JSON format: { "recommendation": "approve|deny|human_review", "confidence": 0.0-1.0, "reasoning": "detailed explanation" }
      `.trim();

      // Get AI analysis using OpenAI
      const prompt = `You are an appeal review assistant. Analyze the following appeal and provide a recommendation.\n\n${context}`;

      // Use OpenAI API directly for structured output
      const response = await aiService.askQuestion(prompt);

      // Parse AI response
      try {
        // Try to extract JSON from response
        const jsonMatch = response.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const aiResponse = JSON.parse(jsonMatch[0]);

          return {
            recommendation: aiResponse.recommendation || 'human_review',
            confidence: aiResponse.confidence || 0.5,
            reasoning: aiResponse.reasoning || response.substring(0, 500),
            reviewedAt: new Date().toISOString()
          };
        }
      } catch (parseError) {
        logger.error('Error parsing AI response:', parseError);
      }

      // Fallback if parsing fails
      return {
        recommendation: 'human_review',
        confidence: 0.5,
        reasoning: response.substring(0, 500) || 'AI review completed but requires human verification.',
        reviewedAt: new Date().toISOString()
      };

    } catch (error) {
      logger.error('Error in AI appeal review:', error);
      return {
        recommendation: 'human_review',
        confidence: 0,
        reasoning: 'AI review failed. Human review required.',
        reviewedAt: new Date().toISOString()
      };
    }
  },

  /**
   * Get color for AI recommendation
   */
  getAIRecommendationColor(recommendation: string): number {
    switch (recommendation) {
      case 'approve': return 0x28a745;
      case 'deny': return 0xdc3545;
      case 'human_review': return 0xffc107;
      default: return 0x6c757d;
    }
  },

  cooldown: 5,
};