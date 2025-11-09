import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } from 'discord.js';
import { Command } from '../../types';
import { lokusService } from '../../services/lokusService';
import { logger } from '../../utils/logger';

export const command: Command = {
  data: new SlashCommandBuilder()
    .setName('lokus-version')
    .setDescription('Check Lokus version and update information')
    .addStringOption(option =>
      option.setName('current')
        .setDescription('Your current Lokus version (e.g., 1.2.3)')
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option.setName('check-updates')
        .setDescription('Check for available updates')
        .setRequired(false)
    ),

  async execute(interaction: CommandInteraction) {
    await interaction.deferReply();

    try {
      const currentVersion = interaction.options.get('current')?.value as string;
      const checkUpdates = interaction.options.get('check-updates')?.value as boolean;
      
      const release = await lokusService.getLatestRelease();
      const stats = await lokusService.getStats();

      if (!release) {
        await interaction.editReply({
          content: '❌ Unable to fetch version information. Please try again later.',
        });
        return;
      }

      // Create main version embed
      const embed = new EmbedBuilder()
        .setTitle('📊 Lokus Version Information')
        .setDescription('Current version status and update information')
        .setColor(0x6366f1)
        .setThumbnail('https://lokus.dev/version-icon.png')
        .setTimestamp()
        .setFooter({ text: 'Keep Lokus updated for the best experience' });

      // Add latest version info
      embed.addFields([
        {
          name: '🚀 Latest Version',
          value: [
            `**Version:** ${release.version}`,
            `**Released:** ${new Date(release.publishedAt).toLocaleDateString()}`,
            `**Status:** ${release.prerelease ? '🧪 Pre-release' : '✅ Stable'}`,
            `**Assets:** ${release.assets.length} platform downloads`
          ].join('\n'),
          inline: false
        }
      ]);

      // Check for updates if current version provided
      if (currentVersion) {
        const updateInfo = await lokusService.checkForUpdates(currentVersion);
        
        if (updateInfo.hasUpdate) {
          embed.addFields([{
            name: '⬆️ Update Available',
            value: [
              `**Your Version:** ${currentVersion}`,
              `**Latest Version:** ${updateInfo.latestVersion}`,
              `**Status:** Update recommended`,
              `**Download:** [Get Update](${updateInfo.downloadUrl})`
            ].join('\n'),
            inline: false
          }]);
          embed.setColor(0xf59e0b); // Orange for update available
        } else {
          embed.addFields([{
            name: '✅ Up to Date',
            value: [
              `**Your Version:** ${currentVersion}`,
              `**Latest Version:** ${release.version}`,
              `**Status:** You're running the latest version!`,
              `**Action:** No update needed`
            ].join('\n'),
            inline: false
          }]);
          embed.setColor(0x10b981); // Green for up to date
        }
      }

      // Add version history
      const allReleases = await lokusService.getAllReleases();
      if (allReleases.length > 1) {
        const recentReleases = allReleases.slice(1, 4); // Skip latest, show next 3
        const historyText = recentReleases.map(r => 
          `• **v${r.version}** - ${new Date(r.publishedAt).toLocaleDateString()}`
        ).join('\n');

        embed.addFields([{
          name: '📋 Recent Releases',
          value: historyText,
          inline: true
        }]);
      }

      // Add statistics if available
      if (stats) {
        embed.addFields([{
          name: '📊 Project Stats',
          value: [
            `⭐ GitHub Stars: ${stats.githubStars}`,
            `📥 Total Downloads: ${stats.totalDownloads.toLocaleString()}`,
            `👥 Contributors: ${stats.contributorsCount}`,
            `🐛 Open Issues: ${stats.openIssues}`
          ].join('\n'),
          inline: true
        }]);
      }

      // Add changelog preview if available
      if (release.body && release.body.length > 0) {
        const changelogPreview = release.body.length > 500 
          ? release.body.substring(0, 500) + '...' 
          : release.body;
        
        embed.addFields([{
          name: '📝 Latest Changes',
          value: `\`\`\`\n${changelogPreview}\n\`\`\``,
          inline: false
        }]);
      }

      // Create action buttons
      const buttonRow = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel('Download Latest')
            .setStyle(ButtonStyle.Primary)
            .setURL('https://lokus.dev/download')
            .setEmoji('📥'),
          new ButtonBuilder()
            .setLabel('View Changelog')
            .setStyle(ButtonStyle.Secondary)
            .setURL(`https://github.com/lokus-team/lokus/releases/tag/${release.tagName}`)
            .setEmoji('📝'),
          new ButtonBuilder()
            .setCustomId('version_comparison')
            .setLabel('Version Comparison')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('🔍'),
          new ButtonBuilder()
            .setCustomId('update_notifications')
            .setLabel('Update Notifications')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('🔔')
        );

      const response = await interaction.editReply({
        embeds: [embed],
        components: [buttonRow]
      });

      // Handle button interactions
      const collector = response.createMessageComponentCollector({
        time: 300000 // 5 minutes
      });

      collector.on('collect', async (buttonInteraction) => {
        if (buttonInteraction.customId === 'version_comparison') {
          const comparisonEmbed = await createVersionComparisonEmbed(currentVersion, release, allReleases);
          await buttonInteraction.reply({
            embeds: [comparisonEmbed],
            ephemeral: true
          });
        }
        
        if (buttonInteraction.customId === 'update_notifications') {
          const notificationEmbed = createUpdateNotificationEmbed();
          await buttonInteraction.reply({
            embeds: [notificationEmbed],
            ephemeral: true
          });
        }
      });

      collector.on('end', async () => {
        try {
          const disabledRow = ActionRowBuilder.from(buttonRow);
          disabledRow.components.forEach(component => {
            if (component instanceof ButtonBuilder && component.data.style !== ButtonStyle.Link) {
              component.setDisabled(true);
            }
          });

          await interaction.editReply({
            components: [disabledRow] as any[]
          });
        } catch (error) {
          // Ignore errors when editing expired interaction
        }
      });

      logger.info(`Version command used by ${interaction.user.tag} - current: ${currentVersion}, check-updates: ${checkUpdates}`);

    } catch (error) {
      logger.error('Error in version command:', error);
      await interaction.editReply({
        content: '❌ An error occurred while fetching version information. Please try again later.',
      });
    }
  },

  cooldown: 10
};

