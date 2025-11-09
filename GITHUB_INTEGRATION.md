# GitHub Integration for Lokus Discord Bot

This document provides comprehensive documentation for the GitHub integration features of the Lokus Discord bot.

## Overview

The Lokus Discord bot includes a complete GitHub integration system that provides:

- **Real-time Repository Monitoring** with webhooks
- **Comprehensive Issue Management** 
- **Pull Request Tracking**
- **Release Management** with download statistics
- **Repository Statistics** and analytics
- **Advanced Search** capabilities
- **User Authentication** via GitHub OAuth
- **Ticketing System Integration** for bug reports

## Commands

### Issues Management (`/issues`)

Comprehensive issue management with advanced features:

#### `/issues list [state] [limit]`
View repository issues with filtering options.
- `state`: Filter by issue state (open/closed/all)
- `limit`: Number of issues to display (1-10)

#### `/issues view <number>`
View detailed information about a specific issue.
- `number`: Issue number to view

#### `/issues create <title> <description> [type] [labels]`
Create a new GitHub issue (requires verification).
- `title`: Issue title
- `description`: Detailed description
- `type`: Issue type (bug/enhancement/question/documentation)
- `labels`: Comma-separated labels

#### `/issues search <query> [state]`
Search through repository issues.
- `query`: Search terms
- `state`: Filter by state

#### `/issues recent [days]`
Show recently updated issues.
- `days`: Days to look back (1-30)

#### `/issues milestones [state]`
View project milestones and progress.

#### `/issues labels`
View all repository labels organized by category.

### Pull Requests (`/pulls`)

Advanced pull request management:

#### `/pulls list [state] [limit]`
List pull requests with filtering.

#### `/pulls view <number>`
View detailed PR information including status, reviews, and files.

#### `/pulls search <query>`
Search pull requests with advanced filters.

#### `/pulls recent [days]`
Show recently updated pull requests.

### Releases (`/releases`)

Complete release management system:

#### `/releases latest`
Show the latest release with download links.

#### `/releases list [limit]`
List recent releases with statistics.

#### `/releases view <tag>`
View specific release by tag with detailed asset information.

#### `/releases downloads`
Show download statistics across all releases.

#### `/releases compare <from> <to>`
Compare two releases with metrics and timeline.

### Repository Statistics (`/stats`)

Comprehensive repository analytics:

#### `/stats overview`
General repository statistics and metrics.

#### `/stats contributors`
Top contributors and contribution analysis.

#### `/stats languages`
Programming language breakdown with visual representation.

#### `/stats activity`
Recent repository activity and timeline.

#### `/stats workflows`
CI/CD workflow statistics and recent runs.

#### `/stats milestones`
Project milestone progress and completion rates.

#### `/stats comprehensive`
Complete repository analysis with all metrics.

### Advanced Search (`/search`)

Powerful search capabilities:

#### `/search issues <query> [type] [state]`
Search issues and pull requests with advanced filters.

#### `/search code <query> [language] [path]`
Search code within the repository.

#### `/search commits <query> [author]`
Search commit messages and changes.

#### `/search advanced <query> <type>`
Advanced search with custom GitHub query syntax.

### User Authentication (`/auth`)

GitHub OAuth integration for enhanced features:

#### `/auth verify`
Start GitHub account verification process.

#### `/auth status`
Check your verification status and permissions.

#### `/auth profile`
View your GitHub profile information.

#### `/auth repositories [type]`
View your GitHub repositories.

#### `/auth revoke`
Revoke GitHub verification and permissions.

#### `/auth contributor`
Check contributor status for the current repository.

### Webhook Management (`/webhooks`)

Real-time webhook monitoring (Admin only):

#### `/webhooks status`
Check webhook server status and configuration.

#### `/webhooks events [limit]`
View recent webhook events.

#### `/webhooks test`
Test webhook connectivity and configuration.

#### `/webhooks configure [channel]`
Configure webhook notification settings.

#### `/webhooks stats`
View webhook statistics and performance metrics.

## Features

### Real-time Monitoring

The bot provides real-time notifications for:

- **Issues**: Created, closed, reopened, labeled
- **Pull Requests**: Opened, closed, merged, ready for review
- **Releases**: Published with download links
- **Commits**: Push notifications for main branches
- **Stars & Forks**: Milestone celebrations
- **Workflows**: Failed CI/CD notifications
- **Discussions**: New community discussions
- **Milestones**: Created and completed

### User Verification

GitHub OAuth integration provides:

- **Enhanced Permissions**: Access to private repositories you have access to
- **Contributor Verification**: Prove you're a project contributor
- **Priority Support**: Verified users get enhanced support
- **Issue Creation**: Create GitHub issues directly from Discord
- **Repository Access**: View your personal repositories

### Advanced Search

Search capabilities include:

- **Issues & PRs**: Full-text search with filters
- **Code Search**: Find code patterns and implementations
- **Commit Search**: Search commit messages and changes
- **Custom Queries**: Use GitHub's advanced search syntax

### Repository Analytics

Comprehensive statistics provide:

- **Contribution Analysis**: Top contributors and activity patterns
- **Language Breakdown**: Code composition visualization
- **Activity Metrics**: Recent commits, releases, and updates
- **Workflow Monitoring**: CI/CD success rates and performance
- **Milestone Tracking**: Project progress and completion rates

## Setup Instructions

### Environment Variables

Add these to your `.env` file:

