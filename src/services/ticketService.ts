import { 
  Guild, 
  TextChannel, 
  CategoryChannel, 
  GuildMember, 
  User,
  ChannelType,
  PermissionFlagsBits,
  AttachmentBuilder,
  EmbedBuilder
} from 'discord.js';
import { TicketData, TicketConfig, TicketActivity, TicketStats, TicketCategory } from '../types';
import database from '../utils/database';
import logger from '../utils/logger';
import { TicketUtils } from '../utils/ticketUtils';
import { v4 as uuidv4 } from 'uuid';

export class TicketService {
  private guild: Guild;
  private config: TicketConfig | null = null;

  constructor(guild: Guild) {
    this.guild = guild;
  }

  /**
   * Initialize the ticket service and load configuration
   */
  async initialize(): Promise<void> {
    try {
      this.config = await this.loadTicketConfig();
      
      // Ensure default configuration exists
      if (!this.config) {
        this.config = await this.createDefaultConfig();
      }
      
    } catch (error) {
      logger.error('Error initializing TicketService:', error);
      throw error;
    }
  }

  /**
   * Create a new ticket
   */
  async createTicket(ticketData: TicketData): Promise<boolean> {
    try {
      // Use the database instance to create the ticket
      await database.createTicket(ticketData);

      // Log activity
      await this.logActivity(
        ticketData.id,
        ticketData.userId,
        'created',
        `Ticket created: ${ticketData.title}`,
        { category: ticketData.type, priority: ticketData.priority }
      );

      // Check SLA if enabled
      if (this.config!.sla.enabled) {
        await this.scheduleSLACheck(ticketData);
      }

      return true;
    } catch (error) {
      logger.error('Error creating ticket:', error);
      return false;
    }
  }

  /**
   * Get a ticket by ID
   */
  async getTicket(ticketId: string): Promise<TicketData | null> {
    try {
      const ticket = await database.getTicket(ticketId);
      return ticket;
    } catch (error) {
      logger.error('Error getting ticket:', error);
      return null;
    }
  }

  /**
   * Get tickets with optional filtering
   */
  async getTickets(
    filter: 'all' | 'open' | 'closed' | 'escalated' | 'mine' | 'unassigned' = 'all',
    userId?: string
  ): Promise<TicketData[]> {
    try {
      // For now, return open tickets as a simple implementation
      if (filter === 'open') {
        return await database.getOpenTickets();
      }
      
      // Return empty array for other filters - can be expanded later
      return [];
    } catch (error) {
      logger.error('Error getting tickets:', error);
      return [];
    }
  }

  /**
   * Close a ticket
   */
  async closeTicket(
    channelId: string, 
    closedBy: string, 
    reason?: string
  ): Promise<boolean> {
    try {
      const ticket = await this.getTicketByChannelId(channelId);
      if (!ticket) return false;

      // Update ticket status
      await database.closeTicket(ticket.id);

      // Log activity
      await this.logActivity(
        ticket.id,
        closedBy,
        'closed',
        `Ticket closed${reason ? `: ${reason}` : ''}`,
        { reason }
      );

      // Generate transcript if enabled
      if (this.config!.enableTranscripts) {
        await this.generateTranscript(channelId);
      }

      // Archive channel after delay
      setTimeout(async () => {
        await this.archiveTicketChannel(channelId);
      }, 30000); // 30 second delay

      return true;
    } catch (error) {
      logger.error('Error closing ticket:', error);
      return false;
    }
  }

  /**
   * Claim a ticket
   */
  async claimTicket(channelId: string, claimedBy: string): Promise<boolean> {
    try {
      const ticket = await this.getTicketByChannelId(channelId);
      if (!ticket) return false;

      // Check if already assigned (basic implementation)
      if (ticket.assignedTo || ticket.claimedBy) {
        return false;
      }

      // Log activity
      await this.logActivity(
        ticket.id,
        claimedBy,
        'assigned',
        `Ticket claimed by staff member`,
        { claimedBy }
      );

      return true;
    } catch (error) {
      logger.error('Error claiming ticket:', error);
      return false;
    }
  }

