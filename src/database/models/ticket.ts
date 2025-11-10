/**
 * Ticket Model Operations
 */

import { query, insert, update, generateTicketNumber } from '../utils';
import { cacheService, CachePrefix, CacheTTL } from '../cache';
import { Ticket, CreateTicketInput, UpdateTicketInput, TicketActivity } from './index';

export class TicketModel {
  /**
   * Get ticket by ID
   */
  static async getById(id: number): Promise<Ticket | null> {
    return await query('tickets')
      .where('id', '=', id)
      .executeOne<Ticket>();
  }

  /**
   * Get ticket by ticket number
   */
  static async getByNumber(ticketNumber: string): Promise<Ticket | null> {
    return await query('tickets')
      .where('ticket_number', '=', ticketNumber)
      .executeOne<Ticket>();
  }

  /**
   * Create new ticket
   */
  static async create(data: CreateTicketInput): Promise<Ticket> {
    const ticketNumber = await generateTicketNumber();

    const ticket = await insert('tickets')
      .data({
        ...data,
        ticket_number: ticketNumber,
        status: 'open',
        tags: JSON.stringify(data.tags || [])
      })
      .execute<Ticket>();

    // Invalidate ticket lists cache
    await cacheService.invalidateTicketLists();

    return ticket;
  }

  /**
   * Update ticket
   */
  static async update(id: number, data: UpdateTicketInput): Promise<Ticket | null> {
    const ticket = await update('tickets')
      .set(data)
      .where('id', '=', id)
      .execute<Ticket>();

    if (ticket) {
      await cacheService.invalidateTicket(ticket.ticket_number);
      await cacheService.invalidateTicketLists();
    }

    return ticket;
  }

  /**
   * Get all open tickets
   */
  static async getOpenTickets(): Promise<Ticket[]> {
    return await cacheService.getOrSet(
      CachePrefix.TICKET,
      async () => {
        return await query('tickets')
          .where('status', '=', 'open')
          .orderBy('created_at', 'DESC')
          .execute<Ticket>();
      },
      CacheTTL.TICKET_LIST,
      'list',
      'open'
    );
  }

  /**
   * Get tickets by user
   */
  static async getByUser(userId: number): Promise<Ticket[]> {
    return await query('tickets')
      .where('user_id', '=', userId)
      .orderBy('created_at', 'DESC')
      .execute<Ticket>();
  }

  /**
   * Get tickets assigned to user
   */
  static async getAssignedTo(userId: number): Promise<Ticket[]> {
    return await query('tickets')
      .where('assigned_to', '=', userId)
      .where('status', 'IN', ['open', 'in_progress'])
      .orderBy('priority', 'DESC')
      .execute<Ticket>();
  }

  /**
   * Close ticket
   */
  static async close(id: number, reason?: string): Promise<Ticket | null> {
    return await this.update(id, {
      status: 'closed',
      closed_at: new Date(),
      close_reason: reason
    });
  }
}
