import { Client } from 'discord.js';
import { v4 as uuidv4 } from 'uuid';
import logger from '../utils/logger';

export interface CommunityEvent {
  id: string;
  title: string;
  description: string;
  dateTime: Date;
  type: string;
  maxParticipants: number;
  participants: number;
  participantIds: string[];
  organizerId: string;
  guildId: string;
  createdAt: Date;
  status: 'upcoming' | 'ongoing' | 'completed' | 'cancelled';
}

export interface Poll {
  id: string;
  question: string;
  options: string[];
  votes: number[];
  voterIds: string[];
  endTime: Date;
  anonymous: boolean;
  multipleChoice: boolean;
  creatorId: string;
  guildId: string;
  channelId: string;
  createdAt: Date;
  status: 'active' | 'closed';
}

export interface EventCreateOptions {
  title: string;
  description: string;
  dateTime: Date;
  type: string;
  maxParticipants: number;
  organizerId: string;
  guildId: string;
}

export interface PollCreateOptions {
  question: string;
  options: string[];
  endTime: Date;
  anonymous: boolean;
  multipleChoice: boolean;
  creatorId: string;
  guildId: string;
  channelId: string;
}

export class CommunityService {
  private client?: Client;
  private events: Map<string, CommunityEvent> = new Map();
  private polls: Map<string, Poll> = new Map();
  private reminderTimers: Map<string, NodeJS.Timeout> = new Map();

  public setClient(client: Client): void {
    this.client = client;
    this.startCleanupScheduler();
    logger.info('Community Service initialized');
  }

  // Event Management

  async createEvent(options: EventCreateOptions): Promise<CommunityEvent> {
    const event: CommunityEvent = {
      id: uuidv4().substring(0, 8),
      title: options.title,
      description: options.description,
      dateTime: options.dateTime,
      type: options.type,
      maxParticipants: options.maxParticipants,
      participants: 0,
      participantIds: [],
      organizerId: options.organizerId,
      guildId: options.guildId,
      createdAt: new Date(),
      status: 'upcoming'
    };

    this.events.set(event.id, event);
    this.scheduleEventReminders(event);
    
    logger.info(`Event created: ${event.title} (${event.id})`);
    return event;
  }

  async getEvent(eventId: string): Promise<CommunityEvent | null> {
    return this.events.get(eventId) || null;
  }

  async getUpcomingEvents(guildId: string, filter: string = 'all'): Promise<CommunityEvent[]> {
    const now = new Date();
    return Array.from(this.events.values())
      .filter(event => 
        event.guildId === guildId &&
        event.dateTime > now &&
        event.status === 'upcoming' &&
        (filter === 'all' || event.type === filter)
      )
      .sort((a, b) => a.dateTime.getTime() - b.dateTime.getTime());
  }

  async joinEvent(eventId: string, userId: string): Promise<{ success: boolean; event?: CommunityEvent; error?: string }> {
    const event = this.events.get(eventId);
    
    if (!event) {
      return { success: false, error: 'Event not found' };
    }

    if (event.status !== 'upcoming') {
      return { success: false, error: 'Event is not available for joining' };
    }

    if (event.participantIds.includes(userId)) {
      return { success: false, error: 'You are already registered for this event' };
    }

    if (event.maxParticipants > 0 && event.participants >= event.maxParticipants) {
      return { success: false, error: 'Event is full' };
    }

    event.participantIds.push(userId);
    event.participants = event.participantIds.length;
    
    logger.info(`User ${userId} joined event ${event.title} (${eventId})`);
    return { success: true, event };
  }

  async leaveEvent(eventId: string, userId: string): Promise<{ success: boolean; event?: CommunityEvent; error?: string }> {
    const event = this.events.get(eventId);
    
    if (!event) {
      return { success: false, error: 'Event not found' };
    }

    if (!event.participantIds.includes(userId)) {
      return { success: false, error: 'You are not registered for this event' };
    }

    event.participantIds = event.participantIds.filter(id => id !== userId);
    event.participants = event.participantIds.length;
    
    logger.info(`User ${userId} left event ${event.title} (${eventId})`);
    return { success: true, event };
  }

  async cancelEvent(eventId: string, userId: string): Promise<{ success: boolean; event?: CommunityEvent; error?: string }> {
    const event = this.events.get(eventId);
    
    if (!event) {
      return { success: false, error: 'Event not found' };
    }

    // Check if user is organizer or has admin permissions
    if (event.organizerId !== userId) {
      return { success: false, error: 'Only the event organizer can cancel this event' };
    }

    event.status = 'cancelled';
    
    // Clear any scheduled reminders
    if (this.reminderTimers.has(eventId)) {
      clearTimeout(this.reminderTimers.get(eventId)!);
      this.reminderTimers.delete(eventId);
    }

    logger.info(`Event cancelled: ${event.title} (${eventId}) by ${userId}`);
    return { success: true, event };
  }

