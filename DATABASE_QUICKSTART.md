# Database Quick Start Guide

## 🚀 Fast Setup (5 Minutes)

### Step 1: Install Dependencies
```bash
npm install pg @types/pg ioredis @types/ioredis
```

### Step 2: Start Database Servers

**Option A: Using Docker (Recommended)**
```bash
# PostgreSQL
docker run --name lokusmd-postgres \
  -e POSTGRES_PASSWORD=yourpassword \
  -e POSTGRES_DB=lokusmd_bot \
  -p 5432:5432 \
  -d postgres:14

# Redis
docker run --name lokusmd-redis \
  -p 6379:6379 \
  -d redis:latest
```

**Option B: Local Installation**
- PostgreSQL: https://www.postgresql.org/download/
- Redis: https://redis.io/download

### Step 3: Initialize Schema
```bash
psql -U postgres -d lokusmd_bot -f src/database/schema.sql
```

### Step 4: Configure Environment
```bash
cp .env.example .env
```

Edit `.env`:
```env
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=lokusmd_bot
POSTGRES_USER=postgres
POSTGRES_PASSWORD=yourpassword

REDIS_HOST=localhost
REDIS_PORT=6379
```

### Step 5: Migrate Data (Optional)
```bash
# Only if you have existing SQLite data
npx tsx src/database/migrate.ts
```

### Step 6: Use in Your Code
```typescript
import { initializeDatabase, UserModel } from './database';

// Initialize
await initializeDatabase();

// Use models
const user = await UserModel.getByDiscordId('123456789');
```

## ✅ Verify Installation

```typescript
import { checkDatabaseHealth } from './database';

const health = await checkDatabaseHealth();
console.log(health);
// Should show: { postgres: true, redis: true, ... }
```

## 📖 Quick Reference

### Get User
```typescript
const user = await UserModel.getByDiscordId('123456789');
```

### Create Ticket
```typescript
const ticket = await TicketModel.create({
  user_id: userId,
  category: 'technical',
  title: 'Issue title',
  description: 'Details...'
});
```

### Cache Data
```typescript
await cacheService.set('mykey', data, 300); // 5 min TTL
const data = await cacheService.get('mykey');
```

### Rate Limit
```typescript
const { limited } = await cacheService.checkRateLimit(
  `user:${userId}`,
  10,  // max requests
  60   // per 60 seconds
);
```

## 🆘 Troubleshooting

**Can't connect to PostgreSQL?**
- Check if server is running: `psql -U postgres -l`
- Verify credentials in `.env`
- Check firewall settings

**Can't connect to Redis?**
- Check if server is running: `redis-cli ping` (should return PONG)
- Verify port 6379 is open

**Migration fails?**
- Ensure SQLite database exists at DATABASE_PATH
- Check PostgreSQL has all tables created
- Review error logs in console

## 📚 Full Documentation

- **Architecture**: See `DATABASE_ARCHITECTURE.md`
- **Implementation Report**: See `DATABASE_IMPLEMENTATION_REPORT.md`
- **API Usage**: Check individual model files in `src/database/models/`

## 🎯 Next Steps

1. ✅ Complete setup above
2. ✅ Run health check
3. ✅ Test basic operations
4. 📝 Read full architecture docs
5. 🚀 Integrate with your Discord bot

---

**Questions?** Check the full documentation or review the implementation report.
