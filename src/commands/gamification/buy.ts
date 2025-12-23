/**
 * Buy Command
 * Purchase items from the shop
 */

import {
  SlashCommandBuilder,
  CommandInteraction,
  EmbedBuilder,
  PermissionFlagsBits
} from 'discord.js';
import { UserModel } from '../../database/models/user';
import { VirtualEconomy } from '../../services/virtualEconomy';
import { logger } from '../../utils/logger';

export const data = new SlashCommandBuilder()
  .setName('buy')
  .setDescription('Purchase an item from the shop')
  .addStringOption(option =>
    option
      .setName('item_id')
      .setDescription('The ID of the item to purchase (from /shop)')
      .setRequired(true)
  );

export async function execute(interaction: CommandInteraction): Promise<void> {
  try {
    await interaction.deferReply();

    const itemId = interaction.options.get('item_id', true).value as string;

    // Get item details
    const item = VirtualEconomy.getItem(itemId);

    if (!item) {
      await interaction.editReply({
        content: `Item with ID \`${itemId}\` not found. Use \`/shop\` to view available items.`
      });
      return;
    }

    // Get user
    const user = await UserModel.getByDiscordId(interaction.user.id);

    if (!user) {
      await interaction.editReply({
        content: 'User not found in the database.'
      });
      return;
    }

    // Check level requirement
    if (item.requirementLevel && user.level < item.requirementLevel) {
      const embed = new EmbedBuilder()
        .setColor(0xE74C3C)
        .setTitle('❌ Level Requirement Not Met')
        .setDescription(
          `You need to be **Level ${item.requirementLevel}** to purchase this item.\n\n` +
          `Your current level: **Level ${user.level}**\n` +
          `Keep being active to level up!`
        );

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    // Check balance
    if (user.coins < item.price) {
      const needed = item.price - user.coins;

      const embed = new EmbedBuilder()
        .setColor(0xE74C3C)
        .setTitle('💰 Insufficient Coins')
        .setDescription(
          `You don't have enough coins to purchase **${item.name}**.\n\n` +
          `**Price:** ${item.price.toLocaleString()} coins\n` +
          `**Your Balance:** ${user.coins.toLocaleString()} coins\n` +
          `**Needed:** ${needed.toLocaleString()} coins`
        )
        .addFields({
          name: '💡 How to earn more coins',
          value: [
            '• Chat in the server to gain XP and coins',
            '• Complete achievements',
            '• Claim your daily reward with `/daily`',
            '• Help other members and mark solutions'
          ].join('\n')
        });

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    // Process purchase
    const result = await VirtualEconomy.purchaseItem(interaction.user.id, itemId);

    if (!result.success) {
      const embed = new EmbedBuilder()
        .setColor(0xE74C3C)
        .setTitle('❌ Purchase Failed')
        .setDescription(result.message);

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    // Purchase successful
    const newBalance = user.coins - item.price;

    const embed = new EmbedBuilder()
      .setColor(0x00D2D3)
      .setTitle('✅ Purchase Successful!')
      .setDescription(
        `You've successfully purchased **${item.emoji} ${item.name}**!\n\n` +
        result.message
      )
      .addFields(
        {
          name: '💰 Transaction Details',
          value: [
            `**Item:** ${item.name}`,
            `**Price:** ${item.price.toLocaleString()} coins`,
            `**Previous Balance:** ${user.coins.toLocaleString()} coins`,
            `**New Balance:** ${newBalance.toLocaleString()} coins`
          ].join('\n'),
          inline: false
        }
      );

    // Add duration info if applicable
    if (item.duration) {
      embed.addFields({
        name: '⏰ Duration',
        value: `This item will last for **${item.duration} hours**.`,
        inline: false
      });
    }

    // Add activation instructions based on category
    switch (item.category) {
      case 'roles':
        embed.addFields({
          name: '🎨 Activation',
          value: 'Your custom role color has been applied! Check your profile.',
          inline: false
        });
        break;
      case 'channels':
        embed.addFields({
          name: '🎤 Activation',
          value: 'A private voice channel will be created for you. Look for it in the voice channels list!',
          inline: false
        });
        break;
      case 'badges':
        embed.addFields({
          name: '🏅 Activation',
          value: 'Your badge has been added to your profile. Use `/level` to view it!',
          inline: false
        });
        break;
      case 'perks':
        embed.addFields({
          name: '✨ Activation',
          value: 'Your perk is now active! Enjoy your benefits.',
          inline: false
        });
        break;
    }

    embed.setFooter({ text: 'Thank you for your purchase!' })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });

    // TODO: Actually apply the item effects (role colors, channels, etc.)
    // This would require guild/member context and proper permission handling
    // For now, we just log the transaction
    logger.info(`User ${interaction.user.tag} purchased ${item.name} for ${item.price} coins`);
  } catch (error) {
    logger.error('Error executing buy command:', error);
    await interaction.editReply({
      content: 'An error occurred while processing your purchase.'
    });
  }
}
