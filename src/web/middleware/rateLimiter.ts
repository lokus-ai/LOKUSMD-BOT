/**
 * Rate Limiting Middleware
 * Prevents API abuse and DOS attacks
 */

import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { redisConnection } from '../../database/redis';
import logger from '../../utils/logger';

/**
 * Global rate limiter for all requests
 * 100 requests per 15 minutes per IP
 */
export const globalRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Max 100 requests per window
  message: {
    success: false,
    error: 'TooManyRequests',
    message: 'Too many requests from this IP, please try again later',
  },
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
  skip: (req: Request) => {
    // Skip rate limiting for health checks
    return req.path === '/health' || req.path === '/ready' || req.path === '/live';
  },
  handler: (req: Request, res: Response) => {
    logger.warn(`Rate limit exceeded for IP: ${req.ip}`);
    res.status(429).json({
      success: false,
      error: 'TooManyRequests',
      message: 'Too many requests, please try again later',
      retryAfter: req.rateLimit?.resetTime,
    });
  },
});

/**
 * Strict rate limiter for authentication routes
 * 5 requests per 15 minutes per IP
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Max 5 login attempts per window
  skipSuccessfulRequests: true, // Don't count successful logins
  message: {
    success: false,
    error: 'TooManyRequests',
    message: 'Too many login attempts, please try again later',
  },
  handler: (req: Request, res: Response) => {
    logger.warn(`Auth rate limit exceeded for IP: ${req.ip}`);
    res.status(429).json({
      success: false,
      error: 'TooManyRequests',
      message: 'Too many login attempts. Please try again in 15 minutes.',
      retryAfter: req.rateLimit?.resetTime,
    });
  },
});

/**
 * API rate limiter
 * 60 requests per minute for API endpoints
 */
export const apiRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60, // Max 60 requests per minute
  message: {
    success: false,
    error: 'TooManyRequests',
    message: 'API rate limit exceeded',
  },
  handler: (req: Request, res: Response) => {
    logger.warn(`API rate limit exceeded for IP: ${req.ip} - ${req.path}`);
    res.status(429).json({
      success: false,
      error: 'TooManyRequests',
      message: 'API rate limit exceeded. Please slow down your requests.',
      retryAfter: req.rateLimit?.resetTime,
    });
  },
});

/**
 * Redis-based rate limiter
 * More flexible rate limiting using Redis
 */
export class RedisRateLimiter {
  /**
   * Check rate limit for a key
   */
  static async checkRateLimit(
    key: string,
    maxRequests: number,
    windowSeconds: number
  ): Promise<{ allowed: boolean; remaining: number; resetTime: number }> {
    try {
      const redisKey = `ratelimit:${key}`;
      const now = Date.now();
      const windowStart = now - windowSeconds * 1000;

      // Get current count
      const count = await redisConnection.increment(redisKey);

      if (count === 1) {
        // First request, set expiry
        await redisConnection.expire(redisKey, windowSeconds);
      }

      // Get TTL
      const ttl = await redisConnection.ttl(redisKey);
      const resetTime = now + ttl * 1000;

      const allowed = count <= maxRequests;
      const remaining = Math.max(0, maxRequests - count);

      return {
        allowed,
        remaining,
        resetTime,
      };
    } catch (error) {
      logger.error('Redis rate limiter error:', error);
      // Fail open - allow request if Redis is down
      return {
        allowed: true,
        remaining: maxRequests,
        resetTime: Date.now() + windowSeconds * 1000,
      };
    }
  }

  /**
   * Rate limit middleware factory
   */
  static middleware(
    maxRequests: number,
    windowSeconds: number,
    keyGenerator?: (req: Request) => string
  ) {
    return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        // Generate rate limit key
        const key = keyGenerator
          ? keyGenerator(req)
          : req.user
          ? `user:${req.user.id}`
          : `ip:${req.ip}`;

        // Check rate limit
        const rateLimit = await RedisRateLimiter.checkRateLimit(
          key,
          maxRequests,
          windowSeconds
        );

        // Set rate limit headers
        res.setHeader('X-RateLimit-Limit', maxRequests.toString());
        res.setHeader('X-RateLimit-Remaining', rateLimit.remaining.toString());
        res.setHeader('X-RateLimit-Reset', new Date(rateLimit.resetTime).toISOString());

        if (!rateLimit.allowed) {
          logger.warn(`Rate limit exceeded for key: ${key}`);
          res.status(429).json({
            success: false,
            error: 'TooManyRequests',
            message: 'Rate limit exceeded',
            retryAfter: rateLimit.resetTime,
          });
          return;
        }

        next();
      } catch (error) {
        logger.error('Rate limiter middleware error:', error);
        // Fail open - allow request
        next();
      }
    };
  }
}