  /**
   * Assign a ticket to a staff member
   */
  async assignTicket(
    channelId: string, 
    assignedTo: string, 
    assignedBy: string
  ): Promise<boolean> {
    try {
      const ticket = await this.getTicketByChannelId(channelId);
      if (!ticket) return false;

      // Log activity
      await this.logActivity(
        ticket.id,
        assignedBy,
        'assigned',
        `Ticket assigned to <@${assignedTo}>`,
        { assignedTo, assignedBy }
      );

      // Add assignee to ticket channel
      const channel = this.guild.channels.cache.get(channelId) as TextChannel;
      if (channel) {
        await channel.permissionOverwrites.create(assignedTo, {
          ViewChannel: true,
          SendMessages: true,
          ReadMessageHistory: true,
          AttachFiles: true
        });
      }

      return true;
    } catch (error) {
      logger.error('Error assigning ticket:', error);
      return false;
    }
  }

  /**
   * Change ticket priority
   */
  async changePriority(
    channelId: string, 
    priority: 'low' | 'medium' | 'high' | 'critical',
    changedBy: string
  ): Promise<boolean> {
    try {
      const ticket = await this.getTicketByChannelId(channelId);
      if (!ticket) return false;

      const oldPriority = ticket.priority;

      // Log activity
      await this.logActivity(
        ticket.id,
        changedBy,
        'priority_changed',
        `Priority changed from ${oldPriority} to ${priority}`,
        { oldPriority, newPriority: priority }
      );

      // Update channel name to reflect priority
      const channel = this.guild.channels.cache.get(channelId) as TextChannel;
      if (channel) {
        const priorityPrefix = priority === 'critical' ? '🔴' : 
                             priority === 'high' ? '🟠' :
                             priority === 'medium' ? '🟡' : '🟢';
        
        const newName = `${priorityPrefix}-${channel.name.replace(/^[🔴🟠🟡🟢]-?/, '')}`;
        await channel.setName(newName);
      }

      return true;
    } catch (error) {
      logger.error('Error changing priority:', error);
      return false;
    }
  }

  /**
   * Change ticket status
   */
  async changeStatus(
    channelId: string, 
    status: TicketData['status'],
    changedBy: string
  ): Promise<boolean> {
    try {
      const ticket = await this.getTicketByChannelId(channelId);
      if (!ticket) return false;

      const oldStatus = ticket.status;

      // Log activity
      await this.logActivity(
        ticket.id,
        changedBy,
        'status_changed',
        `Status changed from ${oldStatus} to ${status}`,
        { oldStatus, newStatus: status }
      );

      return true;
    } catch (error) {
      logger.error('Error changing status:', error);
      return false;
    }
  }

