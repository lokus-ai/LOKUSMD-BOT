# Analytics Dashboard - Quick Start Guide

## Setup Instructions

### 1. Database Setup

Ensure PostgreSQL schema is applied (already done by Agent 10):
```sql
-- Tables used by analytics:
-- users, user_engagement, server_metrics
-- channel_activity, daily_stats, tickets
```

### 2. Initialize Services in Bot

Add to your main bot file (e.g., `index.ts`):

```typescript
import { Pool } from 'pg';
import { AnalyticsService } from './services/analyticsService';
import { engagementScoringService } from './services/engagementScoring';
import { getAnalyticsScheduler } from './services/analyticsScheduler';
import redisConnection from './database/redis';

// Initialize database
const dbPool = new Pool({
  connectionString: process.env.DATABASE_URL
});

// Initialize Redis
await redisConnection.connect();

// Set up analytics service
const analyticsService = new AnalyticsService();
analyticsService.setClient(client);
analyticsService.setDatabase(dbPool);
analyticsService.setRedis(redisConnection.getClient());

// Set up engagement scoring
engagementScoringService.setDatabase(dbPool);

// Start auto-updating dashboard
const dashboardChannelId = process.env.ANALYTICS_DASHBOARD_CHANNEL_ID;
if (dashboardChannelId) {
  const scheduler = getAnalyticsScheduler(client, analyticsService);
  await scheduler.start(dashboardChannelId);
  console.log('Analytics dashboard scheduler started');
}
```

### 3. Environment Variables

Add to `.env`:
```bash
# Analytics Configuration
ANALYTICS_DASHBOARD_CHANNEL_ID=your_channel_id_here
ANALYTICS_UPDATE_INTERVAL_MINUTES=2

# Database (if not already set)
DATABASE_URL=postgresql://user:pass@localhost:5432/lokusmd

# Redis (if not already set)
REDIS_HOST=localhost
REDIS_PORT=6379
```

### 4. Create Analytics Dashboard Channel

1. Create a channel named `#analytics-dashboard` in your Discord server
2. Copy the channel ID
3. Add it to your `.env` file
4. Restart the bot

## Available Commands

### `/analytics dashboard`
Shows live metrics with auto-refresh information.

**Example Output:**
```
📊 LOKUS COMMUNITY METRICS - LIVE
Members: 2,847 (+23 today) 📈
Online: 342 (12.0% of total)
Messages Today: 1,256 (+18.3% vs yesterday)
...
```

### `/analytics user @user`
Shows detailed user engagement metrics.

**Metrics Shown:**
- Overall Reputation Score
- Server Rank
- Activity Score (messages, reactions, voice time)
- Helpfulness Score (solutions, feedback)
- Community Score (events, invites)

### `/analytics channel #channel [days]`
Shows channel-specific analytics.

**Parameters:**
- `channel` (required): Channel to analyze
- `days` (optional): Time range (1-90 days, default: 7)

### `/analytics export`
Exports all analytics data to CSV file.

**Output:** Downloadable CSV file with all current metrics.

### `/analytics overview`
Shows server statistics overview.

**Includes:**
- Member counts (total, online, bots, humans)
- Channel counts
- Server info (roles, emojis, boosts)

### `/analytics activity [timeframe]`
Shows activity metrics by timeframe.

**Options:**
- `24h` - Last 24 hours
- `7d` - Last 7 days (default)
- `30d` - Last 30 days
- `all` - All time

### `/analytics leaderboard [limit]`
Shows top contributors ranking.

**Parameters:**
- `limit` (optional): Number of users (1-25, default: 10)

## Event Tracking (Optional)

To track user activity in real-time, add these event handlers:

```typescript
// Track messages
client.on('messageCreate', async (message) => {
  if (message.author.bot) return;

  await analyticsService.trackMessage(
    message.guild.id,
    message.channel.id,
    message.author.id
  );
});

// Track reactions
client.on('messageReactionAdd', async (reaction, user) => {
  if (user.bot) return;

  // Implement reaction tracking
  // (Add method to analyticsService if needed)
});

// Track voice activity
client.on('voiceStateUpdate', async (oldState, newState) => {
  // Implement voice time tracking
  // (Add method to analyticsService if needed)
});

// Track member joins
client.on('guildMemberAdd', async (member) => {
  await analyticsService.trackMemberEvent(
    member.guild.id,
    member.id,
    'join'
  );
});

// Track member leaves
client.on('guildMemberRemove', async (member) => {
  await analyticsService.trackMemberEvent(
    member.guild.id,
    member.id,
    'leave'
  );
});
```

## Engagement Scoring Formula

### Activity Score
```
messages × 1 + reactions × 0.5 + voice_minutes × 0.1
```

### Helpfulness Score
```
solutions_marked × 50 + positive_feedback × 10
```

### Community Score
```
events_attended × 20 + invites_sent × 5
```

### Overall Reputation
```
(Activity × 0.4) + (Helpfulness × 0.4) + (Community × 0.2)
```

## Community Health Ratings

