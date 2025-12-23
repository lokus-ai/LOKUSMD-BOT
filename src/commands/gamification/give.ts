/**
 * Give Command
 * Gift coins to another user or manage coins (moderator only)
 */

import {
  SlashCommandBuilder,
  CommandInteraction,
  EmbedBuilder,
  PermissionFlagsBits,
  User as DiscordUser
} from 'discord.js';
import { UserModel } from '../../database/models/user';
import { VirtualEconomy } from '../../services/virtualEconomy';
import { logger } from '../../utils/logger';

export const data = new SlashCommandBuilder()
  .setName('give')
  .setDescription('Give coins to another user or manage coins (moderator only)')
  .addSubcommand(subcommand =>
    subcommand
      .setName('user')
      .setDescription('Give coins to another user')
      .addUserOption(option =>
        option
          .setName('recipient')
          .setDescription('User to give coins to')
          .setRequired(true)
      )
      .addIntegerOption(option =>
        option
          .setName('amount')
          .setDescription('Amount of coins to give')
          .setRequired(true)
          .setMinValue(1)
      )
      .addStringOption(option =>
        option
          .setName('reason')
          .setDescription('Reason for giving coins (optional)')
          .setRequired(false)
      )
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('add')
      .setDescription('Add coins to a user (Moderator only)')
      .addUserOption(option =>
        option
          .setName('user')
          .setDescription('User to give coins to')
          .setRequired(true)
      )
      .addIntegerOption(option =>
        option
          .setName('amount')
          .setDescription('Amount of coins to add')
          .setRequired(true)
          .setMinValue(1)
      )
      .addStringOption(option =>
        option
          .setName('reason')
          .setDescription('Reason for adding coins')
          .setRequired(false)
      )
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('remove')
      .setDescription('Remove coins from a user (Moderator only)')
      .addUserOption(option =>
        option
          .setName('user')
          .setDescription('User to remove coins from')
          .setRequired(true)
      )
      .addIntegerOption(option =>
        option
          .setName('amount')
          .setDescription('Amount of coins to remove')
          .setRequired(true)
          .setMinValue(1)
      )
      .addStringOption(option =>
        option
          .setName('reason')
          .setDescription('Reason for removing coins')
          .setRequired(false)
      )
  );

export async function execute(interaction: CommandInteraction): Promise<void> {
  try {
    await interaction.deferReply();

    const subcommand = interaction.options.data[0]?.name;

    if (subcommand === 'user') {
      await handleUserGive(interaction);
    } else if (subcommand === 'add') {
      await handleModeratorAdd(interaction);
    } else if (subcommand === 'remove') {
      await handleModeratorRemove(interaction);
    }
  } catch (error) {
    logger.error('Error executing give command:', error);
    await interaction.editReply({
      content: 'An error occurred while processing the transaction.'
    });
  }
}

async function handleUserGive(interaction: CommandInteraction): Promise<void> {
  const recipient = interaction.options.get('recipient', true).user as DiscordUser;
  const amount = interaction.options.get('amount', true).value as number;
  const reason = (interaction.options.get('reason')?.value as string) || 'Gift';

  // Can't give to yourself
  if (recipient.id === interaction.user.id) {
    await interaction.editReply({
      content: 'You cannot give coins to yourself!'
    });
    return;
  }

  // Can't give to bots
  if (recipient.bot) {
    await interaction.editReply({
      content: 'You cannot give coins to bots!'
    });
    return;
  }

  // Get sender balance
  const sender = await UserModel.getByDiscordId(interaction.user.id);
  if (!sender) {
    await interaction.editReply({
      content: 'You are not registered in the database.'
    });
    return;
  }

  // Check if sender has enough coins
  if (sender.coins < amount) {
    await interaction.editReply({
      content: `You don't have enough coins! Your balance: ${sender.coins.toLocaleString()} coins.`
    });
    return;
  }

  // Check if recipient exists
  const recipientUser = await UserModel.getByDiscordId(recipient.id);
  if (!recipientUser) {
    await interaction.editReply({
      content: 'Recipient not found in the database. They need to chat first!'
    });
    return;
  }

  // Transfer coins
  const success = await VirtualEconomy.transferCoins(
    interaction.user.id,
    recipient.id,
    amount,
    reason
  );

  if (!success) {
    await interaction.editReply({
      content: 'Failed to transfer coins. Please try again.'
    });
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(0x00D2D3)
    .setTitle('💝 Coins Transferred!')
    .setDescription(
      `Successfully transferred **${amount.toLocaleString()} coins** to ${recipient}!`
    )
    .addFields(
      {
        name: '📤 Sender',
        value: `${interaction.user}\nNew Balance: ${(sender.coins - amount).toLocaleString()} coins`,
        inline: true
      },
      {
        name: '📥 Recipient',
        value: `${recipient}\nNew Balance: ${(recipientUser.coins + amount).toLocaleString()} coins`,
        inline: true
      },
      {
        name: '💬 Reason',
        value: reason,
        inline: false
      }
    )
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });

  // Try to notify recipient
  try {
    await recipient.send(
      `${interaction.user.tag} has sent you **${amount.toLocaleString()} Lokus Coins**!\n` +
      `Reason: ${reason}\n\n` +
      `Your new balance: ${(recipientUser.coins + amount).toLocaleString()} coins`
    );
  } catch (error) {
    // Ignore if can't send DM
  }
}

