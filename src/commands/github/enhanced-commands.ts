/**
 * Enhanced GitHub Commands
 *
 * This file contains enhanced GitHub commands that leverage the new advanced features:
 * - /github pr <number> - View PR with code preview
 * - /github assign <issue> <@user> - Assign issue to Discord user
 * - /github commits [count] - View recent commits
 * - /github review <pr> - Interactive PR review
 * - /github watch <repo> - Watch repository events
 * - /github map <github-username> <@discord-user> - Map GitHub user to Discord
 *
 * To implement these commands, create separate files in src/commands/github/ directory:
 * - enhanced-pr.ts
 * - assign.ts
 * - commits.ts
 * - review.ts
 * - watch.ts
 * - usermap.ts
 */

import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ButtonBuilder, ActionRowBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import { GitHubService } from '../../services/githubService';
import { GitHubPRReviewService } from '../../services/githubPRReviews';
import { Pool } from 'pg';

// ==================== ENHANCED PR COMMAND ====================

export const enhancedPrCommand = {
  data: new SlashCommandBuilder()
    .setName('github-pr')
    .setDescription('View detailed PR information with code preview')
    .addIntegerOption(option =>
      option.setName('number')
        .setDescription('PR number')
        .setRequired(true)
    ),

  async execute(interaction: CommandInteraction, githubService: GitHubService) {
    await interaction.deferReply();

    try {
      const prNumber = interaction.options.get('number', true).value as number;
      const prDetails = await githubService.getPullRequestDetails(prNumber);
      const codeDiff = await githubService.getCodeDiff(prNumber, 15);

      const embed = new EmbedBuilder()
        .setColor(prDetails.state === 'merged' ? 0x8b5cf6 : prDetails.state === 'open' ? 0x28a745 : 0x6f42c1)
        .setTitle(`#${prDetails.number}: ${prDetails.title}`)
        .setURL(prDetails.html_url)
        .setDescription(prDetails.body.substring(0, 400) || 'No description')
        .setAuthor({
          name: prDetails.user.login,
          iconURL: prDetails.user.avatar_url,
          url: prDetails.user.html_url,
        })
        .addFields(
          { name: 'State', value: prDetails.state.toUpperCase(), inline: true },
          { name: 'Branch', value: `${prDetails.head.ref} → ${prDetails.base.ref}`, inline: true },
          { name: 'Changes', value: `+${prDetails.additions}/-${prDetails.deletions}`, inline: true },
          { name: 'Files', value: `${prDetails.changed_files}`, inline: true },
          { name: 'Commits', value: `${prDetails.commits}`, inline: true },
          { name: 'Reviews', value: `${prDetails.reviews.length}`, inline: true }
        );

      // Add code preview
      if (codeDiff && codeDiff.length > 0) {
        embed.addFields({ name: 'Code Preview', value: codeDiff.substring(0, 1000), inline: false });
      }

      // Add requested reviewers
      if (prDetails.requested_reviewers.length > 0) {
        const reviewers = prDetails.requested_reviewers.map((r: any) => r.login).join(', ');
        embed.addFields({ name: 'Requested Reviewers', value: reviewers, inline: false });
      }

      // Add review summary
      if (prDetails.reviews.length > 0) {
        const approved = prDetails.reviews.filter((r: any) => r.state === 'APPROVED').length;
        const changesRequested = prDetails.reviews.filter((r: any) => r.state === 'CHANGES_REQUESTED').length;
        const commented = prDetails.reviews.filter((r: any) => r.state === 'COMMENTED').length;

        let reviewSummary = '';
        if (approved > 0) reviewSummary += `✅ ${approved} Approved `;
        if (changesRequested > 0) reviewSummary += `❌ ${changesRequested} Changes Requested `;
        if (commented > 0) reviewSummary += `💬 ${commented} Commented`;

        embed.addFields({ name: 'Review Summary', value: reviewSummary.trim(), inline: false });
      }

      const buttons = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel('View on GitHub')
            .setStyle(ButtonStyle.Link)
            .setURL(prDetails.html_url),
          new ButtonBuilder()
            .setLabel('View Files')
            .setStyle(ButtonStyle.Link)
            .setURL(`${prDetails.html_url}/files`),
          new ButtonBuilder()
            .setLabel('View Commits')
            .setStyle(ButtonStyle.Link)
            .setURL(`${prDetails.html_url}/commits`)
        );

      await interaction.editReply({ embeds: [embed], components: [buttons] });
    } catch (error) {
      await interaction.editReply('Error fetching PR details. Please try again.');
    }
  },
};

