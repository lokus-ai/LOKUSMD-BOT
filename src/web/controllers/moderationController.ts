/**
 * Moderation Controller
 * Business logic for moderation endpoints
 */

import { Request, Response } from 'express';
import { pool } from '../../database/connection';
import { asyncHandler, Errors } from '../middleware/errorHandler';
import logger from '../../utils/logger';

/**
 * Get moderation logs with pagination
 */
export const getModerationLogs = asyncHandler(async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 50;
  const actionType = req.query.action_type as string;
  const userId = req.query.user_id as string;

  const offset = (page - 1) * limit;

  const conditions: string[] = [];
  const params: any[] = [];
  let paramCount = 1;

  if (actionType) {
    conditions.push(`action_type = $${paramCount++}`);
    params.push(actionType);
  }

  if (userId) {
    conditions.push(`target_id = $${paramCount++}`);
    params.push(parseInt(userId));
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await pool.query(
    `SELECT COUNT(*) FROM audit_log ${whereClause}`,
    params
  );
  const total = parseInt(countResult.rows[0].count);

  params.push(limit, offset);
  const result = await pool.query(`
    SELECT
      al.*,
      u.username as target_username
    FROM audit_log al
    LEFT JOIN users u ON al.target_id = u.id AND al.target_type = 'user'
    ${whereClause}
    ORDER BY al.created_at DESC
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
 * Get warnings
 */
export const getWarnings = asyncHandler(async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  const active = req.query.active === 'true';
  const userId = req.query.user_id as string;

  const offset = (page - 1) * limit;

  const conditions: string[] = [];
  const params: any[] = [];
  let paramCount = 1;

  if (active !== undefined) {
    conditions.push(`w.active = $${paramCount++}`);
    params.push(active);
  }

  if (userId) {
    conditions.push(`w.user_id = $${paramCount++}`);
    params.push(parseInt(userId));
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countResult = await pool.query(
    `SELECT COUNT(*) FROM warnings w ${whereClause}`,
    params
  );
  const total = parseInt(countResult.rows[0].count);

  params.push(limit, offset);
  const result = await pool.query(`
    SELECT
      w.*,
      u.username as user_name,
      m.username as moderator_name
    FROM warnings w
    LEFT JOIN users u ON w.user_id = u.id
    LEFT JOIN users m ON w.moderator_id = m.id
    ${whereClause}
    ORDER BY w.created_at DESC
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
 * Issue warning
 */
export const issueWarning = asyncHandler(async (req: Request, res: Response) => {
  const { user_id, reason, severity, points } = req.body;

  if (!user_id || !reason || !severity) {
    throw Errors.badRequest('user_id, reason, and severity are required');
  }

  const result = await pool.query(`
    INSERT INTO warnings (user_id, moderator_id, reason, severity, points, active)
    VALUES ($1, $2, $3, $4, $5, true)
    RETURNING *
  `, [user_id, req.user!.id, reason, severity, points || 1]);

  // Update user warning points
  await pool.query(`
    UPDATE users
    SET warning_points = warning_points + $1
    WHERE id = $2
  `, [points || 1, user_id]);

  // Log action
  await pool.query(`
    INSERT INTO audit_log (action_type, target_type, target_id, actor_id, actor_name, details, reason)
    VALUES ('warning_issued', 'user', $1, $2, $3, $4, $5)
  `, [user_id, req.user!.id, req.user!.username, JSON.stringify({ severity, points }), reason]);

  logger.info(`Warning issued to user ${user_id} by ${req.user!.username}`);

  res.json({
    success: true,
    data: result.rows[0],
    message: 'Warning issued successfully',
  });
});

/**
 * Get timeouts
 */
export const getTimeouts = asyncHandler(async (req: Request, res: Response) => {
  const active = req.query.active === 'true';

  const result = await pool.query(`
    SELECT
      t.*,
      u.username as user_name,
      m.username as moderator_name
    FROM timeouts t
    LEFT JOIN users u ON t.user_id = u.id
    LEFT JOIN users m ON t.moderator_id = m.id
    WHERE t.active = $1
    ORDER BY t.started_at DESC
    LIMIT 50
  `, [active]);

  res.json({
    success: true,
    data: result.rows,
  });
});

/**
 * Issue timeout
 */
export const issueTimeout = asyncHandler(async (req: Request, res: Response) => {
  const { user_id, reason, duration_minutes } = req.body;

  if (!user_id || !reason || !duration_minutes) {
    throw Errors.badRequest('user_id, reason, and duration_minutes are required');
  }

  const endsAt = new Date(Date.now() + duration_minutes * 60 * 1000);

  const result = await pool.query(`
    INSERT INTO timeouts (user_id, moderator_id, reason, duration_minutes, started_at, ends_at, active)
    VALUES ($1, $2, $3, $4, NOW(), $5, true)
    RETURNING *
  `, [user_id, req.user!.id, reason, duration_minutes, endsAt]);

  // Log action
  await pool.query(`
    INSERT INTO audit_log (action_type, target_type, target_id, actor_id, actor_name, details, reason)
    VALUES ('timeout_issued', 'user', $1, $2, $3, $4, $5)
  `, [user_id, req.user!.id, req.user!.username, JSON.stringify({ duration_minutes }), reason]);

  logger.info(`Timeout issued to user ${user_id} by ${req.user!.username} for ${duration_minutes} minutes`);

  res.json({
    success: true,
    data: result.rows[0],
    message: 'Timeout issued successfully',
  });
});

/**
 * Get bans
 */
export const getBans = asyncHandler(async (req: Request, res: Response) => {
  const active = req.query.active === 'true';

  const result = await pool.query(`
    SELECT
      b.*,
      u.username as user_name,
      m.username as moderator_name
    FROM bans b
    LEFT JOIN users u ON b.user_id = u.id
    LEFT JOIN users m ON b.moderator_id = m.id
    WHERE b.active = $1
    ORDER BY b.created_at DESC
    LIMIT 100
  `, [active]);

  res.json({
    success: true,
    data: result.rows,
  });
});

/**
 * Get violation statistics
 */
export const getViolationStats = asyncHandler(async (req: Request, res: Response) => {
  const days = parseInt(req.query.days as string) || 30;

  const result = await pool.query(`
    SELECT
      date,
      warnings_issued,
      timeouts_issued,
      bans_issued
    FROM daily_stats
    WHERE date > CURRENT_DATE - INTERVAL '${days} days'
    ORDER BY date ASC
  `);

  res.json({
    success: true,
    data: result.rows,
  });
});

/**
 * Get raid alerts
 */
export const getRaidAlerts = asyncHandler(async (req: Request, res: Response) => {
  const resolved = req.query.resolved === 'true';

  const result = await pool.query(`
    SELECT *
    FROM raid_events
    WHERE resolved = $1
    ORDER BY detected_at DESC
    LIMIT 50
  `, [resolved]);

  res.json({
    success: true,
    data: result.rows,
  });
});
