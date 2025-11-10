# LOKUSMD Web Dashboard - API Reference

Complete API endpoint documentation for the LOKUSMD Enterprise Discord Bot Dashboard.

## Base URL
```
http://localhost:3000/api
```

## Authentication

All API endpoints require a valid JWT token in the Authorization header, except for the login endpoint.

### Headers
```
Authorization: Bearer <access_token>
Content-Type: application/json
```

## Response Format

### Success Response
```json
{
  "success": true,
  "data": {...},
  "message": "Optional success message"
}
```

### Error Response
```json
{
  "success": false,
  "error": "ErrorCode",
  "message": "Human-readable error message",
  "details": {...}
}
```

### Common Error Codes
- `Unauthorized` (401) - Missing or invalid authentication
- `Forbidden` (403) - Insufficient permissions
- `NotFound` (404) - Resource not found
- `BadRequest` (400) - Invalid request data
- `TooManyRequests` (429) - Rate limit exceeded
- `InternalServerError` (500) - Server error

---

## Authentication Endpoints

### POST /api/auth/login
Authenticate user with Discord ID

**Rate Limit:** 5 requests per 15 minutes

**Request:**
```json
{
  "discord_id": "string (required)"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "discord_id": "123456789",
      "username": "User#1234",
      "avatar_url": "https://...",
      "role": "admin",
      "level": 10,
      "xp": 5000
    },
    "access_token": "jwt_token",
    "refresh_token": "jwt_token",
    "expires_in": 3600
  }
}
```

### POST /api/auth/refresh
Refresh access token using refresh token

**Request:**
```json
{
  "refresh_token": "string (required)"
}
```

**Response:**
```json
{
  "success": true,
  "data": {
    "access_token": "new_jwt_token",
    "expires_in": 3600
  }
}
```

### POST /api/auth/logout
Logout and invalidate tokens

**Headers:** Requires authentication

**Response:**
```json
{
  "success": true,
  "message": "Logout successful"
}
```

### GET /api/auth/me
Get current authenticated user

**Headers:** Requires authentication

**Response:**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "discord_id": "123456789",
    "username": "User#1234",
    "avatar_url": "https://...",
    "role": "admin",
    "level": 10,
    "xp": 5000,
    "reputation_score": 100,
    "coins": 500
  }
}
```

---

## Analytics Endpoints

**Permission Required:** Viewer or higher

### GET /api/analytics/overview
Get dashboard overview with key metrics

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
    },
    "timestamp": "2025-01-15T12:00:00Z"
  }
}
```

### GET /api/analytics/growth
Get server growth data over time

**Query Parameters:**
- `days` (optional, default: 30) - Number of days to retrieve

**Response:**
```json
{
  "success": true,
  "data": {
    "period_days": 30,
    "data_points": [
      {
        "date": "2025-01-01",
        "new_users": 15,
        "returning_users": 200,
        "churned_users": 3,
        "total_messages": 1500,
        "tickets_created": 10,
        "tickets_resolved": 8
      }
    ]
  }
}
```

### GET /api/analytics/channels
Get channel activity statistics

**Query Parameters:**
- `days` (optional, default: 7)

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "channel_id": "123456789",
      "channel_name": "general",
      "total_messages": 1500,
      "unique_users": 50,
      "total_reactions": 200,
      "avg_messages_per_user": 30
    }
  ]
}
```

### GET /api/analytics/leaderboard
Get user leaderboards

**Query Parameters:**
- `type` (optional, default: xp) - xp | reputation | messages | helpful
- `limit` (optional, default: 10) - Number of users

**Response:**
```json
{
  "success": true,
  "data": {
    "type": "xp",
    "leaderboard": [
      {
        "rank": 1,
        "id": 1,
        "discord_id": "123456789",
        "username": "TopUser",
        "avatar_url": "https://...",
        "level": 50,
        "xp": 250000,
        "reputation_score": 500
      }
    ]
  }
}
```

---

## Ticket Endpoints

**Permission Required:** Viewer or higher (Moderator for modifications)

### GET /api/tickets
List all tickets with pagination and filtering

**Query Parameters:**
- `page` (optional, default: 1)
- `limit` (optional, default: 20)
- `status` (optional) - open | in_progress | waiting | resolved | closed
- `category` (optional) - technical | business | bug | feature | general
- `priority` (optional) - low | medium | high | critical | emergency
- `assigned_to` (optional) - User ID
- `search` (optional) - Search by title or ticket number

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "ticket_number": "TKT-2025-001",
      "user_id": 123,
      "user_name": "User#1234",
      "category": "technical",
      "type": "bug",
      "status": "open",
      "priority": "high",
      "title": "Bot not responding",
      "description": "The bot doesn't respond to commands",
      "assigned_to": 456,
      "assigned_to_name": "Moderator#5678",
      "created_at": "2025-01-15T10:00:00Z",
      "updated_at": "2025-01-15T10:30:00Z"
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "pages": 5
  }
}
```

