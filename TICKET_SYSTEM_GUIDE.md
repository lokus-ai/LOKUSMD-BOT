# Lokus Discord Bot - Comprehensive Ticket System

## Overview

The Lokus Discord Bot now includes a powerful, production-ready ticket system designed for professional support operations. This system provides comprehensive functionality for creating, managing, and tracking support tickets with advanced features like SLA monitoring, priority levels, staff assignment, and detailed analytics.

## Features

### Core Features
- **Multi-Category Tickets**: Bug reports, feature requests, technical support, billing, and general inquiries
- **Priority Levels**: Critical, High, Medium, Low with color-coded indicators
- **Staff Assignment**: Claim and assign tickets to specific team members
- **SLA Tracking**: Response time commitments with breach notifications
- **Ticket Transcripts**: Automatic conversation history generation
- **Advanced Analytics**: Detailed statistics and performance metrics
- **Auto-archiving**: Automatic cleanup of old tickets
- **User Management**: Add/remove users from tickets
- **Status Tracking**: Multiple status levels for ticket lifecycle

### Administrative Features
- **Management Dashboard**: Comprehensive admin interface
- **Configuration Panel**: Easy setup and customization
- **Bulk Operations**: Mass ticket actions
- **Export Functionality**: JSON and CSV data export
- **Panel Creation**: Customizable ticket creation panels

## Commands

### User Commands

#### `.ticket create new`
Create a new support ticket with detailed information.

**Parameters:**
- `category` (required): bug, feature, support, billing, other
- `priority` (optional): critical, high, medium, low
- `title` (required): Brief description (max 100 chars)

**Usage:**
```
/ticket create new category:bug priority:high title:Application crashes on startup
```

### Management Commands

#### `.ticket manage close`
Close the current ticket.
- `reason` (optional): Reason for closing

#### `.ticket manage claim`
Claim ownership of an unassigned ticket.

#### `.ticket manage assign`
Assign a ticket to a staff member.
- `user` (required): Staff member to assign

#### `.ticket manage priority`
Change ticket priority level.
- `level` (required): critical, high, medium, low

#### `.ticket manage add`
Add a user to the current ticket.
- `user` (required): User to add

#### `.ticket manage remove`
Remove a user from the current ticket.
- `user` (required): User to remove

#### `.ticket manage transcript`
Generate a ticket conversation transcript.

#### `.ticket manage note`
Add an internal staff note.
- `content` (required): Note content (max 500 chars)

#### `.ticket manage status`
Change ticket status.
- `new_status` (required): open, awaiting_user, awaiting_staff, escalated, resolved, closed

### Administrative Commands

#### `.ticket admin panel`
Create a ticket creation panel.

#### `.ticket admin config`
Access configuration settings.

#### `.ticket admin stats`
View ticket statistics.
- `period` (optional): today, week, month, all

#### `.ticket admin list`
List tickets with filters.
- `filter` (optional): all, open, closed, escalated, mine, unassigned
- `user` (optional): Filter by specific user

#### `.ticket admin archive`
Archive old tickets.
- `days` (optional): Archive tickets older than X days (default: 30)

#### `.ticket admin export`
Export ticket data.
- `format` (optional): json, csv

## Setup Guide

### 1. Initial Configuration

1. **Install Dependencies**: Ensure all required packages are installed
2. **Database Setup**: The system uses SQLite for data persistence
3. **Configure Permissions**: Set up staff roles with appropriate permissions

### 2. Basic Setup

```bash
# Navigate to your bot directory
cd /path/to/lokus-discord-bot

# Install dependencies (if not already done)
npm install

# Start the bot
npm run dev
```

### 3. Create Your First Ticket Panel

1. Run `/ticket admin panel` in your desired channel
2. Choose panel type (basic, advanced, or custom)
3. Configure categories and permissions as needed

### 4. Configure Staff Roles

The system automatically detects staff members based on:
- Roles named: Admin, Administrator, Moderator, Helper, Support, Staff
- Members with permissions: Manage Messages, Kick Members, Ban Members, Manage Channels
- Server administrators

### 5. Channel Structure

The system will create:
- **🎫 Support Tickets** (Category for active tickets)
- **📦 Archived Tickets** (Category for closed tickets)
- **📋 Ticket Logs** (Channel for system notifications)

## File Structure

```
src/
├── commands/tickets/
│   ├── ticket-main.ts          # Main command handler
│   ├── ticket-create.ts        # Ticket creation logic
│   ├── ticket-manage.ts        # Management dashboard
│   └── ticket-panel.ts         # Panel setup functionality
├── services/
│   └── ticketService.ts        # Core ticket service
└── utils/
    └── ticketUtils.ts          # Utility functions
```

## Configuration Options

### Ticket Categories

Default categories include:
- **🐛 Bug Report**: Technical issues and bugs
- **💡 Feature Request**: New feature suggestions
- **🛠️ Support**: General technical support
- **💳 Billing**: Payment and subscription issues
- **❓ Other**: General questions and feedback

### Priority Levels

- **🔴 Critical**: 30-minute SLA, immediate escalation
- **🟠 High**: 2-hour SLA, priority handling
- **🟡 Medium**: 8-hour SLA, standard processing
- **🟢 Low**: 24-hour SLA, queue processing

### SLA Configuration

Response time targets:
- Critical: 30 minutes
- High: 2 hours
- Medium: 8 hours
- Low: 24 hours

## Advanced Features

### Ticket Transcripts

Automatically generated HTML transcripts include:
- Complete conversation history
- User information and metadata
- Ticket timeline and status changes
- Professional styling and formatting

### Analytics Dashboard

Track key metrics:
- Total tickets created
- Response and resolution times
- SLA breach tracking
- User satisfaction ratings
- Category and priority breakdowns

### Auto-Archiving

Configurable automatic archiving:
- Archive tickets after configurable period
- Move to archive category or delete
- Preserve transcripts and data
- Cleanup old data for performance

## Troubleshooting

### Common Issues

1. **Bot Missing Permissions**
   - Ensure bot has "Manage Channels" permission
   - Verify "Send Messages" and "Embed Links" permissions
   - Check "Manage Messages" for transcript generation

2. **Database Errors**
   - Check SQLite database file permissions
   - Verify disk space availability
   - Restart bot if database locks occur

3. **Ticket Creation Failures**
   - Verify category exists and is accessible
   - Check user ticket limits (default: 5 per user)
   - Ensure channel name doesn't conflict

### Support

For additional support or bug reports:
1. Create a ticket using the system (dogfooding!)
2. Check the logs for detailed error information
3. Verify all dependencies are up to date

## Development

### Adding Custom Categories

1. Modify the default configuration in `ticketService.ts`
2. Add new category definitions with required fields
3. Update panel creation logic if needed

### Extending Functionality

The system is designed to be modular and extensible:
- Add new ticket types in the types file
- Implement additional SLA rules
- Create custom export formats
- Add integration with external systems

## Security Considerations

- All user input is sanitized
- Staff-only commands are permission-gated
- Database queries use parameterized statements
- Transcript generation is rate-limited

## Performance

The system is optimized for:
- Large server environments
- High ticket volumes
- Minimal memory usage
- Fast response times

Regular maintenance includes:
- Automatic database cleanup
- Archive old tickets
- Monitor performance metrics

---

This comprehensive ticket system provides enterprise-level functionality while remaining easy to use and maintain. The modular design allows for future enhancements and customizations based on specific needs.