  // Poll Management

  async createPoll(options: PollCreateOptions): Promise<Poll> {
    const poll: Poll = {
      id: uuidv4().substring(0, 8),
      question: options.question,
      options: options.options,
      votes: new Array(options.options.length).fill(0),
      voterIds: [],
      endTime: options.endTime,
      anonymous: options.anonymous,
      multipleChoice: options.multipleChoice,
      creatorId: options.creatorId,
      guildId: options.guildId,
      channelId: options.channelId,
      createdAt: new Date(),
      status: 'active'
    };

    this.polls.set(poll.id, poll);
    this.schedulePollEnd(poll);
    
    logger.info(`Poll created: ${poll.question} (${poll.id})`);
    return poll;
  }

  async getPoll(pollId: string): Promise<Poll | null> {
    return this.polls.get(pollId) || null;
  }

  async getActivePolls(guildId: string): Promise<Poll[]> {
    const now = new Date();
    return Array.from(this.polls.values())
      .filter(poll => 
        poll.guildId === guildId &&
        poll.endTime > now &&
        poll.status === 'active'
      )
      .sort((a, b) => a.endTime.getTime() - b.endTime.getTime());
  }

  async votePoll(pollId: string, userId: string, optionIndices: number[]): Promise<{ success: boolean; poll?: Poll; error?: string }> {
    const poll = this.polls.get(pollId);
    
    if (!poll) {
      return { success: false, error: 'Poll not found' };
    }

    if (poll.status !== 'active') {
      return { success: false, error: 'Poll is not active' };
    }

    if (poll.endTime < new Date()) {
      return { success: false, error: 'Poll has ended' };
    }

    if (!poll.multipleChoice && optionIndices.length > 1) {
      return { success: false, error: 'This poll allows only one selection' };
    }

    if (optionIndices.some(index => index < 0 || index >= poll.options.length)) {
      return { success: false, error: 'Invalid option selected' };
    }

    // Check if user already voted (for non-anonymous polls or tracking)
    const userVoteKey = `${pollId}_${userId}`;
    const hasVoted = poll.voterIds.includes(userVoteKey);

    if (hasVoted) {
      return { success: false, error: 'You have already voted in this poll' };
    }

    // Record votes
    optionIndices.forEach(index => {
      poll.votes[index]++;
    });

    poll.voterIds.push(userVoteKey);
    
    logger.info(`User ${userId} voted in poll ${poll.question} (${pollId})`);
    return { success: true, poll };
  }

  async closePoll(pollId: string, userId: string): Promise<{ success: boolean; poll?: Poll; error?: string }> {
    const poll = this.polls.get(pollId);
    
    if (!poll) {
      return { success: false, error: 'Poll not found' };
    }

    if (poll.creatorId !== userId) {
      return { success: false, error: 'Only the poll creator can close this poll' };
    }

    poll.status = 'closed';
    
    logger.info(`Poll closed: ${poll.question} (${pollId}) by ${userId}`);
    return { success: true, poll };
  }

  // Utility Methods

  private scheduleEventReminders(event: CommunityEvent): void {
    const now = Date.now();
    const eventTime = event.dateTime.getTime();
    
    // Schedule reminder 1 hour before event
    const oneHourBefore = eventTime - (60 * 60 * 1000);
    if (oneHourBefore > now) {
      const timeout = setTimeout(() => {
        this.sendEventReminder(event, '1 hour');
      }, oneHourBefore - now);
      
      this.reminderTimers.set(`${event.id}_1h`, timeout);
    }

    // Schedule reminder 15 minutes before event
    const fifteenMinsBefore = eventTime - (15 * 60 * 1000);
    if (fifteenMinsBefore > now) {
      const timeout = setTimeout(() => {
        this.sendEventReminder(event, '15 minutes');
      }, fifteenMinsBefore - now);
      
      this.reminderTimers.set(`${event.id}_15m`, timeout);
    }

    // Schedule event start
    if (eventTime > now) {
      const timeout = setTimeout(() => {
        this.startEvent(event);
      }, eventTime - now);
      
      this.reminderTimers.set(`${event.id}_start`, timeout);
    }
  }

  private schedulePollEnd(poll: Poll): void {
    const now = Date.now();
    const endTime = poll.endTime.getTime();
    
    if (endTime > now) {
      const timeout = setTimeout(() => {
        poll.status = 'closed';
        this.notifyPollEnd(poll);
      }, endTime - now);
      
      this.reminderTimers.set(`poll_${poll.id}`, timeout);
    }
  }

