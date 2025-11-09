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
  ComponentType,
  TextChannel
} from 'discord.js';
import database from '../../utils/database';
import logger from '../../utils/logger';
import ModerationUtils from '../../utils/moderationUtils';
import moderationService from '../../services/moderationService';

export const banCommand = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a user from the server with comprehensive safety checks')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User to ban')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Detailed reason for the ban')
        .setRequired(true)
        .setMaxLength(500)
    )
    .addStringOption(option =>
      option.setName('duration')
        .setDescription('Ban duration (e.g., "7d", "30d", "permanent")')
        .setRequired(false)
        .addChoices(
          { name: '1 day', value: '1d' },
          { name: '7 days', value: '7d' },
          { name: '30 days', value: '30d' },
          { name: '90 days', value: '90d' },
          { name: 'Permanent', value: 'permanent' }
        )
    )
    .addIntegerOption(option =>
      option.setName('delete_messages')
        .setDescription('Delete messages from the last X days (0-7, default: 1)')
        .setMinValue(0)
        .setMaxValue(7)
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option.setName('dm')
        .setDescription('Send DM notification to user (default: true)')
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option.setName('silent')
        .setDescription('Execute ban silently without public notification')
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

    const user = interaction.options.getUser('user', true);
    const reason = interaction.options.get('reason', true).value as string;
    const duration = interaction.options.get('duration')?.value as string || 'permanent';
    const deleteMessageDays = interaction.options.get('delete_messages')?.value as number || 1;
    const shouldDm = interaction.options.get('dm')?.value as boolean ?? true;
    const silent = interaction.options.get('silent')?.value as boolean || false;

    const moderator = interaction.member as GuildMember;

    // Permission and safety checks
    const permissionCheck = ModerationUtils.checkPermissions(moderator, 'ban');
    if (!permissionCheck.hasPermission) {
      await interaction.reply({
        content: `❌ Missing permissions: ${permissionCheck.missingPermissions.join(', ')}`,
        ephemeral: true
      });
      return;
    }

    // Rate limiting for bans (stricter than warnings)
    if (!ModerationUtils.checkRateLimit(moderator.id, 'ban', 3, 300000)) { // 3 bans per 5 minutes
      await interaction.reply({
        content: '❌ Ban rate limit exceeded. Please wait before issuing more bans.',
        ephemeral: true
      });
      return;
    }

    const reasonValidation = ModerationUtils.validateReason(reason);
    if (!reasonValidation.valid) {
      await interaction.reply({
        content: `❌ Invalid reason: ${reasonValidation.message}`,
        ephemeral: true
      });
      return;
    }

    // Get target member if they're still in the guild
    let target: GuildMember | null = null;
    try {
      target = await interaction.guild.members.fetch(user.id);
    } catch {
      // User not in guild - proceed anyway for ban by ID
    }

    // Safety checks
    const context = {
      guild: interaction.guild,
      moderator,
      target: target || user,
      action: 'ban',
      reason
    };

    const safetyChecks = ModerationUtils.performSafetyChecks(context);
    const failedChecks = safetyChecks.filter(check => !check.passed);

    if (failedChecks.length > 0) {
      const embed = ModerationUtils.createSafetyEmbed(context, safetyChecks);
      
      // For critical failures, don't allow override
      const criticalFailures = failedChecks.filter(check => check.severity === 'critical');
      if (criticalFailures.length > 0) {
        await interaction.reply({ embeds: [embed], ephemeral: true });
        return;
      }

      // For non-critical failures, require confirmation
      const confirmId = ModerationUtils.generateSecureId();
      const cancelId = ModerationUtils.generateSecureId();
      const buttons = ModerationUtils.createConfirmationButtons(confirmId, cancelId);

      const response = await interaction.reply({
        content: '🚨 **CRITICAL ACTION**: Ban requires confirmation due to safety concerns:',
        embeds: [embed],
        components: [buttons],
        ephemeral: true
      });

      try {
        const confirmation = await response.awaitMessageComponent({
          componentType: ComponentType.Button,
          time: 60000, // Longer timeout for bans
          filter: i => i.user.id === interaction.user.id
        });

        if (confirmation.customId === cancelId) {
          await confirmation.update({
            content: '❌ Ban cancelled.',
            components: [],
            embeds: []
          });
          return;
        }

        await confirmation.deferUpdate();
      } catch {
        await interaction.editReply({
          content: '❌ Confirmation timeout. Ban cancelled for safety.',
          components: [],
          embeds: []
        });
        return;
      }
    } else {
      await interaction.deferReply({ ephemeral: silent });
    }

    try {
      // Send DM before ban if requested
      if (shouldDm && target) {
        try {
          const dmEmbed = new EmbedBuilder()
            .setTitle('🔨 You have been banned')
            .setDescription(`You have been banned from **${interaction.guild.name}**`)
            .setColor(0xff3838)
            .addFields(
              { name: 'Reason', value: reason, inline: false },
              { name: 'Duration', value: duration === 'permanent' ? 'Permanent' : duration, inline: true },
              { name: 'Moderator', value: interaction.user.tag, inline: true }
            )
            .setFooter({ text: 'You may appeal this decision if you believe it was made in error.' })
            .setTimestamp();

          if (duration !== 'permanent') {
            const durationMs = ModerationUtils.parseDuration(duration);
            if (durationMs) {
              const unbanDate = new Date(Date.now() + durationMs);
              dmEmbed.addFields({
                name: 'Expires',
                value: `<t:${Math.floor(unbanDate.getTime() / 1000)}:F>`,
                inline: true
              });
            }
          }

          // Add appeal instructions
          const appealEmbed = ModerationUtils.createAppealInstructions(interaction.guild.name);
          await user.send({ embeds: [dmEmbed, appealEmbed] });
        } catch (error) {
          logger.debug('Failed to DM user ban notification', {
            userId: user.id,
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
      }

      // Execute ban
      const banDuration = duration === 'permanent' ? undefined : ModerationUtils.parseDuration(duration);
      
      const moderationAction = {
        type: 'ban' as const,
        targetId: user.id,
        moderatorId: moderator.id,
        reason,
        duration: banDuration,
        metadata: {
          deleteMessageDays,
          duration: duration,
          dm: shouldDm,
          silent
        }
      };

      const result = await moderationService.executeModerationAction(moderationAction, interaction.guild);

      if (!result.success) {
        await interaction.editReply({
          content: `❌ Failed to ban user: ${result.error}`
        });
        return;
      }

      // Create response embed
      const embed = ModerationUtils.createModerationEmbed(
        'User Banned',
        user,
        interaction.user,
        reason,
        {
          'Duration': duration === 'permanent' ? 'Permanent' : duration,
          'Message History': `${deleteMessageDays} day${deleteMessageDays !== 1 ? 's' : ''} deleted`,
          'Case ID': result.caseId || 'N/A'
        }
      );

      if (banDuration) {
        const unbanDate = new Date(Date.now() + banDuration);
        embed.addFields({
          name: 'Expires',
          value: `<t:${Math.floor(unbanDate.getTime() / 1000)}:F>`,
          inline: true
        });
      }

      await interaction.editReply({ embeds: [embed] });

      // Schedule automatic unban if temporary
      if (banDuration) {
        setTimeout(async () => {
          try {
            await interaction.guild!.members.unban(user.id, 'Automatic unban - temporary ban expired');
            
            // Log automatic unban
            await database.logModerationAction(
              interaction.guild!.id,
              user.id,
              interaction.client.user!.id,
              'AUTO_UNBAN',
              'Temporary ban expired',
              undefined,
              `Original case: ${result.caseId}`,
              undefined,
              undefined
            );
          } catch (error) {
            logger.error('Failed to automatically unban user', {
              userId: user.id,
              guildId: interaction.guild!.id,
              error: error instanceof Error ? error.message : 'Unknown error'
            });
          }
        }, banDuration);
      }

      logger.info('Ban executed successfully', {
        moderator: moderator.id,
        target: user.id,
        guild: interaction.guild.id,
        caseId: result.caseId,
        duration: duration,
        reason: reason.substring(0, 100)
      });

    } catch (error) {
      logger.error('Failed to execute ban command', {
        error: error instanceof Error ? error.message : 'Unknown error',
        moderator: moderator.id,
        target: user.id,
        guild: interaction.guild.id
      });

      await interaction.editReply({
        content: '❌ An unexpected error occurred while executing the ban. Please try again or contact an administrator.'
      });
    }
  },

  cooldown: 5,
};

export const kickCommand = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick a user from the server with safety checks')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User to kick')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Detailed reason for the kick')
        .setRequired(true)
        .setMaxLength(500)
    )
    .addBooleanOption(option =>
      option.setName('dm')
        .setDescription('Send DM notification to user (default: true)')
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option.setName('silent')
        .setDescription('Execute kick silently without public notification')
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

    const user = interaction.options.getUser('user', true);
    const reason = interaction.options.get('reason', true).value as string;
    const shouldDm = interaction.options.get('dm')?.value as boolean ?? true;
    const silent = interaction.options.get('silent')?.value as boolean || false;

    const moderator = interaction.member as GuildMember;

    // Permission checks
    const permissionCheck = ModerationUtils.checkPermissions(moderator, 'kick');
    if (!permissionCheck.hasPermission) {
      await interaction.reply({
        content: `❌ Missing permissions: ${permissionCheck.missingPermissions.join(', ')}`,
        ephemeral: true
      });
      return;
    }

    if (!ModerationUtils.checkRateLimit(moderator.id, 'kick', 5, 180000)) { // 5 kicks per 3 minutes
      await interaction.reply({
        content: '❌ Kick rate limit exceeded. Please wait before issuing more kicks.',
        ephemeral: true
      });
      return;
    }

    const reasonValidation = ModerationUtils.validateReason(reason);
    if (!reasonValidation.valid) {
      await interaction.reply({
        content: `❌ Invalid reason: ${reasonValidation.message}`,
        ephemeral: true
      });
      return;
    }

    // Get target member
    let target: GuildMember;
    try {
      target = await interaction.guild.members.fetch(user.id);
    } catch {
      await interaction.reply({
        content: '❌ User is not in this server.',
        ephemeral: true
      });
      return;
    }

    // Safety checks
    const context = {
      guild: interaction.guild,
      moderator,
      target,
      action: 'kick',
      reason
    };

    const safetyChecks = ModerationUtils.performSafetyChecks(context);
    const failedChecks = safetyChecks.filter(check => !check.passed);

    if (failedChecks.length > 0) {
      const embed = ModerationUtils.createSafetyEmbed(context, safetyChecks);
      await interaction.reply({ embeds: [embed], ephemeral: true });
      return;
    }

    await interaction.deferReply({ ephemeral: silent });

    try {
      // Send DM before kick if requested
      if (shouldDm) {
        try {
          const dmEmbed = new EmbedBuilder()
            .setTitle('👢 You have been kicked')
            .setDescription(`You have been kicked from **${interaction.guild.name}**`)
            .setColor(0xff4757)
            .addFields(
              { name: 'Reason', value: reason, inline: false },
              { name: 'Moderator', value: interaction.user.tag, inline: true }
            )
            .setFooter({ text: 'You can rejoin the server if you have an invite link.' })
            .setTimestamp();

          const appealEmbed = ModerationUtils.createAppealInstructions(interaction.guild.name);
          await user.send({ embeds: [dmEmbed, appealEmbed] });
        } catch (error) {
          logger.debug('Failed to DM user kick notification', {
            userId: user.id,
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
      }

      // Execute kick
      const moderationAction = {
        type: 'kick' as const,
        targetId: user.id,
        moderatorId: moderator.id,
        reason,
        metadata: {
          dm: shouldDm,
          silent
        }
      };

      const result = await moderationService.executeModerationAction(moderationAction, interaction.guild);

      if (!result.success) {
        await interaction.editReply({
          content: `❌ Failed to kick user: ${result.error}`
        });
        return;
      }

      // Create response embed
      const embed = ModerationUtils.createModerationEmbed(
        'User Kicked',
        user,
        interaction.user,
        reason,
        {
          'Case ID': result.caseId || 'N/A'
        }
      );

      await interaction.editReply({ embeds: [embed] });

      logger.info('Kick executed successfully', {
        moderator: moderator.id,
        target: user.id,
        guild: interaction.guild.id,
        caseId: result.caseId,
        reason: reason.substring(0, 100)
      });

    } catch (error) {
      logger.error('Failed to execute kick command', {
        error: error instanceof Error ? error.message : 'Unknown error',
        moderator: moderator.id,
        target: user.id,
        guild: interaction.guild.id
      });

      await interaction.editReply({
        content: '❌ An unexpected error occurred while executing the kick. Please try again or contact an administrator.'
      });
    }
  },

  cooldown: 3,
};

export const timeoutCommand = {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Timeout a user for a specified duration')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User to timeout')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('duration')
        .setDescription('Timeout duration')
        .setRequired(true)
        .addChoices(
          { name: '5 minutes', value: '5m' },
          { name: '10 minutes', value: '10m' },
          { name: '30 minutes', value: '30m' },
          { name: '1 hour', value: '1h' },
          { name: '6 hours', value: '6h' },
          { name: '12 hours', value: '12h' },
          { name: '1 day', value: '1d' },
          { name: '7 days', value: '7d' }
        )
    )
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Reason for the timeout')
        .setRequired(true)
        .setMaxLength(500)
    )
    .addBooleanOption(option =>
      option.setName('dm')
        .setDescription('Send DM notification to user (default: true)')
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option.setName('silent')
        .setDescription('Execute timeout silently without public notification')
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

    const user = interaction.options.getUser('user', true);
    const durationStr = interaction.options.get('duration', true).value as string;
    const reason = interaction.options.get('reason', true).value as string;
    const shouldDm = interaction.options.get('dm')?.value as boolean ?? true;
    const silent = interaction.options.get('silent')?.value as boolean || false;

    const moderator = interaction.member as GuildMember;

    // Permission checks
    const permissionCheck = ModerationUtils.checkPermissions(moderator, 'timeout');
    if (!permissionCheck.hasPermission) {
      await interaction.reply({
        content: `❌ Missing permissions: ${permissionCheck.missingPermissions.join(', ')}`,
        ephemeral: true
      });
      return;
    }

    if (!ModerationUtils.checkRateLimit(moderator.id, 'timeout', 10, 120000)) {
      await interaction.reply({
        content: '❌ Timeout rate limit exceeded. Please wait before issuing more timeouts.',
        ephemeral: true
      });
      return;
    }

    const reasonValidation = ModerationUtils.validateReason(reason);
    if (!reasonValidation.valid) {
      await interaction.reply({
        content: `❌ Invalid reason: ${reasonValidation.message}`,
        ephemeral: true
      });
      return;
    }

    // Parse duration
    const duration = ModerationUtils.parseDuration(durationStr);
    if (!duration || duration > 28 * 24 * 60 * 60 * 1000) { // Discord's 28-day limit
      await interaction.reply({
        content: '❌ Invalid duration. Maximum timeout is 28 days.',
        ephemeral: true
      });
      return;
    }

    // Get target member
    let target: GuildMember;
    try {
      target = await interaction.guild.members.fetch(user.id);
    } catch {
      await interaction.reply({
        content: '❌ User is not in this server.',
        ephemeral: true
      });
      return;
    }

    // Check if user is already timed out
    if (target.isCommunicationDisabled()) {
      await interaction.reply({
        content: '❌ User is already timed out.',
        ephemeral: true
      });
      return;
    }

    // Safety checks
    const context = {
      guild: interaction.guild,
      moderator,
      target,
      action: 'timeout',
      reason
    };

    const safetyChecks = ModerationUtils.performSafetyChecks(context);
    const failedChecks = safetyChecks.filter(check => !check.passed);

    if (failedChecks.length > 0) {
      const embed = ModerationUtils.createSafetyEmbed(context, safetyChecks);
      await interaction.reply({ embeds: [embed], ephemeral: true });
      return;
    }

    await interaction.deferReply({ ephemeral: silent });

    try {
      // Execute timeout
      const moderationAction = {
        type: 'timeout' as const,
        targetId: user.id,
        moderatorId: moderator.id,
        reason,
        duration,
        metadata: {
          durationStr,
          dm: shouldDm,
          silent
        }
      };

      const result = await moderationService.executeModerationAction(moderationAction, interaction.guild);

      if (!result.success) {
        await interaction.editReply({
          content: `❌ Failed to timeout user: ${result.error}`
        });
        return;
      }

      // Send DM if requested
      if (shouldDm) {
        try {
          const endTime = new Date(Date.now() + duration);
          const dmEmbed = new EmbedBuilder()
            .setTitle('⏰ You have been timed out')
            .setDescription(`You have been timed out in **${interaction.guild.name}**`)
            .setColor(0xff6b35)
            .addFields(
              { name: 'Reason', value: reason, inline: false },
              { name: 'Duration', value: ModerationUtils.formatDuration(duration), inline: true },
              { name: 'Expires', value: `<t:${Math.floor(endTime.getTime() / 1000)}:F>`, inline: true },
              { name: 'Moderator', value: interaction.user.tag, inline: true }
            )
            .setFooter({ text: 'You will be able to speak again when the timeout expires.' })
            .setTimestamp();

          await user.send({ embeds: [dmEmbed] });
        } catch (error) {
          logger.debug('Failed to DM user timeout notification', {
            userId: user.id,
            error: error instanceof Error ? error.message : 'Unknown error'
          });
        }
      }

      // Create response embed
      const endTime = new Date(Date.now() + duration);
      const embed = ModerationUtils.createModerationEmbed(
        'User Timed Out',
        user,
        interaction.user,
        reason,
        {
          'Duration': ModerationUtils.formatDuration(duration),
          'Expires': `<t:${Math.floor(endTime.getTime() / 1000)}:F>`,
          'Case ID': result.caseId || 'N/A'
        }
      );

      await interaction.editReply({ embeds: [embed] });

      logger.info('Timeout executed successfully', {
        moderator: moderator.id,
        target: user.id,
        guild: interaction.guild.id,
        caseId: result.caseId,
        duration: durationStr,
        reason: reason.substring(0, 100)
      });

    } catch (error) {
      logger.error('Failed to execute timeout command', {
        error: error instanceof Error ? error.message : 'Unknown error',
        moderator: moderator.id,
        target: user.id,
        guild: interaction.guild.id
      });

      await interaction.editReply({
        content: '❌ An unexpected error occurred while executing the timeout. Please try again or contact an administrator.'
      });
    }
  },

  cooldown: 2,
};

