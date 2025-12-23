import {
  SlashCommandBuilder,
  CommandInteraction,
  EmbedBuilder,
} from 'discord.js';
import { expertRecognition } from '../../services/expertRecognition';
import logger from '../../utils/logger';

export default {
  data: new SlashCommandBuilder()
    .setName('forum-experts')
    .setDescription('View the list of forum experts and their achievements')
    .addIntegerOption((option) =>
      option
        .setName('limit')
        .setDescription('Number of experts to display (default: 10)')
        .setRequired(false)
        .setMinValue(5)
        .setMaxValue(25)
    ),

  async execute(interaction: CommandInteraction) {
    try {
      await interaction.deferReply();

      const limit = (interaction.options.get('limit')?.value as number) || 10;

      // Get all experts
      const experts = await expertRecognition.getAllExperts(limit);

      if (experts.length === 0) {
        const noExpertsEmbed = new EmbedBuilder()
          .setColor(0xf39c12)
          .setTitle('🎖️ Forum Experts')
          .setDescription(
            'No experts yet! Be the first to earn expert status by:\n\n' +
              '• Providing 50+ helpful solutions\n' +
              '• Maintaining 90%+ positive feedback\n' +
              '• Being active for 3+ months\n' +
              '• Demonstrating deep product knowledge'
          )
          .setTimestamp();

        await interaction.editReply({ embeds: [noExpertsEmbed] });
        return;
      }

      // Create expert list
      const expertList = experts
        .slice(0, limit)
        .map((expert, index) => {
          const medal =
            index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '🎖️';
          return `${medal} **${expert.username}**
• Solutions: ${expert.solutionsCount} | Posts: ${expert.totalPosts}
• Quality Score: ${expert.averageQualityScore}/100
• Feedback Rate: ${expert.positiveFeedbackRate}%
• Badges: ${expert.badges.length}`;
        })
        .join('\n\n');

      const embed = new EmbedBuilder()
        .setColor(0xffd700) // Gold
        .setTitle('🎖️ Forum Experts Leaderboard')
        .setDescription(
          `Our top ${experts.length} community experts who have demonstrated exceptional knowledge and helpfulness.\n\n${expertList}`
        )
        .addFields({
          name: '📊 Expert Requirements',
          value:
            '• 50+ solutions marked\n' +
            '• 90%+ positive feedback rating\n' +
            '• 3+ months active\n' +
            '• Deep product knowledge',
          inline: false,
        })
        .setFooter({
          text: `Showing ${experts.length} of ${experts.length} experts | Requested by ${interaction.user.tag}`,
          iconURL: interaction.user.displayAvatarURL(),
        })
        .setTimestamp();

      // Add expert benefits
      embed.addFields({
        name: '🏆 Expert Benefits',
        value:
          '• **🎖️ Expert** role with special gold color\n' +
          '• Access to exclusive **#expert-lounge**\n' +
          '• Priority in Discord events\n' +
          '• Direct line to development team\n' +
          '• Special badge on profile',
        inline: false,
      });

      await interaction.editReply({ embeds: [embed] });

      logger.info('Experts list viewed', {
        requestedBy: interaction.user.id,
        expertsCount: experts.length,
        limit,
      });
    } catch (error) {
      logger.error('Error fetching experts list:', error);

      const errorEmbed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('❌ Error')
        .setDescription(
          'An error occurred while fetching the experts list. Please try again.'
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
