import {
  SlashCommandBuilder,
  CommandInteraction,
  EmbedBuilder,
} from 'discord.js';
import { forumService } from '../../services/forumService';
import { ForumModel } from '../../database/models/forum';
import { UserModel } from '../../database/models/user';
import logger from '../../utils/logger';

export default {
  data: new SlashCommandBuilder()
    .setName('forum-solution')
    .setDescription('Mark a forum post as a solution')
    .addIntegerOption((option) =>
      option
        .setName('post-id')
        .setDescription('ID of the post to mark as solution')
        .setRequired(true)
    ),

  async execute(interaction: CommandInteraction) {
    try {
      await interaction.deferReply();

      const postId = interaction.options.get('post-id', true).value as number;

      // Get the post
      const post = await ForumModel.getById(postId);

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

      // Check if already marked as solution
      if (post.marked_as_solution) {
        const infoEmbed = new EmbedBuilder()
          .setColor(0xf39c12)
          .setTitle('ℹ️ Already Marked')
          .setDescription(
            `This post was already marked as a solution on ${new Date(
              post.solution_marked_at
            ).toLocaleString()}`
          )
          .addFields({
            name: 'Post',
            value: `**${post.title}**`,
            inline: false,
          })
          .setTimestamp();

        await interaction.editReply({ embeds: [infoEmbed] });
        return;
      }

      // Get the post author
      const author = await UserModel.getById(post.user_id);

      // Mark as solution
      await forumService.markAsSolution(postId);

      // Get updated post with new quality score
      const updatedPost = await forumService.getPostWithQuality(postId);

      const successEmbed = new EmbedBuilder()
        .setColor(0x2ecc71)
        .setTitle('✅ Marked as Solution')
        .setDescription(`Successfully marked post as a solution!`)
        .addFields(
          {
            name: 'Post',
            value: `**${post.title}**`,
            inline: false,
          },
          {
            name: 'Author',
            value: author ? author.username : 'Unknown',
            inline: true,
          },
          {
            name: 'New Quality Score',
            value: `${updatedPost.qualityTier.emoji} ${updatedPost.quality_score}/100 (+25 points)`,
            inline: true,
          },
          {
            name: 'Rewards',
            value: '• +50 XP awarded to author\n• +25 quality score\n• Solution badge added',
            inline: false,
          }
        )
        .setFooter({
          text: `Marked by ${interaction.user.tag}`,
          iconURL: interaction.user.displayAvatarURL(),
        })
        .setTimestamp();

      await interaction.editReply({ embeds: [successEmbed] });

      logger.info('Post marked as solution', {
        postId,
        markedBy: interaction.user.id,
        authorId: post.user_id,
        newQualityScore: updatedPost.quality_score,
      });
    } catch (error) {
      logger.error('Error marking post as solution:', error);

      const errorEmbed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('❌ Error')
        .setDescription(
          'An error occurred while marking the post as a solution. Please try again.'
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