/**
 * User-based rate limiter
 * Rate limit by user ID (requires authentication)
 */
export const userRateLimiter = RedisRateLimiter.middleware(
  100, // 100 requests
  900, // per 15 minutes
  (req: Request) => (req.user ? `user:${req.user.id}` : `ip:${req.ip}`)
);

/**
 * Endpoint-specific rate limiters
 */

// Analytics endpoints - more lenient
export const analyticsRateLimiter = RedisRateLimiter.middleware(
  30, // 30 requests
  60, // per minute
  (req: Request) => `analytics:${req.user?.id || req.ip}`
);

// Ticket creation - prevent spam
export const ticketCreationRateLimiter = RedisRateLimiter.middleware(
  5, // 5 tickets
  3600, // per hour
  (req: Request) => `ticket:create:${req.user?.id || req.ip}`
);

// Moderation actions - prevent abuse
export const moderationRateLimiter = RedisRateLimiter.middleware(
  20, // 20 actions
  60, // per minute
  (req: Request) => `moderation:${req.user?.id || req.ip}`
);

// Search endpoints - prevent abuse
export const searchRateLimiter = RedisRateLimiter.middleware(
  10, // 10 searches
  60, // per minute
  (req: Request) => `search:${req.user?.id || req.ip}`
);

// Configuration updates - very strict
export const configUpdateRateLimiter = RedisRateLimiter.middleware(
  10, // 10 updates
  3600, // per hour
  (req: Request) => `config:${req.user?.id || req.ip}`
);

/**
 * Dynamic rate limiter based on user role
 */
export function roleBasedRateLimiter(windowSeconds: number = 60) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userRole = req.user?.role || 'viewer';

      // Different limits based on role
      const limits: Record<string, number> = {
        super_admin: 1000,
        admin: 500,
        moderator: 200,
        viewer: 100,
      };

      const maxRequests = limits[userRole] || 50;
      const key = req.user ? `role:${userRole}:${req.user.id}` : `ip:${req.ip}`;

      const rateLimit = await RedisRateLimiter.checkRateLimit(
        key,
        maxRequests,
        windowSeconds
      );

      res.setHeader('X-RateLimit-Limit', maxRequests.toString());
      res.setHeader('X-RateLimit-Remaining', rateLimit.remaining.toString());
      res.setHeader('X-RateLimit-Reset', new Date(rateLimit.resetTime).toISOString());

      if (!rateLimit.allowed) {
        logger.warn(`Role-based rate limit exceeded for ${userRole}: ${key}`);
        res.status(429).json({
          success: false,
          error: 'TooManyRequests',
          message: 'Rate limit exceeded for your role',
          retryAfter: rateLimit.resetTime,
        });
        return;
      }

      next();
    } catch (error) {
      logger.error('Role-based rate limiter error:', error);
      next();
    }
  };
}

/**
 * Burst rate limiter
 * Allows bursts but limits sustained load
 */
export function burstRateLimiter(
  burstMax: number,
  burstWindow: number,
  sustainedMax: number,
  sustainedWindow: number
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const key = req.user ? `user:${req.user.id}` : `ip:${req.ip}`;

      // Check burst limit
      const burstLimit = await RedisRateLimiter.checkRateLimit(
        `burst:${key}`,
        burstMax,
        burstWindow
      );

      if (!burstLimit.allowed) {
        res.status(429).json({
          success: false,
          error: 'TooManyRequests',
          message: 'Burst rate limit exceeded',
        });
        return;
      }

      // Check sustained limit
      const sustainedLimit = await RedisRateLimiter.checkRateLimit(
        `sustained:${key}`,
        sustainedMax,
        sustainedWindow
      );

      if (!sustainedLimit.allowed) {
        res.status(429).json({
          success: false,
          error: 'TooManyRequests',
          message: 'Sustained rate limit exceeded',
        });
        return;
      }

      next();
    } catch (error) {
      logger.error('Burst rate limiter error:', error);
      next();
    }
  };
}
