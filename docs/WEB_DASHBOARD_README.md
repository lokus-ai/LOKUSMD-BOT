# LOKUSMD Web Dashboard - Complete Guide

## Overview

The LOKUSMD Web Dashboard is a comprehensive administrative interface for managing your Discord bot. It provides real-time analytics, ticket management, moderation tools, user management, and configuration controls.

## Features

### 1. Dashboard Overview
- Real-time server statistics
- Member metrics (total, active, new today)
- Message activity tracking
- Ticket status overview
- Moderation warnings
- Interactive growth charts
- Recent activity feed

### 2. Analytics Dashboard
- Server growth charts (30-day trends)
- Channel activity statistics
- User leaderboards (XP, reputation, messages)
- Engagement metrics
- Ticket statistics with resolution times
- Moderation statistics

### 3. Ticket Management
- View all tickets with pagination
- Filter by status, category, priority
- Search tickets by number or title
- Ticket details and history
- Assign tickets to staff
- Close/resolve tickets
- Track SLA metrics

### 4. Moderation Panel
- View moderation logs with audit trail
- Issue warnings with severity levels
- Manage timeouts
- View active bans
- Raid alert monitoring
- Violation statistics

### 5. User Management
- User list with search and filtering
- User profiles with activity history
- XP and level management
- Ban/unban users
- View achievements and reputation
- User activity graphs

### 6. Configuration
- Bot settings management
- Feature toggles (tickets, analytics, automod, etc.)
- Role mappings
- Channel mappings
- Integration status

## Technology Stack

### Backend
- **Express.js** - Web server framework
- **TypeScript** - Type-safe development
- **PostgreSQL** - Primary database
- **Redis** - Caching and session management
- **JWT** - Authentication tokens
- **Helmet** - Security headers
- **Express Rate Limit** - API protection

### Frontend
- **HTML5/CSS3** - Structure and styling
- **Tailwind CSS** - Utility-first CSS framework
- **Chart.js** - Data visualization
- **Vanilla JavaScript** - No framework dependency
- **Responsive Design** - Mobile-friendly

## Installation & Setup

### Prerequisites

1. **Node.js** (v18 or higher)
2. **PostgreSQL** (v14 or higher)
3. **Redis** (v6 or higher)
4. **Discord Bot** (already configured)

### Step 1: Install Dependencies

```bash
npm install
```

Additional dependencies for web dashboard:
```bash
npm install express helmet cors express-rate-limit jsonwebtoken bcrypt
npm install @types/express @types/jsonwebtoken @types/bcrypt
```

### Step 2: Configure Environment Variables

Update your `.env` file with the following web dashboard settings:

```env
# Web Dashboard Configuration
WEB_PORT=3000
WEB_JWT_SECRET=your_jwt_secret_change_this_in_production
WEB_SESSION_SECRET=your_session_secret_change_this_in_production
WEB_CORS_ORIGIN=http://localhost:3000

# PostgreSQL Database
POSTGRES_HOST=localhost
POSTGRES_PORT=5432
POSTGRES_DB=lokusmd_bot
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_password

# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=
REDIS_DB=0

# Admin Discord IDs (comma-separated)
ADMIN_DISCORD_IDS=your_discord_id_here
MODERATOR_DISCORD_IDS=moderator_id_here
```

### Step 3: Generate JWT Secrets

Generate secure secrets for production:

```bash
# Generate JWT secret
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

# Generate session secret
node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
```

### Step 4: Start the Web Server

Add this to your main bot file (`src/index.ts`):

```typescript
import { webDashboardServer } from './web/server';

// Initialize web dashboard
await webDashboardServer.initialize();
await webDashboardServer.start();
```

Or run standalone:

```typescript
// src/web/standalone.ts
import { webDashboardServer } from './server';
import { initializeRedis } from '../database/redis';
import { pool } from '../database/connection';

async function start() {
  try {
    // Initialize database connections
    await initializeRedis();
    console.log('Database connections initialized');

    // Initialize and start web server
    await webDashboardServer.initialize();
    await webDashboardServer.start();
  } catch (error) {
    console.error('Failed to start web dashboard:', error);
    process.exit(1);
  }
}

start();
```

Build and run:
```bash
npm run build
node dist/web/standalone.js
```

### Step 5: Access the Dashboard

