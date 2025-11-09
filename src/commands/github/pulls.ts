import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ButtonBuilder, ActionRowBuilder, ButtonStyle } from 'discord.js';
import { GitHubService } from '../../services/githubService';

const githubService = new GitHubService();

export default {
  data: new SlashCommandBuilder()
    .setName('pulls')
    .setDescription('Manage and view GitHub pull requests')
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('List pull requests')
        .addStringOption(option =>
          option.setName('state')
            .setDescription('PR state to filter by')
            .addChoices(
              { name: 'Open', value: 'open' },
              { name: 'Closed', value: 'closed' },
              { name: 'All', value: 'all' }
            )
            .setRequired(false)
        )
        .addIntegerOption(option =>
          option.setName('limit')
            .setDescription('Number of PRs to show (1-10)')
            .setMinValue(1)
            .setMaxValue(10)
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('view')
        .setDescription('View detailed information about a specific PR')
        .addIntegerOption(option =>
          option.setName('number')
            .setDescription('PR number')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('search')
        .setDescription('Search pull requests')
        .addStringOption(option =>
          option.setName('query')
            .setDescription('Search query')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('recent')
        .setDescription('Show recently updated PRs')
        .addIntegerOption(option =>
          option.setName('days')
            .setDescription('Days to look back (default: 7)')
            .setMinValue(1)
            .setMaxValue(30)
            .setRequired(false)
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
        case 'list':
          await this.handleList(interaction);
          break;
        case 'view':
          await this.handleView(interaction);
          break;
        case 'search':
          await this.handleSearch(interaction);
          break;
        case 'recent':
          await this.handleRecent(interaction);
          break;
      }
    } catch (error) {
      await interaction.editReply({
        content: '❌ Error fetching pull request data. Please try again later.'
      });
    }
  },

  async handleList(interaction: CommandInteraction) {
    const state = interaction.options.get('state')?.value as 'open' | 'closed' | 'all' || 'open';
    const limit = interaction.options.get('limit')?.value as number || 5;

    const prs = await githubService.getPullRequests(state, limit);

    if (prs.length === 0) {
      await interaction.editReply(`📋 No ${state} pull requests found.`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(this.getStateColor(state))
      .setTitle(`🔄 Pull Requests (${state})`)
      .setURL(`${githubService.getRepoUrl()}/pulls`)
      .setDescription(`Showing ${prs.length} ${state} pull requests`)
      .setTimestamp()
      .setThumbnail('https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png');

    prs.forEach(pr => {
      const status = this.getPRStatus(pr);
      const timeAgo = this.getTimeAgo(new Date(pr.updated_at));
      
      embed.addFields({
        name: `#${pr.number} ${pr.title}`,
        value: `👤 **Author:** ${pr.user.login}\n${status}\n⏰ **Updated:** ${timeAgo}\n🔗 [View PR](${pr.html_url})`,
        inline: false
      });
    });

    // Add navigation buttons
    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('Repository')
          .setStyle(ButtonStyle.Link)
          .setURL(githubService.getRepoUrl()),
        new ButtonBuilder()
          .setLabel('Open PRs')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/pulls?q=is%3Aopen`),
        new ButtonBuilder()
          .setLabel('Closed PRs')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/pulls?q=is%3Aclosed`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleView(interaction: CommandInteraction) {
    const prNumber = interaction.options.get('number', true).value as number;

    try {
      // Get PR details using the search function to find the specific PR
      const searchResults = await githubService.searchRepositoryContent(`is:pr ${prNumber}`, 'issues');
      const pr = searchResults.items.find((item: any) => item.number === prNumber);

      if (!pr) {
        await interaction.editReply(`❌ Pull request #${prNumber} not found.`);
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(this.getStateColor(pr.state))
        .setTitle(`🔄 PR #${pr.number}: ${pr.title}`)
        .setURL(pr.html_url)
        .setDescription(pr.body ? (pr.body.length > 300 ? pr.body.substring(0, 300) + '...' : pr.body) : 'No description provided')
        .setThumbnail(pr.user.avatar_url)
        .addFields(
          { name: '👤 Author', value: `[${pr.user.login}](${pr.user.html_url || '#'})`, inline: true },
          { name: '📊 State', value: this.getPRStatus(pr), inline: true },
          { name: '📅 Created', value: `<t:${Math.floor(new Date(pr.created_at).getTime() / 1000)}:R>`, inline: true },
          { name: '🔄 Updated', value: `<t:${Math.floor(new Date(pr.updated_at).getTime() / 1000)}:R>`, inline: true }
        )
        .setTimestamp();

      if (pr.labels && pr.labels.length > 0) {
        const labels = pr.labels.map((label: any) => `\`${label.name}\``).join(' ');
        embed.addFields({ name: '🏷️ Labels', value: labels, inline: false });
      }

      if (pr.merged_at) {
        embed.addFields({ 
          name: '✅ Merged', 
          value: `<t:${Math.floor(new Date(pr.merged_at).getTime() / 1000)}:R>`, 
          inline: true 
        });
      }

      const buttons = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel('View on GitHub')
            .setStyle(ButtonStyle.Link)
            .setURL(pr.html_url),
          new ButtonBuilder()
            .setLabel('View Files')
            .setStyle(ButtonStyle.Link)
            .setURL(`${pr.html_url}/files`)
        );

      await interaction.editReply({ embeds: [embed], components: [buttons] });
    } catch (error) {
      await interaction.editReply(`❌ Error fetching pull request #${prNumber}. It may not exist.`);
    }
  },

  async handleSearch(interaction: CommandInteraction) {
    const query = interaction.options.get('query', true).value as string;

    const results = await githubService.searchRepositoryContent(`is:pr ${query}`, 'issues');

    if (!results.items || results.items.length === 0) {
      await interaction.editReply(`🔍 No pull requests found for query: "${query}"`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle(`🔍 PR Search Results: "${query}"`)
      .setURL(`${githubService.getRepoUrl()}/pulls?q=${encodeURIComponent(query)}`)
      .setDescription(`Found ${Math.min(results.items.length, 5)} pull requests`)
      .setTimestamp();

    results.items.slice(0, 5).forEach((pr: any) => {
      const status = this.getPRStatus(pr);
      const labels = pr.labels && pr.labels.length > 0 
        ? pr.labels.map((label: any) => `\`${label.name}\``).join(' ')
        : 'No labels';
      
      embed.addFields({
        name: `#${pr.number} ${pr.title}`,
        value: `👤 ${pr.user.login} • ${status}\n🏷️ ${labels}\n🔗 [View PR](${pr.html_url})`,
        inline: false
      });
    });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View All Results')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/pulls?q=${encodeURIComponent(query)}`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleRecent(interaction: CommandInteraction) {
    const days = interaction.options.get('days')?.value as number || 7;
    const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const allPRs = await githubService.getPullRequests('all', 20);
    const recentPRs = allPRs.filter(pr => new Date(pr.updated_at) >= sinceDate);

    if (recentPRs.length === 0) {
      await interaction.editReply(`📋 No pull requests updated in the last ${days} days.`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x28a745)
      .setTitle(`🕒 Recently Updated PRs (${days} days)`)
      .setURL(`${githubService.getRepoUrl()}/pulls`)
      .setDescription(`Found ${recentPRs.length} recently updated pull requests`)
      .setTimestamp();

    recentPRs.slice(0, 5).forEach(pr => {
      const status = this.getPRStatus(pr);
      const timeAgo = this.getTimeAgo(new Date(pr.updated_at));
      
      embed.addFields({
        name: `#${pr.number} ${pr.title}`,
        value: `👤 **Author:** ${pr.user.login}\n${status}\n⏰ **Updated:** ${timeAgo}\n🔗 [View PR](${pr.html_url})`,
        inline: false
      });
    });

    await interaction.editReply({ embeds: [embed] });
  },

  getStateColor(state: string): number {
    switch (state) {
      case 'open': return 0x28a745;
      case 'closed': return 0x6f42c1;
      case 'merged': return 0x8b5cf6;
      default: return 0x7289da;
    }
  },

  getPRStatus(pr: any): string {
    if (pr.draft) return '🚧 **Status:** Draft';
    if (pr.state === 'merged' || pr.merged_at) return '✅ **Status:** Merged';
    if (pr.state === 'closed') return '❌ **Status:** Closed';
    return '⏳ **Status:** Open';
  },

  getTimeAgo(date: Date): string {
    const now = new Date();
    const diffInMs = now.getTime() - date.getTime();
    const diffInHours = Math.floor(diffInMs / (1000 * 60 * 60));
    const diffInDays = Math.floor(diffInHours / 24);

    if (diffInDays > 0) {
      return `${diffInDays} day${diffInDays > 1 ? 's' : ''} ago`;
    } else if (diffInHours > 0) {
      return `${diffInHours} hour${diffInHours > 1 ? 's' : ''} ago`;
    } else {
      return 'Recently';
    }
  },

  cooldown: 10,
};