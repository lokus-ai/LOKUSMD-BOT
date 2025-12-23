# LOKUSMD Enterprise Bot - Database Architecture

## Overview

This document describes the complete database architecture for the LOKUSMD Enterprise Discord Bot, designed to support 10,000+ concurrent users with sub-second response times.

## Architecture Components

### 1. PostgreSQL (Primary Database)
- **Purpose**: Persistent data storage for all application data
- **Version**: PostgreSQL 14+
- **Connection Pooling**: Max 20 connections
- **Features Used**:
  - JSONB for flexible data storage
  - Full-text search with tsvector
  - Triggers for automatic timestamp updates
  - Prepared statements for security
  - Foreign key constraints for data integrity

### 2. Redis (Cache Layer)
- **Purpose**: High-performance caching and rate limiting
- **Version**: Redis 6.2+
- **Use Cases**:
  - User session management
  - Rate limiting counters
  - Temporary data storage
  - Real-time metrics caching
  - Pub/sub for event distribution

### 3. Connection Management
- Automatic reconnection on failure
- Health check monitoring
- Connection pool statistics
- Error handling and retry logic

## Database Schema

### Core Tables

#### Users Table
Stores user profiles and gamification data.

**Key Columns**:
- `discord_id` - Unique Discord user identifier
- `username` - Display name
- `xp`, `level`, `reputation_score`, `coins` - Gamification metrics
- `verification_status` - Account verification level
- `ban_status`, `strikes`, `warning_points` - Moderation tracking

**Indexes**:
- Primary: `id`
- Unique: `discord_id`
- Performance: `level`, `reputation_score`, `last_active`

#### Tickets Table
Enterprise ticket system with SLA tracking.

**Key Columns**:
- `ticket_number` - Human-readable ticket ID (e.g., TICKET-000001)
- `user_id` - Foreign key to users
- `status` - open, in_progress, waiting, resolved, closed
- `priority` - low, medium, high, critical, emergency
- `category` - technical, business, bug, feature, general
- `sla_breach_time` - Timestamp when SLA was breached
- `satisfaction_rating` - 1-5 rating from user

**Indexes**:
- Primary: `id`
- Unique: `ticket_number`
- Performance: `user_id`, `status`, `priority`, `created_at`
- GIN: `tags` for JSONB array search

#### Server Metrics Table
Real-time server analytics and statistics.

**Key Columns**:
- `total_members`, `online_members`, `active_members` - Member counts
- `total_messages_today`, `total_reactions_today` - Activity metrics
- `engagement_score`, `retention_rate` - Calculated metrics

**Indexes**:
- Performance: `recorded_at DESC` for time-series queries

#### Analytics Tables
- `user_engagement` - Daily per-user activity tracking
- `channel_activity` - Per-channel metrics and engagement
- `daily_stats` - Aggregated daily statistics

### Moderation Tables

#### Warnings Table
User warning tracking with severity levels.

**Key Columns**:
- `severity` - low, medium, high, critical
- `points` - Warning point value
- `active` - Whether warning is still active
- `expires_at` - Optional expiration

#### Timeouts Table
Temporary user timeouts/mutes.

**Key Columns**:
- `duration_minutes` - Length of timeout
- `ends_at` - When timeout expires
- `active` - Current status

#### Bans Table
Permanent and temporary bans.

**Key Columns**:
- `ban_type` - permanent or temporary
- `appeal_eligible` - Can user appeal?
- `lifted_at` - When ban was removed (if applicable)

#### Audit Logs Table
Complete moderation action history.

**Key Columns**:
- `action_type` - Type of moderation action
- `target_type`, `target_id` - What was affected
- `actor_id` - Who performed the action
- `details` - JSONB with additional context

### Gamification Tables

#### Achievements Table
Available achievements and rewards.

**Key Columns**:
- `achievement_key` - Unique identifier
- `requirement_type`, `requirement_value` - Unlock criteria
- `xp_reward`, `coin_reward` - Rewards granted
- `rarity` - common, uncommon, rare, epic, legendary

#### User Achievements Table
User progress on achievements.

**Key Columns**:
- `progress` - Current progress value
- `completed` - Whether achievement is unlocked
- `completed_at` - When unlocked

#### Leaderboards Table
Cached leaderboard rankings.

**Key Columns**:
- `leaderboard_type` - Type of leaderboard
- `period` - Time period (daily, weekly, monthly)
- `rankings` - JSONB array of ranked users