// ==================== ASSIGN COMMAND ====================

export const assignCommand = {
  data: new SlashCommandBuilder()
    .setName('github-assign')
    .setDescription('Assign a GitHub issue to a Discord user')
    .addIntegerOption(option =>
      option.setName('issue')
        .setDescription('Issue number')
        .setRequired(true)
    )
    .addUserOption(option =>
      option.setName('user')
        .setDescription('Discord user to assign')
        .setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages),

  async execute(interaction: CommandInteraction, githubService: GitHubService, prReviewService: GitHubPRReviewService) {
    await interaction.deferReply();

    try {
      const issueNumber = interaction.options.get('issue', true).value as number;
      const user = interaction.options.getUser('user', true);

      // Get GitHub username from Discord user mapping
      const query = `SELECT github_username FROM github_user_mappings WHERE discord_id = $1`;
      // Assuming db is passed or accessible
      // const result = await db.query(query, [user.id]);

      // For now, prompt user to provide GitHub username
      await interaction.editReply({
        content: `To assign issue #${issueNumber} to ${user}, please provide their GitHub username using:\n\`/github-map <github-username> @${user.username}\``,
      });

      // Full implementation would:
      // 1. Look up GitHub username from mapping
      // 2. Call githubService.assignIssue(issueNumber, [githubUsername])
      // 3. Send DM notification to Discord user
    } catch (error) {
      await interaction.editReply('Error assigning issue. Please try again.');
    }
  },
};

// ==================== COMMITS COMMAND ====================

export const commitsCommand = {
  data: new SlashCommandBuilder()
    .setName('github-commits')
    .setDescription('View recent commits')
    .addIntegerOption(option =>
      option.setName('count')
        .setDescription('Number of commits to show (1-20)')
        .setMinValue(1)
        .setMaxValue(20)
        .setRequired(false)
    )
    .addStringOption(option =>
      option.setName('branch')
        .setDescription('Branch name')
        .setRequired(false)
    ),

  async execute(interaction: CommandInteraction, githubService: GitHubService) {
    await interaction.deferReply();

    try {
      const count = (interaction.options.get('count')?.value as number) || 10;
      const branch = interaction.options.get('branch')?.value as string | undefined;

      const commits = await githubService.getRecentCommits(count, branch);

      if (commits.length === 0) {
        await interaction.editReply('No commits found.');
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(0x0366d6)
        .setTitle(`Recent Commits${branch ? ` on ${branch}` : ''}`)
        .setURL(`${githubService.getRepoUrl()}/commits${branch ? `/${branch}` : ''}`)
        .setDescription(`Showing ${commits.length} most recent commits`)
        .setTimestamp();

      commits.slice(0, 10).forEach(commit => {
        const message = commit.message.split('\n')[0];
        const truncatedMessage = message.length > 60 ? message.substring(0, 60) + '...' : message;

        embed.addFields({
          name: `${commit.short_sha} - ${commit.author.username || commit.author.name}`,
          value: `${truncatedMessage}\n+${commit.stats.additions}/-${commit.stats.deletions} • ${new Date(commit.date).toLocaleDateString()}\n[View](${commit.html_url})`,
          inline: false,
        });
      });

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply('Error fetching commits. Please try again.');
    }
  },
};

// ==================== USER MAPPING COMMAND ====================

export const userMapCommand = {
  data: new SlashCommandBuilder()
    .setName('github-map')
    .setDescription('Map a GitHub username to a Discord user')
    .addStringOption(option =>
      option.setName('github-username')
        .setDescription('GitHub username')
        .setRequired(true)
    )
    .addUserOption(option =>
      option.setName('discord-user')
        .setDescription('Discord user')
        .setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction: CommandInteraction, prReviewService: GitHubPRReviewService) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const githubUsername = interaction.options.get('github-username', true).value as string;
      const discordUser = interaction.options.getUser('discord-user', true);

      const success = await prReviewService.mapGithubToDiscord(githubUsername, discordUser.id);

      if (success) {
        await interaction.editReply({
          content: `Successfully mapped GitHub user **${githubUsername}** to Discord user ${discordUser}.\n\nThey will now receive notifications for:\n• Issue assignments\n• PR review requests\n• PR mentions`,
        });
      } else {
        await interaction.editReply('Failed to create mapping. Please try again.');
      }
    } catch (error) {
      await interaction.editReply('Error creating mapping. Please try again.');
    }
  },
};

