# Lokus Discord Bot - Enterprise Moderation System

A comprehensive, enterprise-grade moderation system designed for maximum safety, efficiency, and transparency.

## 🎯 Overview

This moderation system provides Discord servers with professional-level tools to maintain community standards while ensuring fair and consistent enforcement. Built with enterprise security principles and comprehensive audit trails.

## 🛡️ Core Features

### **Advanced Warning System**
- Point-based warning system with customizable severity levels
- Automatic escalation rules with configurable thresholds  
- Expiring warnings with flexible duration settings
- Comprehensive appeal process for all warnings
- Real-time notification system for users and moderators

### **Comprehensive Punishment Commands**
- **Ban**: Temporary or permanent with message deletion options
- **Kick**: Immediate removal with full audit trail
- **Timeout**: Temporary communication restrictions
- **Unban**: Manual or appeal-based with notification system
- **Purge**: Advanced bulk message deletion with safety checks

### **Intelligent Auto-Moderation**
- **Spam Detection**: Configurable message frequency thresholds
- **Link Filtering**: Domain whitelisting and invite link blocking
- **Profanity Filter**: Custom word lists with severity levels
- **Caps Lock Control**: Percentage-based excessive caps detection
- **Mention Spam**: Mass mention prevention
- **Duplicate Detection**: Repeat message identification
- **Smart Exemptions**: Channel and role-based whitelisting

### **Enterprise Logging & Analytics**
- Complete audit trails for all moderation actions
- Real-time statistics and trend analysis
- Moderator activity tracking and performance metrics
- User violation history and pattern recognition
- Exportable reports for external analysis
- Case management with unique identifiers

### **Appeal System**
- User-friendly appeal submission process
- Staff review workflow with approval stages
- Automated action reversal for approved appeals
- Comprehensive notification system
- Appeal tracking and historical data

## 🔒 Safety & Security Features

### **Multi-Layer Permission Checking**
```typescript
// Example permission validation
const permissionCheck = ModerationUtils.checkPermissions(moderator, 'ban');
if (!permissionCheck.hasPermission) {
    // Action blocked - insufficient permissions
}
```

### **Role Hierarchy Enforcement**
- Prevents moderation actions against equal or higher roles
- Administrator protection (requires guild owner approval)
- Bot protection (requires administrator permission)
- Guild owner immunity

### **Safety Confirmation System**
- Critical actions require explicit confirmation
- Safety check results displayed before execution
- Timeout-based confirmation for dangerous operations
- Automatic cancellation for suspicious patterns

### **Rate Limiting & Abuse Prevention**
- Per-moderator action rate limits
- Escalating cooldowns for rapid actions
- Suspicious pattern detection
- Automatic escalation alerts

### **Input Validation & Sanitization**
- Comprehensive reason validation
- SQL injection prevention
- XSS protection for all user inputs
- Maximum length enforcement

## 📊 Auto-Moderation Configuration

### **Setup Wizard**
Interactive configuration process:
```
/automod setup
```
1. **Log Channel Selection** - Choose monitoring channel
2. **Spam Detection** - Configure thresholds and actions
3. **Link Filtering** - Set domain whitelist and invite blocking
4. **Additional Filters** - Profanity, caps, mentions, duplicates
5. **Exemptions** - Whitelist channels and roles
6. **Final Review** - Confirm settings and activate

### **Filter Configuration**
```typescript
// Example spam detection settings
spamDetection: {
    enabled: true,
    threshold: 5,          // 5 messages
    timeWindow: 10,        // in 10 seconds
    action: 'timeout'      // automatic timeout
}
```

### **Advanced Filtering Options**
- **Custom Profanity Lists**: Server-specific forbidden words
- **Domain Whitelisting**: Allowed link destinations
- **Severity Levels**: Different punishments for different violations
- **Context-Aware Detection**: Consider message patterns and user history

## 🎮 Command Reference

### **Core Moderation Commands**

#### `/warn <user> <reason> [options]`
Issue warnings with automatic escalation support.

**Options:**
- `points` (1-5): Severity level
- `duration` (7d/30d/90d/180d/never): Expiration time
- `dm` (true/false): Send DM notification
- `silent` (true/false): Hide public confirmation

**Example:**
```
/warn @user Spamming in general chat points:2 duration:30d
```

#### `/ban <user> <reason> [options]`
Temporary or permanent bans with comprehensive safety checks.

**Options:**
- `duration` (1d/7d/30d/90d/permanent): Ban length
- `delete_messages` (0-7): Days of message history to delete
- `dm` (true/false): Notify user
- `silent` (true/false): Hide public notification

**Example:**
```
/ban @user Repeated harassment after warnings duration:7d delete_messages:1
```

#### `/purge <amount> [filters]`
Advanced bulk message deletion with safety confirmations.

**Filters:**
- `user`: Target specific user
- `filter`: bots/humans/links/images/embeds/pinned/text
- `contains`: Messages containing specific text
- `older_than_hours`: Time-based filtering

**Example:**
```
/purge 50 user:@spammer filter:links older_than_hours:24
```

### **Auto-Moderation Commands**

#### `/automod setup`
Launch interactive configuration wizard.

#### `/automod status`
View current configuration and statistics.

