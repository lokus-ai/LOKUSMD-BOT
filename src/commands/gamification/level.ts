/**
 * Level Command
 * Display user's XP, level, and progression
 */

import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, User as DiscordUser } from 'discord.js';
import { UserModel } from '../../database/models/user';
import { GamificationService } from '../../services/gamificationService';
import { UserProgressionService } from '../../services/userProgressionService';
import { logger } from '../../utils/logger';

export const data = new SlashCommandBuilder()
  .setName('level')
  .setDescription('View your level and XP progress')
  .addUserOption(option =>
    option
      .setName('user')
      .setDescription('User to check (leave empty for yourself)')
      .setRequired(false)
  );

export async function execute(interaction: CommandInteraction): Promise<void> {
  try {
    await interaction.deferReply();

    const targetUser = (interaction.options.get('user')?.user as DiscordUser) || interaction.user;

    // Get user from database
    const user = await UserModel.getByDiscordId(targetUser.id);

    if (!user) {
      await interaction.editReply({
        content: 'User not found in the database. Start chatting to gain XP!'
      });
      return;
    }

    // Calculate level progress
    const progress = GamificationService.calculateLevelProgress(user.xp);
    const rank = await GamificationService.getUserRank(user.id);

    // Get progression stats
    const progressionStats = UserProgressionService.getProgressionStats(user);

    // Create progress bar
    const progressBarLength = 20;
    const filledBars = Math.floor((progress.progressPercent / 100) * progressBarLength);
    const emptyBars = progressBarLength - filledBars;
    const progressBar = '█'.repeat(filledBars) + '░'.repeat(emptyBars);

    // Create embed
    const embed = new EmbedBuilder()
      .setColor(progressionStats.currentRole?.color || 0x6C5CE7)
      .setAuthor({
        name: `${targetUser.username}'s Level & Progress`,
        iconURL: targetUser.displayAvatarURL()
      })
      .setDescription(`${progressionStats.currentRole?.emoji || '🌱'} **${progressionStats.currentRole?.name || 'New Member'}**`)
      .addFields(
        {
          name: '📊 Level Information',
          value: [
            `**Level:** ${progress.currentLevel}`,
            `**XP:** ${user.xp.toLocaleString()} / ${progress.nextLevelXP.toLocaleString()}`,
            `**Rank:** #${rank}`
          ].join('\n'),
          inline: true
        },
        {
          name: '🎯 Progress to Level ' + progress.nextLevel,
          value: [
            `**Progress:** ${progress.progressPercent}%`,
            `${progressBar}`,
            `**Needed:** ${(progress.nextLevelXP - user.xp).toLocaleString()} XP`
          ].join('\n'),
          inline: true
        },
        {
          name: '💰 Currency',
          value: [
            `**Coins:** ${user.coins.toLocaleString()}`,
            `**Reputation:** ${user.reputation_score.toLocaleString()}`
          ].join('\n'),
          inline: true
        },
        {
          name: '📈 Activity Stats',
          value: [
            `**Messages:** ${user.total_messages.toLocaleString()}`,
            `**Helpful Messages:** ${user.helpful_messages.toLocaleString()}`,
            `**Solutions Marked:** ${user.solutions_marked.toLocaleString()}`,
            `**Voice Time:** ${Math.floor(user.voice_minutes / 60)}h ${user.voice_minutes % 60}m`
          ].join('\n'),
          inline: false
        }
      )
      .setFooter({
        text: progressionStats.nextRole
          ? `Next role: ${progressionStats.nextRole.emoji} ${progressionStats.nextRole.name} at ${progressionStats.nextRole.minXP.toLocaleString()} XP`
          : 'You have reached the highest role!'
      })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } catch (error) {
    logger.error('Error executing level command:', error);
    await interaction.editReply({
      content: 'An error occurred while fetching level information.'
    });
  }
}
