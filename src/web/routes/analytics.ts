/**
 * Analytics Routes
 * Server metrics, charts, and statistics
 */

import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireViewer } from '../middleware/authorize';
import { analyticsRateLimiter } from '../middleware/rateLimiter';
import * as analyticsController from '../controllers/analyticsController';

const router = Router();

// All routes require authentication and viewer role
router.use(authenticate);
router.use(requireViewer);
router.use(analyticsRateLimiter);

/**
 * GET /api/analytics/overview
 * Dashboard overview metrics
 */
router.get('/overview', analyticsController.getOverview);

/**
 * GET /api/analytics/growth
 * Server growth charts
 */
router.get('/growth', analyticsController.getGrowthCharts);

/**
 * GET /api/analytics/channels
 * Channel activity statistics
 */
router.get('/channels', analyticsController.getChannelActivity);

/**
 * GET /api/analytics/leaderboard
 * User leaderboards
 */
router.get('/leaderboard', analyticsController.getLeaderboard);

/**
 * GET /api/analytics/engagement
 * Engagement metrics
 */
router.get('/engagement', analyticsController.getEngagementMetrics);

/**
 * GET /api/analytics/tickets
 * Ticket statistics
 */
router.get('/tickets', analyticsController.getTicketStats);

/**
 * GET /api/analytics/moderation
 * Moderation statistics
 */
router.get('/moderation', analyticsController.getModerationStats);

/**
 * GET /api/analytics/realtime
 * Real-time metrics
 */
router.get('/realtime', analyticsController.getRealtimeMetrics);

export default router;