### Forum Tables

#### Forum Posts Table
Community forum posts with quality scoring.

**Key Columns**:
- `quality_score` - Calculated quality metric
- `has_code_examples`, `has_images` - Content indicators
- `marked_as_solution` - Whether post solved an issue
- `view_count`, `reply_count`, `reaction_count` - Engagement

**Indexes**:
- GIN: `tags` for tag search
- Full-text: `title` and `content` for search
- Performance: `quality_score`, `created_at`

#### Expert Badges Table
Recognition for community experts.

**Key Columns**:
- `badge_type` - Type of expertise
- `solutions_count` - Number of solutions marked
- `positive_feedback_rate` - Quality metric
- `months_active` - Longevity metric

### Notification Tables

#### Notification Queue Table
Pending and delivered notifications.

**Key Columns**:
- `priority` - low, medium, high, critical
- `delivery_method` - discord, email, sms, push
- `delivered`, `read` - Status tracking
- `expires_at` - Optional expiration

#### User Notification Preferences Table
Per-user notification settings.

**Key Columns**:
- Boolean flags for each notification type
- Quiet hours configuration
- Delivery method preferences

### Configuration Tables

#### Server Config Table
Per-guild configuration.

**Key Columns**:
- `guild_id` - Discord server ID
- `prefix` - Command prefix
- Feature toggle flags
- Limit configurations
- `config_data` - JSONB for extensible config

#### Role Mappings Table
Maps bot roles to Discord roles.

#### Channel Mappings Table
Maps bot channels to Discord channels.

## Caching Strategy

### Cache TTL Configuration

```typescript
USER_PROFILE: 3600s     // 1 hour - rarely changes
USER_SESSION: 86400s    // 24 hours - active sessions
USER_STATS: 300s        // 5 minutes - frequently updated
TICKET_DATA: 600s       // 10 minutes - moderate changes
TICKET_LIST: 120s       // 2 minutes - frequently accessed
ANALYTICS: 60s          // 1 minute - real-time data
LEADERBOARD: 300s       // 5 minutes - calculated data
RATE_LIMIT: 60s         // 1 minute - short-lived counters
```

### Cache Invalidation

1. **Write-through**: Update DB then invalidate cache
2. **Pattern-based**: Invalidate related keys using patterns
3. **Time-based**: Automatic expiration via TTL
4. **Event-based**: Invalidate on specific events

### Cache Key Structure

```
{prefix}:{entity}:{identifier}:{subkey}

Examples:
user:profile:123456789
user:session:123456789
ticket:TICKET-000001
ticket:list:open
analytics:dashboard
leaderboard:xp:weekly
ratelimit:command:123456789
```

## Performance Optimizations

### Indexes

1. **B-tree indexes** on frequently queried columns
2. **GIN indexes** for JSONB and array columns
3. **Partial indexes** for filtered queries (e.g., WHERE active = true)
4. **Composite indexes** for multi-column queries

### Query Optimization

1. **Connection pooling** to reduce connection overhead
2. **Prepared statements** for repeated queries
3. **Batch operations** for bulk inserts/updates
4. **Pagination** for large result sets
5. **Query builders** to prevent SQL injection

### Monitoring

1. **Health checks** for both PostgreSQL and Redis
2. **Connection pool statistics** tracking
3. **Slow query logging** (queries > 1000ms)
4. **Cache hit/miss ratio** tracking

## Data Migration

### Migration Process

1. **Schema initialization** from schema.sql
2. **Data extraction** from SQLite
3. **Data transformation** and validation
4. **Batch insertion** into PostgreSQL
5. **Verification** and rollback capability

### Migration Script

```bash
# Run migration
npm run migrate
# OR
npx tsx src/database/migrate.ts
```

### Rollback Strategy

1. Keep SQLite backup before migration
2. Use database transactions for atomic operations
3. Verify data integrity after migration
4. Manual rollback if needed

## Security Features

### SQL Injection Prevention

1. **Parameterized queries** for all user input
2. **Query builders** with automatic escaping
3. **Input validation** before database operations

### Access Control

1. **Database user permissions** (read/write/admin)
2. **Connection encryption** (SSL/TLS in production)
3. **Credential management** via environment variables

### Data Protection

1. **Foreign key constraints** for referential integrity
2. **Check constraints** for data validation
3. **Triggers** for automatic auditing
4. **Backup strategy** (automated daily backups)