#### `/automod whitelist <action> [channel/role]`
Manage exemptions from auto-moderation.

**Actions:**
- `add_channel` / `remove_channel`
- `add_role` / `remove_role`
- `list`: Show all exemptions

### **Logging & Analytics**

#### `/logs recent [limit]`
View recent moderation actions with filtering options.

#### `/logs user <user>`
Complete moderation history for specific user.

#### `/logs moderator <moderator>`
Actions performed by specific moderator.

#### `/logs stats [days]`
Server-wide moderation statistics and trends.

#### `/logs search [filters]`
Advanced log searching with multiple criteria.

#### `/cases [case_id] [user]`
View detailed case information and management.

### **Appeal System**

#### `/appeal list [status]`
View pending or processed appeals.

#### `/appeal review <appeal_id>`
Interactive appeal review interface.

#### `/appeal respond <appeal_id> <action> <reason>`
Approve or deny appeals with detailed reasoning.

## 🔧 Installation & Setup

### **1. Prerequisites**
- Node.js 18.0.0 or higher
- Discord.js v14
- SQLite3 database
- Bot permissions:
  - Manage Messages
  - Moderate Members
  - Kick Members
  - Ban Members
  - View Audit Log
  - Send Messages
  - Embed Links

### **2. Database Setup**
Database tables are automatically created on first run. No manual setup required.

### **3. Initial Configuration**
1. Run `/automod setup` to configure auto-moderation
2. Set up escalation rules using the admin panel
3. Configure log channels for audit trails
4. Train moderators on safety procedures
5. Test filters in a controlled environment

### **4. Escalation Rules Setup**
```sql
-- Example escalation rule
INSERT INTO escalation_rules (guildId, warningThreshold, action, duration, reason)
VALUES ('your_guild_id', 3, 'timeout', 3600000, 'Auto-escalation: 3 warnings');
```

## 📈 Analytics & Reporting

### **Real-Time Metrics**
- Actions per day/week/month
- Most common violation types
- Moderator activity levels
- Appeal success rates
- Filter effectiveness

### **Trend Analysis**
- Violation pattern recognition
- Seasonal moderation trends
- User behavior improvements
- Policy effectiveness measurement

### **Export Options**
- CSV export for external analysis
- JSON format for API integration
- Scheduled report generation
- Custom date range filtering

## ⚖️ Appeal Process

### **User Submission**
1. User receives DM with appeal instructions
2. Submits appeal through designated channel
3. Provides case ID and detailed explanation
4. Optional evidence attachment

### **Staff Review**
1. Appeal appears in moderation queue
2. Staff reviews original action and appeal
3. Evidence examination and discussion
4. Decision with detailed reasoning

### **Resolution**
1. Automatic action reversal if approved
2. User notification with explanation
3. Case notes updated with appeal outcome
4. Statistical tracking for policy improvement

## 🚨 Emergency Procedures

### **Mass Action Events**
If suspicious bulk actions are detected:
1. Automatic rate limiting engagement
2. Administrator notification
3. Action queue suspension
4. Manual review requirement

### **System Compromise**
In case of security concerns:
1. Immediate system lockdown
2. Audit log preservation
3. Rollback capabilities
4. Investigation procedures

## 🔍 Troubleshooting

### **Common Issues**

**Bot Not Responding to Commands**
- Check bot permissions in channel
- Verify role hierarchy positioning
- Review command cooldowns

**Auto-Moderation Not Working**
- Confirm system is enabled (`/automod status`)
- Check channel/role exemptions
- Verify filter configurations

**Appeals Not Processing**
- Check appeal channel configuration
- Verify staff permissions
- Review notification settings

### **Debug Mode**
Enable detailed logging by setting `LOG_LEVEL=debug` in environment variables.

### **Support Channels**
- GitHub Issues for bug reports
- Discord server for community support
- Documentation wiki for detailed guides

## 🛠️ Customization

### **Custom Filters**
Extend auto-moderation with custom rules:
```typescript
// Example custom filter
class CustomFilter implements AutomodFilter {
    async check(message: Message): Promise<boolean> {
        // Your custom logic here
        return violationDetected;
    }
}
```

### **Integration APIs**
- Webhook support for external systems
- REST API for third-party integration
- Real-time event streaming
- Custom dashboard development

### **Plugin System**
- Modular filter architecture
- Custom action handlers
- Third-party integrations
- Community extensions

## 📋 Best Practices

### **For Administrators**
- Regularly review and update policies
- Monitor appeal trends for improvement opportunities
- Conduct periodic moderator training
- Maintain transparent communication

### **For Moderators**
- Always provide detailed, professional reasons
- Use escalation appropriately
- Review user history before major actions
- Follow appeal guidelines consistently

### **For Community**
- Clearly communicate server rules
- Provide appeal instructions
- Regular community feedback sessions
- Transparent policy updates

## 📝 License & Credits

This moderation system is part of the Lokus Discord Bot project. 

Built with enterprise security principles and community feedback in mind.

---

## 🆘 Emergency Contact

For critical security issues or emergencies, contact the development team immediately through designated channels.

**Remember**: This system is designed to help maintain a positive community environment while ensuring fair and consistent enforcement of server rules. Regular monitoring and adjustment based on community needs is essential for optimal effectiveness.