import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { Command } from '../../types';
import { lokusService } from '../../services/lokusService';
import { logger } from '../../utils/logger';

export const command: Command = {
  data: new SlashCommandBuilder()
    .setName('lokus-download')
    .setDescription('Download Lokus for your platform')
    .addStringOption(option =>
      option.setName('platform')
        .setDescription('Specific platform to download for')
        .setRequired(false)
        .addChoices(
          { name: 'Windows', value: 'windows' },
          { name: 'macOS', value: 'macos' },
          { name: 'Linux', value: 'linux' },
          { name: 'Web App', value: 'web' }
        )
    ),

  async execute(interaction: CommandInteraction) {
    await interaction.deferReply();

    try {
      const platform = interaction.options.get('platform')?.value as string;
      const release = await lokusService.getLatestRelease();
      const downloads = lokusService.getPlatformDownloads();

      if (!release) {
        await interaction.editReply({
          content: '❌ Unable to fetch the latest release information. Please try again later.',
        });
        return;
      }

      // Create main embed
      const embed = new EmbedBuilder()
        .setTitle(`📥 Download Lokus v${release.version}`)
        .setDescription('Get the latest version of Lokus for your platform')
        .setColor(0x6366f1)
        .setThumbnail('https://lokus.dev/logo.png')
        .addFields([
          {
            name: '🚀 Latest Release',
            value: `**${release.name}**\n*Released: ${new Date(release.publishedAt).toLocaleDateString()}*`,
            inline: false
          }
        ])
        .setTimestamp()
        .setFooter({ text: 'Lokus - Your Knowledge Companion' });

      // If specific platform requested, show detailed info
      if (platform) {
        const platformAssets = release.assets.filter(asset => 
          asset.platform === platform || 
          (platform === 'universal' && asset.platform === 'universal')
        );

        if (platformAssets.length > 0) {
          embed.addFields([
            {
              name: `💾 ${platform.charAt(0).toUpperCase() + platform.slice(1)} Downloads`,
              value: platformAssets.map(asset => 
                `**${asset.name}**\nSize: ${lokusService.formatFileSize(asset.size)}\n[Download](${asset.downloadUrl})`
              ).join('\n\n'),
              inline: false
            }
          ]);
        } else {
          embed.addFields([
            {
              name: `❌ ${platform.charAt(0).toUpperCase() + platform.slice(1)} Not Available`,
              value: 'This platform version is not available for the current release.',
              inline: false
            }
          ]);
        }
      } else {
        // Show all platforms overview
        const platformCounts = release.assets.reduce((acc, asset) => {
          acc[asset.platform] = (acc[asset.platform] || 0) + 1;
          return acc;
        }, {} as Record<string, number>);

        const platformList = Object.entries(platformCounts)
          .map(([platform, count]) => `${getPlatformEmoji(platform)} ${platform} (${count} file${count > 1 ? 's' : ''})`)
          .join('\n');

        embed.addFields([
          {
            name: '📱 Available Platforms',
            value: platformList || 'Loading platforms...',
            inline: true
          },
          {
            name: '📊 Release Stats',
            value: [
              `📦 Total Assets: ${release.assets.length}`,
              `🏷️ Version: ${release.version}`,
              release.prerelease ? '🧪 Pre-release' : '✅ Stable Release'
            ].join('\n'),
            inline: true
          }
        ]);
      }

      // Add release notes if available
      if (release.body && release.body.length > 0) {
        const truncatedBody = release.body.length > 1000 
          ? release.body.substring(0, 1000) + '...' 
          : release.body;
        
        embed.addFields([
          {
            name: '📝 Release Notes',
            value: `\`\`\`\n${truncatedBody}\n\`\`\``,
            inline: false
          }
        ]);
      }

      // Create download buttons
      const downloadRow = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel('Windows')
            .setStyle(ButtonStyle.Link)
            .setURL(downloads.windows)
            .setEmoji('🪟'),
          new ButtonBuilder()
            .setLabel('macOS')
            .setStyle(ButtonStyle.Link)
            .setURL(downloads.macos)
            .setEmoji('🍎'),
          new ButtonBuilder()
            .setLabel('Linux')
            .setStyle(ButtonStyle.Link)
            .setURL(downloads.linux)
            .setEmoji('🐧'),
          new ButtonBuilder()
            .setLabel('Web App')
            .setStyle(ButtonStyle.Link)
            .setURL(downloads.web)
            .setEmoji('🌐')
        );

      const additionalRow = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel('View on GitHub')
            .setStyle(ButtonStyle.Link)
            .setURL(downloads.github)
            .setEmoji('📦'),
          new ButtonBuilder()
            .setLabel('System Requirements')
            .setStyle(ButtonStyle.Secondary)
            .setCustomId('lokus_requirements')
            .setEmoji('⚙️'),
          new ButtonBuilder()
            .setLabel('Installation Guide')
            .setStyle(ButtonStyle.Secondary)
            .setCustomId('lokus_install_guide')
            .setEmoji('📖')
        );

      await interaction.editReply({
        embeds: [embed],
        components: [downloadRow, additionalRow]
      });

      // Log the download request
      logger.info(`Download command used by ${interaction.user.tag} for platform: ${platform || 'all'}`);

    } catch (error) {
      logger.error('Error in download command:', error);
      await interaction.editReply({
        content: '❌ An error occurred while fetching download information. Please try again later.',
      });
    }
  },

  cooldown: 5
};

