/**
 * LOKUSMD Enterprise Discord Bot - Web Dashboard Server
 * Comprehensive Express server with authentication, real-time metrics, and bot management
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import path from 'path';
import logger from '../utils/logger';
import { redisConnection } from '../database/redis';
import { pool } from '../database/connection';

// Import routes
import authRoutes from './routes/auth';
import analyticsRoutes from './routes/analytics';
import ticketsRoutes from './routes/tickets';
import moderationRoutes from './routes/moderation';
import usersRoutes from './routes/users';
import configRoutes from './routes/config';
import integrationsRoutes from './routes/integrations';

// Import middleware
import { errorHandler } from './middleware/errorHandler';
import { requestLogger } from './middleware/requestLogger';
import { globalRateLimiter } from './middleware/rateLimiter';

// Types for custom request properties
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: number;
        discord_id: string;
        username: string;
        role: string;
      };
    }
  }
}

interface ServerConfig {
  port: number;
  corsOrigin: string;
  nodeEnv: string;
}

/**
 * Web Dashboard Server Class
 */
export class WebDashboardServer {
  private app: Express;
  private config: ServerConfig;
  private server: any;

  constructor() {
    this.app = express();
    this.config = {
      port: parseInt(process.env.WEB_PORT || '3000'),
      corsOrigin: process.env.WEB_CORS_ORIGIN || 'http://localhost:3000',
      nodeEnv: process.env.NODE_ENV || 'development',
    };
  }

  /**
   * Initialize server and all middleware
   */
  async initialize(): Promise<void> {
    try {
      logger.info('Initializing Web Dashboard Server...');

      // Setup middleware
      this.setupSecurityMiddleware();
      this.setupParsingMiddleware();
      this.setupCORS();
      this.setupStaticFiles();

      // Request logging
      this.app.use(requestLogger);

      // Rate limiting
      this.app.use(globalRateLimiter);

      // Setup routes
      this.setupRoutes();

      // Health check
      this.setupHealthCheck();

      // Error handling (must be last)
      this.app.use(errorHandler);

      logger.info('Web Dashboard Server initialized successfully');
    } catch (error) {
      logger.error('Failed to initialize Web Dashboard Server:', error);
      throw error;
    }
  }

  /**
   * Setup security middleware
   */
  private setupSecurityMiddleware(): void {
    // Helmet for security headers
    this.app.use(
      helmet({
        contentSecurityPolicy: {
          directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net', 'https://fonts.googleapis.com'],
            scriptSrc: ["'self'", "'unsafe-inline'", 'https://cdn.jsdelivr.net', 'https://cdn.tailwindcss.com'],
            fontSrc: ["'self'", 'https://fonts.gstatic.com'],
            imgSrc: ["'self'", 'data:', 'https:', 'cdn.discordapp.com'],
            connectSrc: ["'self'"],
          },
        },
        crossOriginEmbedderPolicy: false,
      })
    );

