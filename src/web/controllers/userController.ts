/**
 * User Controller
 * Business logic for user management endpoints
 */

import { Request, Response } from 'express';
import { pool } from '../../database/connection';
import { UserModel } from '../../database/models/user';
import { asyncHandler, Errors } from '../middleware/errorHandler';
import bcrypt from 'bcrypt';

/**
 * Get all users with pagination
 */
export const getAllUsers = asyncHandler(async (req: Request, res: Response) => {
  const page = parseInt(req.query.page as string) || 1;
  const limit = parseInt(req.query.limit as string) || 20;
  const search = req.query.search as string;
  const sort = (req.query.sort as string) || 'created_at';
  const order = (req.query.order as string) || 'DESC';

  const offset = (page - 1) * limit;

  let whereClause = '';
  const params: any[] = [];
  let paramCount = 1;

  if (search) {
    whereClause = `WHERE username ILIKE $${paramCount} OR discord_id = $${paramCount}`;
    params.push(`%${search}%`);
    paramCount++;
  }

  const countResult = await pool.query(
    `SELECT COUNT(*) FROM users ${whereClause}`,
    params
  );
  const total = parseInt(countResult.rows[0].count);

  params.push(limit, offset);
  const result = await pool.query(`
    SELECT
      id, discord_id, username, discriminator, avatar_url,
      xp, level, reputation_score, coins,
      total_messages, helpful_messages, solutions_marked,
      join_date, last_active, verification_status,
      strikes, warning_points, ban_status
    FROM users
    ${whereClause}
    ORDER BY ${sort} ${order}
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
 * Get user by ID
 */
export const getUserById = asyncHandler(async (req: Request, res: Response) => {
  const userId = parseInt(req.params.id);

  const result = await pool.query(`
    SELECT
      id, discord_id, username, discriminator, avatar_url,
      xp, level, reputation_score, coins,
      total_messages, helpful_messages, solutions_marked, voice_minutes,
      join_date, last_active, verification_status, verification_level,
      strikes, warning_points, ban_status, ban_reason,
      created_at, updated_at
    FROM users
    WHERE id = $1
  `, [userId]);

  if (result.rows.length === 0) {
    throw Errors.notFound('User not found');
  }

  // Get user achievements
  const achievements = await pool.query(`
    SELECT
      a.name, a.description, a.category, a.icon_emoji, a.rarity,
      ua.progress, ua.completed, ua.completed_at
    FROM user_achievements ua
    JOIN achievements a ON ua.achievement_id = a.id
    WHERE ua.user_id = $1
    ORDER BY ua.completed_at DESC NULLS LAST
  `, [userId]);

  // Get user activity history
  const activity = await pool.query(`
    SELECT date, messages_sent, reactions_given, voice_minutes, daily_score
    FROM user_engagement
    WHERE user_id = $1
    ORDER BY date DESC
    LIMIT 30
  `, [userId]);

  res.json({
    success: true,
    data: {
      user: result.rows[0],
      achievements: achievements.rows,
      activity: activity.rows,
    },
  });
});

/**
 * Update user
 */
export const updateUser = asyncHandler(async (req: Request, res: Response) => {
  const userId = parseInt(req.params.id);
  const updates = req.body;

  const allowedFields = ['xp', 'level', 'reputation_score', 'coins', 'verification_status'];
  const updateFields: Record<string, any> = {};

  for (const field of allowedFields) {
    if (updates[field] !== undefined) {
      updateFields[field] = updates[field];
    }
  }

  if (Object.keys(updateFields).length === 0) {
    throw Errors.badRequest('No valid fields to update');
  }

  const user = await UserModel.update(userId, updateFields);

  if (!user) {
    throw Errors.notFound('User not found');
  }

  res.json({
    success: true,
    data: user,
    message: 'User updated successfully',
  });
});

/**
 * Get user activity history
 */
export const getUserActivity = asyncHandler(async (req: Request, res: Response) => {
  const userId = parseInt(req.params.id);
  const days = parseInt(req.query.days as string) || 30;

  const result = await pool.query(`
    SELECT
      date,
      messages_sent,
      reactions_given,
      reactions_received,
      voice_minutes,
      helpful_actions,
      solutions_provided,
      daily_score
    FROM user_engagement
    WHERE user_id = $1 AND date > CURRENT_DATE - INTERVAL '${days} days'
    ORDER BY date DESC
  `, [userId]);

  res.json({
    success: true,
    data: result.rows,
  });
});

/**
 * Ban user
 */
export const banUser = asyncHandler(async (req: Request, res: Response) => {
  const userId = parseInt(req.params.id);
  const { reason, duration_days } = req.body;

  if (!reason) {
    throw Errors.badRequest('Reason is required');
  }

  const banType = duration_days ? 'temporary' : 'permanent';
  const endsAt = duration_days ? new Date(Date.now() + duration_days * 24 * 60 * 60 * 1000) : null;

  await pool.query(`
    INSERT INTO bans (user_id, moderator_id, reason, ban_type, duration_days, ends_at, active)
    VALUES ($1, $2, $3, $4, $5, $6, true)
  `, [userId, req.user!.id, reason, banType, duration_days, endsAt]);

  await pool.query(`
    UPDATE users
    SET ban_status = true, ban_reason = $1, banned_at = NOW(), banned_until = $2
    WHERE id = $3
  `, [reason, endsAt, userId]);

  res.json({
    success: true,
    message: 'User banned successfully',
  });
});

/**
 * Unban user
 */
export const unbanUser = asyncHandler(async (req: Request, res: Response) => {
  const userId = parseInt(req.params.id);

  await pool.query(`
    UPDATE bans
    SET active = false, lifted_at = NOW(), lifted_by = $1
    WHERE user_id = $2 AND active = true
  `, [req.user!.id, userId]);

  await pool.query(`
    UPDATE users
    SET ban_status = false, ban_reason = NULL, banned_at = NULL, banned_until = NULL
    WHERE id = $1
  `, [userId]);

  res.json({
    success: true,
    message: 'User unbanned successfully',
  });
});
