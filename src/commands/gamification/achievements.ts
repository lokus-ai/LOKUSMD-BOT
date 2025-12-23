/**
 * Achievements Command
 * Display user's unlocked achievements and progress
 */

import {
  SlashCommandBuilder,
  CommandInteraction,
  EmbedBuilder,
  User as DiscordUser,
  ActionRowBuilder,
  StringSelectMenuBuilder
} from 'discord.js';
import { UserModel } from '../../database/models/user';
import { AchievementSystem, ACHIEVEMENT_DEFINITIONS } from '../../services/achievementSystem';
import { logger } from '../../utils/logger';

export const data = new SlashCommandBuilder()
  .setName('achievements')
  .setDescription('View your achievements and progress')
  .addUserOption(option =>
    option
      .setName('user')
      .setDescription('User to check (leave empty for yourself)')
      .setRequired(false)
  )
  .addStringOption(option =>
    option
      .setName('category')
      .setDescription('Filter by category')
      .setRequired(false)
      .addChoices(
        { name: 'All Categories', value: 'all' },
        { name: 'Social', value: 'social' },
        { name: 'Helpful', value: 'helpful' },
        { name: 'Milestone', value: 'milestone' },
        { name: 'Special', value: 'special' }
      )
  );

export async function execute(interaction: CommandInteraction): Promise<void> {
  try {
    await interaction.deferReply();

    const targetUser = (interaction.options.get('user')?.user as DiscordUser) || interaction.user;
    const category = (interaction.options.get('category')?.value as string) || 'all';

    // Get user from database
    const user = await UserModel.getByDiscordId(targetUser.id);

    if (!user) {
      await interaction.editReply({
        content: 'User not found in the database.'
      });
      return;
    }

    // Get user's achievements
    const userAchievements = await AchievementSystem.getUserAchievements(user.id);

    // Filter achievements by category
    let achievements = ACHIEVEMENT_DEFINITIONS;
    if (category !== 'all') {
      achievements = achievements.filter(a => a.category === category);
    }

    // Count completed achievements
    const completed = userAchievements.filter(ua =>
      achievements.some(a => a.key === ua.achievement.achievement_key)
    ).length;

    const total = achievements.length;
    const completionRate = Math.floor((completed / total) * 100);

    // Create embed with achievement categories
    const embed = new EmbedBuilder()
      .setColor(0x6C5CE7)
      .setAuthor({
        name: `${targetUser.username}'s Achievements`,
        iconURL: targetUser.displayAvatarURL()
      })
      .setDescription(
        `**Progress:** ${completed}/${total} (${completionRate}%)\n` +
        `**Category:** ${category === 'all' ? 'All Categories' : category.charAt(0).toUpperCase() + category.slice(1)}`
      );

    // Group achievements by category
    const categories = ['social', 'helpful', 'milestone', 'special'];

    for (const cat of categories) {
      if (category !== 'all' && category !== cat) continue;

      const catAchievements = achievements.filter(a => a.category === cat);
      const catCompleted = userAchievements.filter(ua =>
        catAchievements.some(a => a.key === ua.achievement.achievement_key)
      );

      if (catAchievements.length === 0) continue;

      const catEmoji = cat === 'social' ? '🗣️' :
                       cat === 'helpful' ? '🤝' :
                       cat === 'milestone' ? '🏆' : '🎯';

      // Show top 5 achievements from this category
      const achievementList = catAchievements.slice(0, 5).map(achievement => {
        const unlocked = catCompleted.some(ua => ua.achievement.achievement_key === achievement.key);
        const status = unlocked ? '✅' : '🔒';

        const rarityEmoji = achievement.rarity === 'legendary' ? '👑' :
                           achievement.rarity === 'epic' ? '💎' :
                           achievement.rarity === 'rare' ? '⭐' :
                           achievement.rarity === 'uncommon' ? '🔷' : '⚪';

        return `${status} ${achievement.iconEmoji} **${achievement.name}** ${rarityEmoji}\n${achievement.description}`;
      }).join('\n\n');

      embed.addFields({
        name: `${catEmoji} ${cat.charAt(0).toUpperCase() + cat.slice(1)} (${catCompleted.length}/${catAchievements.length})`,
        value: achievementList || 'No achievements in this category',
        inline: false
      });
    }

    // Add recently unlocked achievements
    if (userAchievements.length > 0) {
      const recent = userAchievements.slice(0, 3);
      const recentList = recent.map(ua => {
        const def = ACHIEVEMENT_DEFINITIONS.find(a => a.key === ua.achievement.achievement_key);
        if (!def) return '';

        const date = new Date(ua.completed_at!);
        return `${def.iconEmoji} **${def.name}** - <t:${Math.floor(date.getTime() / 1000)}:R>`;
      }).join('\n');

      embed.addFields({
        name: '🎉 Recently Unlocked',
        value: recentList || 'No recent achievements',
        inline: false
      });
    }

    // Calculate total rewards earned
    const totalXP = userAchievements.reduce((sum, ua) => {
      const def = ACHIEVEMENT_DEFINITIONS.find(a => a.key === ua.achievement.achievement_key);
      return sum + (def?.xpReward || 0);
    }, 0);

    const totalCoins = userAchievements.reduce((sum, ua) => {
      const def = ACHIEVEMENT_DEFINITIONS.find(a => a.key === ua.achievement.achievement_key);
      return sum + (def?.coinReward || 0);
    }, 0);

    embed.setFooter({
      text: `Total Rewards Earned: ${totalXP.toLocaleString()} XP • ${totalCoins.toLocaleString()} Coins`
    })
    .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } catch (error) {
    logger.error('Error executing achievements command:', error);
    await interaction.editReply({
      content: 'An error occurred while fetching achievements.'
    });
  }
}