### GET /api/tickets/:id
Get ticket details with activity history

**Response:**
```json
{
  "success": true,
  "data": {
    "ticket": {
      "id": 1,
      "ticket_number": "TKT-2025-001",
      "...": "..."
    },
    "activity": [
      {
        "id": 1,
        "ticket_id": 1,
        "user_id": 456,
        "user_name": "Moderator#5678",
        "activity_type": "updated",
        "description": "Status changed to in_progress",
        "created_at": "2025-01-15T10:30:00Z"
      }
    ]
  }
}
```

### PATCH /api/tickets/:id
Update ticket (Moderator+)

**Request:**
```json
{
  "status": "in_progress",
  "priority": "high",
  "assigned_to": 456,
  "title": "Updated title",
  "description": "Updated description"
}
```

### POST /api/tickets/:id/assign
Assign ticket to user (Moderator+)

**Request:**
```json
{
  "assigned_to": 456
}
```

### POST /api/tickets/:id/close
Close ticket (Moderator+)

**Request:**
```json
{
  "reason": "Issue resolved successfully"
}
```

### GET /api/tickets/stats
Get ticket statistics

**Response:**
```json
{
  "success": true,
  "data": {
    "total": 500,
    "open": 23,
    "in_progress": 15,
    "resolved": 350,
    "closed": 112,
    "avg_resolution_minutes": 45.5,
    "avg_first_response_minutes": 12.3
  }
}
```

---

## Moderation Endpoints

**Permission Required:** Moderator or higher

### GET /api/moderation/logs
Get moderation audit logs

**Query Parameters:**
- `page`, `limit`, `action_type`, `user_id`

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "action_type": "warning_issued",
      "target_type": "user",
      "target_id": 123,
      "target_username": "User#1234",
      "actor_id": 456,
      "actor_name": "Moderator#5678",
      "details": {"severity": "medium"},
      "reason": "Spam",
      "created_at": "2025-01-15T10:00:00Z"
    }
  ],
  "pagination": {...}
}
```

### GET /api/moderation/warnings
Get warnings

**Query Parameters:**
- `page`, `limit`, `active`, `user_id`

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "user_id": 123,
      "user_name": "User#1234",
      "moderator_id": 456,
      "moderator_name": "Moderator#5678",
      "reason": "Spam",
      "severity": "medium",
      "points": 1,
      "active": true,
      "created_at": "2025-01-15T10:00:00Z"
    }
  ],
  "pagination": {...}
}
```

### POST /api/moderation/warn
Issue warning to user

**Request:**
```json
{
  "user_id": 123,
  "reason": "Spam messages in chat",
  "severity": "medium",
  "points": 1
}
```

**Severity Levels:** low | medium | high | critical

### GET /api/moderation/timeouts
Get active timeouts

**Response:**
```json
{
  "success": true,
  "data": [
    {
      "id": 1,
      "user_id": 123,
      "user_name": "User#1234",
      "moderator_id": 456,
      "moderator_name": "Moderator#5678",
      "reason": "Repeated violations",
      "duration_minutes": 60,
      "started_at": "2025-01-15T10:00:00Z",
      "ends_at": "2025-01-15T11:00:00Z",
      "active": true
    }
  ]
}
```