Open your browser and navigate to:
```
http://localhost:3000
```

## Authentication

### Login Process

1. Go to `http://localhost:3000`
2. Enter your Discord ID
3. You'll be authenticated based on your role (Admin/Moderator/Viewer)

### Role-Based Access

- **Super Admin**: Full access to everything
- **Admin**: Configuration, moderation, tickets, analytics
- **Moderator**: Moderation, tickets, analytics (read-only config)
- **Viewer**: Read-only access to analytics and tickets

### Setting Up Admins

Add Discord IDs to `.env`:
```env
ADMIN_DISCORD_IDS=123456789012345678,987654321098765432
MODERATOR_DISCORD_IDS=111222333444555666
```

## API Documentation

Base URL: `http://localhost:3000/api`

All endpoints require authentication except `/auth/login`.

### Authentication Header
```
Authorization: Bearer <access_token>
```

### Authentication Endpoints

#### POST /api/auth/login
Login with Discord ID

**Request:**
```json
{
  "discord_id": "123456789012345678"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "discord_id": "123456789012345678",
      "username": "User#1234",
      "role": "admin",
      "level": 10,
      "xp": 5000
    },
    "access_token": "eyJhbGciOiJIUzI1NiIs...",
    "refresh_token": "eyJhbGciOiJIUzI1NiIs...",
    "expires_in": 3600
  }
}
```

#### POST /api/auth/refresh
Refresh access token

**Request:**
```json
{
  "refresh_token": "eyJhbGciOiJIUzI1NiIs..."
}
```

#### POST /api/auth/logout
Logout and invalidate tokens

#### GET /api/auth/me
Get current user information

### Analytics Endpoints

#### GET /api/analytics/overview
Get dashboard overview metrics

**Response:**
```json
{
  "success": true,
  "data": {
    "members": {
      "total": 1234,
      "active": 567,
      "new_today": 12
    },
    "activity": {
      "messages_today": 5678
    },
    "tickets": {
      "open": 23,
      "new_today": 5,
      "resolved_today": 8,
      "avg_resolution_minutes": 45.5
    },
    "moderation": {
      "warnings_today": 2,
      "timeouts_today": 1
    }
  }
}
```

#### GET /api/analytics/growth?days=30
Get server growth data

#### GET /api/analytics/channels?days=7
Get channel activity statistics

#### GET /api/analytics/leaderboard?type=xp&limit=10
Get user leaderboards

**Query Parameters:**
- `type`: xp | reputation | messages | helpful
- `limit`: Number of users (default: 10)

#### GET /api/analytics/engagement?days=30
Get engagement metrics

#### GET /api/analytics/tickets?days=30
Get ticket statistics

#### GET /api/analytics/moderation?days=30
Get moderation statistics

#### GET /api/analytics/realtime
Get real-time metrics

### Ticket Endpoints

#### GET /api/tickets
Get all tickets (paginated)

**Query Parameters:**
- `page`: Page number (default: 1)
- `limit`: Items per page (default: 20)
- `status`: Filter by status
- `category`: Filter by category
- `priority`: Filter by priority
- `search`: Search by title or ticket number

**Response:**
```json
{
  "success": true,
  "data": [...],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "pages": 5
  }
}
```

#### GET /api/tickets/:id
Get ticket details

#### PATCH /api/tickets/:id
Update ticket

**Request:**
```json
{
  "status": "in_progress",
  "priority": "high",
  "assigned_to": 123
}
```

#### POST /api/tickets/:id/assign
Assign ticket to user

#### POST /api/tickets/:id/close
Close ticket

**Request:**
```json
{
  "reason": "Issue resolved"
}
```

### Moderation Endpoints

#### GET /api/moderation/logs
Get moderation audit logs

**Query Parameters:**
- `page`, `limit`, `action_type`, `user_id`

#### GET /api/moderation/warnings
Get warnings

#### POST /api/moderation/warn
Issue warning

**Request:**
```json
{
  "user_id": 123,
  "reason": "Spam",
  "severity": "medium",
  "points": 1
}
```

#### GET /api/moderation/timeouts
Get active timeouts

#### POST /api/moderation/timeout
Issue timeout

**Request:**
```json
{
  "user_id": 123,
  "reason": "Repeated violations",
  "duration_minutes": 60
}
```

