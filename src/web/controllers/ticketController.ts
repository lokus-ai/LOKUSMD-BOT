/**
 * Ticket Controller
 * Business logic for ticket management endpoints
 */

import { Request, Response } from 'express';
import { pool } from '../../database/connection';
import { TicketModel } from '../../database/models/ticket';
import { asyncHandler, Errors } from '../middleware/errorHandler';
import logger from '../../utils/logger';

/**
 * Get all tickets with pagination and filtering
 */
export const getAllTickets = asyncHandler(async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  const status = req.query.status as string;
  const category = req.query.category as string;
  const priority = req.query.priority as string;
  const assignedTo = req.query.assigned_to as string;
  const search = req.query.search as string;

  const offset = (page - 1) * limit;

  // Build WHERE conditions
  const conditions: string[] = [];
  const params: any[] = [];
  let paramCount = 1;

  if (status) {
    conditions.push(`t.status = $${paramCount++}`);
    params.push(status);
  }

  if (category) {
    conditions.push(`t.category = $${paramCount++}`);
    params.push(category);
  }

  if (priority) {
    conditions.push(`t.priority = $${paramCount++}`);
    params.push(priority);
  }

  if (assignedTo) {
    conditions.push(`t.assigned_to = $${paramCount++}`);
    params.push(parseInt(assignedTo));
  }

  if (search) {
    conditions.push(`(t.title ILIKE $${paramCount} OR t.ticket_number ILIKE $${paramCount})`);
    params.push(`%${search}%`);
    paramCount++;
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  // Get total count
  const countResult = await pool.query(
    `SELECT COUNT(*) FROM tickets t ${whereClause}`,
    params
  );
  const total = parseInt(countResult.rows[0].count);

  // Get tickets
  params.push(limit, offset);
  const result = await pool.query(`
    SELECT
      t.*,
      u.username as user_name,
      a.username as assigned_to_name
    FROM tickets t
    LEFT JOIN users u ON t.user_id = u.id
    LEFT JOIN users a ON t.assigned_to = a.id
    ${whereClause}
    ORDER BY t.created_at DESC
    LIMIT $${paramCount++} OFFSET $${paramCount++}
  `, params);

  res.json({
    success: true,
    data: result.rows,
    pagination: {
      page,
      limit,
      total,
      pages: Math.ceil(total / limit),
    },
  });
});

/**
 * Get ticket by ID
 */
export const getTicketById = asyncHandler(async (req: Request, res: Response) => {
  const ticketId = parseInt(req.params.id);

  const result = await pool.query(`
    SELECT
      t.*,
      u.username as user_name,
      u.discord_id as user_discord_id,
      a.username as assigned_to_name
    FROM tickets t
    LEFT JOIN users u ON t.user_id = u.id
    LEFT JOIN users a ON t.assigned_to = a.id
    WHERE t.id = $1
  `, [ticketId]);

  if (result.rows.length === 0) {
    throw Errors.notFound('Ticket not found');
  }

  // Get ticket activity
  const activityResult = await pool.query(`
    SELECT
      ta.*,
      u.username as user_name
    FROM ticket_activity ta
    LEFT JOIN users u ON ta.user_id = u.id
    WHERE ta.ticket_id = $1
    ORDER BY ta.created_at DESC
    LIMIT 50
  `, [ticketId]);

  res.json({
    success: true,
    data: {
      ticket: result.rows[0],
      activity: activityResult.rows,
    },
  });
});

/**
 * Update ticket
 */
export const updateTicket = asyncHandler(async (req: Request, res: Response) => {
  const ticketId = parseInt(req.params.id);
  const updates = req.body;

  // Validate allowed fields
  const allowedFields = ['status', 'priority', 'assigned_to', 'title', 'description'];
  const updateFields: Record<string, any> = {};

  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      updateFields[field] = updates[field];
    }
  }

  if (Object.keys(updateFields).length === 0) {
    throw Errors.badRequest('No valid fields to update');
  }

  // Build UPDATE query
  const setClause = Object.keys(updateFields)
    .map((field, index) => `${field} = $${index + 2}`)
    .join(', ');

  const values = [ticketId, ...Object.values(updateFields)];

  const result = await pool.query(`
    UPDATE tickets
    SET ${setClause}, updated_at = NOW()
    WHERE id = $1
    RETURNING *
  `, values);

  if (result.rows.length === 0) {
    throw Errors.notFound('Ticket not found');
  }

  // Log activity
  await pool.query(`
    INSERT INTO ticket_activity (ticket_id, user_id, activity_type, description, metadata)
    VALUES ($1, $2, 'updated', 'Ticket updated via dashboard', $3)
  `, [ticketId, req.user!.id, JSON.stringify(updateFields)]);

  logger.info(`Ticket ${ticketId} updated by ${req.user!.username}`);

  res.json({
    success: true,
    data: result.rows[0],
    message: 'Ticket updated successfully',
  });
});

/**
 * Assign ticket
 */
export const assignTicket = asyncHandler(async (req: Request, res: Response) => {
  const ticketId = parseInt(req.params.id);
  const { assigned_to } = req.body;

  if (!assigned_to) {
    throw Errors.badRequest('assigned_to is required');
  }

  const result = await pool.query(`
    UPDATE tickets
    SET assigned_to = $1, status = 'in_progress', updated_at = NOW()
    WHERE id = $2
    RETURNING *
  `, [assigned_to, ticketId]);

  if (result.rows.length === 0) {
    throw Errors.notFound('Ticket not found');
  }

  // Log activity
  await pool.query(`
    INSERT INTO ticket_activity (ticket_id, user_id, activity_type, description)
    VALUES ($1, $2, 'assigned', 'Ticket assigned')
  `, [ticketId, req.user!.id]);

  res.json({
    success: true,
    data: result.rows[0],
    message: 'Ticket assigned successfully',
  });
});

/**
 * Close ticket
 */
export const closeTicket = asyncHandler(async (req: Request, res: Response) => {
  const ticketId = parseInt(req.params.id);
  const { reason } = req.body;

  const ticket = await TicketModel.close(ticketId, reason);

  if (!ticket) {
    throw Errors.notFound('Ticket not found');
  }

  // Log activity
  await pool.query(`
    INSERT INTO ticket_activity (ticket_id, user_id, activity_type, description, metadata)
    VALUES ($1, $2, 'closed', 'Ticket closed', $3)
  `, [ticketId, req.user!.id, JSON.stringify({ reason })]);

  logger.info(`Ticket ${ticketId} closed by ${req.user!.username}`);

  res.json({
    success: true,
    data: ticket,
    message: 'Ticket closed successfully',
  });
});

/**
 * Get ticket statistics
 */
export const getTicketStatistics = asyncHandler(async (req: Request, res: Response) => {
  const result = await pool.query(`
    SELECT
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE status = 'open') as open,
      COUNT(*) FILTER (WHERE status = 'in_progress') as in_progress,
      COUNT(*) FILTER (WHERE status = 'resolved') as resolved,
      COUNT(*) FILTER (WHERE status = 'closed') as closed,
      AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 60) FILTER (WHERE resolved_at IS NOT NULL) as avg_resolution_minutes,
      AVG(EXTRACT(EPOCH FROM (first_response_at - created_at)) / 60) FILTER (WHERE first_response_at IS NOT NULL) as avg_first_response_minutes
    FROM tickets
  `);

  res.json({
    success: true,
    data: result.rows[0],
  });
});