async function handleModeratorAdd(interaction: CommandInteraction): Promise<void> {
  // Check permissions
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    await interaction.editReply({
      content: 'You need the "Manage Server" permission to use this command.'
    });
    return;
  }

  const targetUser = interaction.options.get('user', true).user as DiscordUser;
  const amount = interaction.options.get('amount', true).value as number;
  const reason = (interaction.options.get('reason')?.value as string) || 'Moderator reward';

  // Check if target exists
  const user = await UserModel.getByDiscordId(targetUser.id);
  if (!user) {
    await interaction.editReply({
      content: 'User not found in the database.'
    });
    return;
  }

  // Add coins
  const success = await VirtualEconomy.addCoins(
    targetUser.id,
    amount,
    `Admin: ${reason}`,
    { admin_id: interaction.user.id }
  );

  if (!success) {
    await interaction.editReply({
      content: 'Failed to add coins. Please try again.'
    });
    return;
  }

  const newBalance = user.coins + amount;

  const embed = new EmbedBuilder()
    .setColor(0x00D2D3)
    .setTitle('✅ Coins Added')
    .setDescription(
      `Successfully added **${amount.toLocaleString()} coins** to ${targetUser}!`
    )
    .addFields(
      {
        name: '👤 User',
        value: `${targetUser}\nNew Balance: ${newBalance.toLocaleString()} coins`,
        inline: true
      },
      {
        name: '⚙️ Moderator',
        value: interaction.user.toString(),
        inline: true
      },
      {
        name: '💬 Reason',
        value: reason,
        inline: false
      }
    )
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });

  logger.info(`Moderator ${interaction.user.tag} added ${amount} coins to ${targetUser.tag}`);
}

async function handleModeratorRemove(interaction: CommandInteraction): Promise<void> {
  // Check permissions
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    await interaction.editReply({
      content: 'You need the "Manage Server" permission to use this command.'
    });
    return;
  }

  const targetUser = interaction.options.get('user', true).user as DiscordUser;
  const amount = interaction.options.get('amount', true).value as number;
  const reason = (interaction.options.get('reason')?.value as string) || 'Moderator action';

  // Check if target exists
  const user = await UserModel.getByDiscordId(targetUser.id);
  if (!user) {
    await interaction.editReply({
      content: 'User not found in the database.'
    });
    return;
  }

  // Check if user has enough coins
  if (user.coins < amount) {
    await interaction.editReply({
      content: `User only has ${user.coins.toLocaleString()} coins. Cannot remove ${amount.toLocaleString()} coins.`
    });
    return;
  }

  // Remove coins
  const success = await VirtualEconomy.deductCoins(
    targetUser.id,
    amount,
    `Admin: ${reason}`,
    { admin_id: interaction.user.id }
  );

  if (!success) {
    await interaction.editReply({
      content: 'Failed to remove coins. Please try again.'
    });
    return;
  }

  const newBalance = user.coins - amount;

  const embed = new EmbedBuilder()
    .setColor(0xE74C3C)
    .setTitle('🔻 Coins Removed')
    .setDescription(
      `Successfully removed **${amount.toLocaleString()} coins** from ${targetUser}!`
    )
    .addFields(
      {
        name: '👤 User',
        value: `${targetUser}\nNew Balance: ${newBalance.toLocaleString()} coins`,
        inline: true
      },
      {
        name: '⚙️ Moderator',
        value: interaction.user.toString(),
        inline: true
      },
      {
        name: '💬 Reason',
        value: reason,
        inline: false
      }
    )
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });

  logger.info(`Moderator ${interaction.user.tag} removed ${amount} coins from ${targetUser.tag}`);
}
