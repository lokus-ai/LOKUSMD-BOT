import {
  SlashCommandBuilder,
  CommandInteraction,
  EmbedBuilder,
} from 'discord.js';
import { forumService } from '../../services/forumService';
import { expertRecognition } from '../../services/expertRecognition';
import { UserModel } from '../../database/models/user';
import logger from '../../utils/logger';

export default {
  data: new SlashCommandBuilder()
    .setName('forum-stats')
    .setDescription('View your forum statistics and progress')
    .addUserOption((option) =>
      option
        .setName('user')
        .setDescription('User to check stats for (defaults to yourself)')
        .setRequired(false)
    ),

  async execute(interaction: CommandInteraction) {
    try {
      await interaction.deferReply();

      const targetUser =
        interaction.options.get('user')?.user || interaction.user;

      // Get user from database
      const dbUser = await UserModel.getByDiscordId(targetUser.id);

      if (!dbUser) {
        const noUserEmbed = new EmbedBuilder()
          .setColor(0xf39c12)
          .setTitle('ℹ️ No Data Found')
          .setDescription(
            `${targetUser.username} hasn't created any forum posts yet.`
          )
          .setTimestamp();

        await interaction.editReply({ embeds: [noUserEmbed] });
        return;
      }

      // Get forum stats
      const stats = await forumService.getUserStats(dbUser.id);

      // Get expert stats
      const expertStats = await expertRecognition.getUserExpertStats(dbUser.id);

      // Check expert eligibility
      const eligibility = await expertRecognition.checkExpertEligibility(
        dbUser.id
      );

      // Determine quality tier
      const qualityTier = forumService.getQualityTier(stats.averageQuality);

      const embed = new EmbedBuilder()
        .setColor(expertStats?.isExpert ? 0xffd700 : 0x3498db)
        .setTitle(
          `${expertStats?.isExpert ? '🎖️' : '📊'} Forum Statistics - ${targetUser.username}`
        )
        .setThumbnail(targetUser.displayAvatarURL())
        .addFields(
          {
            name: '📝 Post Statistics',
            value: `
• **Total Posts**: ${stats.totalPosts}
• **Solutions**: ${stats.solutionCount}
• **Helpful Marks**: ${stats.helpfulCount}
            `.trim(),
            inline: true,
          },
          {
            name: '👁️ Engagement',
            value: `
• **Total Views**: ${stats.totalViews}
• **Total Replies**: ${stats.totalReplies}
• **Avg. Views/Post**: ${stats.totalPosts > 0 ? Math.round(stats.totalViews / stats.totalPosts) : 0}
            `.trim(),
            inline: true,
          },
          {
            name: '⭐ Quality',
            value: `
• **Average Score**: ${qualityTier.emoji} ${stats.averageQuality}/100
• **Tier**: ${qualityTier.description}
            `.trim(),
            inline: true,
          }
        )
        .setTimestamp();

      // Add expert status
      if (expertStats?.isExpert) {
        embed.addFields({
          name: '🎖️ Expert Status',
          value: `
• **Status**: Expert ✅
• **Badges**: ${expertStats.badges.length}
• **Positive Feedback**: ${expertStats.positiveFeedbackRate}%
• **Months Active**: ${expertStats.monthsActive}
          `.trim(),
          inline: false,
        });
      } else {
        // Show progress toward expert status
        const criteriaProgress = [
          `Solutions: ${eligibility.criteria.solutionsCount.current}/${eligibility.criteria.solutionsCount.required} ${eligibility.criteria.solutionsCount.met ? '✅' : '❌'}`,
          `Feedback Rate: ${eligibility.criteria.positiveFeedbackRate.current}%/${eligibility.criteria.positiveFeedbackRate.required}% ${eligibility.criteria.positiveFeedbackRate.met ? '✅' : '❌'}`,
          `Months Active: ${eligibility.criteria.monthsActive.current}/${eligibility.criteria.monthsActive.required} ${eligibility.criteria.monthsActive.met ? '✅' : '❌'}`,
          `Total Posts: ${eligibility.criteria.minimumPosts.current}/${eligibility.criteria.minimumPosts.required} ${eligibility.criteria.minimumPosts.met ? '✅' : '❌'}`,
        ];

        embed.addFields({
          name: '🎯 Progress to Expert Status',
          value: criteriaProgress.join('\n'),
          inline: false,
        });

        // Calculate completion percentage
        const metCriteria = Object.values(eligibility.criteria).filter(
          (c) => c.met
        ).length;
        const totalCriteria = Object.keys(eligibility.criteria).length;
        const completionPercentage = Math.round(
          (metCriteria / totalCriteria) * 100
        );

        embed.addFields({
          name: '📊 Overall Progress',
          value: `${completionPercentage}% complete (${metCriteria}/${totalCriteria} criteria met)`,
          inline: false,
        });
      }

      // Add user level and XP
      embed.addFields({
        name: '🎮 Community Level',
        value: `
• **Level**: ${dbUser.level}
• **XP**: ${dbUser.xp}
• **Reputation**: ${dbUser.reputation_score}
• **Coins**: ${dbUser.coins}
        `.trim(),
        inline: false,
      });

      embed.setFooter({
        text: `User ID: ${dbUser.id} | Requested by ${interaction.user.tag}`,
        iconURL: interaction.user.displayAvatarURL(),
      });

      await interaction.editReply({ embeds: [embed] });

      logger.info('Forum stats viewed', {
        targetUserId: dbUser.id,
        requestedBy: interaction.user.id,
        isExpert: expertStats?.isExpert,
      });
    } catch (error) {
      logger.error('Error fetching forum stats:', error);

      const errorEmbed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('❌ Error')
        .setDescription(
          'An error occurred while fetching forum statistics. Please try again.'
        )
        .setTimestamp();

      if (interaction.deferred) {
        await interaction.editReply({ embeds: [errorEmbed] });
      } else {
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
      }
    }
  },

  cooldown: 10,
};
