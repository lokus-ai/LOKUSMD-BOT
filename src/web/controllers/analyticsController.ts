/**
 * Analytics Controller
 * Business logic for analytics and metrics endpoints
 */

import { Request, Response } from 'express';
import { pool } from '../../database/connection';
import { redisConnection } from '../../database/redis';
import { cacheService } from '../../database/cache';
import logger from '../../utils/logger';
import { asyncHandler, Errors } from '../middleware/errorHandler';

/**
 * Get dashboard overview metrics
 */
export const getOverview = asyncHandler(async (req: Request, res: Response) => {
  const guildId = process.env.GUILD_ID;

  // Try to get from cache first
  const cacheKey = `analytics:overview:${guildId}`;
  const cached = await redisConnection.getJSON(cacheKey);

  if (cached) {
    return res.json({
      success: true,
      data: cached,
      cached: true,
    });
  }

  // Fetch fresh data
  const [
    memberStats,
    messageStats,
    ticketStats,
    moderationStats,
  ] = await Promise.all([
    pool.query(`
      SELECT
        COUNT(*) as total_members,
        COUNT(*) FILTER (WHERE last_active > NOW() - INTERVAL '24 hours') as active_members,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours') as new_members_today
      FROM users
    `),
    pool.query(`
      SELECT
        COALESCE(SUM(total_messages), 0) as total_messages_today
      FROM daily_stats
      WHERE date = CURRENT_DATE
    `),
    pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE status = 'open') as open_tickets,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours') as new_tickets_today,
        COUNT(*) FILTER (WHERE resolved_at > NOW() - INTERVAL '24 hours') as resolved_today,
        AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 60) as avg_resolution_minutes
      FROM tickets
      WHERE created_at > NOW() - INTERVAL '30 days'
    `),
    pool.query(`
      SELECT
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours') as warnings_today,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours') as timeouts_today
      FROM warnings
      WHERE active = true
    `),
  ]);

  const overview = {
    members: {
      total: parseInt(memberStats.rows[0]?.total_members || '0'),
      active: parseInt(memberStats.rows[0]?.active_members || '0'),
      new_today: parseInt(memberStats.rows[0]?.new_members_today || '0'),
    },
    activity: {
      messages_today: parseInt(messageStats.rows[0]?.total_messages_today || '0'),
    },
    tickets: {
      open: parseInt(ticketStats.rows[0]?.open_tickets || '0'),
      new_today: parseInt(ticketStats.rows[0]?.new_tickets_today || '0'),
      resolved_today: parseInt(ticketStats.rows[0]?.resolved_today || '0'),
      avg_resolution_minutes: parseFloat(ticketStats.rows[0]?.avg_resolution_minutes || '0'),
    },
    moderation: {
      warnings_today: parseInt(moderationStats.rows[0]?.warnings_today || '0'),
      timeouts_today: parseInt(moderationStats.rows[0]?.timeouts_today || '0'),
    },
    timestamp: new Date().toISOString(),
  };

  // Cache for 5 minutes
  await redisConnection.set(cacheKey, overview, 300);

  res.json({
    success: true,
    data: overview,
  });
});

/**
 * Get server growth charts data
 */
export const getGrowthCharts = asyncHandler(async (req: Request, res: Response) => {
  const days = parseInt(req.query.days as string) || 30;

  if (days < 1 || days > 365) {
    throw Errors.badRequest('Days must be between 1 and 365');
  }

  const result = await pool.query(`
    SELECT
      date,
      new_users,
      returning_users,
      churned_users,
      total_messages,
      tickets_created,
      tickets_resolved
    FROM daily_stats
    WHERE date > CURRENT_DATE - INTERVAL '${days} days'
    ORDER BY date ASC
  `);

  res.json({
    success: true,
    data: {
      period_days: days,
      data_points: result.rows,
    },
  });
});

/**
 * Get channel activity statistics
 */
export const getChannelActivity = asyncHandler(async (req: Request, res: Response) => {
  const days = parseInt(req.query.days as string) || 7;

  const result = await pool.query(`
    SELECT
      channel_id,
      channel_name,
      SUM(message_count) as total_messages,
      SUM(unique_users) as unique_users,
      SUM(reaction_count) as total_reactions,
      AVG(avg_messages_per_user) as avg_messages_per_user
    FROM channel_activity
    WHERE date > CURRENT_DATE - INTERVAL '${days} days'
    GROUP BY channel_id, channel_name
    ORDER BY total_messages DESC
    LIMIT 20
  `);

  res.json({
    success: true,
    data: result.rows,
  });
});

/**
 * Get leaderboard data
 */
export const getLeaderboard = asyncHandler(async (req: Request, res: Response) => {
  const type = (req.query.type as string) || 'xp';
  const limit = parseInt(req.query.limit as string) || 10;

  let orderBy: string;
  switch (type) {
    case 'xp':
      orderBy = 'level DESC, xp DESC';
      break;
    case 'reputation':
      orderBy = 'reputation_score DESC';
      break;
    case 'messages':
      orderBy = 'total_messages DESC';
      break;
    case 'helpful':
      orderBy = 'helpful_messages DESC';
      break;
    default:
      orderBy = 'level DESC, xp DESC';
  }

  const result = await pool.query(`
    SELECT
      id,
      discord_id,
      username,
      avatar_url,
      level,
      xp,
      reputation_score,
      total_messages,
      helpful_messages,
      solutions_marked
    FROM users
    ORDER BY ${orderBy}
    LIMIT $1
  `, [limit]);

  // Add rank to each user
  const leaderboard = result.rows.map((user, index) => ({
    rank: index + 1,
    ...user,
  }));

  res.json({
    success: true,
    data: {
      type,
      leaderboard,
    },
  });
});

/**
 * Get engagement metrics
 */
export const getEngagementMetrics = asyncHandler(async (req: Request, res: Response) => {
  const days = parseInt(req.query.days as string) || 30;

  const result = await pool.query(`
    SELECT
      date,
      COALESCE(SUM(daily_score), 0) as total_engagement_score,
      COUNT(DISTINCT user_id) as active_users,
      COALESCE(SUM(messages_sent), 0) as messages_sent,
      COALESCE(SUM(reactions_given), 0) as reactions_given,
      COALESCE(SUM(helpful_actions), 0) as helpful_actions
    FROM user_engagement
    WHERE date > CURRENT_DATE - INTERVAL '${days} days'
    GROUP BY date
    ORDER BY date ASC
  `);

  res.json({
    success: true,
    data: result.rows,
  });
});

/**
 * Get ticket statistics
 */
export const getTicketStats = asyncHandler(async (req: Request, res: Response) => {
  const days = parseInt(req.query.days as string) || 30;

  const [overview, byCategory, byPriority] = await Promise.all([
    // Overview stats
    pool.query(`
      SELECT
        date,
        total_created,
        total_resolved,
        total_closed,
        avg_resolution_time,
        avg_first_response_time,
        sla_met,
        sla_breached
      FROM ticket_stats
      WHERE date > CURRENT_DATE - INTERVAL '${days} days'
      ORDER BY date ASC
    `),
    // By category
    pool.query(`
      SELECT
        category,
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE status = 'open') as open,
        COUNT(*) FILTER (WHERE status = 'closed') as closed,
        AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 60) as avg_resolution_minutes
      FROM tickets
      WHERE created_at > CURRENT_DATE - INTERVAL '${days} days'
      GROUP BY category
    `),
    // By priority
    pool.query(`
      SELECT
        priority,
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE status = 'open') as open,
        AVG(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 60) as avg_resolution_minutes
      FROM tickets
      WHERE created_at > CURRENT_DATE - INTERVAL '${days} days'
      GROUP BY priority
      ORDER BY
        CASE priority
          WHEN 'emergency' THEN 1
          WHEN 'critical' THEN 2
          WHEN 'high' THEN 3
          WHEN 'medium' THEN 4
          WHEN 'low' THEN 5
        END
    `),
  ]);

  res.json({
    success: true,
    data: {
      overview: overview.rows,
      by_category: byCategory.rows,
      by_priority: byPriority.rows,
    },
  });
});

/**
 * Get moderation statistics
 */
export const getModerationStats = asyncHandler(async (req: Request, res: Response) => {
  const days = parseInt(req.query.days as string) || 30;

  const [daily, bySeverity, topModerators] = await Promise.all([
    // Daily stats
    pool.query(`
      SELECT
        date,
        warnings_issued,
        timeouts_issued,
        bans_issued
      FROM daily_stats
      WHERE date > CURRENT_DATE - INTERVAL '${days} days'
      ORDER BY date ASC
    `),
    // By severity
    pool.query(`
      SELECT
        severity,
        COUNT(*) as count
      FROM warnings
      WHERE created_at > CURRENT_DATE - INTERVAL '${days} days'
      GROUP BY severity
      ORDER BY count DESC
    `),
    // Top moderators
    pool.query(`
      SELECT
        u.username,
        COUNT(*) as total_actions
      FROM warnings w
      JOIN users u ON w.moderator_id = u.id
      WHERE w.created_at > CURRENT_DATE - INTERVAL '${days} days'
      GROUP BY u.username
      ORDER BY total_actions DESC
      LIMIT 10
    `),
  ]);

  res.json({
    success: true,
    data: {
      daily: daily.rows,
      by_severity: bySeverity.rows,
      top_moderators: topModerators.rows,
    },
  });
});

/**
 * Get real-time metrics (WebSocket data)
 */
export const getRealtimeMetrics = asyncHandler(async (req: Request, res: Response) => {
  // Get recent activity from Redis
  const recentActivity = await redisConnection.lrange('realtime:activity', 0, 19);

  // Get current online users count from Redis
  const onlineUsers = await redisConnection.get('realtime:online_users') || '0';

  // Get active tickets count
  const activeTicketsResult = await pool.query(`
    SELECT COUNT(*) as count
    FROM tickets
    WHERE status IN ('open', 'in_progress')
  `);

  res.json({
    success: true,
    data: {
      online_users: parseInt(onlineUsers),
      active_tickets: parseInt(activeTicketsResult.rows[0]?.count || '0'),
      recent_activity: recentActivity.map(item => {
        try {
          return JSON.parse(item);
        } catch {
          return null;
        }
      }).filter(Boolean),
      timestamp: new Date().toISOString(),
    },
  });
});