/**
 * Create version comparison embed
 */
async function createVersionComparisonEmbed(
  currentVersion: string | undefined, 
  latestRelease: any, 
  allReleases: any[]
): Promise<EmbedBuilder> {
  const embed = new EmbedBuilder()
    .setTitle('🔍 Version Comparison')
    .setDescription('Compare different versions of Lokus')
    .setColor(0x8b5cf6)
    .setTimestamp();

  if (currentVersion) {
    // Find current version in releases
    const currentRelease = allReleases.find(r => r.version === currentVersion);
    
    if (currentRelease) {
      const timeDiff = new Date(latestRelease.publishedAt).getTime() - new Date(currentRelease.publishedAt).getTime();
      const daysDiff = Math.floor(timeDiff / (1000 * 60 * 60 * 24));
      
      embed.addFields([
        {
          name: `📍 Your Version (${currentVersion})`,
          value: [
            `**Released:** ${new Date(currentRelease.publishedAt).toLocaleDateString()}`,
            `**Age:** ${daysDiff} days old`,
            `**Status:** ${currentRelease.prerelease ? '🧪 Pre-release' : '✅ Stable'}`
          ].join('\n'),
          inline: true
        },
        {
          name: `🚀 Latest Version (${latestRelease.version})`,
          value: [
            `**Released:** ${new Date(latestRelease.publishedAt).toLocaleDateString()}`,
            `**Status:** ${latestRelease.prerelease ? '🧪 Pre-release' : '✅ Stable'}`,
            `**Assets:** ${latestRelease.assets.length} downloads`
          ].join('\n'),
          inline: true
        }
      ]);

      // Show versions between current and latest
      const versionsBetween = getVersionsBetween(currentVersion, latestRelease.version, allReleases);
      if (versionsBetween.length > 0) {
        const versionsText = versionsBetween.slice(0, 5).map(r => 
          `• **v${r.version}** (${new Date(r.publishedAt).toLocaleDateString()})`
        ).join('\n');
        
        embed.addFields([{
          name: '📋 Versions You\'ve Missed',
          value: versionsText,
          inline: false
        }]);
      }
    } else {
      embed.addFields([{
        name: '❓ Unknown Version',
        value: `Version ${currentVersion} not found in release history. Please verify the version number.`,
        inline: false
      }]);
    }
  } else {
    // Show recent version history
    const recentVersions = allReleases.slice(0, 5);
    const versionsText = recentVersions.map(r => {
      const status = r.prerelease ? '🧪' : '✅';
      return `${status} **v${r.version}** - ${new Date(r.publishedAt).toLocaleDateString()}`;
    }).join('\n');

    embed.addFields([{
      name: '📋 Recent Versions',
      value: versionsText,
      inline: false
    }]);
  }

  // Add upgrade benefits
  embed.addFields([{
    name: '⬆️ Benefits of Staying Updated',
    value: [
      '• Latest security patches',
      '• New features and improvements',
      '• Bug fixes and stability',
      '• Better performance',
      '• Community support'
    ].join('\n'),
    inline: false
  }]);

  return embed;
}