// ==================== WATCH COMMAND ====================

export const watchCommand = {
  data: new SlashCommandBuilder()
    .setName('github-watch')
    .setDescription('Watch a GitHub repository for events')
    .addSubcommand(subcommand =>
      subcommand
        .setName('add')
        .setDescription('Add a repository watch')
        .addStringOption(option =>
          option.setName('repo')
            .setDescription('Repository (owner/name)')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('List watched repositories')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('remove')
        .setDescription('Remove a repository watch')
        .addStringOption(option =>
          option.setName('repo')
            .setDescription('Repository (owner/name)')
            .setRequired(true)
        )
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels),

  async execute(interaction: CommandInteraction, db: Pool) {
    const subcommand = interaction.options.getSubcommand();
    await interaction.deferReply({ ephemeral: true });

    try {
      if (subcommand === 'add') {
        const repo = interaction.options.get('repo', true).value as string;
        const [owner, name] = repo.split('/');

        if (!owner || !name) {
          await interaction.editReply('Invalid repository format. Use: owner/repository');
          return;
        }

        const query = `
          INSERT INTO github_watch_subscriptions (guild_id, channel_id, repo_owner, repo_name, watch_events, enabled)
          VALUES ($1, $2, $3, $4, $5, true)
          ON CONFLICT (guild_id, channel_id, repo_owner, repo_name) DO UPDATE SET enabled = true
        `;

        const defaultEvents = ['push', 'pull_request', 'issues', 'release'];
        await db.query(query, [interaction.guildId, interaction.channelId, owner, name, defaultEvents]);

        await interaction.editReply(`Now watching **${repo}** in this channel.\n\nEvents: ${defaultEvents.join(', ')}`);
      } else if (subcommand === 'list') {
        const query = `
          SELECT repo_owner, repo_name, watch_events, enabled
          FROM github_watch_subscriptions
          WHERE guild_id = $1 AND channel_id = $2
        `;

        const result = await db.query(query, [interaction.guildId, interaction.channelId]);

        if (result.rows.length === 0) {
          await interaction.editReply('No repositories are being watched in this channel.');
          return;
        }

        const embed = new EmbedBuilder()
          .setColor(0x0366d6)
          .setTitle('Watched Repositories')
          .setDescription(`Watching ${result.rows.length} repositories in this channel`);

        result.rows.forEach(row => {
          const status = row.enabled ? '✅ Active' : '❌ Disabled';
          embed.addFields({
            name: `${row.repo_owner}/${row.repo_name}`,
            value: `${status}\nEvents: ${row.watch_events.join(', ')}`,
            inline: false,
          });
        });

        await interaction.editReply({ embeds: [embed] });
      } else if (subcommand === 'remove') {
        const repo = interaction.options.get('repo', true).value as string;
        const [owner, name] = repo.split('/');

        const query = `
          DELETE FROM github_watch_subscriptions
          WHERE guild_id = $1 AND channel_id = $2 AND repo_owner = $3 AND repo_name = $4
        `;

        await db.query(query, [interaction.guildId, interaction.channelId, owner, name]);
        await interaction.editReply(`Stopped watching **${repo}** in this channel.`);
      }
    } catch (error) {
      await interaction.editReply('Error managing watch subscription. Please try again.');
    }
  },
};

/**
 * Export all enhanced commands
 */
export const enhancedGitHubCommands = {
  enhancedPr: enhancedPrCommand,
  assign: assignCommand,
  commits: commitsCommand,
  userMap: userMapCommand,
  watch: watchCommand,
};
