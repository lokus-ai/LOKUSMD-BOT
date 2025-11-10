import {
  SlashCommandBuilder,
  CommandInteraction,
  EmbedBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ModalActionRowComponentBuilder,
} from 'discord.js';
import { forumService } from '../../services/forumService';
import { UserModel } from '../../database/models/user';
import logger from '../../utils/logger';

export default {
  data: new SlashCommandBuilder()
    .setName('forum')
    .setDescription('Forum post management commands')
    .addSubcommand((subcommand) =>
      subcommand
        .setName('post')
        .setDescription('Create a new forum post')
        .addStringOption((option) =>
          option
            .setName('title')
            .setDescription('Title of your forum post')
            .setRequired(true)
            .setMaxLength(200)
        )
        .addStringOption((option) =>
          option
            .setName('content')
            .setDescription('Content of your post')
            .setRequired(true)
            .setMaxLength(2000)
        )
        .addStringOption((option) =>
          option
            .setName('category')
            .setDescription('Category for your post (auto-detected if not specified)')
            .setRequired(false)
            .addChoices(
              { name: '💡 Ideas & Suggestions', value: 'ideas' },
              { name: '🔧 Technical Discussions', value: 'technical' },
              { name: '🎨 UI/UX Feedback', value: 'ui-ux' },
              { name: '📚 Tutorials & Guides', value: 'tutorial' },
              { name: '🤝 Community Showcases', value: 'showcase' }
            )
        )
    ),

  async execute(interaction: CommandInteraction) {
    const subcommand = interaction.options.data[0]?.name;

    if (subcommand === 'post') {
      await this.handlePostCreation(interaction);
    }
  },

  async handlePostCreation(interaction: CommandInteraction) {
    try {
      await interaction.deferReply();

      const title = interaction.options.get('title', true).value as string;
      const content = interaction.options.get('content', true).value as string;
      const category = interaction.options.get('category')?.value as
        | string
        | undefined;

      // Get or create user in database
      const user = await UserModel.getByDiscordId(interaction.user.id);
      let userId: number;

      if (!user) {
        const newUser = await UserModel.create({
          discord_id: interaction.user.id,
          username: interaction.user.username,
        });
        userId = newUser.id;
      } else {
        userId = user.id;
      }

      // Create the forum post
      const post = await forumService.createPost({
        userId,
        title,
        content,
        category,
        channelId: interaction.channelId,
        messageId: interaction.id,
      });

      // Create response embed
      const categoryInfo = forumService
        .getCategories()
        .find((c) => c.value === post.category);

      const embed = new EmbedBuilder()
        .setColor(post.qualityTier.tier === 'premium' ? 0xffd700 : 0x3498db)
        .setTitle(`${post.qualityTier.emoji} Forum Post Created`)
        .setDescription(`**${post.title}**`)
        .addFields(
          {
            name: 'Category',
            value: `${categoryInfo?.emoji || ''} ${categoryInfo?.label || post.category}`,
            inline: true,
          },
          {
            name: 'Quality Score',
            value: `${post.qualityTier.emoji} ${post.quality_score}/100 - ${post.qualityTier.description}`,
            inline: true,
          },
          {
            name: 'Tags',
            value:
              JSON.parse(post.tags).length > 0
                ? JSON.parse(post.tags)
                    .map((t: string) => `\`${t}\``)
                    .join(', ')
                : 'No tags',
            inline: false,
          }
        )
        .setFooter({
          text: `Post ID: ${post.id} | Created by ${interaction.user.tag}`,
          iconURL: interaction.user.displayAvatarURL(),
        })
        .setTimestamp();

      // Add suggestions if quality is low
      if (post.suggestions && post.suggestions.length > 0) {
        embed.addFields({
          name: '💡 Suggestions to Improve Quality',
          value: post.suggestions.map((s: string) => `• ${s}`).join('\n'),
          inline: false,
        });
      }

      await interaction.editReply({ embeds: [embed] });

      logger.info('Forum post created via command', {
        postId: post.id,
        userId,
        category: post.category,
        qualityScore: post.quality_score,
      });
    } catch (error) {
      logger.error('Error creating forum post:', error);

      const errorEmbed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('❌ Error Creating Post')
        .setDescription(
          'An error occurred while creating your forum post. Please try again.'
        )
        .setTimestamp();

      if (interaction.deferred) {
        await interaction.editReply({ embeds: [errorEmbed] });
      } else {
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
      }
    }
  },

  cooldown: 30, // 30 seconds cooldown between post creations
};