## Scalability Considerations

### Horizontal Scaling

1. **Read replicas** for read-heavy operations
2. **Connection pooling** to manage connections efficiently
3. **Caching layer** to reduce database load

### Vertical Scaling

1. **Index optimization** for query performance
2. **Partitioning** for large tables (by date/region)
3. **Archiving** old data to separate tables

### Performance Targets

- **Query response time**: < 100ms (99th percentile)
- **Cache hit rate**: > 90% for frequently accessed data
- **Connection pool utilization**: < 80% during peak
- **Database CPU**: < 70% during peak loads

## Monitoring & Maintenance

### Health Checks

```typescript
// PostgreSQL health check
const health = await postgresConnection.healthCheck();
// Returns: { healthy, connected, poolSize, responseTime }

// Redis health check
const redisHealth = await redisConnection.healthCheck();
// Returns: { healthy, connected, responseTime, dbSize }
```

### Maintenance Tasks

1. **Daily**: Backup database, clean expired sessions
2. **Weekly**: Analyze table statistics, reindex if needed
3. **Monthly**: Archive old data, review slow queries
4. **Quarterly**: Performance audit, capacity planning

## API Usage Examples

### User Operations

```typescript
import { UserModel } from './database/models/user';

// Get user
const user = await UserModel.getByDiscordId('123456789');

// Create user
const newUser = await UserModel.create({
  discord_id: '123456789',
  username: 'JohnDoe'
});

// Update user
await UserModel.update(user.id, { xp: 1500 });

// Add XP (auto-levels)
await UserModel.addXP(user.id, 100);
```

### Ticket Operations

```typescript
import { TicketModel } from './database/models/ticket';

// Create ticket
const ticket = await TicketModel.create({
  user_id: userId,
  category: 'technical',
  type: 'bug',
  title: 'Login issue',
  description: 'Cannot login to app'
});

// Get open tickets
const openTickets = await TicketModel.getOpenTickets();

// Close ticket
await TicketModel.close(ticket.id, 'Issue resolved');
```

### Caching Operations

```typescript
import { cacheService } from './database/cache';

// Get from cache
const user = await cacheService.getUserProfile('123456789');

// Set with TTL
await cacheService.setUserProfile('123456789', userData);

// Rate limiting
const { limited, remaining } = await cacheService.checkRateLimit(
  `command:${userId}`,
  10,  // Max 10 requests
  60   // Per 60 seconds
);
```

### Query Building

```typescript
import { query, insert, update } from './database/utils';

// Complex query
const users = await query('users')
  .select('id', 'username', 'level')
  .where('level', '>=', 10)
  .where('ban_status', '=', false)
  .orderBy('reputation_score', 'DESC')
  .limit(20)
  .execute();

// Insert
const user = await insert('users')
  .data({ discord_id: '123', username: 'Test' })
  .execute();

// Update
const updated = await update('users')
  .set('xp', 1000)
  .where('id', '=', userId)
  .execute();
```

## Troubleshooting

### Common Issues

1. **Connection failures**: Check network, credentials, firewall
2. **Slow queries**: Review indexes, use EXPLAIN ANALYZE
3. **Cache misses**: Adjust TTL values, pre-warm cache
4. **Pool exhaustion**: Increase max connections or optimize queries

### Debug Mode

Enable detailed logging:
```bash
LOG_LEVEL=debug npm start
```

### Performance Profiling

```typescript
// Log slow queries
// Automatically logged if query takes > 1000ms

// Check pool stats
const stats = postgresConnection.getPoolStats();
console.log('Pool:', stats);

// Check cache stats
const cacheStats = await cacheService.getStats();
console.log('Cache:', cacheStats);
```

## Future Enhancements

1. **Sharding**: Horizontal partitioning for massive scale
2. **Time-series DB**: Dedicated storage for metrics (TimescaleDB)
3. **Graph database**: For social connections (Neo4j)
4. **Search engine**: Full-text search with Elasticsearch
5. **Data warehouse**: Analytics aggregation (ClickHouse)

## Support & Documentation

- **Schema Reference**: See `schema.sql` for complete DDL
- **Migration Guide**: See `migrate.ts` for migration logic
- **API Documentation**: TypeScript types in `models/index.ts`
- **Examples**: Check individual model files for usage patterns

---

**Version**: 1.0.0
**Last Updated**: 2025-01-09
**Author**: Agent 10 - Database Architecture Specialist
