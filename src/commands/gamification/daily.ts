/**
 * Daily Command
 * Claim daily Lokus Coins reward
 */

import { SlashCommandBuilder, CommandInteraction, EmbedBuilder } from 'discord.js';
import { UserModel } from '../../database/models/user';
import { VirtualEconomy } from '../../services/virtualEconomy';
import { logger } from '../../utils/logger';

export const data = new SlashCommandBuilder()
  .setName('daily')
  .setDescription('Claim your daily Lokus Coins reward');

export async function execute(interaction: CommandInteraction): Promise<void> {
  try {
    await interaction.deferReply();

    const user = await UserModel.getByDiscordId(interaction.user.id);

    if (!user) {
      await interaction.editReply({
        content: 'User not found in the database. Start chatting to gain XP first!'
      });
      return;
    }

    // Attempt to claim daily reward
    const result = await VirtualEconomy.awardDailyCoins(interaction.user.id);

    if (!result.success) {
      if (result.nextClaim) {
        const nextClaimTimestamp = Math.floor(result.nextClaim.getTime() / 1000);

        const embed = new EmbedBuilder()
          .setColor(0xE74C3C)
          .setTitle('⏰ Daily Reward Already Claimed')
          .setDescription(
            `You've already claimed your daily reward!\n\n` +
            `**Next claim available:** <t:${nextClaimTimestamp}:R>`
          )
          .setFooter({ text: 'Come back tomorrow!' });

        await interaction.editReply({ embeds: [embed] });
        return;
      }

      await interaction.editReply({
        content: 'Failed to claim daily reward. Please try again later.'
      });
      return;
    }

    // Success!
    const updatedUser = await UserModel.getByDiscordId(interaction.user.id);
    const newBalance = updatedUser?.coins || user.coins + result.amount!;

    const embed = new EmbedBuilder()
      .setColor(0x00D2D3)
      .setTitle('🎁 Daily Reward Claimed!')
      .setDescription(
        `You've claimed your daily reward!\n\n` +
        `**Reward:** +${result.amount} Lokus Coins\n` +
        `**New Balance:** ${newBalance.toLocaleString()} coins`
      )
      .addFields(
        {
          name: '💡 Tip',
          value: 'Your daily reward increases with your level! Keep being active to earn more.',
          inline: false
        },
        {
          name: '📊 Your Stats',
          value: [
            `**Level:** ${user.level}`,
            `**XP:** ${user.xp.toLocaleString()}`,
            `**Reputation:** ${user.reputation_score.toLocaleString()}`
          ].join('\n'),
          inline: true
        },
        {
          name: '🛒 What to do with coins?',
          value: 'Use `/shop` to browse items you can purchase with your coins!',
          inline: true
        }
      )
      .setFooter({ text: 'Come back in 24 hours for your next reward!' })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } catch (error) {
    logger.error('Error executing daily command:', error);
    await interaction.editReply({
      content: 'An error occurred while claiming your daily reward.'
    });
  }
}
