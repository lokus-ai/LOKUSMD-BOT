# GitHub Contribution Tracking Service

## Overview

The `GitHubContributionService` is a comprehensive service that tracks user contributions to the `lokus-ai/lokus` repository and rewards them with XP. It integrates with GitHub's REST API to fetch commits, PRs, issues, and reviews, then stores them in the SQLite database.

## Features

- **Contribution Tracking**: Tracks commits, PRs (opened & merged), issues, and PR reviews
- **Duplicate Prevention**: Uses unique contribution IDs to prevent duplicate tracking
- **XP Rewards**: Automatically awards XP for different contribution types
- **Streak Calculation**: Tracks daily contribution streaks
- **Leaderboard Support**: Provides aggregated stats for all contributors
- **Rate Limit Handling**: Gracefully handles GitHub API rate limits
- **Error Recovery**: Comprehensive error handling and logging

## Installation & Setup

### 1. Environment Variables

Ensure the following environment variables are set in your `.env` file:

```env
GITHUB_TOKEN=your_github_personal_access_token
GITHUB_REPO_OWNER=lokus-ai
GITHUB_REPO_NAME=lokus
```

### 2. GitHub Token Permissions

Your GitHub token needs the following scopes:
- `repo` (full control of private repositories)
- `read:org` (read org and team membership)
- `read:user` (read user profile data)

### 3. Database Schema

The service uses the following tables (already set up in `enhanced-bot.ts`):

```sql
-- Users who have linked their GitHub accounts
CREATE TABLE github_users (
  discord_id TEXT PRIMARY KEY,
  github_username TEXT NOT NULL,
  verified INTEGER DEFAULT 0,
  linked_at INTEGER NOT NULL
);

-- Aggregated GitHub statistics
CREATE TABLE github_stats (
  discord_id TEXT PRIMARY KEY,
  total_commits INTEGER DEFAULT 0,
  total_prs INTEGER DEFAULT 0,
  total_issues INTEGER DEFAULT 0,
  total_reviews INTEGER DEFAULT 0,
  lines_added INTEGER DEFAULT 0,
  lines_deleted INTEGER DEFAULT 0,
  last_synced INTEGER,
  FOREIGN KEY (discord_id) REFERENCES github_users(discord_id)
);

-- Individual contributions
CREATE TABLE github_contributions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  discord_id TEXT NOT NULL,
  type TEXT NOT NULL,
  repo TEXT NOT NULL,
  title TEXT NOT NULL,
  url TEXT NOT NULL,
  additions INTEGER DEFAULT 0,
  deletions INTEGER DEFAULT 0,
  xp_awarded INTEGER DEFAULT 0,
  created_at INTEGER NOT NULL,
  contribution_id TEXT NOT NULL,
  FOREIGN KEY (discord_id) REFERENCES github_users(discord_id),
  UNIQUE(discord_id, contribution_id)
);

-- Contribution streaks
CREATE TABLE contribution_streaks (
  discord_id TEXT PRIMARY KEY,
  current_streak INTEGER DEFAULT 0,
  longest_streak INTEGER DEFAULT 0,
  last_contribution_date INTEGER,
  FOREIGN KEY (discord_id) REFERENCES github_users(discord_id)
);
```

## Usage

### Basic Usage

```typescript
import { githubContributionService } from './services/githubContributionService';

// Sync user contributions
const result = await githubContributionService.syncUserContributions('discord_user_id_here');

if (result.success) {
  console.log(`Synced ${result.contributions_added} contributions`);
  console.log(`Total XP earned: ${result.xp_earned.total}`);

  // Award XP to user in your XP system
  // awardXP(discordId, result.xp_earned.total);
} else {
  console.error(`Sync failed: ${result.message}`);
}
```

### Get User Statistics

