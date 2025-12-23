/**
 * Ticket Routes
 * Ticket management and operations
 */

import { Router } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireViewer, requireModerator } from '../middleware/authorize';
import * as ticketController from '../controllers/ticketController';

const router = Router();

// All routes require authentication
router.use(authenticate);

/**
 * GET /api/tickets
 * Get all tickets (paginated)
 */
router.get('/', requireViewer, ticketController.getAllTickets);

/**
 * GET /api/tickets/stats
 * Get ticket statistics
 */
router.get('/stats', requireViewer, ticketController.getTicketStatistics);

/**
 * GET /api/tickets/:id
 * Get ticket by ID
 */
router.get('/:id', requireViewer, ticketController.getTicketById);

/**
 * PATCH /api/tickets/:id
 * Update ticket
 */
router.patch('/:id', requireModerator, ticketController.updateTicket);

/**
 * POST /api/tickets/:id/assign
 * Assign ticket to user
 */
router.post('/:id/assign', requireModerator, ticketController.assignTicket);

/**
 * POST /api/tickets/:id/close
 * Close ticket
 */
router.post('/:id/close', requireModerator, ticketController.closeTicket);

export default router;
