/**
 * Master Setup Command - Complete server rebuild
 * Implements !setup command as specified in ENTERPRISE_BOT_SPECIFICATIONS.md
 *
 * Phase 1: Complete Cleanup (30-60 seconds)
 * Phase 2: Sequential Setup (2-3 minutes)
 * Phase 3: Verification (30 seconds)
 */

import {
  ChatInputCommandInteraction,
  SlashCommandBuilder,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  PermissionFlagsBits,
  GuildMember,
  ComponentType,
} from 'discord.js';
import { SetupService, SetupProgress } from '../../services/setupService';
import { checkAdminPermission, logAdminCommand } from '../../utils/permissions';
import { logger } from '../../utils/logger';

// ============================================================================
// COMMAND DATA
// ============================================================================

export const data = new SlashCommandBuilder()
  .setName('setup')
  .setDescription('🚀 Complete professional server setup for LOKUSMD community')
  .addStringOption(option =>
    option
      .setName('mode')
      .setDescription('Setup mode')
      .addChoices(
        { name: '🚀 Full Setup (Recommended)', value: 'full' },
        { name: '🔄 Quick Setup (No Cleanup)', value: 'quick' },
        { name: '👀 Preview Only (Dry Run)', value: 'preview' }
      )
      .setRequired(false)
  )
  .setDefaultMemberPermissions(PermissionFlagsBits.Administrator);

// ============================================================================
// COMMAND EXECUTION
// ============================================================================

export async function execute(interaction: ChatInputCommandInteraction) {
  // Check permissions
  if (!await checkAdminPermission(interaction)) {
    return;
  }

  if (!interaction.guild) {
    await interaction.reply({
      content: '❌ This command can only be used in a server!',
      ephemeral: true
    });
    return;
  }

  logAdminCommand(interaction, 'master-setup');

  const mode = interaction.options.getString('mode') || 'full';

  // Verify bot permissions
  const botMember = interaction.guild.members.me;
  if (!botMember?.permissions.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({
      embeds: [createPermissionErrorEmbed()],
      ephemeral: true
    });
    return;
  }

  // Show setup warning and confirmation
  await interaction.reply({
    embeds: [createSetupWarningEmbed(mode, interaction.guild.name)],
    components: [createConfirmationButtons()],
    ephemeral: false
  });

  // Wait for confirmation
  try {
    const confirmation = await interaction.channel?.awaitMessageComponent({
      filter: (i) => i.user.id === interaction.user.id,
      componentType: ComponentType.Button,
      time: 60000
    });

    if (!confirmation) return;

    if (confirmation.customId === 'setup_cancel') {
      await confirmation.update({
        embeds: [createCancelledEmbed()],
        components: []
      });
      return;
    }

    if (confirmation.customId === 'setup_confirm') {
      await confirmation.update({
        embeds: [createStartingEmbed()],
        components: []
      });

      // Start setup
      await executeSetup(interaction, mode);
    }
  } catch (error) {
    logger.error('Setup confirmation timeout or error:', error);
    await interaction.editReply({
      embeds: [createTimeoutEmbed()],
      components: []
    });
  }
}

// ============================================================================
// SETUP EXECUTION
// ============================================================================

async function executeSetup(interaction: ChatInputCommandInteraction, mode: string) {
  const setupConfig = {
    skipCleanup: mode === 'quick',
    dryRun: mode === 'preview',
    enableAutoRetry: true,
    maxRetries: 3,
  };

  const setupService = new SetupService(interaction.guild!, setupConfig);

  // Start progress updates
  const progressInterval = setInterval(async () => {
    const progress = setupService.getProgress();
    await updateProgressMessage(interaction, progress);
  }, 5000); // Update every 5 seconds

  try {
    // Execute full setup
    const finalProgress = await setupService.executeFullSetup();

    clearInterval(progressInterval);

    // Show completion message
    await interaction.editReply({
      embeds: [createCompletionEmbed(finalProgress, setupService.getRollbackData())],
      components: [createPostSetupButtons()]
    });

    logger.info('✅ Server setup completed successfully');
  } catch (error: any) {
    clearInterval(progressInterval);

    logger.error('❌ Setup failed:', error);

    // Offer rollback
    await interaction.editReply({
      embeds: [createErrorEmbed(error.message)],
      components: [createRollbackButtons()]
    });

    // Wait for rollback decision
    try {
      const rollbackChoice = await interaction.channel?.awaitMessageComponent({
        filter: (i) => i.user.id === interaction.user.id,
        componentType: ComponentType.Button,
        time: 30000
      });

      if (rollbackChoice?.customId === 'setup_rollback') {
        await rollbackChoice.update({
          embeds: [createRollingBackEmbed()],
          components: []
        });

        await setupService.rollback();

        await interaction.editReply({
          embeds: [createRollbackCompleteEmbed()],
          components: []
        });
      } else {
        await rollbackChoice?.update({
          embeds: [createNoRollbackEmbed()],
          components: []
        });
      }
    } catch (rollbackError) {
      logger.error('Rollback decision timeout:', rollbackError);
    }
  }
}

