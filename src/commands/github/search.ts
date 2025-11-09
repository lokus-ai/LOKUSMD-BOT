import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ButtonBuilder, ActionRowBuilder, ButtonStyle } from 'discord.js';
import { GitHubService } from '../../services/githubService';

const githubService = new GitHubService();

export default {
  data: new SlashCommandBuilder()
    .setName('search')
    .setDescription('Advanced GitHub repository search')
    .addSubcommand(subcommand =>
      subcommand
        .setName('issues')
        .setDescription('Search issues and pull requests')
        .addStringOption(option =>
          option.setName('query')
            .setDescription('Search query (e.g., "bug", "label:enhancement", "author:username")')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('type')
            .setDescription('Type of items to search')
            .addChoices(
              { name: 'Issues only', value: 'issue' },
              { name: 'Pull requests only', value: 'pr' },
              { name: 'Both', value: 'all' }
            )
            .setRequired(false)
        )
        .addStringOption(option =>
          option.setName('state')
            .setDescription('State filter')
            .addChoices(
              { name: 'Open', value: 'open' },
              { name: 'Closed', value: 'closed' },
              { name: 'All', value: 'all' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('code')
        .setDescription('Search code within the repository')
        .addStringOption(option =>
          option.setName('query')
            .setDescription('Code search query (e.g., "function getName", "class User")')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('language')
            .setDescription('Programming language filter')
            .addChoices(
              { name: 'TypeScript', value: 'typescript' },
              { name: 'JavaScript', value: 'javascript' },
              { name: 'Python', value: 'python' },
              { name: 'Java', value: 'java' },
              { name: 'C++', value: 'cpp' },
              { name: 'Rust', value: 'rust' },
              { name: 'Go', value: 'go' }
            )
            .setRequired(false)
        )
        .addStringOption(option =>
          option.setName('path')
            .setDescription('File path filter (e.g., "src/", "*.ts")')
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('commits')
        .setDescription('Search commit messages and changes')
        .addStringOption(option =>
          option.setName('query')
            .setDescription('Commit search query (e.g., "fix bug", "add feature")')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('author')
            .setDescription('Commit author filter')
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('advanced')
        .setDescription('Advanced search with custom GitHub query syntax')
        .addStringOption(option =>
          option.setName('query')
            .setDescription('Advanced GitHub search query')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('type')
            .setDescription('Search type')
            .addChoices(
              { name: 'Issues & PRs', value: 'issues' },
              { name: 'Code', value: 'code' },
              { name: 'Commits', value: 'commits' },
              { name: 'Topics', value: 'topics' }
            )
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
        case 'issues':
          await this.handleIssueSearch(interaction);
          break;
        case 'code':
          await this.handleCodeSearch(interaction);
          break;
        case 'commits':
          await this.handleCommitSearch(interaction);
          break;
        case 'advanced':
          await this.handleAdvancedSearch(interaction);
          break;
      }
    } catch (error) {
      await interaction.editReply({
        content: '❌ Error performing search. Please try again later or check your search query.'
      });
    }
  },

  async handleIssueSearch(interaction: CommandInteraction) {
    const query = interaction.options.get('query', true).value as string;
    const type = interaction.options.get('type')?.value as string || 'all';
    const state = interaction.options.get('state')?.value as string || 'all';

    // Build the search query
    let searchQuery = query;
    
    if (type === 'issue') {
      searchQuery += ' is:issue';
    } else if (type === 'pr') {
      searchQuery += ' is:pr';
    }
    
    if (state !== 'all') {
      searchQuery += ` is:${state}`;
    }

    const results = await githubService.searchRepositoryContent(searchQuery, 'issues');

    if (!results.items || results.items.length === 0) {
      await interaction.editReply(`🔍 No ${type === 'all' ? 'issues or pull requests' : type === 'issue' ? 'issues' : 'pull requests'} found for: "${query}"`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle(`🔍 Search Results: "${query}"`)
      .setURL(`${githubService.getRepoUrl()}/search?q=${encodeURIComponent(searchQuery)}&type=Issues`)
      .setDescription(`Found ${results.total_count.toLocaleString()} results (showing first ${Math.min(results.items.length, 5)})`)
      .setTimestamp();

    results.items.slice(0, 5).forEach((item: any) => {
      const itemType = item.pull_request ? '🔄 PR' : '🐛 Issue';
      const stateEmoji = item.state === 'open' ? '🟢' : item.state === 'closed' ? '🔴' : '🟣';
      const labels = item.labels && item.labels.length > 0 
        ? item.labels.slice(0, 3).map((label: any) => `\`${label.name}\``).join(' ')
        : 'No labels';
      
      embed.addFields({
        name: `${itemType} #${item.number} ${item.title}`,
        value: [
          `${stateEmoji} **State:** ${item.state}`,
          `👤 **Author:** ${item.user.login}`,
          `🏷️ **Labels:** ${labels}`,
          `📅 **Updated:** <t:${Math.floor(new Date(item.updated_at).getTime() / 1000)}:R>`,
          `🔗 [View ${item.pull_request ? 'PR' : 'Issue'}](${item.html_url})`
        ].join('\n'),
        inline: false
      });
    });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View All Results')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/search?q=${encodeURIComponent(searchQuery)}&type=Issues`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleCodeSearch(interaction: CommandInteraction) {
    const query = interaction.options.get('query', true).value as string;
    const language = interaction.options.get('language')?.value as string;
    const path = interaction.options.get('path')?.value as string;

    // Build the search query
    let searchQuery = query;
    
    if (language) {
      searchQuery += ` language:${language}`;
    }
    
    if (path) {
      searchQuery += ` path:${path}`;
    }

    const results = await githubService.searchRepositoryContent(searchQuery, 'code');

    if (!results.items || results.items.length === 0) {
      await interaction.editReply(`🔍 No code found for: "${query}"`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0xff6b35)
      .setTitle(`💻 Code Search: "${query}"`)
      .setURL(`${githubService.getRepoUrl()}/search?q=${encodeURIComponent(searchQuery)}&type=Code`)
      .setDescription(`Found ${results.total_count.toLocaleString()} code results (showing first ${Math.min(results.items.length, 5)})`)
      .setTimestamp();

    results.items.slice(0, 5).forEach((item: any) => {
      const fileExtension = item.name.split('.').pop() || '';
      const pathDisplay = item.path.length > 50 ? '...' + item.path.slice(-47) : item.path;
      
      embed.addFields({
        name: `📄 ${item.name}`,
        value: [
          `📁 **Path:** \`${pathDisplay}\``,
          `🔧 **Extension:** \`${fileExtension}\``,
          `📊 **Repository:** ${item.repository || 'Current'}`,
          `🔗 [View File](${item.html_url})`
        ].join('\n'),
        inline: false
      });
    });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View All Results')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/search?q=${encodeURIComponent(searchQuery)}&type=Code`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleCommitSearch(interaction: CommandInteraction) {
    const query = interaction.options.get('query', true).value as string;
    const author = interaction.options.get('author')?.value as string;

    // Build the search query
    let searchQuery = query;
    
    if (author) {
      searchQuery += ` author:${author}`;
    }

    const results = await githubService.searchRepositoryContent(searchQuery, 'commits');

    if (!results.items || results.items.length === 0) {
      await interaction.editReply(`🔍 No commits found for: "${query}"`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x28a745)
      .setTitle(`📝 Commit Search: "${query}"`)
      .setURL(`${githubService.getRepoUrl()}/search?q=${encodeURIComponent(searchQuery)}&type=Commits`)
      .setDescription(`Found ${results.total_count.toLocaleString()} commit results (showing first ${Math.min(results.items.length, 5)})`)
      .setTimestamp();

    results.items.slice(0, 5).forEach((item: any) => {
      const commitMessage = item.message.length > 100 ? item.message.substring(0, 97) + '...' : item.message;
      const shortSha = item.sha.substring(0, 7);
      
      embed.addFields({
        name: `📝 ${commitMessage}`,
        value: [
          `🔧 **SHA:** \`${shortSha}\``,
          `👤 **Author:** ${item.author || 'Unknown'}`,
          `📅 **Date:** <t:${Math.floor(new Date(item.date).getTime() / 1000)}:F>`,
          `🔗 [View Commit](${item.html_url})`
        ].join('\n'),
        inline: false
      });
    });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View All Results')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/search?q=${encodeURIComponent(searchQuery)}&type=Commits`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleAdvancedSearch(interaction: CommandInteraction) {
    const query = interaction.options.get('query', true).value as string;
    const type = interaction.options.get('type', true).value as string;

    const results = await githubService.searchRepositoryContent(query, type as any);

    if (!results.items || results.items.length === 0) {
      await interaction.editReply(`🔍 No ${type} found for advanced query: "${query}"`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x8b5cf6)
      .setTitle(`🔍 Advanced Search: "${query}"`)
      .setDescription(`Found ${results.total_count.toLocaleString()} ${type} results (showing first ${Math.min(results.items.length, 5)})`)
      .setTimestamp();

    // Handle different result types
    if (type === 'issues') {
      results.items.slice(0, 5).forEach((item: any) => {
        const itemType = item.pull_request ? '🔄 PR' : '🐛 Issue';
        const stateEmoji = item.state === 'open' ? '🟢' : '🔴';
        
        embed.addFields({
          name: `${itemType} #${item.number} ${item.title}`,
          value: [
            `${stateEmoji} **State:** ${item.state}`,
            `👤 **Author:** ${item.user.login}`,
            `📅 **Updated:** <t:${Math.floor(new Date(item.updated_at).getTime() / 1000)}:R>`,
            `🔗 [View](${item.html_url})`
          ].join('\n'),
          inline: false
        });
      });
    } else if (type === 'code') {
      results.items.slice(0, 5).forEach((item: any) => {
        embed.addFields({
          name: `📄 ${item.name}`,
          value: [
            `📁 **Path:** \`${item.path}\``,
            `🔗 [View File](${item.html_url})`
          ].join('\n'),
          inline: false
        });
      });
    } else if (type === 'commits') {
      results.items.slice(0, 5).forEach((item: any) => {
        const shortSha = item.sha ? item.sha.substring(0, 7) : 'Unknown';
        embed.addFields({
          name: `📝 ${item.message}`,
          value: [
            `🔧 **SHA:** \`${shortSha}\``,
            `👤 **Author:** ${item.author || 'Unknown'}`,
            `🔗 [View Commit](${item.html_url})`
          ].join('\n'),
          inline: false
        });
      });
    } else if (type === 'topics') {
      results.items.slice(0, 5).forEach((item: any) => {
        embed.addFields({
          name: `🏷️ ${item.display_name || item.name}`,
          value: item.description || 'No description',
          inline: false
        });
      });
    }

    // Add search tips
    embed.addFields({
      name: '💡 Search Tips',
      value: [
        '• Use `label:bug` to search by labels',
        '• Use `author:username` to filter by author',
        '• Use `language:typescript` for code searches',
        '• Use `is:open` or `is:closed` for state',
        '• Use quotes for exact phrases: `"exact phrase"`'
      ].join('\n'),
      inline: false
    });

    const searchUrl = `${githubService.getRepoUrl()}/search?q=${encodeURIComponent(query)}&type=${type.charAt(0).toUpperCase() + type.slice(1)}`;
    
    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View All Results')
          .setStyle(ButtonStyle.Link)
          .setURL(searchUrl),
        new ButtonBuilder()
          .setLabel('GitHub Search Syntax')
          .setStyle(ButtonStyle.Link)
          .setURL('https://docs.github.com/en/search-github/searching-on-github')
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  cooldown: 10,
};