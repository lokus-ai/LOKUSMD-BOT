# LOKUSMD Bot Setup System

## Overview

The Setup System provides a complete automated server configuration solution that transforms a Discord server into a professional LOKUSMD community with enterprise-grade features.

## Table of Contents

- [Features](#features)
- [Architecture](#architecture)
- [Usage](#usage)
- [Setup Phases](#setup-phases)
- [Configuration](#configuration)
- [Rollback & Recovery](#rollback--recovery)
- [API Reference](#api-reference)

---

## Features

### ✅ Complete Automation
- **Single Command Setup**: Run `/setup` and watch your server transform
- **3 Setup Modes**: Full, Quick, and Preview (dry-run)
- **Auto-Retry**: Failed operations retry automatically (up to 3 attempts)
- **Rate Limiting**: Built-in protection against Discord API rate limits

### 🔄 Cleanup & Rebuild
- **Smart Cleanup**: Removes old roles/channels while preserving important ones
- **Selective Preservation**: Configure which roles/channels to keep
- **Complete Rollback**: Undo all changes if setup fails

### 📊 Progress Tracking
- **Real-Time Updates**: Live progress bar with percentage
- **Phase Tracking**: See which phase is running and what's completed
- **ETA Calculation**: Accurate time remaining estimates
- **Detailed Logging**: Complete audit trail of all operations

### 🛡️ Safety & Backup
- **Automatic Backups**: Creates backup before cleanup
- **Rollback Support**: Restore previous state if needed
- **Dry Run Mode**: Preview changes without making them
- **Permission Validation**: Verifies bot has necessary permissions

### 🎨 Server Structure Created

#### Roles (11 total)
1. 🎖️ Admin
2. 🛡️ Moderator
3. 🎫 Support Team
4. 💼 Business Team
5. 🔬 Developer
6. 🎖️ Expert
7. 👑 Elite Member
8. 🌟 Core Member
9. 🌳 Valued Member
10. 🌿 Active Member
11. 🌱 New Member

#### Categories & Channels (7 categories, 20+ channels)
- **🏠 WELCOME**: welcome, rules, announcements, server-info
- **💬 COMMUNITY**: general-chat, introductions, off-topic, feedback
- **🎫 SUPPORT**: ticket-panel, tech-support, bug-reports (forum), feature-requests (forum)
- **👨‍💻 DEVELOPMENT**: dev-general, pull-requests, code-review, dev-resources
- **🤖 STAFF ONLY**: staff-chat, mod-logs, admin-commands
- **📊 ANALYTICS**: server-stats, github-activity
- **🎙️ VOICE**: General Voice, Study Room, Dev Standup

---

## Architecture

### Components

```
┌─────────────────────────────────────────────────┐
│           /setup Command (CLI)                  │
│         master-setup.ts                         │
└────────────────────┬────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────┐
│         Setup Service (Orchestrator)            │
│         setupService.ts                         │
│                                                 │
│  - Phase Management                             │
│  - Progress Tracking                            │
│  - Error Handling                               │
│  - Rollback Logic                               │
└────────────────────┬────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────┐
│         Setup Utilities                         │
│         setup-utils.ts                          │
│                                                 │
│  - Validation                                   │
│  - Backup/Restore                               │
│  - Cleanup                                      │
│  - Verification                                 │
└────────────────────┬────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────┐
│         Database Layer                          │
│         setupConfig.ts                          │
│                                                 │
│  - Setup History                                │
│  - Configuration                                │
│  - Backup Records                               │
│  - Phase Logs                                   │
└─────────────────────────────────────────────────┘
```

### Data Flow

```
1. User runs /setup
2. Command validates permissions
3. Shows confirmation dialog
4. User confirms
5. SetupService initializes
   │
   ├─> Phase 1: Cleanup (if enabled)
   │   ├─> Create backup
   │   ├─> Delete roles
   │   ├─> Delete channels
   │   └─> Delete categories
   │
   ├─> Phase 2: Create Roles
   │   └─> Create 11 professional roles
   │
   ├─> Phase 3: Create Channels
   │   ├─> Create 7 categories
   │   └─> Create 20+ channels
   │
   ├─> Phase 4: Configure Permissions
   │   ├─> Staff-only channels
   │   ├─> Development access
   │   └─> Public/private separation
   │
   ├─> Phase 5: Setup Welcome
   │   └─> Welcome messages & roles
   │
   ├─> Phase 6: Setup Tickets
   │   └─> Ticket panel & categories
   │
   ├─> Phase 7: Setup Auto-mod
   │   └─> Moderation rules
   │
   └─> Phase 8: Setup Analytics
       └─> Tracking initialization

6. Verification phase
7. Generate report
8. Show completion message
```

---

## Usage

### Basic Usage

```bash
# Full setup (recommended)
/setup mode:full

# Quick setup (no cleanup)
/setup mode:quick

# Preview mode (dry run)
/setup mode:preview
```

### Setup Modes

#### 🚀 Full Setup (Recommended)
- **What it does**: Complete cleanup and rebuild
- **Duration**: 3-5 minutes
- **Best for**: New servers or complete rebuilds
- **Warning**: Deletes existing roles and channels

#### 🔄 Quick Setup
- **What it does**: Adds new structures without cleanup
- **Duration**: 2-3 minutes
- **Best for**: Adding missing structures
- **Safe**: Preserves existing content

#### 👀 Preview Mode
- **What it does**: Shows what would be created
- **Duration**: 1 minute
- **Best for**: Testing and planning
- **Safe**: Makes no actual changes

### Prerequisites

#### Bot Permissions Required
- ✅ Administrator (or all of the following)
- ✅ Manage Server
- ✅ Manage Roles
- ✅ Manage Channels
- ✅ View Channels
- ✅ Send Messages
- ✅ Manage Messages

#### Bot Role Position
- Must be **above** all roles you want to manage
- Recommended: Place bot role at the **top** of role list

### Step-by-Step Guide

1. **Verify Bot Permissions**
   ```
   Server Settings → Roles → LOKUSMD Bot → Administrator ✅
   ```

2. **Position Bot Role**
   ```
   Server Settings → Roles → Drag bot role to top
   ```

3. **Run Setup Command**
   ```
   /setup mode:full
   ```

4. **Confirm Setup**
   - Review what will be created
   - Click "✅ Confirm Setup"
   - Wait for completion (3-5 minutes)

5. **Review Results**
   - Check setup report
   - Verify all channels created
   - Test permissions

---

## Setup Phases

### Phase 1: Complete Cleanup (30-60 seconds)

**Purpose**: Remove old server structures

**Actions**:
- Deletes ALL existing roles (except @everyone and managed roles)
- Deletes ALL categories
- Deletes ALL channels (except system channels)
- Clears ALL permission overrides

**Preservation**:
- `@everyone` role preserved
- Bot-managed roles preserved
- Configured preserved roles/channels kept

**Logging**:
- All deletions logged for rollback
- Backup created before cleanup

### Phase 2: Roles (25 seconds)

**Purpose**: Create professional role hierarchy

**Creates**:
- 11 roles with proper colors and hierarchy
- Permission sets for each role
- Hoisted roles for staff visibility

**Rate Limiting**:
- 500ms delay between role creations
- Auto-retry on failure (3 attempts)

### Phase 3: Channels (40 seconds)

**Purpose**: Setup organized channel structure

**Creates**:
- 7 categories for organization
- 20+ channels across categories
- Proper channel types (text, voice, forum, announcement)
- Channel topics and descriptions

**Rate Limiting**:
- 300ms delay between channel creations
- Categories created before channels

### Phase 4: Permissions (20 seconds)

**Purpose**: Configure access control

**Configures**:
- Staff-only channel restrictions
- Development channel access
- Forum channel permissions
- Voice channel limits

**Permission Sets**:
- Admin: Full access
- Moderator: Moderation tools
- Support: Ticket channels
- Developer: Dev channels
- Members: Public areas

### Phase 5: Welcome System (15 seconds)

**Purpose**: Setup member onboarding

**Sets up**:
- Welcome channel messages
- Role assignment information
- Server rules display
- Getting started guide

### Phase 6: Ticket System (30 seconds)

**Purpose**: Configure support system

**Sets up**:
- Ticket panel channel
- Support categories
- Auto-assignment rules
- SLA tracking

### Phase 7: Auto-Moderation (10 seconds)

**Purpose**: Enable automated moderation

**Configures**:
- Spam detection rules
- Link filtering
- Word filters
- Raid protection

### Phase 8: Analytics (5 seconds)

**Purpose**: Start tracking server metrics

**Initializes**:
- Server statistics tracking
- Member activity monitoring
- Channel analytics
- Growth metrics

---

## Configuration

### Setup Configuration Options

Create/edit configuration for your server:

```typescript
{
  // Feature toggles
  cleanup_enabled: true,              // Enable Phase 1 cleanup
  role_creation_enabled: true,        // Enable Phase 2 roles
  channel_creation_enabled: true,     // Enable Phase 3 channels
  permission_setup_enabled: true,     // Enable Phase 4 permissions
  welcome_setup_enabled: true,        // Enable Phase 5 welcome
  ticket_setup_enabled: true,         // Enable Phase 6 tickets
  automod_setup_enabled: true,        // Enable Phase 7 automod
  analytics_setup_enabled: true,      // Enable Phase 8 analytics

  // Preservation lists
  preserved_roles: ['VIP', 'Donor'],  // Roles to keep during cleanup
  preserved_channels: ['important'],  // Channels to keep during cleanup
  preserved_categories: ['Archive'],  // Categories to keep during cleanup

  // Retry configuration
  auto_retry_enabled: true,           // Auto-retry failed operations
  max_retry_attempts: 3,              // Maximum retry attempts
  retry_delay_ms: 2000,               // Delay between retries

  // Backup configuration
  auto_backup_enabled: true,          // Create automatic backups
  backup_before_cleanup: true,        // Backup before Phase 1
  backup_retention_days: 30,          // Keep backups for 30 days

  // Rate limiting
  rate_limit_delay_ms: 500,           // Delay between API calls
  batch_size: 10,                     // Operations per batch

  // Notifications
  notify_on_completion: true,         // Notify when setup completes
  notify_on_error: true,              // Notify on errors
  notification_channel_id: '...'      // Where to send notifications
}
```

---

## Rollback & Recovery

### Automatic Rollback

If setup fails, you can choose to rollback:

1. **Error Occurs**: Setup stops and shows error
2. **Rollback Prompt**: "Rollback Changes" button appears
3. **Click to Rollback**: Undoes all changes
4. **Restoration**: Server returns to previous state

### What Gets Rolled Back

✅ **Deleted**:
- All created roles
- All created categories
- All created channels

✅ **Restored**:
- Nothing (original structures were deleted)

⚠️ **Note**: Rollback only removes new structures, it cannot restore deleted ones. Use backups for full restoration.

### Backup & Restore

#### Creating Backups

Backups are automatically created:
- Before cleanup phase (if enabled)
- On setup failure
- Can be created manually

Backup includes:
- All roles (names, colors, permissions, positions)
- All categories (names, positions)
- All channels (names, types, topics, positions)
- All permission overrides

#### Restoring from Backup

```bash
# List available backups
/setup backup list

# Restore from backup
/setup backup restore id:123

# Export backup
/setup backup export id:123
```

Backup location:
```
/backups/backup_GUILD_ID_TIMESTAMP.json
```

---

## API Reference

### SetupService

Main orchestrator for setup operations.

#### Constructor

```typescript
const setupService = new SetupService(guild, {
  skipCleanup: false,      // Skip Phase 1 cleanup
  dryRun: false,           // Preview mode
  enableAutoRetry: true,   // Auto-retry failures
  maxRetries: 3,           // Max retry attempts
  preserveRoles: [],       // Roles to preserve
  preserveChannels: []     // Channels to preserve
});
```

#### Methods

##### executeFullSetup()

Runs complete setup process.

```typescript
const progress = await setupService.executeFullSetup();
```

**Returns**: `SetupProgress` object with results

**Throws**: Error if setup fails

##### getProgress()

Gets current setup progress.

```typescript
const progress = setupService.getProgress();
```

**Returns**:
```typescript
{
  totalPhases: 8,
  completedPhases: 3,
  currentPhase: 'Channels',
  overallProgress: 37,
  phases: [...],
  startTime: Date,
  errors: [],
  warnings: []
}
```

##### getRollbackData()

Gets rollback information.

```typescript
const rollbackData = setupService.getRollbackData();
```

**Returns**:
```typescript
{
  createdRoles: [...],
  createdCategories: [...],
  createdChannels: [...],
  deletedRoles: [...],
  deletedCategories: [...],
  deletedChannels: [...]
}
```

##### rollback()

Rolls back all changes.

```typescript
await setupService.rollback();
```

### Setup Utilities

Helper functions for setup operations.

#### validateBotPermissions()

Validates bot has required permissions.

```typescript
const result = await validateBotPermissions(guild);
// { valid: true, missing: [], message: '...' }
```

#### createServerBackup()

Creates backup of server structure.

```typescript
const backup = await createServerBackup(guild);
// { guildId, guildName, timestamp, roles, categories, channels, permissions }
```

#### cleanupServer()

Performs server cleanup.

```typescript
const results = await cleanupServer(guild, {
  preserveRoles: ['VIP'],
  preserveChannels: ['important'],
  dryRun: false
});
// { deletedRoles, deletedCategories, deletedChannels, errors }
```

#### verifySetup()

Verifies setup completed successfully.

```typescript
const results = await verifySetup(guild, {
  roles: ['Admin', 'Moderator', ...],
  categories: ['WELCOME', 'COMMUNITY', ...],
  channels: ['welcome', 'general-chat', ...]
});
```

---

## Troubleshooting

### Common Issues

#### "Missing Permissions" Error

**Problem**: Bot doesn't have required permissions

**Solution**:
1. Go to Server Settings → Roles
2. Find bot role
3. Enable "Administrator" permission
4. Save changes

#### "Role Hierarchy" Error

**Problem**: Bot role is too low in hierarchy

**Solution**:
1. Go to Server Settings → Roles
2. Drag bot role to top of list
3. Try setup again

#### Setup Stuck/Frozen

**Problem**: Setup appears frozen

**Causes**:
- Rate limiting from Discord API
- Network issues
- Large server size

**Solution**:
- Wait 5 minutes
- Check bot logs
- Run setup again with quick mode

#### Partial Setup Completed

**Problem**: Setup stopped partway through

**Solution**:
1. Check error message
2. Fix underlying issue
3. Run `/setup mode:quick` to complete

---

## Advanced Topics

### Custom Setup Configurations

You can create custom setup configurations:

```typescript
// Example: Development Server Setup
const devServerConfig = {
  skipCleanup: true,
  channelStructure: {
    'DEV CHANNELS': [...],
    'TESTING': [...]
  },
  roleStructure: [...]
};
```

### Integration with Other Systems

The setup system can integrate with:
- **Ticket System**: Auto-configures ticket channels
- **Auto-mod**: Sets up moderation rules
- **Analytics**: Initializes tracking
- **Welcome System**: Configures onboarding

### Performance Optimization

For large servers:
- Increase `rate_limit_delay_ms`
- Reduce `batch_size`
- Enable `auto_retry_enabled`
- Run during off-peak hours

---

## Support

### Getting Help

- Documentation: `/docs/SETUP_SYSTEM.md`
- Command Help: `/setup help`
- Support Channel: `#tech-support`
- GitHub Issues: [lokus-ai/LOKUSMD-BOT](https://github.com/lokus-ai/LOKUSMD-BOT)

### Reporting Bugs

When reporting setup issues, include:
1. Setup mode used
2. Error messages
3. Setup logs (`/logs/setup/`)
4. Server size (members, channels, roles)
5. Bot version

---

## Changelog

### Version 1.0.0 (2025-11-09)

#### Added
- ✅ Complete setup system with 8 phases
- ✅ Three setup modes (Full, Quick, Preview)
- ✅ Automatic backup and rollback
- ✅ Real-time progress tracking
- ✅ Auto-retry on failures
- ✅ Rate limiting protection
- ✅ Comprehensive logging
- ✅ Permission validation
- ✅ Configuration system
- ✅ Database integration

---

## License

MIT License - See LICENSE file for details

---

**Built with ❤️ for the LOKUSMD Community**
