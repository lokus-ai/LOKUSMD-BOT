import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } from 'discord.js';
import { config } from '../../utils/config';

export default {
  data: new SlashCommandBuilder()
    .setName('docs')
    .setDescription('Access comprehensive Lokus documentation and guides')
    .addStringOption(option =>
      option.setName('category')
        .setDescription('Choose documentation category')
        .addChoices(
          { name: '📖 Getting Started', value: 'getting-started' },
          { name: '✨ Features Guide', value: 'features' },
          { name: '🔧 Advanced Usage', value: 'advanced' },
          { name: '🧩 Plugin Development', value: 'developers' },
          { name: '🤖 AI Integration', value: 'ai' },
          { name: '📋 All Documentation', value: 'all' }
        )
    ),

  async execute(interaction: CommandInteraction) {
    const category = interaction.options.get('category')?.value as string || 'all';
    
    const mainEmbed = new EmbedBuilder()
      .setColor(0x3b82f6) // Blue
      .setTitle('📚 Lokus Documentation Hub')
      .setDescription('**Everything you need to master Lokus**\n\n*From basic setup to advanced workflows and plugin development*')
      .setThumbnail('https://lokus.dev/assets/docs-icon.png')
      .addFields(
        {
          name: '📊 Documentation Stats',
          value: '**200+** articles\n**50+** video guides\n**15** languages',
          inline: true
        },
        {
          name: '🎯 Last Updated',
          value: '**November 2024**\nv1.3.3 compatible\n✅ All current',
          inline: true
        },
        {
          name: '🌟 Community',
          value: '**5,000+** contributors\n**98%** helpful rating\n**24/7** support',
          inline: true
        }
      )
      .setFooter({ 
        text: 'Community-driven • Always up-to-date',
        iconURL: 'https://lokus.dev/lokus-icon.png'
      })
      .setTimestamp();

    const embeds = [mainEmbed];

    // Add category-specific embeds
    if (category === 'getting-started' || category === 'all') {
      const gettingStartedEmbed = new EmbedBuilder()
        .setColor(0x10b981) // Emerald
        .setTitle('🚀 Getting Started')
        .setDescription('*New to Lokus? Start here for a smooth onboarding experience*')
        .addFields(
          {
            name: '📥 Installation Guide',
            value: '• **Quick setup** for all platforms\n• System requirements\n• First-time configuration\n• Troubleshooting tips',
            inline: true
          },
          {
            name: '⚡ Quick Start Tutorial',
            value: '• **15-minute** walkthrough\n• Create your first note\n• Basic navigation\n• Essential shortcuts',
            inline: true
          },
          {
            name: '🎓 Video Course',
            value: '• **2-hour** comprehensive course\n• Interactive examples\n• Best practices\n• Workflow optimization',
            inline: true
          }
        );
      embeds.push(gettingStartedEmbed);
    }

    if (category === 'features' || category === 'all') {
      const featuresEmbed = new EmbedBuilder()
        .setColor(0x8b5cf6) // Purple
        .setTitle('✨ Features Documentation')
        .setDescription('*Deep dive into Lokus\'s powerful capabilities*')
        .addFields(
          {
            name: '🧠 Knowledge Management',
            value: '• **Wiki links** & backlinks\n• Tag organization\n• Search & filtering\n• Database views',
            inline: true
          },
          {
            name: '🎨 Visual Tools',
            value: '• **Canvas** workspace\n• Graph visualization\n• Mind mapping\n• Kanban boards',
            inline: true
          },
          {
            name: '🤖 AI Integration',
            value: '• **Smart assistance**\n• Content generation\n• Auto-organization\n• MCP protocol',
            inline: true
          },
          {
            name: '📊 Data Management',
            value: '• **Import/Export**\n• Sync & backup\n• Version control\n• Data migration',
            inline: true
          },
          {
            name: '🔧 Customization',
            value: '• **Themes** & styling\n• Custom templates\n• Workflow automation\n• Plugin integration',
            inline: true
          },
          {
            name: '🔒 Privacy & Security',
            value: '• **Local-first** storage\n• Encryption options\n• Data sovereignty\n• Privacy controls',
            inline: true
          }
        );
      embeds.push(featuresEmbed);
    }

    if (category === 'developers' || category === 'all') {
      const developersEmbed = new EmbedBuilder()
        .setColor(0xf59e0b) // Amber
        .setTitle('🧩 Developer Resources')
        .setDescription('*Build plugins and extend Lokus functionality*')
        .addFields(
          {
            name: '🚀 Plugin Development',
            value: '• **Plugin API** documentation\n• Development environment\n• Testing framework\n• Publishing guide',
            inline: true
          },
          {
            name: '🌐 API Reference',
            value: '• **REST API** endpoints\n• WebSocket events\n• Authentication\n• Rate limiting',
            inline: true
          },
          {
            name: '🔧 Architecture',
            value: '• **System overview**\n• Core components\n• Data flow\n• Extension points',
            inline: true
          }
        );
      embeds.push(developersEmbed);
    }

    if (category === 'ai' || category === 'all') {
      const aiEmbed = new EmbedBuilder()
        .setColor(0xec4899) // Pink
        .setTitle('🤖 AI Integration Guide')
        .setDescription('*Harness the power of AI in your knowledge workflow*')
        .addFields(
          {
            name: '🧠 AI Assistants',
            value: '• **GPT-4** integration\n• Claude & Gemini setup\n• Local AI models\n• Custom prompts',
            inline: true
          },
          {
            name: '🔗 MCP Protocol',
            value: '• **Model Context** Protocol\n• Tool integration\n• Custom resources\n• Advanced prompts',
            inline: true
          },
          {
            name: '⚡ Automation',
            value: '• **Smart templates**\n• Auto-tagging\n• Content suggestions\n• Workflow triggers',
            inline: true
          }
        );
      embeds.push(aiEmbed);
    }

    // Navigation buttons
    const quickLinksRow = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('🚀 Quick Start')
          .setStyle(ButtonStyle.Link)
          .setURL(`${config.docsUrl}/getting-started/quick-start`),
        new ButtonBuilder()
          .setLabel('📖 User Guide')
          .setStyle(ButtonStyle.Link)
          .setURL(`${config.docsUrl}/features/overview`),
        new ButtonBuilder()
          .setLabel('🧩 Plugin Dev')
          .setStyle(ButtonStyle.Link)
          .setURL(`${config.docsUrl}/developers/plugins/getting-started`),
        new ButtonBuilder()
          .setLabel('🤖 AI Setup')
          .setStyle(ButtonStyle.Link)
          .setURL(`${config.docsUrl}/developers/mcp/setup`)
      );

    const resourcesRow = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('📚 Full Documentation')
          .setStyle(ButtonStyle.Link)
          .setURL(config.docsUrl),
        new ButtonBuilder()
          .setLabel('🎥 Video Tutorials')
          .setStyle(ButtonStyle.Link)
          .setURL('https://youtube.com/@lokus'),
        new ButtonBuilder()
          .setLabel('💡 Examples')
          .setStyle(ButtonStyle.Link)
          .setURL(`${config.docsUrl}/examples`),
        new ButtonBuilder()
          .setLabel('❓ FAQ')
          .setStyle(ButtonStyle.Link)
          .setURL(`${config.docsUrl}/reference/faq`)
      );

    await interaction.reply({
      embeds,
      components: [quickLinksRow, resourcesRow],
      ephemeral: false
    });
  },
  
  cooldown: 5,
};