```env
# GitHub Integration
GITHUB_TOKEN=your_github_personal_access_token
GITHUB_CLIENT_ID=your_oauth_app_client_id
GITHUB_CLIENT_SECRET=your_oauth_app_client_secret
GITHUB_REDIRECT_URI=http://localhost:3000/auth/github/callback
GITHUB_WEBHOOK_SECRET=your_webhook_secret

# Webhook Server
WEBHOOK_PORT=3000
WEBHOOK_URL=https://your-domain.com

# Discord Channels
DISCORD_GITHUB_CHANNEL_ID=your_notification_channel_id
```

### GitHub App Configuration

1. **Create GitHub Personal Access Token**:
   - Go to GitHub Settings > Developer settings > Personal access tokens
   - Create token with scopes: `repo`, `read:user`, `user:email`, `read:org`

2. **Create OAuth App**:
   - Go to GitHub Settings > Developer settings > OAuth Apps
   - Set Authorization callback URL to your redirect URI

3. **Configure Webhook**:
   - Go to your repository Settings > Webhooks
   - Add webhook with your webhook URL
   - Select events: Issues, Pull requests, Pushes, Releases, etc.

### Discord Setup

1. **Create notification channel** for GitHub events
2. **Set channel ID** in environment variables
3. **Configure permissions** for the bot in the channel

### Webhook Server

The bot includes a built-in webhook server that handles GitHub events:

```typescript
// Start webhook server
const webhookHandler = new GitHubWebhookHandler(client, githubService);
webhookHandler.startServer(process.env.WEBHOOK_PORT || 3000);
```

## Security Features

### Webhook Security
- **Signature Verification**: All webhooks are verified using HMAC-SHA256
- **Secret Validation**: Webhook payloads are validated against your secret
- **Rate Limiting**: Built-in protection against spam and abuse

### OAuth Security
- **Secure State Parameters**: Cryptographically secure state validation
- **Token Encryption**: Access tokens are securely stored
- **Permission Scoping**: Minimal required permissions requested
- **Automatic Expiry**: Tokens expire and can be refreshed

### Data Protection
- **No Storage**: No sensitive data stored in bot database
- **Encrypted Transmission**: All API calls use HTTPS
- **Minimal Access**: Only necessary repository data accessed

## Rate Limiting

The integration includes comprehensive rate limiting:

- **GitHub API**: Automatic rate limit tracking and throttling
- **Webhook Processing**: Queued processing to prevent overload
- **Command Cooldowns**: Per-user cooldowns to prevent spam
- **Retry Logic**: Automatic retries with exponential backoff

## Error Handling

Robust error handling includes:

- **Graceful Failures**: Commands fail safely with user-friendly messages
- **Retry Mechanisms**: Automatic retries for transient failures
- **Logging**: Comprehensive logging for debugging
- **Fallback Modes**: Continue operation even with partial failures

## Monitoring

Built-in monitoring provides:

- **Health Checks**: Webhook server health endpoint
- **Performance Metrics**: Response times and success rates
- **Usage Statistics**: Command usage and user activity
- **Error Tracking**: Automatic error reporting and alerts

## Advanced Configuration

### Custom Labels

Configure automatic labeling for issues created from Discord:

```typescript
// In ticketGitHubIntegration.ts
const labels = [
  type, // bug, enhancement, etc.
  `priority:${priority}`,
  'source:discord',
  'created-via-bot'
];
```

### Notification Filtering

Customize which events trigger notifications:

```typescript
// In githubWebhook.ts
const importantLabels = ['bug', 'critical', 'security', 'breaking-change'];
const isMainBranch = ['main', 'master', 'develop'].includes(branch);
```

### Auto-Assignment

Configure automatic issue assignment for verified users:

```typescript
// When creating issues
if (options?.autoAssign && userDiscordId) {
  const verification = oauthService.getUserVerification(userDiscordId);
  if (verification) {
    template.assignees = [verification.githubUsername];
  }
}
```

## Troubleshooting

### Common Issues

1. **Webhook not receiving events**:
   - Check webhook URL accessibility
   - Verify webhook secret configuration
   - Ensure correct GitHub repository settings

2. **OAuth verification failing**:
   - Check OAuth app configuration
   - Verify redirect URI matches exactly
   - Ensure client ID and secret are correct

3. **Rate limiting errors**:
   - Check GitHub token permissions
   - Monitor API usage in logs
   - Implement request queuing if needed

### Debug Commands

Use these commands for debugging:

- `/webhooks test` - Test webhook connectivity
- `/auth status` - Check OAuth configuration
- `/stats comprehensive` - Verify GitHub API access

### Logs

Check logs for detailed error information:

```bash
# View webhook logs
tail -f logs/webhook.log

# View OAuth logs
tail -f logs/oauth.log

# View general bot logs
tail -f logs/bot.log
```

## Support

For issues and questions:

1. **Check logs** for error messages
2. **Verify configuration** using test commands
3. **Review permissions** for GitHub token and OAuth app
4. **Test connectivity** using webhook health checks
5. **Contact support** through the Discord server

## Contributing

To contribute to the GitHub integration:

1. **Fork the repository**
2. **Set up development environment** with all environment variables
3. **Test your changes** using the test commands
4. **Submit pull request** with detailed description
5. **Ensure tests pass** and documentation is updated

## License

This GitHub integration is part of the Lokus Discord bot and is licensed under the same terms as the main project.