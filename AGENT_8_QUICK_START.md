# Agent 8: Quick Start Guide

## Files Created

### Services (3 new files)
- `src/services/githubPRReviews.ts` - PR review workflow system
- `src/services/integrationHub.ts` - External integrations framework
- `src/services/githubService.ts` - Enhanced (500+ lines added)

### Webhooks (1 enhanced file)
- `src/webhooks/githubWebhook.ts` - Enhanced with 11 event types, rate limiting, payload storage

### Database (1 migration)
- `src/database/migrations/004_github_integrations.sql` - 6 new tables

### Commands (2 new files)
- `src/commands/github/enhanced-commands.ts` - 5 GitHub commands
- `src/commands/integrations/integration-commands.ts` - 5 integration commands

## Quick Setup

### 1. Run Database Migration
```bash
psql -U postgres -d lokusmd_bot -f src/database/migrations/004_github_integrations.sql
```

### 2. Add Environment Variables
```env
GITHUB_TOKEN=ghp_your_token_here
GITHUB_REPO_OWNER=your-org
GITHUB_REPO_NAME=your-repo
GITHUB_WEBHOOK_SECRET=your_webhook_secret
GITHUB_CHANNEL_ID=123456789012345678
DATABASE_URL=postgresql://user:password@localhost:5432/lokusmd_bot
```

### 3. Initialize Services in Bot
```typescript
import { GitHubService } from './services/githubService';
import { GitHubPRReviewService } from './services/githubPRReviews';
import { GitHubWebhookHandler } from './webhooks/githubWebhook';
import { IntegrationHubService } from './services/integrationHub';
import { Pool } from 'pg';

const db = new Pool({ connectionString: process.env.DATABASE_URL });
const githubService = new GitHubService();
const prReviewService = new GitHubPRReviewService(client, githubService, db);
const webhookHandler = new GitHubWebhookHandler(client, githubService, prReviewService, db);
const integrationHub = new IntegrationHubService(client, db);

webhookHandler.startServer(3000);
await integrationHub.initialize();
```

### 4. Configure GitHub Webhook
1. Repository Settings → Webhooks → Add webhook
2. Payload URL: `https://your-bot-domain.com/webhook/github`
3. Content type: `application/json`
4. Secret: Your `GITHUB_WEBHOOK_SECRET`
5. Events: Pull requests, Pull request reviews, Issues, Pushes, Releases, Workflow runs
6. Active: ✓

### 5. Map GitHub Users to Discord
```
/github-map <github-username> @discord-user
```

### 6. Watch a Repository
```
/github-watch add owner/repo
```

## New Commands

### GitHub Commands
- `/github-pr <number>` - View PR with code preview
- `/github-commits [count] [branch]` - View recent commits
- `/github-assign <issue> @user` - Assign issue to Discord user
- `/github-map <github-username> @user` - Map GitHub user to Discord
- `/github-watch add|list|remove <repo>` - Watch repository events

### Integration Commands
- `/integrations-list` - Show all integrations
- `/integrations-enable <type>` - Enable integration
- `/integrations-disable <type>` - Disable integration
- `/integrations-config <type>` - View configuration
- `/integrations-test <type>` - Test connection

## Features

### GitHub Advanced Integration
✅ PR notifications with code preview (first 10-15 lines)
✅ Issue assignment with Discord DMs
✅ Commit activity tracking
✅ Release deployment status
✅ Code review requests with CODEOWNERS
✅ Security vulnerability alerts
✅ Webhook payload storage & retry
✅ Rate limiting (50 req/min per IP)

### Integration Hub
✅ Trello - Card movements
✅ Notion - Database changes
✅ Jira - Issue status updates
✅ Linear - Modern issue tracking
✅ Twitter - Cross-posting (framework)
✅ LinkedIn - Professional updates (framework)
✅ Blog - RSS feed integration (framework)

### Database Tables
- `github_user_mappings` - GitHub ↔ Discord user mapping
- `github_webhook_payloads` - Webhook storage for debugging
- `integrations` - Integration configurations
- `integration_events` - Event logs
- `integration_stats` - Performance metrics
- `github_watch_subscriptions` - Repository watches

## Webhook Events Handled
- `push` - Commit activity
- `pull_request` - PR lifecycle
- `pull_request_review` - Review submissions
- `issues` - Issue lifecycle
- `release` - Release published
- `workflow_run` - CI/CD status
- `repository_vulnerability_alert` - Security alerts
- `star`, `fork`, `discussion`, `milestone` - Repository events

## Testing

### Test PR Workflow
1. Create a PR → Check channel notification with code preview
2. Mark PR ready for review → Check DM notifications
3. Submit a review → Check review notification
4. Merge PR → Check merge notification

### Test User Mapping
1. Map GitHub user: `/github-map octocat @cat-person`
2. Assign issue on GitHub
3. Verify Discord DM received

### Test Integrations
1. Enable Trello: `/integrations-enable trello`
2. Follow setup instructions
3. Test connection: `/integrations-test trello`
4. Move a Trello card → Check Discord notification

## Troubleshooting

### Webhooks Not Working
- Check webhook secret matches `GITHUB_WEBHOOK_SECRET`
- Verify webhook URL is accessible
- Check server is running on port 3000
- Review `github_webhook_payloads` table for errors

### User Mapping Not Working
- Verify user is in `github_user_mappings` table
- Check GitHub username spelling
- Ensure Discord user ID is correct

### Integration Not Connecting
- Verify API credentials in environment variables
- Test connection: `/integrations-test <type>`
- Check integration status: `/integrations-config <type>`
- Review logs for error messages

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Discord Bot                          │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────────┐      ┌──────────────────┐       │
│  │  GitHub Service  │──────│  PR Review Svc   │       │
│  └──────────────────┘      └──────────────────┘       │
│           │                          │                  │
│           │                          │                  │
│  ┌──────────────────┐      ┌──────────────────┐       │
│  │  Webhook Handler │──────│ Integration Hub  │       │
│  └──────────────────┘      └──────────────────┘       │
│           │                          │                  │
└───────────┼──────────────────────────┼──────────────────┘
            │                          │
    ┌───────▼────────┐        ┌────────▼────────┐
    │  GitHub API    │        │  External APIs  │
    │  + Webhooks    │        │  (Trello, etc.) │
    └────────────────┘        └─────────────────┘
```

## Support

For detailed information, see `AGENT_8_COMPLETION_REPORT.md`.

For issues, check:
1. Environment variables are set correctly
2. Database migration ran successfully
3. Webhook is configured on GitHub
4. Bot has necessary permissions
5. Services are initialized in bot startup

---

**Status: Production Ready**
**Total Code: 3,750+ lines**
**Implementation: Complete**
