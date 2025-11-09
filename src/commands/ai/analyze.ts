import { SlashCommandBuilder, CommandInteraction, EmbedBuilder } from 'discord.js';
import { AIService } from '../../services/aiService';

const aiService = new AIService();

export default {
  data: new SlashCommandBuilder()
    .setName('analyze')
    .setDescription('Analyze code or content with AI')
    .addStringOption(option =>
      option.setName('content')
        .setDescription('The code or content to analyze')
        .setRequired(true)
        .setMaxLength(1500)
    )
    .addStringOption(option =>
      option.setName('language')
        .setDescription('Programming language (if analyzing code)')
        .setRequired(false)
        .addChoices(
          { name: 'JavaScript', value: 'javascript' },
          { name: 'TypeScript', value: 'typescript' },
          { name: 'Python', value: 'python' },
          { name: 'Rust', value: 'rust' },
          { name: 'Java', value: 'java' },
          { name: 'C++', value: 'cpp' },
          { name: 'Go', value: 'go' },
          { name: 'HTML', value: 'html' },
          { name: 'CSS', value: 'css' },
          { name: 'SQL', value: 'sql' },
          { name: 'Other', value: 'other' }
        )
    ),

  async execute(interaction: CommandInteraction) {
    if (!aiService.isServiceEnabled()) {
      await interaction.reply({
        content: '🤖 AI service is not available. Please contact an administrator.',
        ephemeral: true
      });
      return;
    }

    const content = interaction.options.get('content', true).value as string;
    const language = interaction.options.get('language')?.value as string || 'unknown';

    await interaction.deferReply();

    try {
      const analysis = await aiService.analyzeCode(content, language);

      const embed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle('🔍 AI Code Analysis')
        .addFields(
          { name: '📝 Language', value: language, inline: true },
          { name: '📏 Length', value: `${content.length} characters`, inline: true },
          { name: '🤖 Analysis', value: analysis, inline: false }
        )
        .setFooter({ 
          text: `Analyzed by ${interaction.user.tag}`, 
          iconURL: interaction.user.displayAvatarURL() 
        })
        .setTimestamp();

      // Add code preview (truncated if too long)
      const codePreview = content.length > 200 ? content.substring(0, 200) + '...' : content;
      embed.addFields({ 
        name: '💻 Code Preview', 
        value: `\`\`\`${language}\n${codePreview}\n\`\`\``, 
        inline: false 
      });

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply({
        content: '❌ Sorry, I encountered an error analyzing your content. Please try again later.'
      });
    }
  },
  
  cooldown: 15,
};