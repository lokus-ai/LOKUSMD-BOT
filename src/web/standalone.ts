/**
 * LOKUSMD Web Dashboard - Standalone Runner
 * Run the web dashboard independently from the Discord bot
 */

import 'dotenv/config';
import { webDashboardServer } from './server';
import { initializeRedis } from '../database/redis';
import { pool } from '../database/connection';
import logger from '../utils/logger';

/**
 * Initialize and start the web dashboard
 */
async function start() {
  try {
    logger.info('========================================');
    logger.info('LOKUSMD Web Dashboard - Starting');
    logger.info('========================================');

    // Check environment variables
    if (!process.env.WEB_JWT_SECRET) {
      logger.error('WEB_JWT_SECRET is not set in environment variables');
      process.exit(1);
    }

    if (!process.env.ADMIN_DISCORD_IDS) {
      logger.warn('ADMIN_DISCORD_IDS is not set - no admins configured');
    }

    // Initialize Redis
    logger.info('Connecting to Redis...');
    await initializeRedis();
    logger.info('Redis connected successfully');

    // Test database connection
    logger.info('Testing database connection...');
    await pool.query('SELECT 1');
    logger.info('Database connected successfully');

    // Initialize and start web server
    logger.info('Initializing web dashboard server...');
    await webDashboardServer.initialize();

    logger.info('Starting web dashboard server...');
    await webDashboardServer.start();

    logger.info('========================================');
    logger.info('Web Dashboard is ready!');
    logger.info(`URL: http://localhost:${process.env.WEB_PORT || 3000}`);
    logger.info('========================================');

  } catch (error) {
    logger.error('Failed to start web dashboard:', error);
    process.exit(1);
  }
}

// Handle uncaught errors
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
  process.exit(1);
});

// Start the server
start();
