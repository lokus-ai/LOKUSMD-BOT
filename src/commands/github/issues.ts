import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ButtonBuilder, ActionRowBuilder, ButtonStyle } from 'discord.js';
import { GitHubService } from '../../services/githubService';
import { GitHubOAuthService } from '../../services/githubOAuth';
import { TicketGitHubIntegration } from '../../services/ticketGitHubIntegration';

const githubService = new GitHubService();
const oauthService = new GitHubOAuthService();
const ticketIntegration = new TicketGitHubIntegration(githubService, oauthService);

export default {
  data: new SlashCommandBuilder()
    .setName('issues')
    .setDescription('Manage and view GitHub issues')
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('View GitHub issues')
        .addStringOption(option =>
          option.setName('state')
            .setDescription('Issue state to filter by')
            .addChoices(
              { name: 'Open', value: 'open' },
              { name: 'Closed', value: 'closed' },
              { name: 'All', value: 'all' }
            )
            .setRequired(false)
        )
        .addIntegerOption(option =>
          option.setName('limit')
            .setDescription('Number of issues to show (1-10)')
            .setMinValue(1)
            .setMaxValue(10)
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('view')
        .setDescription('View specific issue details')
        .addIntegerOption(option =>
          option.setName('number')
            .setDescription('Issue number')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('create')
        .setDescription('Create a new GitHub issue')
        .addStringOption(option =>
          option.setName('title')
            .setDescription('Issue title')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('description')
            .setDescription('Issue description')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('type')
            .setDescription('Issue type')
            .addChoices(
              { name: 'Bug Report', value: 'bug' },
              { name: 'Feature Request', value: 'enhancement' },
              { name: 'Question', value: 'question' },
              { name: 'Documentation', value: 'documentation' }
            )
            .setRequired(false)
        )
        .addStringOption(option =>
          option.setName('labels')
            .setDescription('Comma-separated labels')
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('milestones')
        .setDescription('View issue milestones')
        .addStringOption(option =>
          option.setName('state')
            .setDescription('Milestone state')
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
        .setName('labels')
        .setDescription('View repository labels')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('search')
        .setDescription('Search issues')
        .addStringOption(option =>
          option.setName('query')
            .setDescription('Search query')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('state')
            .setDescription('Issue state filter')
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
        .setName('recent')
        .setDescription('Show recently updated issues')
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
        case 'create':
          await this.handleCreate(interaction);
          break;
        case 'milestones':
          await this.handleMilestones(interaction);
          break;
        case 'labels':
          await this.handleLabels(interaction);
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
        content: '❌ Error fetching GitHub data. Please try again later.'
      });
    }
  },

  async handleList(interaction: CommandInteraction) {
    const state = interaction.options.get('state')?.value as 'open' | 'closed' | 'all' || 'open';
    const limit = interaction.options.get('limit')?.value as number || 5;

    const issues = await githubService.getIssues(state, limit);

    if (issues.length === 0) {
      await interaction.editReply(`📋 No ${state} issues found.`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(state === 'open' ? 0x28a745 : 0x6f42c1)
      .setTitle(`🐛 GitHub Issues (${state})`)
      .setURL(`${githubService.getRepoUrl()}/issues`)
      .setDescription(`Showing ${issues.length} ${state} issues`)
      .setTimestamp();

    issues.forEach(issue => {
      const labels = issue.labels.length > 0 
        ? issue.labels.map(label => `\`${label.name}\``).join(' ')
        : 'No labels';
      
      embed.addFields({
        name: `#${issue.number} ${issue.title}`,
        value: `👤 ${issue.user.login} • ${labels}\n🔗 [View Issue](${issue.html_url})`,
        inline: false
      });
    });

    await interaction.editReply({ embeds: [embed] });
  },

  async handleView(interaction: CommandInteraction) {
    const issueNumber = interaction.options.get('number', true).value as number;

    try {
      const searchResults = await githubService.searchIssues(`is:issue ${issueNumber}`, 1);
      const issue = searchResults.find(item => item.number === issueNumber);

      if (!issue) {
        await interaction.editReply(`❌ Issue #${issueNumber} not found.`);
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(issue.state === 'open' ? 0x28a745 : 0x6f42c1)
        .setTitle(`🐛 Issue #${issue.number}: ${issue.title}`)
        .setURL(issue.html_url)
        .setDescription(issue.body ? (issue.body.length > 500 ? issue.body.substring(0, 500) + '...' : issue.body) : 'No description provided')
        .setThumbnail(issue.user.avatar_url)
        .addFields(
          { name: '👤 Author', value: `[${issue.user.login}](${issue.user.html_url || '#'})`, inline: true },
          { name: '📊 State', value: issue.state === 'open' ? '🟢 Open' : '🔴 Closed', inline: true },
          { name: '📅 Created', value: `<t:${Math.floor(new Date(issue.created_at).getTime() / 1000)}:R>`, inline: true },
          { name: '🔄 Updated', value: `<t:${Math.floor(new Date(issue.updated_at).getTime() / 1000)}:R>`, inline: true }
        )
        .setTimestamp();

      if (issue.labels && issue.labels.length > 0) {
        const labels = issue.labels.map(label => `\`${label.name}\``).join(' ');
        embed.addFields({ name: '🏷️ Labels', value: labels, inline: false });
      }

      const buttons = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel('View on GitHub')
            .setStyle(ButtonStyle.Link)
            .setURL(issue.html_url),
          new ButtonBuilder()
            .setLabel('View Comments')
            .setStyle(ButtonStyle.Link)
            .setURL(`${issue.html_url}#issuecomment-area`)
        );

      await interaction.editReply({ embeds: [embed], components: [buttons] });
    } catch (error) {
      await interaction.editReply(`❌ Error fetching issue #${issueNumber}. It may not exist.`);
    }
  },

  async handleCreate(interaction: CommandInteraction) {
    const title = interaction.options.get('title', true).value as string;
    const description = interaction.options.get('description', true).value as string;
    const type = interaction.options.get('type')?.value as string || 'bug';
    const labelsInput = interaction.options.get('labels')?.value as string;

    // Check if user is verified
    const discordUserId = interaction.user.id;
    const isVerified = oauthService.isUserVerified(discordUserId);
    
    if (!isVerified) {
      await interaction.reply({
        content: '❌ You must verify your GitHub account to create issues. Use `/auth verify` first.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply();

    try {
      const labels = [type];
      if (labelsInput) {
        const additionalLabels = labelsInput.split(',').map(l => l.trim()).filter(l => l.length > 0);
        labels.push(...additionalLabels);
      }
      labels.push('created-via-discord');

      // Get verified user info
      const verification = oauthService.getUserVerification(discordUserId);
      const githubUser = await oauthService.getVerifiedGitHubUser(discordUserId);
      
      const issueBody = [
        description,
        '',
        '---',
        `**Created by:** ${githubUser?.login || 'Unknown'} via Discord`,
        `**Discord User:** <@${discordUserId}>`,
        `**Created at:** ${new Date().toISOString()}`
      ].join('\n');

      const issue = await githubService.createIssueFromTemplate(
        title,
        issueBody,
        labels
      );

      const embed = new EmbedBuilder()
        .setColor(0x28a745)
        .setTitle('✅ Issue Created Successfully')
        .setDescription(`Your issue has been created on GitHub!`)
        .addFields(
          { name: '🔢 Issue Number', value: `#${issue.number}`, inline: true },
          { name: '📝 Title', value: issue.title, inline: true },
          { name: '👤 Author', value: githubUser?.login || 'Unknown', inline: true },
          { name: '🏷️ Labels', value: labels.map(l => `\`${l}\``).join(' '), inline: false }
        )
        .setTimestamp();

      const buttons = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel('View Issue')
            .setStyle(ButtonStyle.Link)
            .setURL(issue.html_url),
          new ButtonBuilder()
            .setLabel('Edit Issue')
            .setStyle(ButtonStyle.Link)
            .setURL(`${issue.html_url}/edit`)
        );

      await interaction.editReply({ embeds: [embed], components: [buttons] });
    } catch (error) {
      await interaction.editReply('❌ Error creating issue. Please try again later.');
    }
  },

  async handleMilestones(interaction: CommandInteraction) {
    const state = interaction.options.get('state')?.value as 'open' | 'closed' | 'all' || 'open';
    
    const milestones = await githubService.getMilestones(state);

    if (milestones.length === 0) {
      await interaction.editReply(`📋 No ${state} milestones found.`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x6f42c1)
      .setTitle(`🎯 Milestones (${state})`)
      .setURL(`${githubService.getRepoUrl()}/milestones`)
      .setDescription(`Showing ${milestones.length} ${state} milestones`)
      .setTimestamp();

    milestones.slice(0, 5).forEach(milestone => {
      const progress = milestone.open_issues + milestone.closed_issues;
      const completionRate = progress > 0 ? ((milestone.closed_issues / progress) * 100).toFixed(1) : '0';
      const dueDate = milestone.due_on ? `\n📅 **Due:** <t:${Math.floor(new Date(milestone.due_on).getTime() / 1000)}:D>` : '';
      
      embed.addFields({
        name: `🎯 ${milestone.title}`,
        value: [
          milestone.description || 'No description',
          `📊 **Progress:** ${completionRate}% (${milestone.closed_issues}/${progress} issues)`,
          `👤 **Creator:** ${milestone.creator.login}${dueDate}`
        ].join('\n'),
        inline: false
      });
    });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View All Milestones')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/milestones`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleLabels(interaction: CommandInteraction) {
    const labels = await githubService.getLabels();

    if (labels.length === 0) {
      await interaction.editReply('📋 No labels found.');
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('🏷️ Repository Labels')
      .setURL(`${githubService.getRepoUrl()}/labels`)
      .setDescription(`Repository has ${labels.length} labels`)
      .setTimestamp();

    // Group labels by type
    const groupedLabels = {
      priority: labels.filter(l => l.name.startsWith('priority:')),
      type: labels.filter(l => ['bug', 'enhancement', 'question', 'documentation'].includes(l.name)),
      status: labels.filter(l => l.name.startsWith('status:')),
      other: labels.filter(l => 
        !l.name.startsWith('priority:') && 
        !['bug', 'enhancement', 'question', 'documentation'].includes(l.name) &&
        !l.name.startsWith('status:')
      )
    };

    Object.entries(groupedLabels).forEach(([group, groupLabels]) => {
      if (groupLabels.length > 0) {
        const labelList = groupLabels.slice(0, 8).map(label => {
          const colorHex = `#${label.color}`;
          return `\`${label.name}\` ${label.description ? `- ${label.description}` : ''}`;
        }).join('\n');
        
        embed.addFields({
          name: `${group.charAt(0).toUpperCase() + group.slice(1)} Labels`,
          value: labelList,
          inline: group !== 'other'
        });
      }
    });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('Manage Labels')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/labels`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleSearch(interaction: CommandInteraction) {
    const query = interaction.options.get('query', true).value as string;
    const state = interaction.options.get('state')?.value as string || 'all';

    let searchQuery = `is:issue ${query}`;
    if (state !== 'all') {
      searchQuery += ` is:${state}`;
    }

    const results = await githubService.searchIssues(searchQuery, 5);

    if (results.length === 0) {
      await interaction.editReply(`🔍 No issues found for query: "${query}"`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle(`🔍 Search Results: "${query}"`)
      .setURL(`${githubService.getRepoUrl()}/issues?q=${encodeURIComponent(searchQuery)}`)
      .setDescription(`Found ${results.length} issues`)
      .setTimestamp();

    results.forEach(issue => {
      const stateEmoji = issue.state === 'open' ? '🟢' : '🔴';
      const labels = issue.labels.length > 0 
        ? issue.labels.map(label => `\`${label.name}\``).join(' ')
        : 'No labels';
      
      embed.addFields({
        name: `${stateEmoji} #${issue.number} ${issue.title}`,
        value: [
          `👤 **Author:** ${issue.user.login}`,
          `🏷️ **Labels:** ${labels}`,
          `📅 **Updated:** <t:${Math.floor(new Date(issue.updated_at).getTime() / 1000)}:R>`,
          `🔗 [View Issue](${issue.html_url})`
        ].join('\n'),
        inline: false
      });
    });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View All Results')
          .setStyle(ButtonStyle.Link)
          .setURL(`${githubService.getRepoUrl()}/issues?q=${encodeURIComponent(searchQuery)}`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleRecent(interaction: CommandInteraction) {
    const days = interaction.options.get('days')?.value as number || 7;
    const sinceDate = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const allIssues = await githubService.getIssues('all', 20);
    const recentIssues = allIssues.filter(issue => new Date(issue.updated_at) >= sinceDate);

    if (recentIssues.length === 0) {
      await interaction.editReply(`📋 No issues updated in the last ${days} days.`);
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x28a745)
      .setTitle(`🕒 Recently Updated Issues (${days} days)`)
      .setURL(`${githubService.getRepoUrl()}/issues`)
      .setDescription(`Found ${recentIssues.length} recently updated issues`)
      .setTimestamp();

    recentIssues.slice(0, 5).forEach(issue => {
      const stateEmoji = issue.state === 'open' ? '🟢' : '🔴';
      const timeAgo = this.getTimeAgo(new Date(issue.updated_at));
      
      embed.addFields({
        name: `${stateEmoji} #${issue.number} ${issue.title}`,
        value: [
          `👤 **Author:** ${issue.user.login}`,
          `⏰ **Updated:** ${timeAgo}`,
          `🔗 [View Issue](${issue.html_url})`
        ].join('\n'),
        inline: false
      });
    });

    await interaction.editReply({ embeds: [embed] });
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

  cooldown: 15,
};