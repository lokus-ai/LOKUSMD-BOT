/**
 * Configuration Controller
 * Business logic for bot configuration endpoints
 */

import { Request, Response } from 'express';
import { pool } from '../../database/connection';
import { redisConnection } from '../../database/redis';
import { asyncHandler, Errors } from '../middleware/errorHandler';
import logger from '../../utils/logger';

/**
 * Get bot configuration
 */
export const getConfig = asyncHandler(async (req: Request, res: Response) => {
  const guildId = process.env.GUILD_ID;

  const result = await pool.query(`
    SELECT *
    FROM server_config
    WHERE guild_id = $1
  `, [guildId]);

  if (result.rows.length === 0) {
    throw Errors.notFound('Configuration not found');
  }

  res.json({
    success: true,
    data: result.rows[0],
  });
});

/**
 * Update bot configuration
 */
export const updateConfig = asyncHandler(async (req: Request, res: Response) => {
  const guildId = process.env.GUILD_ID;
  const updates = req.body;

  const allowedFields = [
    'prefix',
    'language',
    'timezone',
    'tickets_enabled',
    'analytics_enabled',
    'automod_enabled',
    'gamification_enabled',
    'forum_enabled',
    'max_tickets_per_user',
    'max_warnings_before_ban',
    'message_cooldown_seconds',
  ];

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

  const values = [guildId, ...Object.values(updateFields)];

  const result = await pool.query(`
    UPDATE server_config
    SET ${setClause}, updated_at = NOW()
    WHERE guild_id = $1
    RETURNING *
  `, values);

  if (result.rows.length === 0) {
    throw Errors.notFound('Configuration not found');
  }

  // Invalidate config cache
  await redisConnection.delete(`config:${guildId}`);

  logger.info(`Configuration updated by ${req.user!.username}`);

  res.json({
    success: true,
    data: result.rows[0],
    message: 'Configuration updated successfully',
  });
});

/**
 * Get role mappings
 */
export const getRoleMappings = asyncHandler(async (req: Request, res: Response) => {
  const guildId = process.env.GUILD_ID;

  const result = await pool.query(`
    SELECT *
    FROM role_mapping
    WHERE guild_id = $1 AND active = true
    ORDER BY role_type
  `, [guildId]);

  res.json({
    success: true,
    data: result.rows,
  });
});

/**
 * Update role mapping
 */
export const updateRoleMapping = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { discord_role_id, permissions } = req.body;

  const result = await pool.query(`
    UPDATE role_mapping
    SET discord_role_id = $1, permissions = $2, updated_at = NOW()
    WHERE id = $3
    RETURNING *
  `, [discord_role_id, JSON.stringify(permissions), id]);

  if (result.rows.length === 0) {
    throw Errors.notFound('Role mapping not found');
  }

  res.json({
    success: true,
    data: result.rows[0],
    message: 'Role mapping updated successfully',
  });
});

/**
 * Get channel mappings
 */
export const getChannelMappings = asyncHandler(async (req: Request, res: Response) => {
  const guildId = process.env.GUILD_ID;

  const result = await pool.query(`
    SELECT *
    FROM channel_mapping
    WHERE guild_id = $1 AND active = true
    ORDER BY channel_type
  `, [guildId]);

  res.json({
    success: true,
    data: result.rows,
  });
});

/**
 * Update channel mapping
 */
export const updateChannelMapping = asyncHandler(async (req: Request, res: Response) => {
  const { id } = req.params;
  const { discord_channel_id, config } = req.body;

  const result = await pool.query(`
    UPDATE channel_mapping
    SET discord_channel_id = $1, config = $2, updated_at = NOW()
    WHERE id = $3
    RETURNING *
  `, [discord_channel_id, JSON.stringify(config), id]);

  if (result.rows.length === 0) {
    throw Errors.notFound('Channel mapping not found');
  }

  res.json({
    success: true,
    data: result.rows[0],
    message: 'Channel mapping updated successfully',
  });
});

/**
 * Get feature flags
 */
export const getFeatureFlags = asyncHandler(async (req: Request, res: Response) => {
  const guildId = process.env.GUILD_ID;

  const result = await pool.query(`
    SELECT
      tickets_enabled,
      analytics_enabled,
      automod_enabled,
      gamification_enabled,
      forum_enabled
    FROM server_config
    WHERE guild_id = $1
  `, [guildId]);

  res.json({
    success: true,
    data: result.rows[0] || {},
  });
});

/**
 * Toggle feature
 */
export const toggleFeature = asyncHandler(async (req: Request, res: Response) => {
  const guildId = process.env.GUILD_ID;
  const { feature, enabled } = req.body;

  const validFeatures = [
    'tickets_enabled',
    'analytics_enabled',
    'automod_enabled',
    'gamification_enabled',
    'forum_enabled',
  ];

  if (!validFeatures.includes(feature)) {
    throw Errors.badRequest('Invalid feature name');
  }

  await pool.query(`
    UPDATE server_config
    SET ${feature} = $1, updated_at = NOW()
    WHERE guild_id = $2
  `, [enabled, guildId]);

  logger.info(`Feature ${feature} ${enabled ? 'enabled' : 'disabled'} by ${req.user!.username}`);

  res.json({
    success: true,
    message: `Feature ${enabled ? 'enabled' : 'disabled'} successfully`,
  });
});