export const unbanCommand = {
  data: new SlashCommandBuilder()
    .setName('unban')
    .setDescription('Unban a user from the server')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addStringOption(option =>
      option.setName('user_id')
        .setDescription('User ID to unban')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Reason for the unban')
        .setRequired(false)
        .setMaxLength(500)
    ),

  async execute(interaction: CommandInteraction) {
    if (!interaction.guild) {
      await interaction.reply({
        content: '❌ This command can only be used in a server!',
        ephemeral: true
      });
      return;
    }

    const userId = interaction.options.get('user_id', true).value as string;
    const reason = interaction.options.get('reason')?.value as string || 'No reason provided';

    const moderator = interaction.member as GuildMember;

    // Permission checks
    const permissionCheck = ModerationUtils.checkPermissions(moderator, 'unban');
    if (!permissionCheck.hasPermission) {
      await interaction.reply({
        content: `❌ Missing permissions: ${permissionCheck.missingPermissions.join(', ')}`,
        ephemeral: true
      });
      return;
    }

    // Validate user ID format
    if (!/^\d{17,19}$/.test(userId)) {
      await interaction.reply({
        content: '❌ Invalid user ID format.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply();

    try {
      // Check if user is actually banned
      const banList = await interaction.guild.bans.fetch();
      const banInfo = banList.get(userId);
      
      if (!banInfo) {
        await interaction.editReply({
          content: '❌ User is not banned from this server.'
        });
        return;
      }

      // Execute unban
      const moderationAction = {
        type: 'unban' as const,
        targetId: userId,
        moderatorId: moderator.id,
        reason,
        metadata: {
          originalBanReason: banInfo.reason
        }
      };

      const result = await moderationService.executeModerationAction(moderationAction, interaction.guild);

      if (!result.success) {
        await interaction.editReply({
          content: `❌ Failed to unban user: ${result.error}`
        });
        return;
      }

      // Create response embed
      const embed = ModerationUtils.createModerationEmbed(
        'User Unbanned',
        banInfo.user,
        interaction.user,
        reason,
        {
          'Original Ban Reason': banInfo.reason || 'No reason recorded',
          'Case ID': result.caseId || 'N/A'
        }
      );

      await interaction.editReply({ embeds: [embed] });

      // Try to DM the user
      try {
        const dmEmbed = new EmbedBuilder()
          .setTitle('🔓 You have been unbanned')
          .setDescription(`You have been unbanned from **${interaction.guild.name}**`)
          .setColor(0x28a745)
          .addFields(
            { name: 'Reason', value: reason, inline: false },
            { name: 'Moderator', value: interaction.user.tag, inline: true }
          )
          .setFooter({ text: 'You can now rejoin the server if you have an invite link.' })
          .setTimestamp();

        await banInfo.user.send({ embeds: [dmEmbed] });
      } catch {
        // User has DMs disabled or blocked the bot
      }

      logger.info('Unban executed successfully', {
        moderator: moderator.id,
        target: userId,
        guild: interaction.guild.id,
        caseId: result.caseId,
        reason: reason.substring(0, 100)
      });

    } catch (error) {
      logger.error('Failed to execute unban command', {
        error: error instanceof Error ? error.message : 'Unknown error',
        moderator: moderator.id,
        target: userId,
        guild: interaction.guild.id
      });

      await interaction.editReply({
        content: '❌ An unexpected error occurred while executing the unban. Please try again or contact an administrator.'
      });
    }
  },

  cooldown: 3,
};