  private async sendEventReminder(event: CommunityEvent, timeUntil: string): Promise<void> {
    if (!this.client) return;

    try {
      const guild = this.client.guilds.cache.get(event.guildId);
      if (!guild) return;

      // Send reminders to participants
      for (const userId of event.participantIds) {
        try {
          const user = await this.client.users.fetch(userId);
          await user.send(`⏰ **Event Reminder**\n\n"${event.title}" starts in ${timeUntil}!\n\n📅 **Time:** <t:${Math.floor(event.dateTime.getTime() / 1000)}:F>\n📝 **Description:** ${event.description}`);
        } catch (error) {
          logger.warn(`Failed to send reminder to user ${userId}:`, error);
        }
      }

      logger.info(`Sent ${timeUntil} reminder for event: ${event.title}`);
    } catch (error) {
      logger.error('Error sending event reminder:', error);
    }
  }

  private async startEvent(event: CommunityEvent): Promise<void> {
    event.status = 'ongoing';
    logger.info(`Event started: ${event.title} (${event.id})`);
    
    // Could send start notifications here
  }

  private async notifyPollEnd(poll: Poll): Promise<void> {
    if (!this.client) return;

    try {
      const channel = this.client.channels.cache.get(poll.channelId);
      if (channel && channel.isTextBased()) {
        const totalVotes = poll.votes.reduce((sum, count) => sum + count, 0);
        const winningIndex = poll.votes.indexOf(Math.max(...poll.votes));
        const winner = poll.options[winningIndex];

        await channel.send(`📊 **Poll Ended: ${poll.question}**\n\n🏆 **Winner:** ${winner}\n📈 **Total Votes:** ${totalVotes}\n\nUse \`/poll results ${poll.id}\` for detailed results.`);
      }

      logger.info(`Poll ended: ${poll.question} (${poll.id})`);
    } catch (error) {
      logger.error('Error notifying poll end:', error);
    }
  }

  private startCleanupScheduler(): void {
    // Run cleanup every hour
    setInterval(() => {
      this.cleanupExpiredEvents();
      this.cleanupExpiredPolls();
    }, 60 * 60 * 1000);
  }

  private cleanupExpiredEvents(): void {
    const now = new Date();
    const expiredEvents = Array.from(this.events.values())
      .filter(event => 
        event.dateTime < new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) // 7 days old
      );

    expiredEvents.forEach(event => {
      this.events.delete(event.id);
      // Clear any remaining timers
      this.reminderTimers.forEach((timer, key) => {
        if (key.startsWith(event.id)) {
          clearTimeout(timer);
          this.reminderTimers.delete(key);
        }
      });
    });

    if (expiredEvents.length > 0) {
      logger.info(`Cleaned up ${expiredEvents.length} expired events`);
    }
  }

  private cleanupExpiredPolls(): void {
    const now = new Date();
    const expiredPolls = Array.from(this.polls.values())
      .filter(poll => 
        poll.endTime < new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000) // 7 days old
      );

    expiredPolls.forEach(poll => {
      this.polls.delete(poll.id);
      // Clear any remaining timers
      const timerKey = `poll_${poll.id}`;
      if (this.reminderTimers.has(timerKey)) {
        clearTimeout(this.reminderTimers.get(timerKey)!);
        this.reminderTimers.delete(timerKey);
      }
    });

    if (expiredPolls.length > 0) {
      logger.info(`Cleaned up ${expiredPolls.length} expired polls`);
    }
  }

  // Statistics Methods

  getEventStats(guildId: string): {
    total: number;
    upcoming: number;
    ongoing: number;
    completed: number;
    cancelled: number;
  } {
    const events = Array.from(this.events.values()).filter(e => e.guildId === guildId);
    
    return {
      total: events.length,
      upcoming: events.filter(e => e.status === 'upcoming').length,
      ongoing: events.filter(e => e.status === 'ongoing').length,
      completed: events.filter(e => e.status === 'completed').length,
      cancelled: events.filter(e => e.status === 'cancelled').length
    };
  }

  getPollStats(guildId: string): {
    total: number;
    active: number;
    closed: number;
    totalVotes: number;
  } {
    const polls = Array.from(this.polls.values()).filter(p => p.guildId === guildId);
    const totalVotes = polls.reduce((sum, poll) => sum + poll.votes.reduce((s, v) => s + v, 0), 0);
    
    return {
      total: polls.length,
      active: polls.filter(p => p.status === 'active').length,
      closed: polls.filter(p => p.status === 'closed').length,
      totalVotes
    };
  }
}