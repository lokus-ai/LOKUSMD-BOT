import {
  SlashCommandBuilder,
  CommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  TextChannel,
  GuildMember,
  User,
  Message,
  Collection,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType
} from 'discord.js';
import database from '../../utils/database';
import logger from '../../utils/logger';
import ModerationUtils from '../../utils/moderationUtils';

export default {
  data: new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Bulk delete messages with advanced filtering and safety checks')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(option =>
      option.setName('amount')
        .setDescription('Number of messages to delete (1-100)')
        .setRequired(true)
        .setMinValue(1)
        .setMaxValue(100)
    )
    .addUserOption(option =>
      option.setName('user')
        .setDescription('Only delete messages from this user')
        .setRequired(false)
    )
    .addStringOption(option =>
      option.setName('filter')
        .setDescription('Filter messages by type')
        .setRequired(false)
        .addChoices(
          { name: 'Bots only', value: 'bots' },
          { name: 'Humans only', value: 'humans' },
          { name: 'Contains links', value: 'links' },
          { name: 'Contains images', value: 'images' },
          { name: 'Contains embeds', value: 'embeds' },
          { name: 'Pinned messages', value: 'pinned' },
          { name: 'Text only', value: 'text' }
        )
    )
    .addStringOption(option =>
      option.setName('contains')
        .setDescription('Only delete messages containing this text')
        .setRequired(false)
        .setMaxLength(100)
    )
    .addIntegerOption(option =>
      option.setName('older_than_hours')
        .setDescription('Only delete messages older than X hours (0-336)')
        .setRequired(false)
        .setMinValue(0)
        .setMaxValue(336) // 2 weeks
    )
    .addBooleanOption(option =>
      option.setName('silent')
        .setDescription('Execute purge without public confirmation')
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

    const channel = interaction.channel as TextChannel;
    if (!channel || channel.type !== 0) { // TextChannel type
      await interaction.reply({
        content: '❌ This command can only be used in text channels!',
        ephemeral: true
      });
      return;
    }

    const amount = interaction.options.get('amount', true).value as number;
    const targetUser = interaction.options.getUser('user');
    const filter = interaction.options.get('filter')?.value as string;
    const contains = interaction.options.get('contains')?.value as string;
    const olderThanHours = interaction.options.get('older_than_hours')?.value as number;
    const silent = interaction.options.get('silent')?.value as boolean || false;

    const moderator = interaction.member as GuildMember;

    // Permission checks
    const permissionCheck = ModerationUtils.checkPermissions(moderator, 'purge');
    if (!permissionCheck.hasPermission) {
      await interaction.reply({
        content: `❌ Missing permissions: ${permissionCheck.missingPermissions.join(', ')}`,
        ephemeral: true
      });
      return;
    }

    // Check bot permissions
    const botMember = interaction.guild.members.cache.get(interaction.client.user!.id);
    if (!botMember?.permissionsIn(channel).has([PermissionFlagsBits.ManageMessages, PermissionFlagsBits.ReadMessageHistory])) {
      await interaction.reply({
        content: '❌ I need "Manage Messages" and "Read Message History" permissions in this channel!',
        ephemeral: true
      });
      return;
    }

    // Rate limiting for bulk operations
    if (!ModerationUtils.checkRateLimit(moderator.id, 'purge', 3, 300000)) { // 3 purges per 5 minutes
      await interaction.reply({
        content: '❌ Purge rate limit exceeded. Please wait before performing more bulk deletions.',
        ephemeral: true
      });
      return;
    }

    // Additional safety checks for large purges
    if (amount >= 50 && !moderator.permissions.has(PermissionFlagsBits.Administrator)) {
      await interaction.reply({
        content: '❌ Only administrators can purge 50+ messages at once.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      // Fetch messages
      let messages = await channel.messages.fetch({ limit: Math.min(amount * 2, 100) });
      
      // Apply filters
      let filteredMessages = messages;

      // Filter by user
      if (targetUser) {
        filteredMessages = filteredMessages.filter(msg => msg.author.id === targetUser.id);
      }

      // Filter by type
      if (filter) {
        switch (filter) {
          case 'bots':
            filteredMessages = filteredMessages.filter(msg => msg.author.bot);
            break;
          case 'humans':
            filteredMessages = filteredMessages.filter(msg => !msg.author.bot);
            break;
          case 'links':
            filteredMessages = filteredMessages.filter(msg => 
              /https?:\/\/[^\s]+/i.test(msg.content)
            );
            break;
          case 'images':
            filteredMessages = filteredMessages.filter(msg => 
              msg.attachments.some(att => att.contentType?.startsWith('image/'))
            );
            break;
          case 'embeds':
            filteredMessages = filteredMessages.filter(msg => msg.embeds.length > 0);
            break;
          case 'pinned':
            filteredMessages = filteredMessages.filter(msg => msg.pinned);
            break;
          case 'text':
            filteredMessages = filteredMessages.filter(msg => 
              msg.content.length > 0 && msg.attachments.size === 0 && msg.embeds.length === 0
            );
            break;
        }
      }

      // Filter by content
      if (contains) {
        const searchText = contains.toLowerCase();
        filteredMessages = filteredMessages.filter(msg => 
          msg.content.toLowerCase().includes(searchText)
        );
      }

      // Filter by age
      if (olderThanHours !== undefined && olderThanHours > 0) {
        const cutoffTime = Date.now() - (olderThanHours * 60 * 60 * 1000);
        filteredMessages = filteredMessages.filter(msg => msg.createdTimestamp < cutoffTime);
      }

      // Limit to requested amount
      const messagesToDelete = Array.from(filteredMessages.values()).slice(0, amount);

      // Discord limitation: can't delete messages older than 14 days
      const twoWeeksAgo = Date.now() - (14 * 24 * 60 * 60 * 1000);
      const deletableMessages = messagesToDelete.filter(msg => msg.createdTimestamp > twoWeeksAgo);
      const tooOldMessages = messagesToDelete.length - deletableMessages.length;

      if (deletableMessages.length === 0) {
        await interaction.editReply({
          content: '❌ No messages found matching the criteria, or all messages are older than 14 days.'
        });
        return;
      }

      // Create confirmation embed
      const confirmationEmbed = new EmbedBuilder()
        .setTitle('🧹 Purge Confirmation')
        .setDescription('Please review the purge parameters before confirming:')
        .setColor(0x17a2b8)
        .addFields(
          { name: 'Channel', value: `${channel}`, inline: true },
          { name: 'Messages to Delete', value: `${deletableMessages.length}`, inline: true },
          { name: 'Moderator', value: `${moderator.user.tag}`, inline: true }
        )
        .setTimestamp();

      if (targetUser) {
        confirmationEmbed.addFields({ name: 'Target User', value: targetUser.tag, inline: true });
      }

      if (filter) {
        confirmationEmbed.addFields({ name: 'Filter', value: filter, inline: true });
      }

      if (contains) {
        confirmationEmbed.addFields({ name: 'Contains Text', value: `"${contains}"`, inline: true });
      }

      if (olderThanHours !== undefined && olderThanHours > 0) {
        confirmationEmbed.addFields({ name: 'Older Than', value: `${olderThanHours} hours`, inline: true });
      }

      if (tooOldMessages > 0) {
        confirmationEmbed.addFields({
          name: '⚠️ Messages Too Old',
          value: `${tooOldMessages} messages are older than 14 days and cannot be deleted`,
          inline: false
        });
      }

      // Show sample of messages to be deleted
      const sampleMessages = deletableMessages.slice(0, 3).map(msg => {
        const content = msg.content || '[No content]';
        const truncated = content.length > 50 ? content.substring(0, 47) + '...' : content;
        return `• ${msg.author.tag}: ${truncated}`;
      }).join('\n');

      if (sampleMessages) {
        confirmationEmbed.addFields({
          name: 'Sample Messages',
          value: sampleMessages,
          inline: false
        });
      }

      // Create confirmation buttons
      const confirmId = ModerationUtils.generateSecureId();
      const cancelId = ModerationUtils.generateSecureId();
      
      const buttons = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId(confirmId)
            .setLabel(`Delete ${deletableMessages.length} Messages`)
            .setStyle(ButtonStyle.Danger)
            .setEmoji('🧹'),
          new ButtonBuilder()
            .setCustomId(cancelId)
            .setLabel('Cancel')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('❌')
        );

      const response = await interaction.editReply({
        content: '🚨 **BULK DELETE OPERATION** - This action cannot be undone!',
        embeds: [confirmationEmbed],
        components: [buttons]
      });

      try {
        const confirmation = await response.awaitMessageComponent({
          componentType: ComponentType.Button,
          time: 60000,
          filter: i => i.user.id === interaction.user.id
        });

        if (confirmation.customId === cancelId) {
          await confirmation.update({
            content: '❌ Purge cancelled.',
            components: [],
            embeds: []
          });
          return;
        }

        await confirmation.update({
          content: '🧹 Deleting messages... This may take a moment.',
          components: [],
          embeds: []
        });

        // Execute the purge
        let deletedCount = 0;
        const startTime = Date.now();

        // Delete in batches to handle rate limits
        const batchSize = 50; // Discord's bulkDelete limit
        
        for (let i = 0; i < deletableMessages.length; i += batchSize) {
          const batch = deletableMessages.slice(i, i + batchSize);
          
          if (batch.length === 1) {
            // Single message deletion
            try {
              await batch[0].delete();
              deletedCount++;
            } catch (error) {
              logger.debug('Failed to delete single message', {
                messageId: batch[0].id,
                error: error instanceof Error ? error.message : 'Unknown error'
              });
            }
          } else {
            // Bulk deletion
            try {
              const deleted = await channel.bulkDelete(batch, true);
              deletedCount += deleted.size;
            } catch (error) {
              logger.debug('Failed to bulk delete messages', {
                batchSize: batch.length,
                error: error instanceof Error ? error.message : 'Unknown error'
              });
              
              // Fallback to individual deletion
              for (const msg of batch) {
                try {
                  await msg.delete();
                  deletedCount++;
                } catch {
                  // Message might be too old or already deleted
                }
              }
            }
          }

          // Add delay between batches to avoid rate limits
          if (i + batchSize < deletableMessages.length) {
            await new Promise(resolve => setTimeout(resolve, 1000));
          }
        }

        const endTime = Date.now();
        const duration = endTime - startTime;

        // Log the purge action
        const caseId = ModerationUtils.generateSecureId();
        await database.logModerationAction(
          interaction.guild!.id,
          targetUser?.id || 'BULK',
          moderator.id,
          'PURGE',
          `Purged ${deletedCount} messages`,
          undefined,
          JSON.stringify({
            caseId,
            channel: channel.id,
            filter,
            contains,
            olderThanHours,
            originalAmount: amount,
            actualDeleted: deletedCount,
            duration
          }),
          deletedCount,
          channel.id
        );

        // Create completion embed
        const completionEmbed = new EmbedBuilder()
          .setTitle('✅ Purge Completed')
          .setColor(0x28a745)
          .addFields(
            { name: 'Messages Deleted', value: `${deletedCount}`, inline: true },
            { name: 'Channel', value: `${channel}`, inline: true },
            { name: 'Duration', value: `${Math.round(duration / 1000)}s`, inline: true },
            { name: 'Moderator', value: moderator.user.tag, inline: true },
            { name: 'Case ID', value: caseId, inline: true }
          )
          .setTimestamp();

        if (targetUser) {
          completionEmbed.addFields({ name: 'Target User', value: targetUser.tag, inline: true });
        }

        await interaction.editReply({
          content: null,
          embeds: [completionEmbed],
          components: []
        });

        // Send public notification if not silent
        if (!silent && deletedCount > 0) {
          const publicEmbed = new EmbedBuilder()
            .setTitle('🧹 Messages Purged')
            .setDescription(`${deletedCount} messages were deleted by ${moderator.user.tag}`)
            .setColor(0x17a2b8)
            .setTimestamp();

          const publicMsg = await channel.send({ embeds: [publicEmbed] });
          
          // Auto-delete the notification after 10 seconds
          setTimeout(async () => {
            try {
              await publicMsg.delete();
            } catch {
              // Message might already be deleted
            }
          }, 10000);
        }

        logger.info('Purge executed successfully', {
          moderator: moderator.id,
          guild: interaction.guild!.id,
          channel: channel.id,
          caseId,
          deletedCount,
          requestedAmount: amount,
          targetUser: targetUser?.id,
          filter,
          contains,
          olderThanHours,
          duration
        });

      } catch (error) {
        await interaction.editReply({
          content: '❌ Confirmation timeout. Purge cancelled.',
          components: [],
          embeds: []
        });
      }

    } catch (error) {
      logger.error('Failed to execute purge command', {
        error: error instanceof Error ? error.message : 'Unknown error',
        moderator: moderator.id,
        guild: interaction.guild?.id,
        channel: channel.id,
        amount,
        targetUser: targetUser?.id
      });

      await interaction.editReply({
        content: '❌ An error occurred while executing the purge. Please try again or contact an administrator.'
      });
    }
  },

  cooldown: 10,
};