### POST /api/moderation/timeout
Issue timeout to user

**Request:**
```json
{
  "user_id": 123,
  "reason": "Repeated rule violations",
  "duration_minutes": 60
}
```

### GET /api/moderation/bans
Get bans

**Query Parameters:**
- `active` (optional, default: true)

### GET /api/moderation/violations
Get violation statistics

**Query Parameters:**
- `days` (optional, default: 30)

### GET /api/moderation/raids
Get raid alerts

**Query Parameters:**
- `resolved` (optional, default: false)

---

## User Endpoints

**Permission Required:** Viewer (read), Moderator (modify)

### GET /api/users
List all users

**Query Parameters:**
- `page`, `limit`, `search`, `sort`, `order`

### GET /api/users/:id
Get user details

**Response:**
```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "discord_id": "123456789",
      "username": "User#1234",
      "level": 10,
      "xp": 5000,
      "reputation_score": 100,
      "total_messages": 500,
      "helpful_messages": 50
    },
    "achievements": [...],
    "activity": [...]
  }
}
```

### PATCH /api/users/:id
Update user (Moderator+)

**Request:**
```json
{
  "xp": 5500,
  "level": 11,
  "reputation_score": 110
}
```

### GET /api/users/:id/activity
Get user activity history

**Query Parameters:**
- `days` (optional, default: 30)

### POST /api/users/:id/ban
Ban user (Moderator+)

**Request:**
```json
{
  "reason": "Terms of service violation",
  "duration_days": 7
}
```

### POST /api/users/:id/unban
Unban user (Moderator+)

---

## Configuration Endpoints

**Permission Required:** Admin

### GET /api/config
Get bot configuration

### PATCH /api/config
Update bot configuration

**Request:**
```json
{
  "tickets_enabled": true,
  "analytics_enabled": true,
  "automod_enabled": true,
  "max_tickets_per_user": 5
}
```

### GET /api/config/roles
Get role mappings

### PATCH /api/config/roles/:id
Update role mapping

### GET /api/config/channels
Get channel mappings

### PATCH /api/config/channels/:id
Update channel mapping

### GET /api/config/features
Get feature flags

### POST /api/config/features/toggle
Toggle feature on/off

**Request:**
```json
{
  "feature": "tickets_enabled",
  "enabled": true
}
```

---

## Integration Endpoints

**Permission Required:** Viewer

### GET /api/integrations
Get all integration statuses

**Response:**
```json
{
  "success": true,
  "data": {
    "discord": {
      "name": "Discord Bot",
      "status": "connected",
      "enabled": true
    },
    "database": {
      "name": "PostgreSQL Database",
      "status": "connected",
      "enabled": true
    },
    "redis": {
      "name": "Redis Cache",
      "status": "connected",
      "enabled": true
    },
    "github": {
      "name": "GitHub Integration",
      "status": "configured",
      "enabled": true
    }
  }
}
```

### POST /api/integrations/test/:integration
Test specific integration

**Parameters:**
- `integration`: database | redis | github | openai

---

## Rate Limits

- **Global:** 100 requests per 15 minutes per IP
- **Authentication:** 5 requests per 15 minutes per IP
- **API Endpoints:** 60 requests per minute
- **User-based:** Varies by role (100-1000 per minute)

Rate limit headers:
```
X-RateLimit-Limit: 100
X-RateLimit-Remaining: 95
X-RateLimit-Reset: 2025-01-15T12:15:00Z
```

---

## Pagination

For endpoints that return lists, use pagination parameters:

**Query Parameters:**
- `page` - Page number (default: 1)
- `limit` - Items per page (default: 20, max: 100)

**Response includes:**
```json
{
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "pages": 5
  }
}
```

---

## Webhooks (Coming Soon)

Real-time event notifications via webhooks.

---

For implementation examples and guides, see [WEB_DASHBOARD_README.md](./WEB_DASHBOARD_README.md)
