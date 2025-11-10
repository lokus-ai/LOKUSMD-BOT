/**
 * User Routes
 * User management and profiles
 */

import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireViewer, requireModerator, requireOwnerOrAdmin } from '../middleware/authorize';
import * as userController from '../controllers/userController';

const router = Router();

// All routes require authentication
router.use(authenticate);

/**
 * GET /api/users
 * Get all users (paginated)
 */
router.get('/', requireViewer, userController.getAllUsers);

/**
 * GET /api/users/:id
 * Get user by ID
 */
router.get('/:id', requireViewer, userController.getUserById);

/**
 * PATCH /api/users/:id
 * Update user
 */
router.patch('/:id', requireModerator, userController.updateUser);

/**
 * GET /api/users/:id/activity
 * Get user activity history
 */
router.get('/:id/activity', requireOwnerOrAdmin, userController.getUserActivity);

/**
 * POST /api/users/:id/ban
 * Ban user
 */
router.post('/:id/ban', requireModerator, userController.banUser);

/**
 * POST /api/users/:id/unban
 * Unban user
 */
router.post('/:id/unban', requireModerator, userController.unbanUser);

export default router;
