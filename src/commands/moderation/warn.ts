import { 
  SlashCommandBuilder, 
  CommandInteraction, 
  PermissionFlagsBits, 
  EmbedBuilder, 
  User, 
  GuildMember,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType 
} from 'discord.js';
import database from '../../utils/database';
import logger from '../../utils/logger';
import ModerationUtils from '../../utils/moderationUtils';
import moderationService from '../../services/moderationService';

export default {
  data: new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Warn a user with comprehensive tracking and automatic escalation')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User to warn')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Detailed reason for the warning')
        .setRequired(true)
        .setMaxLength(500)
    )
    .addIntegerOption(option =>
      option.setName('points')
        .setDescription('Warning severity points (1-5, default: 1)')
        .setMinValue(1)
        .setMaxValue(5)
        .setRequired(false)
    )
    .addStringOption(option =>
      option.setName('duration')
        .setDescription('Warning expiration time')
        .setRequired(false)
        .addChoices(
          { name: '7 days', value: '7d' },
          { name: '30 days', value: '30d' },
          { name: '90 days', value: '90d' },
          { name: '6 months', value: '180d' },
          { name: 'Never expires', value: 'never' }
        )
    )
    .addBooleanOption(option =>
      option.setName('dm')
        .setDescription('Send DM notification to user (default: true)')
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option.setName('silent')
        .setDescription('Execute warning silently without public notification')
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

    // Get command options
    const user = interaction.options.getUser('user', true);
    const reason = interaction.options.get('reason', true).value as string;
    const points = interaction.options.get('points')?.value as number || 1;
    const duration = interaction.options.get('duration')?.value as string || '30d';
    const shouldDm = interaction.options.get('dm')?.value as boolean ?? true;
    const silent = interaction.options.get('silent')?.value as boolean || false;

    const moderator = interaction.member as GuildMember;
    
    // Permission check
    const permissionCheck = ModerationUtils.checkPermissions(moderator, 'warn');
    if (!permissionCheck.hasPermission) {
      await interaction.reply({
        content: `❌ Missing permissions: ${permissionCheck.missingPermissions.join(', ')}`,
        ephemeral: true
      });
      return;
    }

    // Rate limit check
    if (!ModerationUtils.checkRateLimit(moderator.id, 'warn', 10, 60000)) {
      await interaction.reply({
        content: '❌ Rate limit exceeded. Please wait before issuing more warnings.',
        ephemeral: true
      });
      return;
    }

    // Input validation
    const reasonValidation = ModerationUtils.validateReason(reason);
    if (!reasonValidation.valid) {
      await interaction.reply({
        content: `❌ Invalid reason: ${reasonValidation.message}`,
        ephemeral: true
      });
      return;
    }

    // Get target member
    let target: GuildMember | null = null;
    try {
      target = await interaction.guild.members.fetch(user.id);
    } catch {
      // User not in guild - create warning anyway for record keeping
    }

    // Safety checks
    const context = {
      guild: interaction.guild,
      moderator,
      target: target || user,
      action: 'warn',
      reason
    };

    const safetyChecks = ModerationUtils.performSafetyChecks(context);
    const failedChecks = safetyChecks.filter(check => !check.passed);
    const criticalFailures = failedChecks.filter(check => check.severity === 'critical');

    if (criticalFailures.length > 0) {
      const embed = ModerationUtils.createSafetyEmbed(context, safetyChecks);
      await interaction.reply({ embeds: [embed], ephemeral: true });
      
      ModerationUtils.logSecurityEvent('Critical safety check failed', {
        moderator: moderator.id,
        target: user.id,
        action: 'warn',
        failures: criticalFailures.map(f => f.reason)
      });
      return;
    }

    // Show safety check results for medium+ severity issues
    const significantIssues = safetyChecks.filter(check => 
      !check.passed && ['medium', 'high'].includes(check.severity)
    );

    if (significantIssues.length > 0) {
      const embed = ModerationUtils.createSafetyEmbed(context, safetyChecks);
      const confirmId = ModerationUtils.generateSecureId();
      const cancelId = ModerationUtils.generateSecureId();
      
      const buttons = ModerationUtils.createConfirmationButtons(confirmId, cancelId);

      const response = await interaction.reply({
        content: '⚠️ Safety concerns detected. Please review and confirm:',
        embeds: [embed],
        components: [buttons],
        ephemeral: true
      });

      try {
        const confirmation = await response.awaitMessageComponent({
          componentType: ComponentType.Button,
          time: 30000,
          filter: i => i.user.id === interaction.user.id && 
                       (i.customId === confirmId || i.customId === cancelId)
        });

        if (confirmation.customId === cancelId) {
          await confirmation.update({
            content: '❌ Warning cancelled.',
            components: [],
            embeds: []
          });
          return;
        }

        await confirmation.deferUpdate();
      } catch {
        await interaction.editReply({
          content: '❌ Confirmation timeout. Warning cancelled.',
          components: [],
          embeds: []
        });
        return;
      }
    } else {
      await interaction.deferReply({ ephemeral: silent });
    }

    try {
      // Create moderation action
      const moderationAction = {
        type: 'warn' as const,
        targetId: user.id,
        moderatorId: moderator.id,
        reason,
        metadata: {
          points,
          duration,
          dm: shouldDm,
          silent
        }
      };

      const result = await moderationService.executeModerationAction(moderationAction, interaction.guild);
      
      if (!result.success) {
        await interaction.editReply({
          content: `❌ Failed to warn user: ${result.error}`,
        });
        return;
      }

      // Get updated statistics
      const warningCount = await database.getWarningCount(user.id, interaction.guild.id);
      const warningPoints = await database.getWarningPoints(user.id, interaction.guild.id);

      // Create response embed
      const embed = ModerationUtils.createModerationEmbed(
        'Warning Issued',
        user,
        interaction.user,
        reason,
        {
          'Points': `${points}`,
          'Warning Count': `${warningCount}`,
          'Total Points': `${warningPoints}`,
          'Expires': duration === 'never' ? 'Never' : this.formatExpirationTime(duration),
          'Case ID': result.caseId || 'N/A'
        }
      );

      // Add appeal information
      embed.addFields({
        name: '📋 Appeal Information',
        value: 'This action can be appealed. Contact server administrators with your case ID if needed.',
        inline: false
      });

      await interaction.editReply({ embeds: [embed] });

      // Send DM notification
      if (shouldDm) {
        try {
          const dmEmbed = new EmbedBuilder()
            .setTitle('⚠️ Warning Received')
            .setDescription(`You have been warned in **${interaction.guild.name}**`)
            .setColor(0xffc107)
            .addFields(
              { name: 'Reason', value: reason, inline: false },
              { name: 'Points', value: `${points}`, inline: true },
              { name: 'Warning Count', value: `${warningCount}`, inline: true },
              { name: 'Total Points', value: `${warningPoints}`, inline: true },
              { name: 'Moderator', value: interaction.user.tag, inline: true },
              { name: 'Case ID', value: result.caseId || 'N/A', inline: true },
              { name: 'Expires', value: duration === 'never' ? 'Never' : this.formatExpirationTime(duration), inline: true }
            )
            .setFooter({ 
              text: 'Please follow the server rules to avoid further action. You can appeal this decision if needed.'
            })
            .setTimestamp();

          await user.send({ embeds: [dmEmbed] });
        } catch (error) {
          logger.debug('Failed to DM user warning', { 
            userId: user.id, 
            error: error instanceof Error ? error.message : 'Unknown error' 
          });

          if (!silent) {
            await interaction.followUp({
              content: '⚠️ Warning issued successfully, but user could not be DMed.',
              ephemeral: true
            });
          }
        }
      }

      // Check for escalation
      await this.checkAndHandleEscalation(interaction, user, warningCount, warningPoints);

      // Log successful action
      logger.info('Warning issued successfully', {
        moderator: moderator.id,
        target: user.id,
        guild: interaction.guild.id,
        caseId: result.caseId,
        points,
        reason: reason.substring(0, 100)
      });

    } catch (error) {
      logger.error('Failed to execute warning command', { 
        error: error instanceof Error ? error.message : 'Unknown error',
        moderator: moderator.id,
        target: user.id,
        guild: interaction.guild.id
      });
      
      await interaction.editReply({
        content: '❌ An unexpected error occurred while issuing the warning. Please try again or contact an administrator.'
      });
    }
  },

  formatExpirationTime(duration: string): string {
    if (duration === 'never') return 'Never';
    
    const days = parseInt(duration.replace('d', ''));
    const expirationDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    
    return `<t:${Math.floor(expirationDate.getTime() / 1000)}:R>`;
  },

  async checkAndHandleEscalation(interaction: CommandInteraction, user: User, warningCount: number, warningPoints: number) {
    if (!interaction.guild) return;

    try {
      const escalationRules = await database.getEscalationRules(interaction.guild.id);
      
      for (const rule of escalationRules) {
        // Check both warning count and points for escalation
        const shouldEscalate = warningCount >= rule.warningThreshold;
        
        if (shouldEscalate) {
          const escalationEmbed = new EmbedBuilder()
            .setTitle('🚨 Escalation Triggered')
            .setDescription(`User has reached escalation threshold`)
            .setColor(0xff6b35)
            .addFields(
              { name: 'User', value: `${user.tag} (${user.id})`, inline: true },
              { name: 'Warning Count', value: `${warningCount}`, inline: true },
              { name: 'Total Points', value: `${warningPoints}`, inline: true },
              { name: 'Rule Action', value: rule.action, inline: true },
              { name: 'Threshold', value: `${rule.warningThreshold}`, inline: true },
              { name: 'Rule ID', value: `${rule.id}`, inline: true }
            )
            .setTimestamp();

          // Create escalation action
          const escalationAction = {
            type: rule.action.toLowerCase() as 'timeout' | 'kick' | 'ban',
            targetId: user.id,
            moderatorId: interaction.client.user!.id,
            reason: `Auto-escalation: ${warningCount} warnings reached threshold`,
            duration: rule.duration,
            metadata: { 
              ruleId: rule.id, 
              auto: true,
              triggerCount: warningCount 
            }
          };

          const escalationResult = await moderationService.executeModerationAction(
            escalationAction, 
            interaction.guild
          );

          if (escalationResult.success) {
            escalationEmbed.addFields({
              name: '✅ Auto-Escalation Applied',
              value: `${rule.action} executed automatically`,
              inline: false
            });
          } else {
            escalationEmbed.addFields({
              name: '❌ Auto-Escalation Failed',
              value: `Error: ${escalationResult.error}`,
              inline: false
            });
          }

          await interaction.followUp({ 
            embeds: [escalationEmbed],
            ephemeral: false
          });

          break; // Only apply the first matching rule
        }
      }
    } catch (error) {
      logger.error('Error handling escalation', {
        error: error instanceof Error ? error.message : 'Unknown error',
        user: user.id,
        guild: interaction.guild.id,
        warningCount,
        warningPoints
      });
    }
  },

  cooldown: 3,
};