```typescript
// Get aggregated stats
const stats = await githubContributionService.getContributionStats('discord_user_id');

if (stats) {
  console.log(`Total commits: ${stats.total_commits}`);
  console.log(`Total PRs: ${stats.total_prs}`);
  console.log(`Lines added: ${stats.lines_added}`);
  console.log(`Lines deleted: ${stats.lines_deleted}`);
}

// Get contribution streak
const streak = await githubContributionService.getUserStreak('discord_user_id');

if (streak) {
  console.log(`Current streak: ${streak.current_streak} days`);
  console.log(`Longest streak: ${streak.longest_streak} days`);
}
```

### Get Recent Contributions

```typescript
// Get last 10 contributions
const contributions = await githubContributionService.getRecentContributions('discord_user_id', 10);

contributions.forEach(contrib => {
  console.log(`${contrib.type}: ${contrib.title} (+${contrib.xp_awarded} XP)`);
});
```

### Leaderboard

```typescript
// Get all contributors sorted by total contributions
const leaderboard = await githubContributionService.getAllContributors();

leaderboard.forEach((contributor, index) => {
  console.log(`${index + 1}. ${contributor.github_username} - ${contributor.total_contributions} contributions`);
});
```

### Check Rate Limit

```typescript
const rateLimit = await githubContributionService.getRateLimit();

console.log(`Rate limit: ${rateLimit.core.remaining}/${rateLimit.core.limit}`);
console.log(`Resets at: ${rateLimit.core.reset}`);
```

## XP Award System

The service awards XP for different contribution types:

| Contribution Type | XP Award |
|-------------------|----------|
| Commit | 20 XP |
| PR Opened | 50 XP |
| PR Merged | 150 XP |
| Issue Created | 50 XP |
| PR Review | 75 XP |

**Note**: The service returns the XP breakdown so you can award it in your main XP system. The XP is not automatically added to user accounts - you must integrate it with your existing XP system.

## Discord Bot Integration Example

Here's how to integrate it with a Discord slash command:

```typescript
import { SlashCommandBuilder } from 'discord.js';
import { githubContributionService } from '../services/githubContributionService';

// Command definition
const data = new SlashCommandBuilder()
  .setName('sync-github')
  .setDescription('Sync your GitHub contributions and earn XP');

// Command execution
async function execute(interaction: any) {
  await interaction.deferReply();

  const discordId = interaction.user.id;

  // Sync contributions
  const result = await githubContributionService.syncUserContributions(discordId);

  if (!result.success) {
    return interaction.editReply({
      content: `❌ ${result.message}`,
      ephemeral: true
    });
  }

  if (result.contributions_added === 0) {
    return interaction.editReply({
      content: '✅ Your contributions are already synced! No new contributions found.',
      ephemeral: true
    });
  }

  // Award XP (integrate with your XP system)
  // await awardUserXP(discordId, result.xp_earned.total);

  const embed = new EmbedBuilder()
    .setColor(0x00FF00)
    .setTitle('🎉 GitHub Contributions Synced!')
    .setDescription(`Found ${result.contributions_added} new contributions!`)
    .addFields(
      { name: '📊 XP Breakdown', value: `
        💻 Commits: ${result.xp_earned.commits} XP
        🔀 PRs Opened: ${result.xp_earned.prs_opened} XP
        ✅ PRs Merged: ${result.xp_earned.prs_merged} XP
        🐛 Issues: ${result.xp_earned.issues} XP
        👀 Reviews: ${result.xp_earned.reviews} XP
      `, inline: false },
      { name: '✨ Total XP Earned', value: `**${result.xp_earned.total} XP**`, inline: true }
    )
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });
}
```

## Scheduled Sync

You can set up a scheduled job to automatically sync all verified users:

```typescript
import cron from 'node-cron';
import { githubContributionService } from './services/githubContributionService';

// Run every day at midnight
cron.schedule('0 0 * * *', async () => {
  console.log('Starting scheduled GitHub contribution sync...');

  const contributors = await githubContributionService.getAllContributors();

  for (const contributor of contributors) {
    try {
      const result = await githubContributionService.syncUserContributions(contributor.discord_id);

      if (result.success && result.contributions_added > 0) {
        console.log(`Synced ${contributor.github_username}: ${result.contributions_added} new contributions`);

        // Award XP
        // await awardUserXP(contributor.discord_id, result.xp_earned.total);
      }

      // Rate limit protection: wait 2 seconds between users
      await new Promise(resolve => setTimeout(resolve, 2000));

    } catch (error) {
      console.error(`Failed to sync ${contributor.github_username}:`, error);
    }
  }

  console.log('Scheduled sync completed!');
});
```

