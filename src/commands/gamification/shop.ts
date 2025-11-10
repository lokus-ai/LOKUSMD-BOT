/**
 * Shop Command
 * Interactive virtual currency store
 */

import {
  SlashCommandBuilder,
  CommandInteraction,
  EmbedBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType
} from 'discord.js';
import { UserModel } from '../../database/models/user';
import { VirtualEconomy, SHOP_ITEMS } from '../../services/virtualEconomy';
import { logger } from '../../utils/logger';

export const data = new SlashCommandBuilder()
  .setName('shop')
  .setDescription('Browse and purchase items from the Lokus Coins shop')
  .addStringOption(option =>
    option
      .setName('category')
      .setDescription('Filter by category')
      .setRequired(false)
      .addChoices(
        { name: 'All Items', value: 'all' },
        { name: 'Custom Roles', value: 'roles' },
        { name: 'Voice Channels', value: 'channels' },
        { name: 'Message Perks', value: 'perks' },
        { name: 'Profile Badges', value: 'badges' }
      )
  );

export async function execute(interaction: CommandInteraction): Promise<void> {
  try {
    await interaction.deferReply();

    const category = (interaction.options.get('category')?.value as string) || 'all';

    // Get user's balance
    const user = await UserModel.getByDiscordId(interaction.user.id);
    if (!user) {
      await interaction.editReply({
        content: 'User not found in the database.'
      });
      return;
    }

    // Filter items by category
    let items = category === 'all'
      ? SHOP_ITEMS
      : SHOP_ITEMS.filter(item => item.category === category);

    // Create shop pages
    const itemsPerPage = 5;
    const totalPages = Math.ceil(items.length / itemsPerPage);
    let currentPage = 0;

    const generateShopEmbed = (page: number) => {
      const start = page * itemsPerPage;
      const end = start + itemsPerPage;
      const pageItems = items.slice(start, end);

      const embed = new EmbedBuilder()
        .setColor(0x6C5CE7)
        .setTitle('🛒 Lokus Coins Shop')
        .setDescription(
          `**Your Balance:** ${user.coins.toLocaleString()} coins\n` +
          `**Category:** ${category === 'all' ? 'All Items' : category.charAt(0).toUpperCase() + category.slice(1)}\n\n` +
          `Browse items and make purchases with your Lokus Coins!`
        );

      pageItems.forEach((item, index) => {
        const canAfford = user.coins >= item.price;
        const levelReq = item.requirementLevel
          ? user.level >= item.requirementLevel
          : true;

        let status = '';
        if (!canAfford) status = '💰 Insufficient coins';
        else if (!levelReq) status = `🔒 Requires level ${item.requirementLevel}`;
        else status = '✅ Available';

        const duration = item.duration ? ` (${item.duration}h)` : '';

        embed.addFields({
          name: `${item.emoji} ${item.name}${duration}`,
          value: [
            item.description,
            `**Price:** ${item.price.toLocaleString()} coins`,
            `**Status:** ${status}`,
            `**ID:** \`${item.id}\``
          ].join('\n'),
          inline: false
        });
      });

      embed.setFooter({
        text: `Page ${page + 1}/${totalPages} • Use /buy <item_id> to purchase`
      });

      return embed;
    };

    const generateButtons = (page: number) => {
      const row = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId('shop_prev')
            .setLabel('Previous')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page === 0),
          new ButtonBuilder()
            .setCustomId('shop_next')
            .setLabel('Next')
            .setStyle(ButtonStyle.Secondary)
            .setDisabled(page === totalPages - 1),
          new ButtonBuilder()
            .setCustomId('shop_refresh')
            .setLabel('Refresh')
            .setStyle(ButtonStyle.Primary)
            .setEmoji('🔄')
        );

      return row;
    };

    const message = await interaction.editReply({
      embeds: [generateShopEmbed(currentPage)],
      components: totalPages > 1 ? [generateButtons(currentPage)] : []
    });

    if (totalPages <= 1) return;

    // Create collector for button interactions
    const collector = message.createMessageComponentCollector({
      componentType: ComponentType.Button,
      time: 300000 // 5 minutes
    });

    collector.on('collect', async (buttonInteraction) => {
      if (buttonInteraction.user.id !== interaction.user.id) {
        await buttonInteraction.reply({
          content: 'This shop belongs to someone else!',
          ephemeral: true
        });
        return;
      }

      if (buttonInteraction.customId === 'shop_prev') {
        currentPage = Math.max(0, currentPage - 1);
      } else if (buttonInteraction.customId === 'shop_next') {
        currentPage = Math.min(totalPages - 1, currentPage + 1);
      } else if (buttonInteraction.customId === 'shop_refresh') {
        // Refresh user balance
        const updatedUser = await UserModel.getByDiscordId(interaction.user.id);
        if (updatedUser) {
          user.coins = updatedUser.coins;
        }
      }

      await buttonInteraction.update({
        embeds: [generateShopEmbed(currentPage)],
        components: [generateButtons(currentPage)]
      });
    });

    collector.on('end', () => {
      interaction.editReply({
        components: []
      }).catch(() => {});
    });
  } catch (error) {
    logger.error('Error executing shop command:', error);
    await interaction.editReply({
      content: 'An error occurred while loading the shop.'
    });
  }
}