// ============================================================================
// PROGRESS UPDATES
// ============================================================================

async function updateProgressMessage(interaction: ChatInputCommandInteraction, progress: SetupProgress) {
  try {
    await interaction.editReply({
      embeds: [createProgressEmbed(progress)],
      components: []
    });
  } catch (error) {
    // Ignore edit errors during rapid updates
  }
}

// ============================================================================
// EMBED CREATORS
// ============================================================================

function createSetupWarningEmbed(mode: string, guildName: string): EmbedBuilder {
  const modeDescriptions = {
    full: '**Full Setup** - Complete cleanup and rebuild',
    quick: '**Quick Setup** - Skip cleanup, add new structures',
    preview: '**Preview Mode** - Show what would be created (no changes)'
  };

  return new EmbedBuilder()
    .setColor(0xFFAA00)
    .setTitle('⚠️ Server Setup Confirmation')
    .setDescription(`You are about to perform: ${modeDescriptions[mode as keyof typeof modeDescriptions]}`)
    .addFields(
      {
        name: '🛠️ What will be created:',
        value: [
          '• **11 Professional Roles** with hierarchy',
          '• **20+ Organized Channels** across 7 categories',
          '• **Complete Permission System**',
          '• **Welcome & Verification System**',
          '• **Support Ticket System**',
          '• **Auto-Moderation Rules**',
          '• **Analytics Dashboard**'
        ].join('\n'),
        inline: false
      },
      {
        name: '⚠️ Important Notes:',
        value: mode === 'full'
          ? '• This will **DELETE** existing roles and channels\n• Process takes 3-5 minutes\n• Cannot be stopped once started\n• Backup recommended before proceeding'
          : '• Existing structures will be preserved\n• Process takes 2-3 minutes\n• Safe to run multiple times',
        inline: false
      },
      {
        name: '📊 Estimated Time:',
        value: mode === 'full' ? '⏱️ 3-5 minutes' : '⏱️ 2-3 minutes',
        inline: true
      },
      {
        name: '🎯 Server:',
        value: guildName,
        inline: true
      }
    )
    .setFooter({ text: 'You have 60 seconds to confirm or cancel' })
    .setTimestamp();
}

function createProgressEmbed(progress: SetupProgress): EmbedBuilder {
  const progressBar = createProgressBar(progress.overallProgress);
  const currentPhase = progress.phases.find(p => p.status === 'in_progress');

  const embed = new EmbedBuilder()
    .setColor(0x00D2D3)
    .setTitle('🛠️ LOKUSMD SERVER SETUP IN PROGRESS...')
    .setDescription(`${progressBar}\n**Progress:** ${progress.overallProgress}%`)
    .setTimestamp();

  // Show completed phases
  const completedPhases = progress.phases
    .filter(p => p.status === 'completed')
    .map(p => `✅ Phase: ${p.name} Complete (${p.estimatedTime}s)`)
    .join('\n');

  if (completedPhases) {
    embed.addFields({
      name: '✅ Completed',
      value: completedPhases,
      inline: false
    });
  }

  // Show current phase
  if (currentPhase) {
    embed.addFields({
      name: '⚙️ Current',
      value: `🔄 ${currentPhase.description}...`,
      inline: false
    });
  }

  // Show remaining phases
  const remainingPhases = progress.phases.filter(p => p.status === 'pending').length;
  if (remainingPhases > 0) {
    embed.addFields({
      name: '⏳ Remaining',
      value: `${remainingPhases} phase(s) remaining`,
      inline: true
    });
  }

  // Show ETA
  const elapsedSeconds = (Date.now() - progress.startTime.getTime()) / 1000;
  const totalEstimated = progress.phases.reduce((sum, p) => sum + p.estimatedTime, 0);
  const remainingSeconds = Math.max(0, totalEstimated - elapsedSeconds);
  embed.addFields({
    name: '⏱️ ETA',
    value: `~${Math.ceil(remainingSeconds / 60)} minute(s) remaining`,
    inline: true
  });

  // Show warnings if any
  if (progress.warnings.length > 0) {
    embed.addFields({
      name: '⚠️ Warnings',
      value: progress.warnings.slice(-3).join('\n') || 'None',
      inline: false
    });
  }

  return embed;
}