#### GET /api/moderation/bans
Get bans

#### GET /api/moderation/violations?days=30
Get violation statistics

#### GET /api/moderation/raids
Get raid alerts

### User Endpoints

#### GET /api/users
Get all users (paginated)

**Query Parameters:**
- `page`, `limit`, `search`, `sort`, `order`

#### GET /api/users/:id
Get user details

#### PATCH /api/users/:id
Update user

#### GET /api/users/:id/activity?days=30
Get user activity history

#### POST /api/users/:id/ban
Ban user

**Request:**
```json
{
  "reason": "Terms violation",
  "duration_days": 7
}
```

#### POST /api/users/:id/unban
Unban user

### Configuration Endpoints

#### GET /api/config
Get bot configuration

#### PATCH /api/config
Update bot configuration

**Request:**
```json
{
  "tickets_enabled": true,
  "max_tickets_per_user": 5,
  "automod_enabled": true
}
```

#### GET /api/config/roles
Get role mappings

#### PATCH /api/config/roles/:id
Update role mapping

#### GET /api/config/channels
Get channel mappings

#### PATCH /api/config/channels/:id
Update channel mapping

#### GET /api/config/features
Get feature flags

#### POST /api/config/features/toggle
Toggle feature

**Request:**
```json
{
  "feature": "tickets_enabled",
  "enabled": true
}
```

### Integration Endpoints

#### GET /api/integrations
Get all integration statuses

#### GET /api/integrations/github
Get GitHub integration status

#### GET /api/integrations/ai
Get AI integration status

#### POST /api/integrations/test/:integration
Test a specific integration

## Security

### JWT Token Security
- Access tokens expire in 1 hour
- Refresh tokens expire in 30 days
- Tokens can be blacklisted on logout
- HTTPS required in production

### Rate Limiting
- Global: 100 requests per 15 minutes
- Authentication: 5 requests per 15 minutes
- API endpoints: 60 requests per minute
- User-based limits by role

### CORS Configuration
Configure allowed origins in `.env`:
```env
WEB_CORS_ORIGIN=https://yourdomain.com,https://admin.yourdomain.com
```

### Security Headers
- Helmet.js for security headers
- Content Security Policy
- XSS Protection
- CSRF Protection (coming soon)

## Production Deployment

### 1. Environment Setup

```env
NODE_ENV=production
WEB_PORT=3000
WEB_CORS_ORIGIN=https://yourdomain.com

# Use strong secrets
WEB_JWT_SECRET=<64+ character random string>
WEB_SESSION_SECRET=<64+ character random string>
```

### 2. HTTPS Configuration

Use a reverse proxy (Nginx/Apache) with SSL:

```nginx
server {
    listen 443 ssl http2;
    server_name dashboard.yourdomain.com;

    ssl_certificate /path/to/cert.pem;
    ssl_certificate_key /path/to/key.pem;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### 3. Process Management

Use PM2 for process management:

```bash
npm install -g pm2

pm2 start dist/web/standalone.js --name "lokusmd-dashboard"
pm2 save
pm2 startup
```

### 4. Database Backup

Setup automated PostgreSQL backups:
```bash
pg_dump lokusmd_bot > backup_$(date +%Y%m%d).sql
```

## Troubleshooting

### Cannot Connect to Dashboard

1. Check if server is running:
```bash
netstat -an | grep 3000
```

2. Check logs:
```bash
pm2 logs lokusmd-dashboard
```

3. Verify database connection:
```bash
psql -h localhost -U postgres -d lokusmd_bot
```

### Authentication Issues

1. Verify Discord ID is in ADMIN_DISCORD_IDS
2. Check JWT secret is set
3. Clear browser localStorage
4. Check Redis is running

### Performance Issues

1. Check Redis cache hit rate
2. Enable database query logging
3. Monitor API response times
4. Increase rate limits if needed

## Development

### Running in Development Mode

```bash
npm run dev
```

### Building for Production

```bash
npm run build
```

### Running Tests

```bash
npm test
```

## Support

For issues and questions:
- GitHub Issues: https://github.com/yourusername/lokusmd-bot
- Documentation: https://docs.lokusmd.com
- Discord: https://discord.gg/yourserver

## License

MIT License - See LICENSE file for details

---

Built with ❤️ by the LOKUSMD Team