## Error Handling

The service handles various error scenarios:

### Rate Limit Errors
```typescript
const result = await githubContributionService.syncUserContributions(discordId);

if (!result.success && result.error === 'Rate limit exceeded') {
  // Wait and retry later
  const rateLimit = await githubContributionService.getRateLimit();
  const resetTime = rateLimit.core.reset;

  console.log(`Rate limit hit. Resets at: ${resetTime}`);
}
```

### User Not Verified
```typescript
const result = await githubContributionService.syncUserContributions(discordId);

if (!result.success && result.error === 'User has not linked a verified GitHub account') {
  // Prompt user to verify their GitHub account
  // using /github verify-bio command
}
```

## API Methods Reference

### Main Methods

- `syncUserContributions(discordId: string)`: Sync all contributions for a user
- `getContributionStats(discordId: string)`: Get aggregated statistics
- `getUserStreak(discordId: string)`: Get contribution streak data
- `getAllContributors()`: Get leaderboard data
- `getRecentContributions(discordId: string, limit: number)`: Get recent contributions
- `getContributionsByType(discordId: string, type: string)`: Filter by contribution type
- `calculateStreak(discordId: string)`: Recalculate contribution streak
- `getRateLimit()`: Check GitHub API rate limit status
- `isServiceEnabled()`: Check if service is available
- `getXPAwards()`: Get XP award configuration

### Internal Methods (used by service)

- `fetchUserCommits(githubUsername: string)`: Fetch commits from GitHub
- `fetchUserPRs(githubUsername: string)`: Fetch pull requests
- `fetchUserIssues(githubUsername: string)`: Fetch issues
- `fetchUserReviews(githubUsername: string)`: Fetch PR reviews

## Performance Considerations

1. **Rate Limits**: GitHub API has rate limits (5000 requests/hour for authenticated requests). The service includes retry logic and rate limit handling.

2. **Batch Processing**: When syncing multiple users, add delays between requests to avoid hitting rate limits.

3. **Caching**: Consider caching results for frequently accessed data (leaderboards, stats).

4. **Database Queries**: The service uses indexed queries for optimal performance. Ensure indexes are created (they're included in the schema).

## Troubleshooting

### Service Not Enabled
```
Error: GitHub service is not available
```
**Solution**: Ensure `GITHUB_TOKEN` is set in your `.env` file.

### No Contributions Found
- Ensure the user has a verified GitHub account linked
- Check that the GitHub username is correct
- Verify the user has actually contributed to `lokus-ai/lokus`
- Check if contributions are within the last 3 months (default fetch period)

### Duplicate Contributions
The service prevents duplicates using unique `contribution_id` fields. If you see duplicates, ensure your database has the `UNIQUE(discord_id, contribution_id)` constraint.

### Rate Limit Issues
If you frequently hit rate limits:
1. Reduce sync frequency
2. Add delays between batch operations
3. Consider using GitHub webhooks for real-time updates

## Future Enhancements

Potential improvements to consider:

1. **Webhook Integration**: Use GitHub webhooks for real-time contribution tracking
2. **Multi-Repository Support**: Track contributions across multiple repositories
3. **Contribution Quality Scoring**: Weight XP based on PR size, complexity, etc.
4. **Team Contributions**: Track contributions by teams or organizations
5. **Historical Analysis**: Generate charts and graphs of contribution trends

## Support

For issues or questions:
1. Check the logs in `data/combined.log`
2. Verify GitHub token permissions
3. Ensure database schema is up to date
4. Check GitHub API status: https://www.githubstatus.com/

## License

Part of the LOKUSMD Discord Bot project.