/**
 * Get emoji for platform
 */
function getPlatformEmoji(platform: string): string {
  const emojis: Record<string, string> = {
    windows: '🪟',
    macos: '🍎',
    linux: '🐧',
    web: '🌐',
    universal: '📦'
  };
  return emojis[platform] || '💻';
}

// Handle button interactions for additional features
export async function handleDownloadInteraction(interaction: any) {
  if (!interaction.isButton()) return;

  const { customId } = interaction;

  if (customId === 'lokus_requirements') {
    const requirementsEmbed = new EmbedBuilder()
      .setTitle('⚙️ System Requirements')
      .setDescription('Minimum and recommended system requirements for Lokus')
      .setColor(0x10b981)
      .addFields([
        {
          name: '🪟 Windows',
          value: [
            '**Minimum:** Windows 10 (64-bit)',
            '**RAM:** 4GB (8GB recommended)',
            '**Storage:** 500MB free space',
            '**CPU:** Intel Core i3 or AMD equivalent'
          ].join('\n'),
          inline: true
        },
        {
          name: '🍎 macOS',
          value: [
            '**Minimum:** macOS 10.15 Catalina',
            '**RAM:** 4GB (8GB recommended)',
            '**Storage:** 500MB free space',
            '**CPU:** Intel or Apple Silicon'
          ].join('\n'),
          inline: true
        },
        {
          name: '🐧 Linux',
          value: [
            '**Distros:** Ubuntu 18.04+, Fedora 30+',
            '**RAM:** 4GB (8GB recommended)',
            '**Storage:** 500MB free space',
            '**CPU:** x86_64 architecture'
          ].join('\n'),
          inline: true
        },
        {
          name: '🌐 Web App',
          value: [
            '**Browsers:** Chrome 90+, Firefox 88+, Safari 14+',
            '**Internet:** Stable connection required',
            '**JavaScript:** Must be enabled',
            '**Storage:** 100MB local storage'
          ].join('\n'),
          inline: false
        }
      ])
      .setFooter({ text: 'For best performance, use recommended specifications' });

    await interaction.reply({
      embeds: [requirementsEmbed],
      ephemeral: true
    });
  }

  if (customId === 'lokus_install_guide') {
    const installEmbed = new EmbedBuilder()
      .setTitle('📖 Installation Guide')
      .setDescription('Step-by-step installation instructions')
      .setColor(0x8b5cf6)
      .addFields([
        {
          name: '1️⃣ Download',
          value: 'Click the appropriate platform button above to download Lokus',
          inline: false
        },
        {
          name: '2️⃣ Install',
          value: [
            '**Windows:** Run the .exe installer',
            '**macOS:** Mount the .dmg and drag to Applications',
            '**Linux:** Use AppImage or install .deb/.rpm package',
            '**Web:** No installation required!'
          ].join('\n'),
          inline: false
        },
        {
          name: '3️⃣ First Launch',
          value: [
            '• Create a new workspace or open existing',
            '• Configure AI integration (optional)',
            '• Import your existing notes (optional)',
            '• Explore the quick start tutorial'
          ].join('\n'),
          inline: false
        },
        {
          name: '📚 Need Help?',
          value: [
            '• [Quick Start Guide](https://docs.lokus.dev/getting-started)',
            '• [Video Tutorials](https://lokus.dev/tutorials)',
            '• [Community Discord](https://discord.gg/lokus)',
            '• [FAQ](https://docs.lokus.dev/faq)'
          ].join('\n'),
          inline: false
        }
      ])
      .setFooter({ text: 'Join our community for support and tips!' });

    await interaction.reply({
      embeds: [installEmbed],
      ephemeral: true
    });
  }
}