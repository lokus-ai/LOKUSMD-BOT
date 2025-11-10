/**
 * Moderation Routes
 * Moderation actions and logs
 */

import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireModerator, requireAdmin } from '../middleware/authorize';
import { moderationRateLimiter } from '../middleware/rateLimiter';
import * as moderationController from '../controllers/moderationController';

const router = Router();

// All routes require authentication and moderator role
router.use(authenticate);
router.use(requireModerator);

/**
 * GET /api/moderation/logs
 * Get moderation audit logs
 */
router.get('/logs', moderationController.getModerationLogs);

/**
 * GET /api/moderation/warnings
 * Get warnings
 */
router.get('/warnings', moderationController.getWarnings);

/**
 * POST /api/moderation/warn
 * Issue warning to user
 */
router.post('/warn', moderationRateLimiter, moderationController.issueWarning);

/**
 * GET /api/moderation/timeouts
 * Get timeouts
 */
router.get('/timeouts', moderationController.getTimeouts);

/**
 * POST /api/moderation/timeout
 * Issue timeout to user
 */
router.post('/timeout', moderationRateLimiter, moderationController.issueTimeout);

/**
 * GET /api/moderation/bans
 * Get bans
 */
router.get('/bans', moderationController.getBans);

/**
 * GET /api/moderation/violations
 * Get violation statistics
 */
router.get('/violations', moderationController.getViolationStats);

/**
 * GET /api/moderation/raids
 * Get raid alerts
 */
router.get('/raids', moderationController.getRaidAlerts);

export default router;
