import {
  SlashCommandBuilder,
  CommandInteraction,
  EmbedBuilder,
} from 'discord.js';
import { forumService } from '../../services/forumService';
import { postQualityScorer } from '../../services/postQualityScorer';
import logger from '../../utils/logger';

export default {
  data: new SlashCommandBuilder()
    .setName('forum-quality')
    .setDescription('Check the quality score of a forum post')
    .addIntegerOption((option) =>
      option
        .setName('post-id')
        .setDescription('ID of the post to check quality')
        .setRequired(true)
    ),

  async execute(interaction: CommandInteraction) {
    try {
      await interaction.deferReply();

      const postId = interaction.options.get('post-id', true).value as number;

      // Get post with quality information
      const post = await forumService.getPostWithQuality(postId);

      if (!post) {
        const errorEmbed = new EmbedBuilder()
          .setColor(0xe74c3c)
          .setTitle('❌ Post Not Found')
          .setDescription(
            `No forum post found with ID: ${postId}\n\nMake sure you're using the correct post ID.`
          )
          .setTimestamp();

        await interaction.editReply({ embeds: [errorEmbed] });
        return;
      }

      // Get quality tier description
      const tierInfo = postQualityScorer.getQualityTierDescription(
        post.quality_score
      );

      // Calculate breakdown percentages
      const percentages = postQualityScorer.getScoreBreakdownPercentage(
        post.breakdown
      );

      // Create progress bar
      const progressBar = postQualityScorer.getScoreProgressBar(
        post.quality_score,
        20
      );

      const embed = new EmbedBuilder()
        .setColor(tierInfo.color)
        .setTitle(`${tierInfo.emoji} Quality Analysis`)
        .setDescription(`**${post.title}**`)
        .addFields(
          {
            name: 'Overall Score',
            value: `${progressBar}\n**${post.quality_score}/100** - ${tierInfo.name}`,
            inline: false,
          },
          {
            name: '📝 Length & Detail',
            value: `${post.breakdown.lengthAndDetail}/25 points (${percentages.lengthAndDetail}%)`,
            inline: true,
          },
          {
            name: '🖼️ Code & Media',
            value: `${post.breakdown.codeAndMedia}/20 points (${percentages.codeAndMedia}%)`,
            inline: true,
          },
          {
            name: '💬 Engagement',
            value: `${post.breakdown.engagement}/30 points (${percentages.engagement}%)`,
            inline: true,
          },
          {
            name: '✅ Solution Status',
            value: `${post.breakdown.solution}/25 points (${percentages.solution}%)`,
            inline: true,
          },
          {
            name: 'Post Stats',
            value: `
• **Views**: ${post.view_count}
• **Replies**: ${post.reply_count}
• **Reactions**: ${post.reaction_count}
• **Word Count**: ${post.word_count}
• **Has Code**: ${post.has_code_examples ? 'Yes ✅' : 'No ❌'}
• **Has Images**: ${post.has_images ? 'Yes ✅' : 'No ❌'}
• **Marked as Solution**: ${post.marked_as_solution ? 'Yes ✅' : 'No ❌'}
            `.trim(),
            inline: false,
          }
        )
        .setTimestamp();

      // Add suggestions if available
      if (post.suggestions && post.suggestions.length > 0) {
        embed.addFields({
          name: '💡 Improvement Suggestions',
          value: post.suggestions.map((s: string) => `• ${s}`).join('\n'),
          inline: false,
        });
      }

      // Add tier description
      embed.addFields({
        name: `${tierInfo.emoji} ${tierInfo.name}`,
        value: tierInfo.description,
        inline: false,
      });

      embed.setFooter({
        text: `Post ID: ${postId} | Requested by ${interaction.user.tag}`,
        iconURL: interaction.user.displayAvatarURL(),
      });

      await interaction.editReply({ embeds: [embed] });

      logger.info('Quality check performed', {
        postId,
        qualityScore: post.quality_score,
        requestedBy: interaction.user.id,
      });
    } catch (error) {
      logger.error('Error checking post quality:', error);

      const errorEmbed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('❌ Error')
        .setDescription(
          'An error occurred while checking the post quality. Please try again.'
        )
        .setTimestamp();

      if (interaction.deferred) {
        await interaction.editReply({ embeds: [errorEmbed] });
      } else {
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
      }
    }
  },

  cooldown: 5,
};
