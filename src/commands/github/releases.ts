import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ButtonBuilder, ActionRowBuilder, ButtonStyle } from 'discord.js';
import { GitHubService } from '../../services/githubService';

const githubService = new GitHubService();

export default {
  data: new SlashCommandBuilder()
    .setName('releases')
    .setDescription('Manage and view GitHub releases')
    .addSubcommand(subcommand =>
      subcommand
        .setName('latest')
        .setDescription('Show the latest release')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('List recent releases')
        .addIntegerOption(option =>
          option.setName('limit')
            .setDescription('Number of releases to show (1-10)')
            .setMinValue(1)
            .setMaxValue(10)
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('view')
        .setDescription('View specific release by tag')
        .addStringOption(option =>
          option.setName('tag')
            .setDescription('Release tag (e.g., v1.0.0)')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('downloads')
        .setDescription('Show download statistics for releases')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('compare')
        .setDescription('Compare two releases')
        .addStringOption(option =>
          option.setName('from')
            .setDescription('Earlier release tag')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('to')
            .setDescription('Later release tag')
            .setRequired(true)
        )
    ),

  async execute(interaction: CommandInteraction) {
    if (!githubService.isServiceEnabled()) {
      await interaction.reply({
        content: '🔧 GitHub service is not configured. Please contact an administrator.',
        ephemeral: true
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();
    
    await interaction.deferReply();

    try {
      switch (subcommand) {
        case 'latest':
          await this.handleLatest(interaction);
          break;
        case 'list':
          await this.handleList(interaction);
          break;
        case 'view':
          await this.handleView(interaction);
          break;
        case 'downloads':
          await this.handleDownloads(interaction);
          break;
        case 'compare':
          await this.handleCompare(interaction);
          break;
      }
    } catch (error) {
      await interaction.editReply({
        content: '❌ Error fetching release data. Please try again later.'
      });
    }
  },

  async handleLatest(interaction: CommandInteraction) {
    const release = await githubService.getLatestRelease();

    const embed = new EmbedBuilder()
      .setColor(0x28a745)
      .setTitle(`🚀 Latest Release: ${release.name || release.tag_name}`)
      .setURL(release.html_url)
      .setDescription(this.formatReleaseBody(release.body))
      .setThumbnail('https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png')
      .addFields(
        { 
          name: '🏷️ Tag', 
          value: `\`${release.tag_name}\``, 
          inline: true 
        },
        { 
          name: '📅 Published', 
          value: `<t:${Math.floor(new Date(release.published_at).getTime() / 1000)}:F>`, 
          inline: true 
        },
        { 
          name: '⚡ Type', 
          value: release.prerelease ? '🧪 Pre-release' : '✅ Stable', 
          inline: true 
        }
      )
      .setTimestamp();

    if (release.author) {
      embed.setAuthor({
        name: `Released by ${release.author.login}`,
        iconURL: release.author.avatar_url,
      });
    }

    // Add download assets
    if (release.assets && release.assets.length > 0) {
      const assetList = release.assets.slice(0, 5).map(asset => {
        const sizeInMB = (asset.size / 1024 / 1024).toFixed(1);
        return `📦 [${asset.name}](${asset.browser_download_url}) (${sizeInMB}MB, ${asset.download_count.toLocaleString()} downloads)`;
      }).join('\n');
      
      embed.addFields({ 
        name: '📦 Download Assets', 
        value: assetList, 
        inline: false 
      });

      if (release.assets.length > 5) {
        embed.setFooter({ text: `... and ${release.assets.length - 5} more assets` });
      }
    }

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View on GitHub')
          .setStyle(ButtonStyle.Link)
          .setURL(release.html_url),
        new ButtonBuilder()
          .setLabel('All Releases')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/releases`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleList(interaction: CommandInteraction) {
    const limit = interaction.options.get('limit')?.value as number || 5;
    const releases = await githubService.getAllReleases(limit);

    if (releases.length === 0) {
      await interaction.editReply('📋 No releases found.');
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('📋 Recent Releases')
      .setURL(`${githubService.getRepoUrl()}/releases`)
      .setDescription(`Showing ${releases.length} most recent releases`)
      .setTimestamp();

    releases.forEach(release => {
      const publishedDate = new Date(release.published_at);
      const timeAgo = this.getTimeAgo(publishedDate);
      const assetCount = release.assets.length;
      const totalDownloads = release.assets.reduce((sum, asset) => sum + asset.download_count, 0);

      const value = [
        `📅 **Published:** ${timeAgo}`,
        `📦 **Assets:** ${assetCount} (${totalDownloads.toLocaleString()} total downloads)`,
        `⚡ **Type:** ${release.prerelease ? '🧪 Pre-release' : '✅ Stable'}`,
        `🔗 [View Release](${release.html_url})`
      ].join('\n');

      embed.addFields({
        name: `🚀 ${release.name || release.tag_name}`,
        value: value,
        inline: false
      });
    });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('All Releases')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/releases`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleView(interaction: CommandInteraction) {
    const tag = interaction.options.get('tag', true).value as string;
    const release = await githubService.getReleaseByTag(tag);

    if (!release) {
      await interaction.editReply(`❌ Release with tag "${tag}" not found.`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(release.prerelease ? 0xff9500 : 0x28a745)
      .setTitle(`🚀 Release: ${release.name || release.tag_name}`)
      .setURL(release.html_url)
      .setDescription(this.formatReleaseBody(release.body))
      .addFields(
        { name: '🏷️ Tag', value: `\`${release.tag_name}\``, inline: true },
        { 
          name: '📅 Published', 
          value: `<t:${Math.floor(new Date(release.published_at).getTime() / 1000)}:F>`, 
          inline: true 
        },
        { name: '⚡ Type', value: release.prerelease ? '🧪 Pre-release' : '✅ Stable', inline: true }
      )
      .setTimestamp();

    if (release.author) {
      embed.setAuthor({
        name: `Released by ${release.author.login}`,
        iconURL: release.author.avatar_url,
      });
    }

    // Add detailed asset information
    if (release.assets && release.assets.length > 0) {
      const totalDownloads = release.assets.reduce((sum, asset) => sum + asset.download_count, 0);
      
      embed.addFields({
        name: '📊 Download Statistics',
        value: `**Total Downloads:** ${totalDownloads.toLocaleString()}\n**Assets:** ${release.assets.length}`,
        inline: false
      });

      const assetList = release.assets.map(asset => {
        const sizeInMB = (asset.size / 1024 / 1024).toFixed(1);
        return `📦 [${asset.name}](${asset.browser_download_url})\n   📏 ${sizeInMB}MB • 📥 ${asset.download_count.toLocaleString()} downloads`;
      }).join('\n\n');
      
      embed.addFields({ 
        name: '📦 Download Assets', 
        value: assetList, 
        inline: false 
      });
    }

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View on GitHub')
          .setStyle(ButtonStyle.Link)
          .setURL(release.html_url)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleDownloads(interaction: CommandInteraction) {
    const releases = await githubService.getAllReleases(10);

    if (releases.length === 0) {
      await interaction.editReply('📋 No releases found.');
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('📊 Release Download Statistics')
      .setURL(`${githubService.getRepoUrl()}/releases`)
      .setTimestamp();

    let totalDownloads = 0;
    const releaseStats: Array<{name: string, downloads: number, assets: number}> = [];

    releases.forEach(release => {
      const downloads = release.assets.reduce((sum, asset) => sum + asset.download_count, 0);
      totalDownloads += downloads;
      releaseStats.push({
        name: release.name || release.tag_name,
        downloads: downloads,
        assets: release.assets.length
      });
    });

    // Sort by downloads
    releaseStats.sort((a, b) => b.downloads - a.downloads);

    embed.setDescription(`**Total Downloads Across All Releases:** ${totalDownloads.toLocaleString()}`);

    releaseStats.slice(0, 8).forEach((release, index) => {
      const position = index + 1;
      const percentage = totalDownloads > 0 ? ((release.downloads / totalDownloads) * 100).toFixed(1) : '0.0';
      
      embed.addFields({
        name: `${position}. ${release.name}`,
        value: `📥 **${release.downloads.toLocaleString()}** downloads (${percentage}%)\n📦 ${release.assets} assets`,
        inline: true
      });
    });

    await interaction.editReply({ embeds: [embed] });
  },

  async handleCompare(interaction: CommandInteraction) {
    const fromTag = interaction.options.get('from', true).value as string;
    const toTag = interaction.options.get('to', true).value as string;

    const [fromRelease, toRelease] = await Promise.all([
      githubService.getReleaseByTag(fromTag),
      githubService.getReleaseByTag(toTag)
    ]);

    if (!fromRelease) {
      await interaction.editReply(`❌ Release "${fromTag}" not found.`);
      return;
    }

    if (!toRelease) {
      await interaction.editReply(`❌ Release "${toTag}" not found.`);
      return;
    }

    const fromDate = new Date(fromRelease.published_at);
    const toDate = new Date(toRelease.published_at);
    const daysDiff = Math.abs(Math.floor((toDate.getTime() - fromDate.getTime()) / (1000 * 60 * 60 * 24)));

    const fromDownloads = fromRelease.assets.reduce((sum, asset) => sum + asset.download_count, 0);
    const toDownloads = toRelease.assets.reduce((sum, asset) => sum + asset.download_count, 0);

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle(`🔍 Release Comparison: ${fromTag} → ${toTag}`)
      .setURL(`${githubService.getRepoUrl()}/compare/${fromTag}...${toTag}`)
      .setDescription(`Comparing releases with ${daysDiff} days between them`)
      .addFields(
        {
          name: `📊 ${fromRelease.name || fromTag}`,
          value: [
            `📅 **Published:** <t:${Math.floor(fromDate.getTime() / 1000)}:D>`,
            `📥 **Downloads:** ${fromDownloads.toLocaleString()}`,
            `📦 **Assets:** ${fromRelease.assets.length}`,
            `⚡ **Type:** ${fromRelease.prerelease ? '🧪 Pre-release' : '✅ Stable'}`
          ].join('\n'),
          inline: true
        },
        {
          name: `📊 ${toRelease.name || toTag}`,
          value: [
            `📅 **Published:** <t:${Math.floor(toDate.getTime() / 1000)}:D>`,
            `📥 **Downloads:** ${toDownloads.toLocaleString()}`,
            `📦 **Assets:** ${toRelease.assets.length}`,
            `⚡ **Type:** ${toRelease.prerelease ? '🧪 Pre-release' : '✅ Stable'}`
          ].join('\n'),
          inline: true
        },
        {
          name: '📈 Changes',
          value: [
            `⏱️ **Time Difference:** ${daysDiff} days`,
            `📥 **Download Difference:** ${(toDownloads - fromDownloads).toLocaleString()}`,
            `📦 **Asset Difference:** ${toRelease.assets.length - fromRelease.assets.length}`
          ].join('\n'),
          inline: false
        }
      )
      .setTimestamp();

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('Compare on GitHub')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/compare/${fromTag}...${toTag}`),
        new ButtonBuilder()
          .setLabel('View Changelog')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/releases`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  formatReleaseBody(body: string): string {
    if (!body) return 'No release notes available.';
    
    // Truncate if too long
    if (body.length > 500) {
      return body.substring(0, 500) + '...';
    }
    
    return body;
  },

  getTimeAgo(date: Date): string {
    const now = new Date();
    const diffInMs = now.getTime() - date.getTime();
    const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24));

    if (diffInDays === 0) return 'Today';
    if (diffInDays === 1) return 'Yesterday';
    if (diffInDays < 30) return `${diffInDays} days ago`;
    if (diffInDays < 365) return `${Math.floor(diffInDays / 30)} months ago`;
    return `${Math.floor(diffInDays / 365)} years ago`;
  },

  cooldown: 10,
};