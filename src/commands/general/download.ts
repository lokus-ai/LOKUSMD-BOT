import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { config } from '../../utils/config';

export default {
  data: new SlashCommandBuilder()
    .setName('download')
    .setDescription('Get download links for Lokus - the next-generation knowledge management app')
    .addStringOption(option =>
      option.setName('platform')
        .setDescription('Choose your platform')
        .addChoices(
          { name: '🪟 Windows', value: 'windows' },
          { name: '🍎 macOS', value: 'macos' },
          { name: '🐧 Linux', value: 'linux' },
          { name: '📱 All Platforms', value: 'all' }
        )
    ),

  async execute(interaction: CommandInteraction) {
    const platform = interaction.options.get('platform')?.value as string || 'all';
    
    const mainEmbed = new EmbedBuilder()
      .setColor(0x6366f1) // Modern indigo color
      .setTitle('🚀 Download Lokus')
      .setDescription('**The next-generation knowledge management platform**\n\n*Transform how you capture, connect, and create with your ideas*')
      .addFields(
        {
          name: '✨ Latest Release',
          value: '**v1.3.3 "Quantum Leap"**\n🗓️ Released: November 2024',
          inline: true
        },
        {
          name: '📈 Downloads',
          value: '**50,000+** total downloads\n⭐ **4.8/5** user rating',
          inline: true
        },
        {
          name: '📦 App Size',
          value: '**~85MB** installer\n💾 **~200MB** installed',
          inline: true
        }
      )
      .setImage('https://lokus.dev/assets/app-preview.png') // App screenshot banner
      .setThumbnail('https://lokus.dev/lokus-logo.svg')
      .setFooter({ 
        text: 'Open Source • MIT License • Built with ❤️',
        iconURL: 'https://lokus.dev/lokus-icon.png'
      })
      .setTimestamp();

    // Platform-specific download information
    const platformInfo = {
      windows: {
        emoji: '🪟',
        name: 'Windows',
        requirements: 'Windows 10 (1903) or later',
        installer: 'Lokus-Setup.exe',
        size: '~85MB'
      },
      macos: {
        emoji: '🍎', 
        name: 'macOS',
        requirements: 'macOS 11.0 Big Sur or later',
        installer: 'Lokus.dmg',
        size: '~90MB'
      },
      linux: {
        emoji: '🐧',
        name: 'Linux',
        requirements: 'Ubuntu 20.04+ / Fedora 35+ / Arch',
        installer: 'Lokus.AppImage',
        size: '~95MB'
      }
    };

    // Add platform-specific information if selected
    if (platform !== 'all' && platformInfo[platform as keyof typeof platformInfo]) {
      const info = platformInfo[platform as keyof typeof platformInfo];
      mainEmbed.addFields({
        name: `${info.emoji} ${info.name} Details`,
        value: `**Requirements:** ${info.requirements}\n**File:** ${info.installer}\n**Size:** ${info.size}`,
        inline: false
      });
    }

    // Features embed
    const featuresEmbed = new EmbedBuilder()
      .setColor(0x10b981) // Emerald green
      .setTitle('🌟 Why Choose Lokus?')
      .addFields(
        {
          name: '🧠 AI-Powered Intelligence',
          value: '• **68+ AI tools** integration\n• Smart content suggestions\n• Automated organization\n• Context-aware search',
          inline: true
        },
        {
          name: '🕸️ Knowledge Graphs',
          value: '• **3D visualization** of ideas\n• Interactive mind maps\n• Connection discovery\n• Network analysis',
          inline: true
        },
        {
          name: '🎨 Infinite Canvas',
          value: '• **Unlimited workspace**\n• Drag & drop interface\n• Visual thinking tools\n• Collaborative whiteboard',
          inline: true
        },
        {
          name: '📊 Database Views',
          value: '• **Notion-like tables**\n• Kanban boards\n• Calendar views\n• Custom properties',
          inline: true
        },
        {
          name: '🔒 Privacy First',
          value: '• **Local-first** architecture\n• End-to-end encryption\n• No cloud dependencies\n• Your data, your control',
          inline: true
        },
        {
          name: '🔧 Extensible',
          value: '• **Plugin ecosystem**\n• Custom themes\n• API integration\n• Community marketplace',
          inline: true
        }
      );

    // What's new embed
    const updatesEmbed = new EmbedBuilder()
      .setColor(0xf59e0b) // Amber
      .setTitle('🆕 What\'s New in v1.3.3')
      .addFields(
        {
          name: '⚡ Performance',
          value: '• **100x faster** search engine\n• Reduced memory usage by 40%\n• Instant app startup\n• Optimized rendering',
          inline: true
        },
        {
          name: '🤖 AI Enhancements',
          value: '• **GPT-4** integration\n• Claude & Gemini support\n• Local AI models\n• Smart auto-complete',
          inline: true
        },
        {
          name: '🛠️ New Features',
          value: '• **Template system** 2.0\n• Advanced search filters\n• Bulk operations\n• Export improvements',
          inline: true
        }
      );

    // Download buttons - First row
    const downloadRow1 = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('🪟 Windows Download')
          .setStyle(ButtonStyle.Link)
          .setURL('https://github.com/lokus/lokus/releases/latest/download/Lokus-Setup.exe'),
        new ButtonBuilder()
          .setLabel('🍎 macOS Download')
          .setStyle(ButtonStyle.Link) 
          .setURL('https://github.com/lokus/lokus/releases/latest/download/Lokus.dmg'),
        new ButtonBuilder()
          .setLabel('🐧 Linux Download')
          .setStyle(ButtonStyle.Link)
          .setURL('https://github.com/lokus/lokus/releases/latest/download/Lokus.AppImage')
      );

    // Info buttons - Second row
    const infoRow = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('🌐 Official Website')
          .setStyle(ButtonStyle.Link)
          .setURL(config.websiteUrl),
        new ButtonBuilder()
          .setLabel('📚 Documentation')
          .setStyle(ButtonStyle.Link)
          .setURL(config.docsUrl),
        new ButtonBuilder()
          .setLabel('🐙 Source Code')
          .setStyle(ButtonStyle.Link)
          .setURL(`https://github.com/${config.githubRepo.owner}/${config.githubRepo.name}`),
        new ButtonBuilder()
          .setLabel('💬 Community')
          .setStyle(ButtonStyle.Link)
          .setURL('https://discord.gg/lokus')
      );

    await interaction.reply({ 
      embeds: [mainEmbed, featuresEmbed, updatesEmbed], 
      components: [downloadRow1, infoRow],
      ephemeral: false
    });
  },
  
  cooldown: 5,
};