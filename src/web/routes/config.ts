/**
 * Configuration Routes
 * Bot settings and configuration management
 */

import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireAdmin } from '../middleware/authorize';
import { configUpdateRateLimiter } from '../middleware/rateLimiter';
import * as configController from '../controllers/configController';

const router = Router();

// All routes require authentication and admin role
router.use(authenticate);
router.use(requireAdmin);

/**
 * GET /api/config
 * Get bot configuration
 */
router.get('/', configController.getConfig);

/**
 * PATCH /api/config
 * Update bot configuration
 */
router.patch('/', configUpdateRateLimiter, configController.updateConfig);

/**
 * GET /api/config/roles
 * Get role mappings
 */
router.get('/roles', configController.getRoleMappings);

/**
 * PATCH /api/config/roles/:id
 * Update role mapping
 */
router.patch('/roles/:id', configController.updateRoleMapping);

/**
 * GET /api/config/channels
 * Get channel mappings
 */
router.get('/channels', configController.getChannelMappings);

/**
 * PATCH /api/config/channels/:id
 * Update channel mapping
 */
router.patch('/channels/:id', configController.updateChannelMapping);

/**
 * GET /api/config/features
 * Get feature flags
 */
router.get('/features', configController.getFeatureFlags);

/**
 * POST /api/config/features/toggle
 * Toggle feature on/off
 */
router.post('/features/toggle', configController.toggleFeature);

export default router;