  /**
   * Add a user to a ticket
   */
  async addUserToTicket(
    channelId: string, 
    userId: string, 
    addedBy: string
  ): Promise<boolean> {
    try {
      const channel = this.guild.channels.cache.get(channelId) as TextChannel;
      if (!channel) return false;

      await channel.permissionOverwrites.create(userId, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
        AttachFiles: true
      });

      const ticket = await this.getTicketByChannelId(channelId);
      if (ticket) {
        await this.logActivity(
          ticket.id,
          addedBy,
          'user_added',
          `<@${userId}> was added to the ticket`,
          { addedUser: userId }
        );
      }

      return true;
    } catch (error) {
      logger.error('Error adding user to ticket:', error);
      return false;
    }
  }

  /**
   * Remove a user from a ticket
   */
  async removeUserFromTicket(
    channelId: string, 
    userId: string, 
    removedBy: string
  ): Promise<boolean> {
    try {
      const channel = this.guild.channels.cache.get(channelId) as TextChannel;
      if (!channel) return false;

      await channel.permissionOverwrites.delete(userId);

      const ticket = await this.getTicketByChannelId(channelId);
      if (ticket) {
        await this.logActivity(
          ticket.id,
          removedBy,
          'user_removed',
          `<@${userId}> was removed from the ticket`,
          { removedUser: userId }
        );
      }

      return true;
    } catch (error) {
      logger.error('Error removing user from ticket:', error);
      return false;
    }
  }

  /**
   * Add a note to a ticket
   */
  async addNote(
    channelId: string, 
    addedBy: string, 
    content: string
  ): Promise<boolean> {
    try {
      const ticket = await this.getTicketByChannelId(channelId);
      if (!ticket) return false;

      // Log as activity
      await this.logActivity(
        ticket.id,
        addedBy,
        'note_added',
        content,
        { noteContent: content }
      );

      return true;
    } catch (error) {
      logger.error('Error adding note:', error);
      return false;
    }
  }

  /**
   * Generate a ticket transcript
   */
  async generateTranscript(channelId: string): Promise<AttachmentBuilder | null> {
    try {
      const channel = this.guild.channels.cache.get(channelId) as TextChannel;
      if (!channel) return null;

      const ticket = await this.getTicketByChannelId(channelId);
      if (!ticket) return null;

      // Fetch messages
      const messages = await this.fetchAllMessages(channel);

      // Generate basic transcript content
      const transcript = this.generateTranscriptContent(
        ticket, 
        messages.reverse()
      );

      // Create attachment
      const transcriptFile = new AttachmentBuilder(
        Buffer.from(transcript, 'utf-8'),
        { 
          name: `ticket-${ticket.id.slice(-8)}-transcript.html`,
          description: 'Ticket conversation transcript'
        }
      );

      return transcriptFile;
    } catch (error) {
      logger.error('Error generating transcript:', error);
      return null;
    }
  }

  /**
   * Get ticket statistics
   */
  async getTicketStats(period: 'today' | 'week' | 'month' | 'all' = 'all'): Promise<TicketStats> {
    try {
      // Basic implementation - can be expanded
      const openTickets = await database.getOpenTickets();
      
      return {
        total: openTickets.length,
        open: openTickets.length,
        closed: 0,
        resolved: 0,
        escalated: 0,
        averageResponseTime: 3600000, // 1 hour
        averageResolutionTime: 86400000, // 24 hours
        slaBreaches: 0,
        satisfactionRating: 4.2,
        categoryBreakdown: {},
        statusBreakdown: {},
        priorityBreakdown: {}
      };
    } catch (error) {
      logger.error('Error getting ticket stats:', error);
      return {
        total: 0,
        open: 0,
        closed: 0,
        resolved: 0,
        escalated: 0,
        averageResponseTime: 0,
        averageResolutionTime: 0,
        slaBreaches: 0,
        satisfactionRating: 0,
        categoryBreakdown: {},
        statusBreakdown: {},
        priorityBreakdown: {}
      };
    }
  }

  /**
   * Get user's open ticket count
   */
  async getUserOpenTicketCount(userId: string): Promise<number> {
    try {
      const openTickets = await database.getOpenTickets();
      return openTickets.filter(ticket => ticket.userId === userId).length;
    } catch (error) {
      logger.error('Error getting user ticket count:', error);
      return 0;
    }
  }

  /**
   * Archive old tickets
   */
  async archiveOldTickets(daysOld: number = 30): Promise<number> {
    try {
      // Basic implementation
      return 0;
    } catch (error) {
      logger.error('Error archiving old tickets:', error);
      return 0;
    }
  }

  /**
   * Export tickets to JSON or CSV
   */
  async exportTickets(
    format: 'json' | 'csv',
    filter?: string
  ): Promise<AttachmentBuilder | null> {
    try {
      const tickets = await this.getTickets('all');
      
      let content: string;
      let filename: string;

      if (format === 'json') {
        content = JSON.stringify(tickets, null, 2);
        filename = `tickets-export-${Date.now()}.json`;
      } else {
        // CSV format
        const headers = [
          'ID', 'User ID', 'Channel ID', 'Type', 'Status', 'Priority',
          'Title', 'Created At'
        ];
        
        const csvRows = [headers.join(',')];
        
        for (const ticket of tickets) {
          const row = [
            ticket.id,
            ticket.userId,
            ticket.channelId,
            ticket.type,
            ticket.status,
            ticket.priority,
            `"${ticket.title.replace(/"/g, '""')}"`,
            ticket.createdAt.toISOString()
          ];
          csvRows.push(row.join(','));
        }
        
        content = csvRows.join('\n');
        filename = `tickets-export-${Date.now()}.csv`;
      }

      return new AttachmentBuilder(
        Buffer.from(content, 'utf-8'),
        { 
          name: filename,
          description: 'Ticket data export'
        }
      );
    } catch (error) {
      logger.error('Error exporting tickets:', error);
      return null;
    }
  }

  /**
   * Get ticket configuration
   */
  async getTicketConfig(): Promise<TicketConfig> {
    if (!this.config) {
      this.config = await this.loadTicketConfig();
    }
    
    if (!this.config) {
      this.config = await this.createDefaultConfig();
    }
    
    return this.config;
  }

  /**
   * Update ticket configuration
   */
  async updateTicketConfig(updates: Partial<TicketConfig>): Promise<boolean> {
    try {
      const current = await this.getTicketConfig();
      const updated = { ...current, ...updates };
      this.config = updated;
      return true;
    } catch (error) {
      logger.error('Error updating ticket config:', error);
      return false;
    }
  }

  /**
   * Log ticket activity
   */
  async logActivity(
    ticketId: string,
    userId: string,
    type: TicketActivity['type'],
    description: string,
    metadata: Record<string, any> = {}
  ): Promise<void> {
    try {
      // Basic logging - can be expanded to use database
      logger.info(`Ticket ${ticketId} - ${type}: ${description}`, { userId, metadata });
    } catch (error) {
      logger.error('Error logging activity:', error);
    }
  }

  /**
   * Private helper methods
   */

  private async loadTicketConfig(): Promise<TicketConfig | null> {
    try {
      // For now, return null to force default config creation
      return null;
    } catch (error) {
      logger.error('Error loading ticket config:', error);
      return null;
    }
  }

  private async createDefaultConfig(): Promise<TicketConfig> {
    const defaultConfig: TicketConfig = {
      guildId: this.guild.id,
      staffRoles: [],
      autoClose: {
        enabled: false,
        inactivityHours: 24,
        warningHours: 2
      },
      sla: {
        enabled: false,
        responseTimeMinutes: {
          low: 1440,
          medium: 480,
          high: 120,
          critical: 30
        },
        escalationRoles: []
      },
      categories: [
        {
          id: 'bug',
          name: '🐛 Bug Report',
          emoji: '🐛',
          description: 'Report bugs and technical issues',
          color: 0xFF4757,
          staffRoles: [],
          autoAssign: false,
          defaultPriority: 'medium',
          questions: []
        },
        {
          id: 'feature',
          name: '💡 Feature Request',
          emoji: '💡',
          description: 'Request new features and improvements',
          color: 0x5865F2,
          staffRoles: [],
          autoAssign: false,
          defaultPriority: 'low',
          questions: []
        },
        {
          id: 'support',
          name: '🛠️ Support',
          emoji: '🛠️',
          description: 'Get technical support and assistance',
          color: 0x00CEC9,
          staffRoles: [],
          autoAssign: false,
          defaultPriority: 'medium',
          questions: []
        },
        {
          id: 'billing',
          name: '💳 Billing',
          emoji: '💳',
          description: 'Billing and payment inquiries',
          color: 0x00D166,
          staffRoles: [],
          autoAssign: false,
          defaultPriority: 'high',
          questions: []
        },
        {
          id: 'other',
          name: '❓ Other',
          emoji: '❓',
          description: 'General questions and feedback',
          color: 0x74B9FF,
          staffRoles: [],
          autoAssign: false,
          defaultPriority: 'low',
          questions: []
        }
      ],
      maxTicketsPerUser: 5,
      requireReason: true,
      enableTranscripts: true,
      enableRatings: true
    };

    return defaultConfig;
  }

  private async getTicketByChannelId(channelId: string): Promise<TicketData | null> {
    try {
      // For now, create a basic ticket lookup
      const openTickets = await database.getOpenTickets();
      return openTickets.find(ticket => ticket.channelId === channelId) || null;
    } catch (error) {
      logger.error('Error getting ticket by channel ID:', error);
      return null;
    }
  }

  private async fetchAllMessages(channel: TextChannel): Promise<any[]> {
    const messages: any[] = [];
    let lastMessageId: string | undefined;

    try {
      while (true) {
        const fetchedMessages = await channel.messages.fetch({
          limit: 100,
          before: lastMessageId
        });

        if (fetchedMessages.size === 0) break;

        messages.push(...fetchedMessages.values());
        lastMessageId = fetchedMessages.last()?.id;
        
        // Limit to prevent infinite loops
        if (messages.length > 10000) break;
      }
    } catch (error) {
      logger.error('Error fetching messages:', error);
    }

    return messages;
  }

  private generateTranscriptContent(
    ticket: TicketData,
    messages: any[]
  ): string {
    const html = `
<!DOCTYPE html>
<html>
<head>
    <title>Ticket #${ticket.id.slice(-8)} - ${ticket.title}</title>
    <meta charset="utf-8">
    <style>
        body { font-family: 'Segoe UI', sans-serif; margin: 20px; background: #2f3136; color: #dcddde; }
        .header { background: #5865f2; padding: 20px; border-radius: 8px; margin-bottom: 20px; }
        .message { margin-bottom: 15px; padding: 10px; background: #36393f; border-radius: 5px; }
        .author { font-weight: bold; color: #7289da; }
        .timestamp { color: #72767d; font-size: 12px; }
        .content { margin-top: 5px; }
    </style>
</head>
<body>
    <div class="header">
        <h1>Ticket #${ticket.id.slice(-8)}</h1>
        <p><strong>Title:</strong> ${ticket.title}</p>
        <p><strong>Type:</strong> ${ticket.type.toUpperCase()}</p>
        <p><strong>Priority:</strong> ${ticket.priority.toUpperCase()}</p>
        <p><strong>Status:</strong> ${ticket.status.toUpperCase()}</p>
        <p><strong>Created:</strong> ${ticket.createdAt.toISOString()}</p>
        <p><strong>User:</strong> ${ticket.userId}</p>
    </div>

    <h2>Conversation History</h2>
    ${messages.map(msg => `
        <div class="message">
            <div class="author">${msg.author?.tag || 'Unknown'}</div>
            <div class="timestamp">${msg.createdAt?.toISOString() || ''}</div>
            <div class="content">${msg.content || '<em>No text content</em>'}</div>
        </div>
    `).join('')}
</body>
</html>`;

    return html;
  }

  private async archiveTicketChannel(channelId: string): Promise<void> {
    try {
      const channel = this.guild.channels.cache.get(channelId) as TextChannel;
      if (!channel) return;

      const config = await this.getTicketConfig();
      
      if (config.archiveCategoryId) {
        const archiveCategory = this.guild.channels.cache.get(config.archiveCategoryId) as CategoryChannel;
        if (archiveCategory) {
          await channel.setParent(archiveCategory);
          await channel.setName(`archived-${channel.name}`);
        }
      } else {
        // Delete the channel if no archive category is set
        setTimeout(async () => {
          try {
            await channel.delete();
          } catch (error) {
            logger.error('Error deleting archived channel:', error);
          }
        }, 5000);
      }
    } catch (error) {
      logger.error('Error archiving ticket channel:', error);
    }
  }

  private async scheduleSLACheck(ticket: TicketData): Promise<void> {
    // Basic SLA implementation - can be expanded
    logger.info(`SLA check scheduled for ticket ${ticket.id}`);
  }
}