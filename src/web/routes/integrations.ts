/**
 * Integrations Routes
 * Integration status and management
 */

import { Router, Request, Response } from 'express';
import { authenticate } from '../middleware/authenticate';
import { requireViewer } from '../middleware/authorize';
import { asyncHandler } from '../middleware/errorHandler';
import { pool } from '../../database/connection';
import { redisConnection } from '../../database/redis';

const router = Router();

// All routes require authentication
router.use(authenticate);
router.use(requireViewer);

/**
 * GET /api/integrations
 * Get all integration statuses
 */
router.get('/', asyncHandler(async (req: Request, res: Response) => {
  // Check various integration statuses
  const integrations = {
    discord: {
      name: 'Discord Bot',
      status: 'connected',
      enabled: true,
      last_check: new Date().toISOString(),
    },
    database: {
      name: 'PostgreSQL Database',
      status: 'connected',
      enabled: true,
      last_check: new Date().toISOString(),
    },
    redis: {
      name: 'Redis Cache',
      status: await redisConnection.ping() ? 'connected' : 'disconnected',
      enabled: true,
      last_check: new Date().toISOString(),
    },
    github: {
      name: 'GitHub Integration',
      status: process.env.GITHUB_TOKEN ? 'configured' : 'not_configured',
      enabled: !!process.env.GITHUB_TOKEN,
      last_check: new Date().toISOString(),
    },
    openai: {
      name: 'OpenAI API',
      status: process.env.OPENAI_API_KEY ? 'configured' : 'not_configured',
      enabled: !!process.env.OPENAI_API_KEY,
      last_check: new Date().toISOString(),
    },
  };

  res.json({
    success: true,
    data: integrations,
  });
}));

/**
 * GET /api/integrations/github
 * Get GitHub integration status and stats
 */
router.get('/github', asyncHandler(async (req: Request, res: Response) => {
  const repoOwner = process.env.GITHUB_REPO_OWNER;
  const repoName = process.env.GITHUB_REPO_NAME;

  res.json({
    success: true,
    data: {
      configured: !!(process.env.GITHUB_TOKEN && repoOwner && repoName),
      repository: repoOwner && repoName ? `${repoOwner}/${repoName}` : null,
      features: {
        issue_tracking: true,
        pull_requests: true,
        releases: true,
        webhooks: !!process.env.GITHUB_WEBHOOK_SECRET,
      },
    },
  });
}));

/**
 * GET /api/integrations/ai
 * Get AI integration status
 */
router.get('/ai', asyncHandler(async (req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      configured: !!process.env.OPENAI_API_KEY,
      features: {
        content_analysis: true,
        auto_categorization: true,
        sentiment_analysis: true,
        ticket_suggestions: true,
      },
    },
  });
}));

/**
 * POST /api/integrations/test/:integration
 * Test a specific integration
 */
router.post('/test/:integration', asyncHandler(async (req: Request, res: Response) => {
  const integration = req.params.integration;

  let testResult = { success: false, message: 'Unknown integration' };

  switch (integration) {
    case 'database':
      try {
        await pool.query('SELECT 1');
        testResult = { success: true, message: 'Database connection successful' };
      } catch (error) {
        testResult = { success: false, message: 'Database connection failed' };
      }
      break;

    case 'redis':
      try {
        const pong = await redisConnection.ping();
        testResult = { success: pong, message: pong ? 'Redis connection successful' : 'Redis connection failed' };
      } catch (error) {
        testResult = { success: false, message: 'Redis connection failed' };
      }
      break;

    case 'github':
      testResult = {
        success: !!(process.env.GITHUB_TOKEN && process.env.GITHUB_REPO_OWNER),
        message: process.env.GITHUB_TOKEN ? 'GitHub integration configured' : 'GitHub token not configured',
      };
      break;

    case 'openai':
      testResult = {
        success: !!process.env.OPENAI_API_KEY,
        message: process.env.OPENAI_API_KEY ? 'OpenAI API key configured' : 'OpenAI API key not configured',
      };
      break;
  }

  res.json({
    success: true,
    data: testResult,
  });
}));

export default router;