function createCompletionEmbed(progress: SetupProgress, rollbackData: any): EmbedBuilder {
  const duration = (Date.now() - progress.startTime.getTime()) / 1000;
  const minutes = Math.floor(duration / 60);
  const seconds = Math.floor(duration % 60);

  return new EmbedBuilder()
    .setColor(0x00FF00)
    .setTitle('🎉 ENTERPRISE SERVER READY!')
    .setDescription('**Your LOKUSMD Discord server has been successfully configured!**')
    .addFields(
      {
        name: '✅ Setup Complete',
        value: [
          `• **${rollbackData.createdRoles.length} Roles** created with hierarchy`,
          `• **${rollbackData.createdCategories.length} Categories** organized`,
          `• **${rollbackData.createdChannels.length} Channels** configured`,
          '• **Permission System** fully configured',
          '• **Welcome System** ready',
          '• **Ticket System** operational',
          '• **Auto-mod** enabled',
          '• **Analytics** tracking started'
        ].join('\n'),
        inline: false
      },
      {
        name: '🚀 Next Steps',
        value: [
          '1. Review and customize channel topics',
          '2. Invite your community members',
          '3. Configure welcome messages',
          '4. Set up ticket categories',
          '5. Customize auto-mod rules',
          '6. Connect GitHub webhooks'
        ].join('\n'),
        inline: false
      },
      {
        name: '⏱️ Total Time',
        value: `${minutes}m ${seconds}s`,
        inline: true
      },
      {
        name: '✅ Success Rate',
        value: `${Math.round((progress.completedPhases / progress.totalPhases) * 100)}%`,
        inline: true
      }
    )
    .setFooter({ text: 'Welcome to your professional Discord community!' })
    .setTimestamp();
}

function createErrorEmbed(errorMessage: string): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0xFF0000)
    .setTitle('❌ Setup Error')
    .setDescription('An error occurred during the setup process.')
    .addFields(
      {
        name: '🔴 Error Details',
        value: `\`\`\`${errorMessage.slice(0, 1000)}\`\`\``,
        inline: false
      },
      {
        name: '🛠️ Options',
        value: '• **Rollback** - Undo all changes\n• **Keep Changes** - Leave partial setup',
        inline: false
      }
    )
    .setFooter({ text: 'Setup partially completed - choose an option below' })
    .setTimestamp();
}

function createRollbackCompleteEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0x00D2D3)
    .setTitle('✅ Rollback Complete')
    .setDescription('All changes have been successfully reverted.')
    .addFields({
      name: '🔄 What was done',
      value: '• Deleted all created roles\n• Removed all created categories\n• Deleted all created channels\n• Restored original server state',
      inline: false
    })
    .setTimestamp();
}

function createPermissionErrorEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0xFF0000)
    .setTitle('❌ Missing Permissions')
    .setDescription('I need **Administrator** permissions to set up the server.')
    .addFields({
      name: '🛠️ Please:',
      value: '1. Give me the **Administrator** permission\n2. Move my role to the **top** of the role list\n3. Run this command again',
      inline: false
    });
}

function createCancelledEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0x808080)
    .setTitle('❌ Setup Cancelled')
    .setDescription('The server setup has been cancelled. No changes were made.')
    .setTimestamp();
}

function createStartingEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0x00D2D3)
    .setTitle('🚀 Starting Server Setup...')
    .setDescription('Initializing setup process. Please wait...')
    .setTimestamp();
}

function createTimeoutEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0xFF6B6B)
    .setTitle('⏱️ Setup Timeout')
    .setDescription('Setup confirmation timed out. No changes were made.')
    .setTimestamp();
}

function createRollingBackEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0xFFAA00)
    .setTitle('🔄 Rolling Back Changes...')
    .setDescription('Undoing all changes. Please wait...')
    .setTimestamp();
}

function createNoRollbackEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setColor(0x808080)
    .setTitle('✅ Changes Kept')
    .setDescription('Partial setup has been kept. You can manually fix issues or run setup again.')
    .setTimestamp();
}

// ============================================================================
// BUTTON CREATORS
// ============================================================================

function createConfirmationButtons(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>()
    .addComponents(
      new ButtonBuilder()
        .setCustomId('setup_confirm')
        .setLabel('✅ Confirm Setup')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId('setup_cancel')
        .setLabel('❌ Cancel')
        .setStyle(ButtonStyle.Danger)
    );
}

function createRollbackButtons(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>()
    .addComponents(
      new ButtonBuilder()
        .setCustomId('setup_rollback')
        .setLabel('🔄 Rollback Changes')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId('setup_keep')
        .setLabel('✅ Keep Changes')
        .setStyle(ButtonStyle.Secondary)
    );
}

function createPostSetupButtons(): ActionRowBuilder<ButtonBuilder> {
  return new ActionRowBuilder<ButtonBuilder>()
    .addComponents(
      new ButtonBuilder()
        .setCustomId('setup_guide')
        .setLabel('📖 Setup Guide')
        .setStyle(ButtonStyle.Primary)
        .setDisabled(true), // TODO: Implement guide
      new ButtonBuilder()
        .setURL('https://docs.lokus.dev')
        .setLabel('📚 Documentation')
        .setStyle(ButtonStyle.Link)
    );
}

// ============================================================================
// UTILITIES
// ============================================================================

function createProgressBar(percentage: number): string {
  const total = 30;
  const filled = Math.floor((percentage / 100) * total);
  const empty = total - filled;
  return `[${'█'.repeat(filled)}${'░'.repeat(empty)}] ${percentage}%`;
}

// ============================================================================
// EXPORTS
// ============================================================================

export default {
  data,
  execute,
  cooldown: 300, // 5 minutes cooldown
};
