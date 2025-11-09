// Comprehensive Moderation System for Lokus Discord Bot
// Enterprise-grade moderation with advanced safety features

// Core moderation commands
export { default as warn } from './warn';
export { banCommand as ban, kickCommand as kick, timeoutCommand as timeout, unbanCommand as unban } from './punishments';
export { default as purge } from './purge';

// Auto-moderation system
export { default as automod } from './automod';

// Logging and case management
export { logsCommand as logs, casesCommand as cases } from './logs';

// Appeal system
export { appealCommand as appeal } from './appeal';

// Legacy moderation command (if you want to keep it for backward compatibility)
export { default as moderation } from './moderation';

/**
 * Lokus Discord Bot - Enterprise Moderation System
 * 
 * This comprehensive moderation system includes:
 * 
 * 🛡️ CORE FEATURES:
 * • Advanced warning system with escalation rules
 * • Comprehensive punishment commands (ban, kick, timeout, unban)
 * • Enterprise-grade purge with multiple filters
 * • Auto-moderation with intelligent detection
 * • Detailed logging and case management
 * • Appeal system with approval workflow
 * 
 * 🔒 SAFETY FEATURES:
 * • Role hierarchy verification
 * • Permission checking at multiple levels
 * • Rate limiting to prevent abuse
 * • Safety confirmation for critical actions
 * • Audit trails for all actions
 * • Input validation and sanitization
 * 
 * 🤖 AUTO-MODERATION:
 * • Spam detection with configurable thresholds
 * • Link filtering with domain whitelisting
 * • Profanity filter with custom word lists
 * • Caps lock abuse detection
 * • Mention spam prevention
 * • Duplicate message detection
 * • Channel and role exemptions
 * 
 * 📊 ANALYTICS & REPORTING:
 * • Real-time moderation statistics
 * • Trend analysis and patterns
 * • Moderator activity tracking
 * • Violation history per user
 * • Exportable reports
 * 
 * ⚖️ APPEAL SYSTEM:
 * • User-friendly appeal submission
 * • Staff review workflow
 * • Automated action reversal
 * • Notification system
 * • Appeal tracking and history
 * 
 * 🔧 CONFIGURATION:
 * • Interactive setup wizards
 * • Granular filter controls
 * • Escalation rule management
 * • Channel and role whitelisting
 * • Custom punishment workflows
 * 
 * COMMANDS OVERVIEW:
 * 
 * /warn <user> <reason> [options]
 *   • Issue warnings with automatic escalation
 *   • Configurable point system and expiration
 *   • DM notifications and appeal instructions
 * 
 * /ban <user> <reason> [duration] [options]
 *   • Temporary or permanent bans
 *   • Message deletion options
 *   • Safety confirmations for critical actions
 * 
 * /kick <user> <reason> [options]
 *   • Immediate removal with logging
 *   • Appeal-eligible action
 * 
 * /timeout <user> <duration> <reason> [options]
 *   • Temporary communication restriction
 *   • Automatic expiration
 * 
 * /unban <user_id> [reason]
 *   • Manual or appeal-based unbans
 *   • Full audit trail
 * 
 * /purge <amount> [filters]
 *   • Bulk message deletion with safety checks
 *   • Advanced filtering options
 *   • Confirmation workflows
 * 
 * /automod setup
 *   • Interactive configuration wizard
 *   • Real-time testing capabilities
 *   • Export/import configurations
 * 
 * /automod status
 *   • Current configuration overview
 *   • Performance metrics
 *   • Filter effectiveness stats
 * 
 * /logs recent [limit]
 *   • Recent moderation actions
 *   • Filterable by action type
 *   • Exportable reports
 * 
 * /logs user <user>
 *   • Complete user moderation history
 *   • Warning summaries
 *   • Violation patterns
 * 
 * /logs stats [days]
 *   • Server moderation statistics
 *   • Trend analysis
 *   • Moderator activity breakdown
 * 
 * /cases <case_id>
 *   • Detailed case information
 *   • Related actions and appeals
 *   • Full audit trail
 * 
 * /appeal list [status]
 *   • Pending and processed appeals
 *   • Status filtering
 *   • Priority queue
 * 
 * /appeal review <appeal_id>
 *   • Interactive appeal review
 *   • Evidence examination
 *   • Decision workflow
 * 
 * SETUP REQUIREMENTS:
 * 1. Bot requires the following permissions:
 *    • Manage Messages
 *    • Moderate Members (timeout)
 *    • Kick Members
 *    • Ban Members
 *    • View Audit Log
 *    • Send Messages
 *    • Embed Links
 * 
 * 2. Database tables are automatically created
 * 
 * 3. Configure log channels using /automod setup
 * 
 * 4. Set up escalation rules for automatic punishments
 * 
 * 5. Train moderators on the appeal system
 * 
 * BEST PRACTICES:
 * • Always provide detailed reasons for actions
 * • Use escalation rules for consistent enforcement
 * • Regularly review and update filter settings
 * • Monitor appeal trends for policy improvements
 * • Export logs for external analysis
 * • Train staff on safety confirmations
 * 
 * SECURITY CONSIDERATIONS:
 * • All actions are logged with timestamps
 * • Rate limiting prevents automated abuse
 * • Role hierarchy is strictly enforced
 * • Appeal system prevents arbitrary decisions
 * • Input validation prevents injection attacks
 * • Sensitive data is properly sanitized
 */