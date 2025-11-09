import { SlashCommandBuilder, CommandInteraction, EmbedBuilder } from 'discord.js';
import { AIService } from '../../services/aiService';

const aiService = new AIService();

export default {
  data: new SlashCommandBuilder()
    .setName('ask')
    .setDescription('Ask the AI assistant a question about Lokus or productivity')
    .addStringOption(option =>
      option.setName('question')
        .setDescription('Your question for the AI assistant')
        .setRequired(true)
        .setMaxLength(500)
    )
    .addStringOption(option =>
      option.setName('context')
        .setDescription('Additional context for your question (optional)')
        .setRequired(false)
        .setMaxLength(300)
    ),

  async execute(interaction: CommandInteraction) {
    if (!aiService.isServiceEnabled()) {
      await interaction.reply({
        content: '🤖 AI service is not available. Please contact an administrator.',
        ephemeral: true
      });
      return;
    }

    const question = interaction.options.get('question', true).value as string;
    const context = interaction.options.get('context')?.value as string;

    await interaction.deferReply();

    try {
      const response = await aiService.askQuestion(question, context);

      const embed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle('🤖 AI Assistant')
        .addFields(
          { name: '❓ Question', value: question, inline: false },
          { name: '💭 Response', value: response, inline: false }
        )
        .setFooter({ 
          text: `Asked by ${interaction.user.tag}`, 
          iconURL: interaction.user.displayAvatarURL() 
        })
        .setTimestamp();

      if (context) {
        embed.addFields({ name: '📝 Context', value: context, inline: false });
      }

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply({
        content: '❌ Sorry, I encountered an error processing your question. Please try again later.'
      });
    }
  },
  
  cooldown: 10,
};