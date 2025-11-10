/**
 * Leaderboard Command
 * Display top users by XP, coins, or reputation
 */

import { SlashCommandBuilder, CommandInteraction, EmbedBuilder } from 'discord.js';
import { GamificationService } from '../../services/gamificationService';
import { VirtualEconomy } from '../../services/virtualEconomy';
import { UserModel } from '../../database/models/user';
import { logger } from '../../utils/logger';

export const data = new SlashCommandBuilder()
  .setName('leaderboard')
  .setDescription('View the server leaderboard')
  .addStringOption(option =>
    option
      .setName('type')
      .setDescription('Type of leaderboard to view')
      .setRequired(false)
      .addChoices(
        { name: 'XP & Levels', value: 'xp' },
        { name: 'Coins', value: 'coins' },
        { name: 'Reputation', value: 'reputation' }
      )
  )
  .addIntegerOption(option =>
    option
      .setName('limit')
      .setDescription('Number of users to display (default: 10)')
      .setRequired(false)
      .setMinValue(5)
      .setMaxValue(25)
  );

export async function execute(interaction: CommandInteraction): Promise<void> {
  try {
    await interaction.deferReply();

    const type = (interaction.options.get('type')?.value as string) || 'xp';
    const limit = (interaction.options.get('limit')?.value as number) || 10;

    let leaderboard;
    let title: string;
    let emoji: string;
    let valueField: string;

    switch (type) {
      case 'xp':
        leaderboard = await GamificationService.getLeaderboard('xp', limit);
        title = 'XP & Levels Leaderboard';
        emoji = '⭐';
        valueField = 'xp_level';
        break;

      case 'coins':
        leaderboard = await GamificationService.getLeaderboard('coins', limit);
        title = 'Lokus Coins Leaderboard';
        emoji = '💰';
        valueField = 'coins';
        break;

      case 'reputation':
        leaderboard = await GamificationService.getLeaderboard('reputation', limit);
        title = 'Reputation Leaderboard';
        emoji = '🏆';
        valueField = 'reputation';
        break;

      default:
        leaderboard = await GamificationService.getLeaderboard('xp', limit);
        title = 'XP & Levels Leaderboard';
        emoji = '⭐';
        valueField = 'xp_level';
    }

    if (!leaderboard || leaderboard.length === 0) {
      await interaction.editReply({
        content: 'No users found on the leaderboard.'
      });
      return;
    }

    // Create leaderboard description
    const description = leaderboard.map((entry, index) => {
      const { user, rank } = entry;
      let medal = '';

      if (rank === 1) medal = '🥇';
      else if (rank === 2) medal = '🥈';
      else if (rank === 3) medal = '🥉';
      else medal = `**${rank}.**`;

      let value: string;

      switch (valueField) {
        case 'xp_level':
          value = `Level ${user.level} • ${user.xp.toLocaleString()} XP`;
          break;
        case 'coins':
          value = `${user.coins.toLocaleString()} coins`;
          break;
        case 'reputation':
          value = `${user.reputation_score.toLocaleString()} reputation`;
          break;
        default:
          value = '';
      }

      return `${medal} **${user.username}** • ${value}`;
    }).join('\n');

    // Get requesting user's position
    let userPosition = '';
    if (interaction.user) {
      const requestingUser = await UserModel.getByDiscordId(interaction.user.id);
      if (requestingUser) {
        const userRank = await GamificationService.getUserRank(requestingUser.id);

        let userValue: string;
        switch (valueField) {
          case 'xp_level':
            userValue = `Level ${requestingUser.level} • ${requestingUser.xp.toLocaleString()} XP`;
            break;
          case 'coins':
            userValue = `${requestingUser.coins.toLocaleString()} coins`;
            break;
          case 'reputation':
            userValue = `${requestingUser.reputation_score.toLocaleString()} reputation`;
            break;
          default:
            userValue = '';
        }

        userPosition = `\n\n**Your Position:** #${userRank} • ${userValue}`;
      }
    }

    const embed = new EmbedBuilder()
      .setColor(0x6C5CE7)
      .setTitle(`${emoji} ${title}`)
      .setDescription(description + userPosition)
      .setFooter({
        text: `Showing top ${leaderboard.length} users • Use /level to view your stats`
      })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } catch (error) {
    logger.error('Error executing leaderboard command:', error);
    await interaction.editReply({
      content: 'An error occurred while fetching the leaderboard.'
    });
  }
}