/**
 * Get versions between current and latest
 */
function getVersionsBetween(current: string, latest: string, allReleases: any[]): any[] {
  const currentIndex = allReleases.findIndex(r => r.version === current);
  const latestIndex = allReleases.findIndex(r => r.version === latest);
  
  if (currentIndex === -1 || latestIndex === -1 || currentIndex <= latestIndex) {
    return [];
  }
  
  return allReleases.slice(latestIndex + 1, currentIndex);
}

/**
 * Create update notification embed
 */
function createUpdateNotificationEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle('🔔 Update Notifications')
    .setDescription('Stay informed about Lokus updates')
    .setColor(0x3b82f6)
    .addFields([
      {
        name: '📱 Discord Notifications',
        value: [
          '• Join our Discord server',
          '• Follow the #announcements channel',
          '• Enable notification roles',
          '• Get real-time update alerts'
        ].join('\n'),
        inline: true
      },
      {
        name: '📧 Email Updates',
        value: [
          '• Subscribe to our newsletter',
          '• Receive major update notifications',
          '• Get security update alerts',
          '• Unsubscribe anytime'
        ].join('\n'),
        inline: true
      },
      {
        name: '🐙 GitHub Watching',
        value: [
          '• Watch our GitHub repository',
          '• Get notified of new releases',
          '• Follow development progress',
          '• Participate in discussions'
        ].join('\n'),
        inline: true
      },
      {
        name: '⚙️ Auto-Update Settings',
        value: [
          '• Enable auto-updates in Lokus settings',
          '• Choose update preferences (stable/beta)',
          '• Set update check frequency',
          '• Configure restart behavior'
        ].join('\n'),
        inline: false
      },
      {
        name: '📺 Social Media',
        value: [
          '• Follow [@LokusApp](https://twitter.com/LokusApp) on Twitter',
          '• Subscribe to our [YouTube channel](https://youtube.com/LokusApp)',
          '• Join [r/lokus](https://reddit.com/r/lokus) on Reddit',
          '• Follow updates on [LinkedIn](https://linkedin.com/company/lokus)'
        ].join('\n'),
        inline: false
      },
      {
        name: '🎯 Update Types',
        value: [
          '🔴 **Critical Updates** - Security fixes, immediate action required',
          '🟠 **Major Updates** - New features, significant improvements',
          '🟡 **Minor Updates** - Bug fixes, small enhancements',
          '🟢 **Beta Updates** - Preview features, opt-in only'
        ].join('\n'),
        inline: false
      }
    ])
    .addFields([{
      name: '💡 Pro Tip',
      value: 'Enable notifications for critical and major updates, but consider beta updates only if you want to test new features early!',
      inline: false
    }])
    .setFooter({ text: 'Choose the notification methods that work best for you' });
}

/**
 * Format version for display
 */
function formatVersion(version: string): string {
  // Remove 'v' prefix if present
  return version.replace(/^v/, '');
}

/**
 * Check if version is newer
 */
function isNewerVersion(version1: string, version2: string): boolean {
  const v1Parts = version1.replace(/^v/, '').split('.').map(Number);
  const v2Parts = version2.replace(/^v/, '').split('.').map(Number);
  
  for (let i = 0; i < Math.max(v1Parts.length, v2Parts.length); i++) {
    const v1Part = v1Parts[i] || 0;
    const v2Part = v2Parts[i] || 0;
    
    if (v1Part > v2Part) return true;
    if (v1Part < v2Part) return false;
  }
  
  return false;
}

/**
 * Get version severity (for update urgency)
 */
function getVersionSeverity(current: string, latest: string): 'low' | 'medium' | 'high' | 'critical' {
  const currentParts = current.replace(/^v/, '').split('.').map(Number);
  const latestParts = latest.replace(/^v/, '').split('.').map(Number);
  
  // Major version difference
  if (latestParts[0] > currentParts[0]) return 'critical';
  
  // Minor version difference with significant gap
  if (latestParts[1] > currentParts[1] && (latestParts[1] - currentParts[1]) > 2) return 'high';
  
  // Minor version difference
  if (latestParts[1] > currentParts[1]) return 'medium';
  
  // Patch version difference
  return 'low';
}