    // Remove X-Powered-By header
    this.app.disable('x-powered-by');
  }

  /**
   * Setup parsing middleware
   */
  private setupParsingMiddleware(): void {
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));
  }

  /**
   * Setup CORS
   */
  private setupCORS(): void {
    const corsOptions = {
      origin: this.config.corsOrigin.split(',').map(o => o.trim()),
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
      exposedHeaders: ['X-Total-Count', 'X-Page-Count'],
      maxAge: 86400, // 24 hours
    };

    this.app.use(cors(corsOptions));
  }

  /**
   * Setup static file serving
   */
  private setupStaticFiles(): void {
    const publicPath = path.join(__dirname, 'public');
    this.app.use(express.static(publicPath, {
      maxAge: this.config.nodeEnv === 'production' ? '1d' : '0',
      etag: true,
      lastModified: true,
    }));
  }

  /**
   * Setup all API routes
   */
  private setupRoutes(): void {
    const apiPrefix = '/api';

    // Authentication routes (no /api prefix for login page)
    this.app.use('/auth', authRoutes);

    // API routes
    this.app.use(`${apiPrefix}/auth`, authRoutes);
    this.app.use(`${apiPrefix}/analytics`, analyticsRoutes);
    this.app.use(`${apiPrefix}/tickets`, ticketsRoutes);
    this.app.use(`${apiPrefix}/moderation`, moderationRoutes);
    this.app.use(`${apiPrefix}/users`, usersRoutes);
    this.app.use(`${apiPrefix}/config`, configRoutes);
    this.app.use(`${apiPrefix}/integrations`, integrationsRoutes);

    // Serve frontend pages
    this.app.get('/', (req: Request, res: Response) => {
      res.sendFile(path.join(__dirname, 'public', 'index.html'));
    });

    this.app.get('/dashboard', (req: Request, res: Response) => {
      res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
    });

    // 404 handler
    this.app.use((req: Request, res: Response) => {
      res.status(404).json({
        success: false,
        error: 'Not Found',
        message: `Cannot ${req.method} ${req.path}`,
      });
    });
  }

  /**
   * Setup health check endpoints
   */
  private setupHealthCheck(): void {
    this.app.get('/health', async (req: Request, res: Response) => {
      try {
        // Check database connection
        const dbHealthy = await this.checkDatabaseHealth();

        // Check Redis connection
        const redisHealthy = await this.checkRedisHealth();

        const health = {
          status: dbHealthy && redisHealthy ? 'healthy' : 'degraded',
          timestamp: new Date().toISOString(),
          uptime: process.uptime(),
          services: {
            database: {
              status: dbHealthy ? 'up' : 'down',
            },
            redis: {
              status: redisHealthy ? 'up' : 'down',
            },
          },
          memory: {
            used: process.memoryUsage().heapUsed,
            total: process.memoryUsage().heapTotal,
            external: process.memoryUsage().external,
          },
        };

        const statusCode = health.status === 'healthy' ? 200 : 503;
        res.status(statusCode).json(health);
      } catch (error) {
        logger.error('Health check failed:', error);
        res.status(503).json({
          status: 'unhealthy',
          timestamp: new Date().toISOString(),
          error: 'Health check failed',
        });
      }
    });

    // Readiness probe
    this.app.get('/ready', async (req: Request, res: Response) => {
      try {
        const dbHealthy = await this.checkDatabaseHealth();
        const redisHealthy = await this.checkRedisHealth();

        if (dbHealthy && redisHealthy) {
          res.status(200).json({ ready: true });
        } else {
          res.status(503).json({ ready: false });
        }
      } catch (error) {
        res.status(503).json({ ready: false });
      }
    });

    // Liveness probe
    this.app.get('/live', (req: Request, res: Response) => {
      res.status(200).json({ alive: true });
    });
  }

  /**
   * Check database health
   */
  private async checkDatabaseHealth(): Promise<boolean> {
    try {
      const result = await pool.query('SELECT 1');
      return result.rows.length > 0;
    } catch (error) {
      logger.error('Database health check failed:', error);
      return false;
    }
  }

  /**
   * Check Redis health
   */
  private async checkRedisHealth(): Promise<boolean> {
    try {
      return await redisConnection.ping();
    } catch (error) {
      logger.error('Redis health check failed:', error);
      return false;
    }
  }

  /**
   * Start the server
   */
  async start(): Promise<void> {
    try {
      this.server = this.app.listen(this.config.port, () => {
        logger.info(`Web Dashboard Server started on port ${this.config.port}`);
        logger.info(`Environment: ${this.config.nodeEnv}`);
        logger.info(`Dashboard URL: http://localhost:${this.config.port}`);
        logger.info(`API URL: http://localhost:${this.config.port}/api`);
      });

      // Handle server errors
      this.server.on('error', (error: NodeJS.ErrnoException) => {
        if (error.code === 'EADDRINUSE') {
          logger.error(`Port ${this.config.port} is already in use`);
        } else {
          logger.error('Server error:', error);
        }
        process.exit(1);
      });

      // Graceful shutdown
      this.setupGracefulShutdown();
    } catch (error) {
      logger.error('Failed to start Web Dashboard Server:', error);
      throw error;
    }
  }

  /**
   * Setup graceful shutdown
   */
  private setupGracefulShutdown(): void {
    const signals: NodeJS.Signals[] = ['SIGTERM', 'SIGINT'];

    signals.forEach((signal) => {
      process.on(signal, async () => {
        logger.info(`Received ${signal}, starting graceful shutdown...`);

        // Close server
        if (this.server) {
          this.server.close(() => {
            logger.info('HTTP server closed');
          });
        }

        // Close database connections
        try {
          await pool.end();
          logger.info('Database connections closed');
        } catch (error) {
          logger.error('Error closing database:', error);
        }

        // Close Redis connection
        try {
          await redisConnection.disconnect();
          logger.info('Redis connection closed');
        } catch (error) {
          logger.error('Error closing Redis:', error);
        }

        logger.info('Graceful shutdown complete');
        process.exit(0);
      });
    });
  }

  /**
   * Stop the server
   */
  async stop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.server) {
        this.server.close(() => {
          logger.info('Web Dashboard Server stopped');
          resolve();
        });
      } else {
        resolve();
      }
    });
  }

  /**
   * Get Express app instance
   */
  getApp(): Express {
    return this.app;
  }
}

// Export singleton instance
export const webDashboardServer = new WebDashboardServer();
export default webDashboardServer;
