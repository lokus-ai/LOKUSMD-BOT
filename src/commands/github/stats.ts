import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ButtonBuilder, ActionRowBuilder, ButtonStyle } from 'discord.js';
import { GitHubService } from '../../services/githubService';

const githubService = new GitHubService();

export default {
  data: new SlashCommandBuilder()
    .setName('stats')
    .setDescription('View comprehensive GitHub repository statistics')
    .addSubcommand(subcommand =>
      subcommand
        .setName('overview')
        .setDescription('General repository statistics')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('contributors')
        .setDescription('Top contributors and contribution stats')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('languages')
        .setDescription('Programming language breakdown')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('activity')
        .setDescription('Recent repository activity')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('workflows')
        .setDescription('CI/CD workflow statistics')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('milestones')
        .setDescription('Project milestone progress')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('comprehensive')
        .setDescription('Complete repository analysis')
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
        case 'overview':
          await this.handleOverview(interaction);
          break;
        case 'contributors':
          await this.handleContributors(interaction);
          break;
        case 'languages':
          await this.handleLanguages(interaction);
          break;
        case 'activity':
          await this.handleActivity(interaction);
          break;
        case 'workflows':
          await this.handleWorkflows(interaction);
          break;
        case 'milestones':
          await this.handleMilestones(interaction);
          break;
        case 'comprehensive':
          await this.handleComprehensive(interaction);
          break;
      }
    } catch (error) {
      await interaction.editReply({
        content: '❌ Error fetching repository statistics. Please try again later.'
      });
    }
  },

  async handleOverview(interaction: CommandInteraction) {
    const stats = await githubService.getRepositoryStats();

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle(`📊 ${stats.name} - Repository Overview`)
      .setURL(stats.html_url)
      .setDescription(stats.description || 'No description available')
      .setThumbnail('https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png')
      .addFields(
        { name: '⭐ Stars', value: stats.stars.toLocaleString(), inline: true },
        { name: '🍴 Forks', value: stats.forks.toLocaleString(), inline: true },
        { name: '👁️ Watchers', value: stats.watchers.toLocaleString(), inline: true },
        { name: '🐛 Open Issues', value: stats.open_issues.toLocaleString(), inline: true },
        { name: '📂 Size', value: `${(stats.size / 1024).toFixed(1)} MB`, inline: true },
        { name: '📝 Primary Language', value: stats.language || 'Mixed', inline: true },
        { name: '📄 License', value: stats.license, inline: true },
        { name: '🌿 Default Branch', value: stats.default_branch, inline: true },
        { name: '📅 Created', value: `<t:${Math.floor(new Date(stats.created_at).getTime() / 1000)}:D>`, inline: true }
      )
      .setFooter({ text: `Last updated ${new Date(stats.updated_at).toLocaleDateString()}` })
      .setTimestamp();

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View Repository')
          .setStyle(ButtonStyle.Link)
          .setURL(stats.html_url),
        new ButtonBuilder()
          .setLabel('Contributors')
          .setStyle(ButtonStyle.Link)
          .setURL(`${stats.html_url}/graphs/contributors`),
        new ButtonBuilder()
          .setLabel('Insights')
          .setStyle(ButtonStyle.Link)
          .setURL(`${stats.html_url}/pulse`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleContributors(interaction: CommandInteraction) {
    const stats = await githubService.getAdvancedStats();

    const embed = new EmbedBuilder()
      .setColor(0x28a745)
      .setTitle(`👥 ${stats.basic.name} - Contributors`)
      .setURL(`${stats.basic.html_url}/graphs/contributors`)
      .setDescription(`Total contributors: ${stats.contributors.total}`)
      .setTimestamp();

    if (stats.contributors.top.length > 0) {
      const topContributors = stats.contributors.top.slice(0, 10).map((contributor: any, index: number) => {
        const position = index + 1;
        const contributions = contributor.contributions.toLocaleString();
        return `${position}. [${contributor.login}](${contributor.html_url}) - **${contributions}** contributions`;
      }).join('\n');

      embed.addFields({
        name: '🏆 Top Contributors',
        value: topContributors,
        inline: false
      });

      // Add contribution distribution
      const totalContributions = stats.contributors.top.reduce((sum: number, c: any) => sum + c.contributions, 0);
      const topFivePercent = stats.contributors.top.slice(0, 5).reduce((sum: number, c: any) => sum + c.contributions, 0);
      const percentage = ((topFivePercent / totalContributions) * 100).toFixed(1);

      embed.addFields({
        name: '📊 Contribution Distribution',
        value: `Top 5 contributors account for **${percentage}%** of all contributions`,
        inline: false
      });
    }

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View All Contributors')
          .setStyle(ButtonStyle.Link)
          .setURL(`${stats.basic.html_url}/graphs/contributors`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleLanguages(interaction: CommandInteraction) {
    const stats = await githubService.getAdvancedStats();

    const embed = new EmbedBuilder()
      .setColor(0xff6b35)
      .setTitle(`💻 ${stats.basic.name} - Programming Languages`)
      .setURL(stats.basic.html_url)
      .setDescription(`Primary language: **${stats.languages.primary || 'Mixed'}**`)
      .setTimestamp();

    if (stats.languages.breakdown.length > 0) {
      // Create a visual representation
      const languageList = stats.languages.breakdown.map((lang: any, index: number) => {
        const barLength = Math.round((parseFloat(lang.percentage) / 100) * 20);
        const bar = '█'.repeat(barLength) + '░'.repeat(20 - barLength);
        const bytes = this.formatBytes(lang.bytes);
        return `**${lang.name}** ${lang.percentage}%\n\`${bar}\` ${bytes}`;
      }).join('\n\n');

      embed.addFields({
        name: '📊 Language Breakdown',
        value: languageList,
        inline: false
      });

      // Add summary statistics
      const totalBytes = stats.languages.breakdown.reduce((sum: number, lang: any) => sum + lang.bytes, 0);
      const languageCount = stats.languages.breakdown.length;

      embed.addFields({
        name: '📈 Summary',
        value: [
          `**Languages Used:** ${languageCount}`,
          `**Total Code Size:** ${this.formatBytes(totalBytes)}`,
          `**Most Used:** ${stats.languages.breakdown[0]?.name || 'N/A'} (${stats.languages.breakdown[0]?.percentage || '0'}%)`
        ].join('\n'),
        inline: false
      });
    } else {
      embed.addFields({
        name: '📊 Language Data',
        value: 'No language data available',
        inline: false
      });
    }

    await interaction.editReply({ embeds: [embed] });
  },

  async handleActivity(interaction: CommandInteraction) {
    const stats = await githubService.getAdvancedStats();

    const embed = new EmbedBuilder()
      .setColor(0x8b5cf6)
      .setTitle(`📈 ${stats.basic.name} - Recent Activity`)
      .setURL(`${stats.basic.html_url}/pulse`)
      .setDescription('Repository activity overview')
      .addFields(
        { 
          name: '📝 Recent Commits (30 days)', 
          value: stats.activity.recent_commits.toString(), 
          inline: true 
        },
        { 
          name: '🚀 Total Releases', 
          value: stats.activity.total_releases.toString(), 
          inline: true 
        },
        { 
          name: '🌿 Branches', 
          value: stats.activity.total_branches.toString(), 
          inline: true 
        },
        { 
          name: '🏷️ Tags', 
          value: stats.activity.total_tags.toString(), 
          inline: true 
        },
        { 
          name: '📅 Last Push', 
          value: `<t:${Math.floor(new Date(stats.basic.pushed_at).getTime() / 1000)}:R>`, 
          inline: true 
        },
        { 
          name: '🔄 Last Update', 
          value: `<t:${Math.floor(new Date(stats.basic.updated_at).getTime() / 1000)}:R>`, 
          inline: true 
        }
      )
      .setTimestamp();

    // Add branch information
    if (stats.branches && stats.branches.length > 0) {
      const branchList = stats.branches.slice(0, 5).map((branch: any) => {
        const protection = branch.protected ? '🔒' : '🔓';
        const isDefault = branch.name === stats.basic.default_branch ? '⭐' : '';
        return `${protection} ${isDefault} \`${branch.name}\``;
      }).join('\n');

      embed.addFields({
        name: `🌿 Branches (${stats.branches.length} total)`,
        value: branchList,
        inline: false
      });
    }

    // Add recent releases
    if (stats.recent_releases && stats.recent_releases.length > 0) {
      const releaseList = stats.recent_releases.slice(0, 3).map((release: any) => {
        const type = release.prerelease ? '🧪' : '✅';
        const date = new Date(release.published_at).toLocaleDateString();
        return `${type} **${release.name || release.tag_name}** (${date})`;
      }).join('\n');

      embed.addFields({
        name: '🚀 Recent Releases',
        value: releaseList,
        inline: false
      });
    }

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('Pulse')
          .setStyle(ButtonStyle.Link)
          .setURL(`${stats.basic.html_url}/pulse`),
        new ButtonBuilder()
          .setLabel('Network Graph')
          .setStyle(ButtonStyle.Link)
          .setURL(`${stats.basic.html_url}/network`),
        new ButtonBuilder()
          .setLabel('Commits')
          .setStyle(ButtonStyle.Link)
          .setURL(`${stats.basic.html_url}/commits`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleWorkflows(interaction: CommandInteraction) {
    try {
      const [workflows, workflowRuns] = await Promise.all([
        githubService.getWorkflows(),
        githubService.getWorkflowRuns(10)
      ]);

      const embed = new EmbedBuilder()
        .setColor(0x2ea043)
        .setTitle(`⚙️ CI/CD Workflows`)
        .setURL(`${githubService.getRepoUrl()}/actions`)
        .setDescription(`Repository has ${workflows.length} configured workflows`)
        .setTimestamp();

      if (workflows.length > 0) {
        const workflowList = workflows.slice(0, 5).map(workflow => {
          const status = workflow.state === 'active' ? '✅' : '❌';
          return `${status} **${workflow.name}**\n📁 \`${workflow.path}\``;
        }).join('\n\n');

        embed.addFields({
          name: '⚙️ Configured Workflows',
          value: workflowList,
          inline: false
        });
      }

      if (workflowRuns.length > 0) {
        // Calculate success rate
        const completedRuns = workflowRuns.filter(run => run.status === 'completed');
        const successfulRuns = completedRuns.filter(run => run.conclusion === 'success');
        const successRate = completedRuns.length > 0 ? ((successfulRuns.length / completedRuns.length) * 100).toFixed(1) : '0';

        embed.addFields({
          name: '📊 Workflow Statistics',
          value: [
            `**Total Runs:** ${workflowRuns.length}`,
            `**Success Rate:** ${successRate}%`,
            `**Active Workflows:** ${workflows.filter(w => w.state === 'active').length}`
          ].join('\n'),
          inline: false
        });

        // Recent runs
        const recentRuns = workflowRuns.slice(0, 5).map(run => {
          const status = this.getWorkflowStatus(run);
          const timeAgo = this.getTimeAgo(new Date(run.created_at));
          return `${status} **${run.name}** (${timeAgo})`;
        }).join('\n');

        embed.addFields({
          name: '🔄 Recent Runs',
          value: recentRuns,
          inline: false
        });
      }

      const buttons = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel('View Actions')
            .setStyle(ButtonStyle.Link)
            .setURL(`${githubService.getRepoUrl()}/actions`)
        );

      await interaction.editReply({ embeds: [embed], components: [buttons] });
    } catch (error) {
      await interaction.editReply('❌ Unable to fetch workflow data. The repository may not have Actions enabled.');
    }
  },

  async handleMilestones(interaction: CommandInteraction) {
    try {
      const [openMilestones, closedMilestones] = await Promise.all([
        githubService.getMilestones('open'),
        githubService.getMilestones('closed')
      ]);

      const allMilestones = [...openMilestones, ...closedMilestones];

      const embed = new EmbedBuilder()
        .setColor(0x6f42c1)
        .setTitle(`🎯 Project Milestones`)
        .setURL(`${githubService.getRepoUrl()}/milestones`)
        .setDescription(`${openMilestones.length} open • ${closedMilestones.length} closed`)
        .setTimestamp();

      if (openMilestones.length > 0) {
        const milestoneList = openMilestones.slice(0, 5).map(milestone => {
          const progress = milestone.open_issues + milestone.closed_issues;
          const completionRate = progress > 0 ? ((milestone.closed_issues / progress) * 100).toFixed(1) : '0';
          const dueDate = milestone.due_on ? `\n📅 Due: <t:${Math.floor(new Date(milestone.due_on).getTime() / 1000)}:D>` : '';
          
          return `**${milestone.title}**\n📊 ${completionRate}% complete (${milestone.closed_issues}/${progress} issues)${dueDate}`;
        }).join('\n\n');

        embed.addFields({
          name: '🎯 Open Milestones',
          value: milestoneList,
          inline: false
        });
      }

      if (closedMilestones.length > 0) {
        const recentClosed = closedMilestones.slice(0, 3).map(milestone => {
          const closedDate = milestone.closed_at ? new Date(milestone.closed_at).toLocaleDateString() : 'Unknown';
          return `✅ **${milestone.title}** (Completed: ${closedDate})`;
        }).join('\n');

        embed.addFields({
          name: '✅ Recently Completed',
          value: recentClosed,
          inline: false
        });
      }

      if (allMilestones.length === 0) {
        embed.addFields({
          name: '📋 No Milestones',
          value: 'This repository has no milestones configured.',
          inline: false
        });
      }

      const buttons = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel('View Milestones')
            .setStyle(ButtonStyle.Link)
            .setURL(`${githubService.getRepoUrl()}/milestones`)
        );

      await interaction.editReply({ embeds: [embed], components: [buttons] });
    } catch (error) {
      await interaction.editReply('❌ Unable to fetch milestone data.');
    }
  },

  async handleComprehensive(interaction: CommandInteraction) {
    const stats = await githubService.getAdvancedStats();

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle(`📊 ${stats.basic.name} - Comprehensive Analysis`)
      .setURL(stats.basic.html_url)
      .setDescription(stats.basic.description || 'Complete repository statistics and metrics')
      .setThumbnail('https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png')
      .addFields(
        // Basic metrics
        {
          name: '📈 Repository Metrics',
          value: [
            `⭐ **${stats.basic.stars.toLocaleString()}** stars`,
            `🍴 **${stats.basic.forks.toLocaleString()}** forks`,
            `👁️ **${stats.basic.watchers.toLocaleString()}** watchers`,
            `🐛 **${stats.basic.open_issues.toLocaleString()}** open issues`
          ].join('\n'),
          inline: true
        },
        // Activity metrics
        {
          name: '⚡ Activity Overview',
          value: [
            `🌿 **${stats.activity.total_branches}** branches`,
            `🚀 **${stats.activity.total_releases}** releases`,
            `📝 **${stats.activity.recent_commits}** recent commits`,
            `🏷️ **${stats.activity.total_tags}** tags`
          ].join('\n'),
          inline: true
        },
        // Development metrics
        {
          name: '💻 Development Info',
          value: [
            `📝 **${stats.languages.primary || 'Mixed'}** primary language`,
            `🔧 **${stats.languages.breakdown.length}** languages used`,
            `👥 **${stats.contributors.total}** contributors`,
            `📄 **${stats.basic.license}** license`
          ].join('\n'),
          inline: true
        }
      )
      .addFields(
        {
          name: '🏆 Top Contributors',
          value: stats.contributors.top.slice(0, 5).map((c: any, i: number) => 
            `${i + 1}. [${c.login}](${c.html_url}) (${c.contributions})`
          ).join('\n') || 'No contributors data',
          inline: true
        },
        {
          name: '💻 Language Distribution',
          value: stats.languages.breakdown.slice(0, 5).map((lang: any) => 
            `${lang.name}: **${lang.percentage}%**`
          ).join('\n') || 'No language data',
          inline: true
        },
        {
          name: '📅 Timeline',
          value: [
            `📅 **Created:** <t:${Math.floor(new Date(stats.basic.created_at).getTime() / 1000)}:D>`,
            `🔄 **Updated:** <t:${Math.floor(new Date(stats.basic.updated_at).getTime() / 1000)}:R>`,
            `📤 **Last Push:** <t:${Math.floor(new Date(stats.basic.pushed_at).getTime() / 1000)}:R>`
          ].join('\n'),
          inline: true
        }
      )
      .setFooter({ text: `Repository size: ${(stats.basic.size / 1024).toFixed(1)} MB` })
      .setTimestamp();

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('Repository')
          .setStyle(ButtonStyle.Link)
          .setURL(stats.basic.html_url),
        new ButtonBuilder()
          .setLabel('Insights')
          .setStyle(ButtonStyle.Link)
          .setURL(`${stats.basic.html_url}/pulse`),
        new ButtonBuilder()
          .setLabel('Contributors')
          .setStyle(ButtonStyle.Link)
          .setURL(`${stats.basic.html_url}/graphs/contributors`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  },

  getWorkflowStatus(run: any): string {
    if (run.status === 'completed') {
      switch (run.conclusion) {
        case 'success': return '✅';
        case 'failure': return '❌';
        case 'cancelled': return '🚫';
        case 'skipped': return '⏭️';
        default: return '❓';
      }
    }
    return run.status === 'in_progress' ? '🔄' : '⏳';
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