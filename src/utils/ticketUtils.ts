import { 
  Channel,
  TextChannel,
  GuildMember,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  EmbedBuilder,
  ButtonBuilder,
  ButtonStyle
} from 'discord.js';
import { TicketData, TicketCategory, TicketQuestion } from '../types';

export class TicketUtils {
  /**
   * Check if a channel is a ticket channel
   */
  static isTicketChannel(channel: Channel | null): channel is TextChannel {
    if (!channel || !channel.isTextBased()) return false;
    
    const textChannel = channel as TextChannel;
    return (
      textChannel.name.startsWith('ticket-') ||
      textChannel.name.includes('ticket') ||
      textChannel.topic?.includes('Ticket') ||
      false
    );
  }

  /**
   * Check if a member is a staff member
   */
  static isStaffMember(member: GuildMember): boolean {
    const staffRoleNames = [
      'Admin', 'Administrator', 'Moderator', 'Helper', 'Support', 'Staff',
      'Mod', 'Ticket Support', 'Customer Support'
    ];
    
    const hasStaffRole = member.roles.cache.some(role => 
      staffRoleNames.some(staffRole => 
        role.name.toLowerCase().includes(staffRole.toLowerCase())
      )
    );

    const hasStaffPermissions = member.permissions.has([
      PermissionFlagsBits.ManageMessages,
      PermissionFlagsBits.KickMembers,
      PermissionFlagsBits.BanMembers,
      PermissionFlagsBits.ManageChannels
    ], false);

    return hasStaffRole || hasStaffPermissions || member.permissions.has(PermissionFlagsBits.Administrator);
  }

  /**
   * Get color for ticket priority
   */
  static getPriorityColor(priority: 'low' | 'medium' | 'high' | 'critical'): number {
    switch (priority) {
      case 'critical': return 0xFF0000; // Red
      case 'high': return 0xFF6B35;     // Orange
      case 'medium': return 0xFFD700;   // Yellow
      case 'low': return 0x00FF00;      // Green
      default: return 0x5865F2;         // Discord blue
    }
  }

  /**
   * Get emoji for ticket priority
   */
  static getPriorityEmoji(priority: 'low' | 'medium' | 'high' | 'critical'): string {
    switch (priority) {
      case 'critical': return '🔴';
      case 'high': return '🟠';
      case 'medium': return '🟡';
      case 'low': return '🟢';
      default: return '⚪';
    }
  }

  /**
   * Get emoji for ticket status
   */
  static getStatusEmoji(status: TicketData['status']): string {
    switch (status) {
      case 'open': return '🟢';
      case 'closed': return '🔒';
      case 'resolved': return '✅';
      case 'escalated': return '🔺';
      case 'awaiting_user': return '⏳';
      case 'awaiting_staff': return '⌛';
      default: return '❓';
    }
  }

  /**
   * Get color for ticket status
   */
  static getStatusColor(status: TicketData['status']): number {
    switch (status) {
      case 'open': return 0x00FF00;       // Green
      case 'closed': return 0x808080;     // Gray
      case 'resolved': return 0x00D166;   // Success green
      case 'escalated': return 0xFF4757;  // Red
      case 'awaiting_user': return 0xFFC107;   // Yellow
      case 'awaiting_staff': return 0xFF6B35;  // Orange
      default: return 0x5865F2;           // Discord blue
    }
  }

  /**
   * Get emoji for ticket type
   */
  static getTypeEmoji(type: 'bug' | 'feature' | 'support' | 'billing' | 'other'): string {
    switch (type) {
      case 'bug': return '🐛';
      case 'feature': return '💡';
      case 'support': return '🛠️';
      case 'billing': return '💳';
      case 'other': return '❓';
      default: return '🎫';
    }
  }

  /**
   * Format duration in milliseconds to human readable string
   */
  static formatDuration(milliseconds: number): string {
    if (milliseconds === 0) return '0ms';
    
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) {
      const remainingHours = hours % 24;
      return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`;
    }

    if (hours > 0) {
      const remainingMinutes = minutes % 60;
      return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
    }

    if (minutes > 0) {
      const remainingSeconds = seconds % 60;
      return remainingSeconds > 0 ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`;
    }