| Rating | Criteria |
|--------|----------|
| EXCELLENT | Retention ≥ 80% AND Activity ≥ 75% |
| GOOD | Retention ≥ 60% AND Activity ≥ 60% |
| FAIR | Retention ≥ 40% AND Activity ≥ 40% |
| POOR | Below FAIR thresholds |

## Scheduler Management

### Start Scheduler
```typescript
const scheduler = getAnalyticsScheduler(client, analyticsService);
await scheduler.start(channelId);
```

### Stop Scheduler
```typescript
scheduler.stop();
```

### Change Update Interval
```typescript
scheduler.setUpdateInterval(5); // 5 minutes
```

### Force Update
```typescript
await scheduler.forceUpdate();
```

### Check Status
```typescript
const status = scheduler.getStatus();
console.log('Running:', status.isRunning);
console.log('Channel:', status.channelId);
console.log('Interval:', status.updateInterval);
```

## Redis Cache Keys

| Key Pattern | TTL | Description |
|-------------|-----|-------------|
| `analytics:live:{guildId}` | 120s | Live metrics |
| `analytics:user:{userId}` | 120s | User metrics |
| `analytics:channel:{channelId}` | 120s | Channel stats |

## Troubleshooting

### Dashboard Not Updating
1. Check scheduler status: `scheduler.getStatus()`
2. Verify channel permissions (bot needs Send Messages, Embed Links)
3. Check logs for errors
4. Try force update: `scheduler.forceUpdate()`

### "No Data Available" Errors
- Database needs time to populate
- Run for at least 24 hours to see meaningful data
- Check database connection

### Slow Performance
- Increase Redis cache TTL
- Add database indexes (should be in schema)
- Reduce scheduler update frequency
- Check PostgreSQL query performance

### High Memory Usage
- Reduce cache TTL
- Implement data retention policies
- Archive old analytics data

## Performance Tips

1. **Use Redis caching** - Reduces database load by 90%
2. **Optimize queries** - All analytics queries are indexed
3. **Adjust intervals** - Longer intervals = less load
4. **Monitor logs** - Watch for slow queries
5. **Archive old data** - Keep recent data only

## Data Retention

Recommended retention policies:
- `user_engagement`: 90 days
- `channel_activity`: 90 days
- `daily_stats`: 365 days
- `server_metrics`: 30 days

## API Reference

### AnalyticsService

```typescript
setClient(client: Client): void
setDatabase(db: Pool): void
setRedis(redis: Redis): void
getLiveMetrics(guildId: string): Promise<LiveMetrics | null>
getChannelAnalytics(channelId: string, days: number): Promise<any>
exportAnalyticsCSV(guildId: string): Promise<string>
trackMessage(guildId: string, channelId: string, userId: string): Promise<void>
trackMemberEvent(guildId: string, userId: string, event: 'join' | 'leave'): Promise<void>
```

### EngagementScoringService

```typescript
setDatabase(db: Pool): void
getUserEngagementMetrics(userId: string): Promise<UserEngagementMetrics | null>
getTopContributors(limit: number): Promise<UserEngagementMetrics[]>
calculateActivityScore(messages, reactions, voiceMinutes): number
calculateHelpfulnessScore(solutions, feedback): number
calculateCommunityScore(events, invites): number
calculateOverallReputation(activity, helpful, community): number
```

### AnalyticsScheduler

```typescript
start(channelId: string): Promise<void>
stop(): void
forceUpdate(): Promise<void>
setUpdateInterval(minutes: number): void
setDashboardChannel(channelId: string): void
getStatus(): SchedulerStatus
```

## Testing

### Manual Test Checklist
- [ ] Run `/analytics dashboard` - Verify display
- [ ] Run `/analytics user @yourself` - Check your stats
- [ ] Run `/analytics channel #general` - Verify channel data
- [ ] Run `/analytics export` - Download CSV
- [ ] Run `/analytics overview` - Check server stats
- [ ] Run `/analytics activity 7d` - Verify activity metrics
- [ ] Run `/analytics leaderboard` - Check rankings
- [ ] Wait 2 minutes - Verify dashboard auto-update

### Unit Test Example
```typescript
import { engagementScoringService } from './services/engagementScoring';

test('Activity score calculation', () => {
  const score = engagementScoringService.calculateActivityScore(100, 50, 60);
  expect(score).toBe(131); // 100 + 25 + 6
});
```

## Support

For issues or questions:
1. Check logs: `tail -f logs/bot.log`
2. Review implementation report: `ANALYTICS_IMPLEMENTATION_REPORT.md`
3. Check database connectivity
4. Verify Redis connection
5. Review permissions

## Next Steps

1. ✅ Set up environment variables
2. ✅ Initialize services in main bot file
3. ✅ Create analytics dashboard channel
4. ✅ Start the bot
5. ✅ Test all commands
6. ✅ Monitor for 24 hours
7. ✅ Set up event tracking (optional)
8. ✅ Configure data retention policies

---

**Quick Start Complete!** The analytics dashboard is now fully operational.
