/**
 * EXAMPLE DISCORD COMMAND FOR GITHUB CONTRIBUTION SYNC
 *
 * This is an example implementation showing how to use the GitHubContributionService
 * in a Discord slash command. Copy and adapt this code to your command handler.
 */

import { SlashCommandBuilder, EmbedBuilder, CommandInteraction } from 'discord.js';
import { githubContributionService } from './src/services/githubContributionService';
import Database from 'better-sqlite3';
import * as path from 'path';

// Initialize database (you may already have this in your bot)
const dbPath = path.join(__dirname, 'bot-data.db');
const db = new Database(dbPath);

// ═══════════════════════════════════════════════════════════
// COMMAND: /github-sync
// ═══════════════════════════════════════════════════════════

export const data = new SlashCommandBuilder()
  .setName('github-sync')
  .setDescription('Sync your GitHub contributions and earn XP');

export async function execute(interaction: CommandInteraction) {
  await interaction.deferReply();

  const discordId = interaction.user.id;

  try {
    // Check if user has linked GitHub account
    const githubUser = db.prepare('SELECT * FROM github_users WHERE discord_id = ? AND verified = 1')
      .get(discordId) as any;

    if (!githubUser) {
      const embed = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle('❌ GitHub Account Not Linked')
        .setDescription('You need to link and verify your GitHub account first.')
        .addFields({
          name: '🔗 How to Link',
          value: 'Use `/github verify-bio <your_github_username>` to link your account',
          inline: false
        })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    // Sync contributions
    const result = await githubContributionService.syncUserContributions(discordId);

    if (!result.success) {
      const embed = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle('❌ Sync Failed')
        .setDescription(result.message)
        .addFields({
          name: '🔍 Possible Reasons',
          value: result.error === 'Rate limit exceeded'
            ? 'GitHub API rate limit reached. Please try again in a few minutes.'
            : 'There was an error syncing your contributions. Please try again later.',
          inline: false
        })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    // No new contributions
    if (result.contributions_added === 0) {
      const stats = await githubContributionService.getContributionStats(discordId);
      const streak = await githubContributionService.getUserStreak(discordId);

      const embed = new EmbedBuilder()
        .setColor(0x00B894)
        .setTitle('✅ Already Up to Date!')
        .setDescription(`Your contributions are already synced, **@${githubUser.github_username}**!`)
        .addFields(
          {
            name: '📊 Your Stats',
            value: `
              💻 Commits: ${stats?.total_commits || 0}
              🔀 Pull Requests: ${stats?.total_prs || 0}
              🐛 Issues: ${stats?.total_issues || 0}
              👀 Reviews: ${stats?.total_reviews || 0}
              📝 Lines Added: ${stats?.lines_added || 0}
              🗑️ Lines Deleted: ${stats?.lines_deleted || 0}
            `,
            inline: true
          },
          {
            name: '🔥 Contribution Streak',
            value: `
              Current: **${streak?.current_streak || 0} days**
              Longest: **${streak?.longest_streak || 0} days**
            `,
            inline: true
          }
        )
        .setFooter({ text: 'Keep contributing to lokus-ai/lokus to earn more XP!' })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    // New contributions found - Award XP
    const totalXP = result.xp_earned.total;

    // TODO: Integrate with your XP system here
    // Example:
    // await awardUserXP(discordId, totalXP);
    // Or update the users table directly:
    db.prepare('UPDATE users SET xp = xp + ? WHERE user_id = ?').run(totalXP, discordId);

    // Get updated stats
    const stats = await githubContributionService.getContributionStats(discordId);
    const streak = await githubContributionService.getUserStreak(discordId);

    // Success embed
    const embed = new EmbedBuilder()
      .setColor(0x00FF00)
      .setTitle('🎉 GitHub Contributions Synced!')
      .setDescription(`Found **${result.contributions_added}** new contributions from **@${githubUser.github_username}**!`)
      .addFields(
        {
          name: '✨ XP Earned',
          value: `
            ${result.xp_earned.commits > 0 ? `💻 Commits: **${result.xp_earned.commits} XP**\n` : ''}
            ${result.xp_earned.prs_opened > 0 ? `🔀 PRs Opened: **${result.xp_earned.prs_opened} XP**\n` : ''}
            ${result.xp_earned.prs_merged > 0 ? `✅ PRs Merged: **${result.xp_earned.prs_merged} XP**\n` : ''}
            ${result.xp_earned.issues > 0 ? `🐛 Issues: **${result.xp_earned.issues} XP**\n` : ''}
            ${result.xp_earned.reviews > 0 ? `👀 Reviews: **${result.xp_earned.reviews} XP**\n` : ''}
            \n**Total: ${totalXP} XP** 🌟
          `.trim(),
          inline: false
        },
        {
          name: '📊 Overall Stats',
          value: `
            💻 ${stats?.total_commits || 0} commits
            🔀 ${stats?.total_prs || 0} PRs
            🐛 ${stats?.total_issues || 0} issues
            👀 ${stats?.total_reviews || 0} reviews
          `,
          inline: true
        },
        {
          name: '🔥 Streak',
          value: `
            Current: **${streak?.current_streak || 0}** days
            Longest: **${streak?.longest_streak || 0}** days
          `,
          inline: true
        }
      )
      .setFooter({ text: 'Thank you for contributing to Lokus! 🚀' })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });

    // Optional: Send notification to logs channel
    // const logsChannel = interaction.guild?.channels.cache.get('LOGS_CHANNEL_ID');
    // if (logsChannel && logsChannel.isTextBased()) {
    //   await logsChannel.send({
    //     content: `📢 ${interaction.user.tag} synced ${result.contributions_added} GitHub contributions (+${totalXP} XP)`
    //   });
    // }

  } catch (error: any) {
    console.error('Error in github-sync command:', error);

    const embed = new EmbedBuilder()
      .setColor(0xFF0000)
      .setTitle('❌ Error')
      .setDescription('An unexpected error occurred while syncing your contributions.')
      .addFields({
        name: '🔍 Details',
        value: error.message || 'Unknown error',
        inline: false
      })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  }
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /github-stats
// ═══════════════════════════════════════════════════════════

export const statsData = new SlashCommandBuilder()
  .setName('github-stats')
  .setDescription('View GitHub contribution statistics')
  .addUserOption(option =>
    option
      .setName('user')
      .setDescription('User to check stats for (defaults to yourself)')
      .setRequired(false)
  );

export async function executeStats(interaction: CommandInteraction) {
  await interaction.deferReply();

  const targetUser = interaction.options.get('user')?.user || interaction.user;
  const discordId = targetUser.id;

  try {
    // Check if user has linked GitHub account
    const githubUser = db.prepare('SELECT * FROM github_users WHERE discord_id = ? AND verified = 1')
      .get(discordId) as any;

    if (!githubUser) {
      const embed = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle('❌ No GitHub Account Linked')
        .setDescription(`${targetUser.username} has not linked a verified GitHub account.`)
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    // Get stats
    const stats = await githubContributionService.getContributionStats(discordId);
    const streak = await githubContributionService.getUserStreak(discordId);
    const recentContributions = await githubContributionService.getRecentContributions(discordId, 5);

    if (!stats) {
      const embed = new EmbedBuilder()
        .setColor(0xFFA500)
        .setTitle('⚠️ No Contributions Yet')
        .setDescription(`${targetUser.username} hasn't synced any contributions yet.`)
        .addFields({
          name: '💡 How to Sync',
          value: 'Use `/github-sync` to sync your contributions',
          inline: false
        })
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    // Build recent contributions list
    let recentList = 'No recent contributions';
    if (recentContributions.length > 0) {
      recentList = recentContributions.map(c => {
        const emoji = {
          commit: '💻',
          pr_opened: '🔀',
          pr_merged: '✅',
          issue: '🐛',
          review: '👀'
        }[c.type] || '📝';

        const date = new Date(c.created_at).toLocaleDateString();
        return `${emoji} ${c.type.replace('_', ' ')} - ${date}`;
      }).join('\n');
    }

    const totalContributions = (stats.total_commits || 0) + (stats.total_prs || 0) +
                                (stats.total_issues || 0) + (stats.total_reviews || 0);

    const embed = new EmbedBuilder()
      .setColor(0x238636)
      .setTitle(`📊 GitHub Stats - @${githubUser.github_username}`)
      .setURL(`https://github.com/${githubUser.github_username}`)
      .setThumbnail(targetUser.displayAvatarURL())
      .addFields(
        {
          name: '📈 Total Contributions',
          value: `**${totalContributions}** contributions to lokus-ai/lokus`,
          inline: false
        },
        {
          name: '💻 Breakdown',
          value: `
            Commits: **${stats.total_commits}**
            Pull Requests: **${stats.total_prs}**
            Issues: **${stats.total_issues}**
            Reviews: **${stats.total_reviews}**
          `,
          inline: true
        },
        {
          name: '📝 Lines of Code',
          value: `
            Added: **${stats.lines_added}**
            Deleted: **${stats.lines_deleted}**
            Net: **${stats.lines_added - stats.lines_deleted}**
          `,
          inline: true
        },
        {
          name: '🔥 Contribution Streak',
          value: `
            Current: **${streak?.current_streak || 0}** days
            Longest: **${streak?.longest_streak || 0}** days
          `,
          inline: false
        },
        {
          name: '📅 Recent Activity',
          value: recentList,
          inline: false
        }
      )
      .setFooter({
        text: `Last synced: ${new Date(stats.last_synced).toLocaleString()}`
      })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });

  } catch (error: any) {
    console.error('Error in github-stats command:', error);

    const embed = new EmbedBuilder()
      .setColor(0xFF0000)
      .setTitle('❌ Error')
      .setDescription('An error occurred while fetching stats.')
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  }
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /github-leaderboard
// ═══════════════════════════════════════════════════════════

export const leaderboardData = new SlashCommandBuilder()
  .setName('github-leaderboard')
  .setDescription('View the GitHub contributions leaderboard');

export async function executeLeaderboard(interaction: CommandInteraction) {
  await interaction.deferReply();

  try {
    const contributors = await githubContributionService.getAllContributors();

    if (contributors.length === 0) {
      const embed = new EmbedBuilder()
        .setColor(0xFFA500)
        .setTitle('📊 GitHub Leaderboard')
        .setDescription('No contributors yet! Be the first to sync your contributions.')
        .setTimestamp();

      return interaction.editReply({ embeds: [embed] });
    }

    // Take top 10
    const top10 = contributors.slice(0, 10);

    const leaderboardText = top10.map((contributor, index) => {
      const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `**${index + 1}.**`;
      const totalContribs = contributor.total_contributions;

      return `${medal} **@${contributor.github_username}** - ${totalContribs} contributions
         └ 💻 ${contributor.total_commits} | 🔀 ${contributor.total_prs} | 🐛 ${contributor.total_issues} | 👀 ${contributor.total_reviews}`;
    }).join('\n\n');

    const embed = new EmbedBuilder()
      .setColor(0xFFD700)
      .setTitle('🏆 GitHub Contributions Leaderboard')
      .setDescription('Top contributors to **lokus-ai/lokus**')
      .addFields({
        name: '📊 Rankings',
        value: leaderboardText,
        inline: false
      })
      .setFooter({ text: 'Use /github-sync to update your contributions' })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });

  } catch (error: any) {
    console.error('Error in github-leaderboard command:', error);

    const embed = new EmbedBuilder()
      .setColor(0xFF0000)
      .setTitle('❌ Error')
      .setDescription('An error occurred while fetching the leaderboard.')
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  }
}

// ═══════════════════════════════════════════════════════════
// EXPORT ALL COMMANDS
// ═══════════════════════════════════════════════════════════

export default {
  sync: { data, execute },
  stats: { data: statsData, execute: executeStats },
  leaderboard: { data: leaderboardData, execute: executeLeaderboard }
};