    return `${seconds}s`;
  }

  /**
   * Calculate estimated storage size for tickets
   */
  static calculateStorageSize(tickets: TicketData[]): number {
    let totalSize = 0;
    
    for (const ticket of tickets) {
      // Rough estimation of ticket data size in bytes
      const ticketSize = 
        JSON.stringify(ticket).length + // Basic ticket data
        (ticket.description?.length || 0) * 2 + // Description (UTF-8)
        (ticket.tags.length * 50) + // Tags estimate
        1000; // Metadata and overhead
      
      totalSize += ticketSize;
    }
    
    // Convert to MB
    return Math.round(totalSize / (1024 * 1024) * 100) / 100;
  }

  /**
   * Create a modal for ticket creation with category-specific questions
   */
  static createTicketModal(category: TicketCategory): ModalBuilder {
    const modal = new ModalBuilder()
      .setCustomId(`ticket_create_${category.id}`)
      .setTitle(`Create ${category.name} Ticket`);

    const components: ActionRowBuilder<TextInputBuilder>[] = [];

    // Title input (always required)
    const titleInput = new TextInputBuilder()
      .setCustomId('ticket_title')
      .setLabel('Title')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Brief description of your issue...')
      .setMaxLength(100)
      .setRequired(true);

    components.push(new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput));

    // Description input (always required)
    const descriptionInput = new TextInputBuilder()
      .setCustomId('ticket_description')
      .setLabel('Detailed Description')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Please provide a detailed description...')
      .setMaxLength(2000)
      .setRequired(true);

    components.push(new ActionRowBuilder<TextInputBuilder>().addComponents(descriptionInput));

    // Add category-specific questions (up to 3 more inputs due to Discord limits)
    let questionCount = 0;
    for (const question of category.questions.slice(0, 3)) {
      if (questionCount >= 3) break;

      const questionInput = new TextInputBuilder()
        .setCustomId(`question_${question.id}`)
        .setLabel(question.question)
        .setStyle(question.type === 'multiline' ? TextInputStyle.Paragraph : TextInputStyle.Short)
        .setRequired(question.required);

      if (question.maxLength) {
        questionInput.setMaxLength(question.maxLength);
      }

      if (question.options && question.type === 'select') {
        questionInput.setPlaceholder(`Options: ${question.options.join(', ')}`);
      }

      components.push(new ActionRowBuilder<TextInputBuilder>().addComponents(questionInput));
      questionCount++;
    }

    // Add remaining components to modal
    modal.addComponents(...components);

    return modal;
  }

  /**
   * Generate a ticket ID with optional prefix
   */
  static generateTicketId(prefix?: string): string {
    const timestamp = Date.now().toString();
    const random = Math.random().toString(36).substr(2, 9);
    
    if (prefix) {
      return `${prefix}-${timestamp.slice(-8)}-${random}`;
    }
    
    return `${timestamp.slice(-8)}-${random}`;
  }

  /**
   * Validate ticket data
   */
  static validateTicketData(data: Partial<TicketData>): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!data.title || data.title.trim().length === 0) {
      errors.push('Title is required');
    }

    if (data.title && data.title.length > 100) {
      errors.push('Title must be 100 characters or less');
    }

    if (!data.description || data.description.trim().length === 0) {
      errors.push('Description is required');
    }

    if (data.description && data.description.length > 2000) {
      errors.push('Description must be 2000 characters or less');
    }

    if (!data.type || !['bug', 'feature', 'support', 'billing', 'other'].includes(data.type)) {
      errors.push('Invalid ticket type');
    }

    if (!data.priority || !['low', 'medium', 'high', 'critical'].includes(data.priority)) {
      errors.push('Invalid priority level');
    }

    if (!data.userId) {
      errors.push('User ID is required');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Sanitize user input
   */
  static sanitizeInput(input: string): string {
    if (!input) return '';
    
    return input
      .replace(/[<>@#&]/g, '') // Remove Discord mention characters
      .replace(/```/g, '`') // Replace code blocks
      .replace(/\n{3,}/g, '\n\n') // Limit consecutive newlines
      .trim()
      .substring(0, 2000); // Limit length
  }

  /**
   * Format ticket information for display
   */
  static formatTicketInfo(ticket: TicketData): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setColor(this.getPriorityColor(ticket.priority))
      .setTitle(`${this.getTypeEmoji(ticket.type)} Ticket #${ticket.id.slice(-8)}`)
      .setDescription(ticket.description.substring(0, 500) + (ticket.description.length > 500 ? '...' : ''))
      .addFields(
        { 
          name: '📋 Information', 
          value: [
            `**Type:** ${ticket.type.toUpperCase()}`,
            `**Priority:** ${this.getPriorityEmoji(ticket.priority)} ${ticket.priority.toUpperCase()}`,
            `**Status:** ${this.getStatusEmoji(ticket.status)} ${ticket.status.replace('_', ' ').toUpperCase()}`,
            `**Created:** <t:${Math.floor(ticket.createdAt.getTime() / 1000)}:R>`
          ].join('\n'),
          inline: true 
        },
        { 
          name: '👤 Assignment', 
          value: [
            `**User:** <@${ticket.userId}>`,
            `**Assigned:** ${ticket.assignedTo ? `<@${ticket.assignedTo}>` : 'Unassigned'}`,
            `**Claimed:** ${ticket.claimedBy ? `<@${ticket.claimedBy}>` : 'Unclaimed'}`
          ].join('\n'),
          inline: true 
        }
      )
      .setFooter({ text: `Ticket ID: ${ticket.id}` })
      .setTimestamp();

    if (ticket.tags.length > 0) {
      embed.addFields({
        name: '🏷️ Tags',
        value: ticket.tags.map(tag => `\`${tag}\``).join(' '),
        inline: false
      });
    }

    return embed;
  }

  /**
   * Create ticket control buttons
   */
  static createTicketControls(ticket: TicketData, isStaff: boolean = false): ActionRowBuilder<ButtonBuilder> {
    const row = new ActionRowBuilder<ButtonBuilder>();

    if (isStaff) {
      // Staff controls
      if (!ticket.claimedBy && !ticket.assignedTo) {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`ticket_claim_${ticket.id}`)
            .setLabel('🙋‍♂️ Claim')
            .setStyle(ButtonStyle.Primary)
        );
      }

      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`ticket_priority_${ticket.id}`)
          .setLabel('⚡ Priority')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`ticket_status_${ticket.id}`)
          .setLabel('📊 Status')
          .setStyle(ButtonStyle.Secondary)
      );

      if (ticket.status === 'open') {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`ticket_close_${ticket.id}`)
            .setLabel('🔒 Close')
            .setStyle(ButtonStyle.Danger)
        );
      }
    } else {
      // User controls
      if (ticket.status === 'open') {
        row.addComponents(
          new ButtonBuilder()
            .setCustomId(`ticket_close_${ticket.id}`)
            .setLabel('🔒 Close Ticket')
            .setStyle(ButtonStyle.Danger)
        );
      }

      row.addComponents(
        new ButtonBuilder()
          .setCustomId(`ticket_transcript_${ticket.id}`)
          .setLabel('📋 Get Transcript')
          .setStyle(ButtonStyle.Secondary)
      );
    }

    return row;
  }

  /**
   * Parse ticket number from channel name or ID
   */
  static parseTicketNumber(input: string): string | null {
    // Try to extract ticket ID from channel name like "ticket-abc12345"
    const channelMatch = input.match(/ticket-([a-f0-9]{8})/i);
    if (channelMatch) {
      return channelMatch[1];
    }

    // Try to extract ticket ID from format like "#abc12345"
    const hashMatch = input.match(/#([a-f0-9]{8})/i);
    if (hashMatch) {
      return hashMatch[1];
    }

    // Try to extract from raw UUID format
    const uuidMatch = input.match(/([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/i);
    if (uuidMatch) {
      return uuidMatch[1];
    }

    return null;
  }

  /**
   * Check if ticket has reached SLA deadline
   */
  static checkSLAStatus(
    ticket: TicketData, 
    slaMinutes: number
  ): { breached: boolean; timeLeft: number; percentage: number } {
    const createdTime = ticket.createdAt.getTime();
    const slaDeadline = createdTime + (slaMinutes * 60 * 1000);
    const now = Date.now();
    const timeLeft = slaDeadline - now;
    const totalTime = slaMinutes * 60 * 1000;
    const elapsedTime = now - createdTime;
    const percentage = Math.min(100, (elapsedTime / totalTime) * 100);

    return {
      breached: timeLeft <= 0,
      timeLeft: Math.max(0, timeLeft),
      percentage: Math.round(percentage)
    };
  }

  /**
   * Generate ticket statistics summary
   */
  static generateStatsSummary(stats: any): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle('📊 Ticket Statistics Summary')
      .addFields(
        {
          name: '📈 Overview',
          value: [
            `**Total:** ${stats.total}`,
            `**Open:** ${stats.open}`,
            `**Closed:** ${stats.closed}`,
            `**Resolved:** ${stats.resolved}`
          ].join('\n'),
          inline: true
        },
        {
          name: '⚡ Performance',
          value: [
            `**Avg Response:** ${this.formatDuration(stats.averageResponseTime)}`,
            `**Avg Resolution:** ${this.formatDuration(stats.averageResolutionTime)}`,
            `**SLA Breaches:** ${stats.slaBreaches}`,
            `**Satisfaction:** ${stats.satisfactionRating.toFixed(1)}/5`
          ].join('\n'),
          inline: true
        }
      )
      .setFooter({ text: 'Statistics updated in real-time' })
      .setTimestamp();

    // Add category breakdown if available
    if (Object.keys(stats.categoryBreakdown).length > 0) {
      const categoryText = Object.entries(stats.categoryBreakdown)
        .map(([category, count]) => `**${category.toUpperCase()}:** ${count}`)
        .join('\n');

      embed.addFields({
        name: '🏷️ By Category',
        value: categoryText,
        inline: false
      });
    }

    return embed;
  }

  /**
   * Create a progress bar for SLA tracking
   */
  static createSLAProgressBar(percentage: number): string {
    const barLength = 10;
    const filledLength = Math.round((percentage / 100) * barLength);
    const emptyLength = barLength - filledLength;

    const filledChar = percentage >= 90 ? '🟥' : percentage >= 70 ? '🟧' : percentage >= 50 ? '🟨' : '🟩';
    const emptyChar = '⬜';

    return filledChar.repeat(filledLength) + emptyChar.repeat(emptyLength);
  }

  /**
   * Generate a random ticket number
   */
  static generateTicketNumber(): string {
    const timestamp = Date.now().toString().slice(-6);
    const random = Math.random().toString(36).substr(2, 3).toUpperCase();
    return `${timestamp}${random}`;
  }

  /**
   * Check if a string contains forbidden content
   */
  static containsForbiddenContent(content: string): boolean {
    const forbiddenPatterns = [
      /discord\.gg\/[a-zA-Z0-9]+/gi, // Discord invite links
      /https?:\/\/[^\s]+/gi, // General URLs (could be configured)
      /@everyone|@here/gi, // Mass mentions
      /```.*```/gs // Code blocks (could be spam)
    ];

    return forbiddenPatterns.some(pattern => pattern.test(content));
  }

  /**
   * Format user mention from ID
   */
  static formatUserMention(userId: string): string {
    return `<@${userId}>`;
  }

  /**
   * Format channel mention from ID
   */
  static formatChannelMention(channelId: string): string {
    return `<#${channelId}>`;
  }

  /**
   * Format role mention from ID
   */
  static formatRoleMention(roleId: string): string {
    return `<@&${roleId}>`;
  }

  /**
   * Get ticket age in days
   */
  static getTicketAge(createdAt: Date): number {
    return Math.floor((Date.now() - createdAt.getTime()) / (1000 * 60 * 60 * 24));
  }

  /**
   * Check if ticket is considered stale
   */
  static isTicketStale(
    lastActivity: Date, 
    staleDays: number = 7
  ): boolean {
    const daysSinceActivity = Math.floor((Date.now() - lastActivity.getTime()) / (1000 * 60 * 60 * 24));
    return daysSinceActivity >= staleDays;
  }

  /**
   * Get relative time string
   */
  static getRelativeTime(date: Date): string {
    const now = Date.now();
    const diffMs = now - date.getTime();
    const diffSeconds = Math.floor(diffMs / 1000);
    const diffMinutes = Math.floor(diffSeconds / 60);
    const diffHours = Math.floor(diffMinutes / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffDays > 0) {
      return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
    } else if (diffHours > 0) {
      return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
    } else if (diffMinutes > 0) {
      return `${diffMinutes} minute${diffMinutes === 1 ? '' : 's'} ago`;
    } else {
      return 'Just now';
    }
  }
}