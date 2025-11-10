/**
 * JWT Authentication Middleware
 * Verifies JWT tokens and attaches user information to request
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { redisConnection } from '../../database/redis';
import logger from '../../utils/logger';

interface JWTPayload {
  id: number;
  discord_id: string;
  username: string;
  role: string;
  type: 'access' | 'refresh';
  iat: number;
  exp: number;
}

/**
 * Verify JWT token
 */
export function verifyToken(token: string): JWTPayload {
  const secret = process.env.WEB_JWT_SECRET;
  if (!secret) {
    throw new Error('JWT secret not configured');
  }

  try {
    const decoded = jwt.verify(token, secret) as JWTPayload;
    return decoded;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new Error('Token expired');
    } else if (error instanceof jwt.JsonWebTokenError) {
      throw new Error('Invalid token');
    }
    throw error;
  }
}

/**
 * Generate JWT access token
 */
export function generateAccessToken(user: {
  id: number;
  discord_id: string;
  username: string;
  role: string;
}): string {
  const secret = process.env.WEB_JWT_SECRET;
  if (!secret) {
    throw new Error('JWT secret not configured');
  }

  return jwt.sign(
    {
      id: user.id,
      discord_id: user.discord_id,
      username: user.username,
      role: user.role,
      type: 'access',
    },
    secret,
    {
      expiresIn: '1h',
      issuer: 'lokusmd-bot',
      audience: 'lokusmd-dashboard',
    }
  );
}

/**
 * Generate JWT refresh token
 */
export function generateRefreshToken(user: {
  id: number;
  discord_id: string;
  username: string;
  role: string;
}): string {
  const secret = process.env.WEB_JWT_SECRET;
  if (!secret) {
    throw new Error('JWT secret not configured');
  }

  return jwt.sign(
    {
      id: user.id,
      discord_id: user.discord_id,
      username: user.username,
      role: user.role,
      type: 'refresh',
    },
    secret,
    {
      expiresIn: '30d',
      issuer: 'lokusmd-bot',
      audience: 'lokusmd-dashboard',
    }
  );
}

/**
 * Check if token is blacklisted
 */
async function isTokenBlacklisted(token: string): Promise<boolean> {
  try {
    const blacklisted = await redisConnection.exists(`blacklist:token:${token}`);
    return blacklisted;
  } catch (error) {
    logger.error('Error checking token blacklist:', error);
    return false;
  }
}

/**
 * Blacklist a token
 */
export async function blacklistToken(token: string, expiresIn: number): Promise<void> {
  try {
    await redisConnection.set(`blacklist:token:${token}`, '1', expiresIn);
  } catch (error) {
    logger.error('Error blacklisting token:', error);
    throw error;
  }
}

/**
 * Authentication middleware
 * Verifies JWT token from Authorization header
 */
export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // Get token from Authorization header
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'No authorization header provided',
      });
      return;
    }

    // Check Bearer token format
    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'Invalid authorization header format. Expected: Bearer <token>',
      });
      return;
    }

    const token = parts[1];

    // Check if token is blacklisted
    const blacklisted = await isTokenBlacklisted(token);
    if (blacklisted) {
      res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'Token has been revoked',
      });
      return;
    }

    // Verify token
    const decoded = verifyToken(token);

    // Check token type
    if (decoded.type !== 'access') {
      res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'Invalid token type',
      });
      return;
    }

    // Attach user to request
    req.user = {
      id: decoded.id,
      discord_id: decoded.discord_id,
      username: decoded.username,
      role: decoded.role,
    };

    // Update last activity in Redis
    await redisConnection.set(
      `user:${decoded.id}:last_activity`,
      new Date().toISOString(),
      3600 // 1 hour
    );

    next();
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'Token expired') {
        res.status(401).json({
          success: false,
          error: 'TokenExpired',
          message: 'Your session has expired. Please login again.',
        });
      } else if (error.message === 'Invalid token') {
        res.status(401).json({
          success: false,
          error: 'Unauthorized',
          message: 'Invalid authentication token',
        });
      } else {
        logger.error('Authentication error:', error);
        res.status(500).json({
          success: false,
          error: 'InternalServerError',
          message: 'An error occurred during authentication',
        });
      }
    } else {
      logger.error('Unknown authentication error:', error);
      res.status(500).json({
        success: false,
        error: 'InternalServerError',
        message: 'An error occurred during authentication',
      });
    }
  }
}

/**
 * Optional authentication middleware
 * Attaches user if token is valid, but doesn't fail if not present
 */
export async function optionalAuthenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      next();
      return;
    }

    const parts = authHeader.split(' ');
    if (parts.length === 2 && parts[0] === 'Bearer') {
      const token = parts[1];
      const blacklisted = await isTokenBlacklisted(token);

      if (!blacklisted) {
        try {
          const decoded = verifyToken(token);
          if (decoded.type === 'access') {
            req.user = {
              id: decoded.id,
              discord_id: decoded.discord_id,
              username: decoded.username,
              role: decoded.role,
            };
          }
        } catch (error) {
          // Token invalid, but that's okay for optional auth
        }
      }
    }

    next();
  } catch (error) {
    // Don't fail on optional auth errors
    next();
  }
}

/**
 * Refresh token middleware
 * Specifically for refresh token validation
 */
export async function validateRefreshToken(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { refresh_token } = req.body;

    if (!refresh_token) {
      res.status(400).json({
        success: false,
        error: 'BadRequest',
        message: 'Refresh token is required',
      });
      return;
    }

    // Check if token is blacklisted
    const blacklisted = await isTokenBlacklisted(refresh_token);
    if (blacklisted) {
      res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'Refresh token has been revoked',
      });
      return;
    }

    // Verify token
    const decoded = verifyToken(refresh_token);

    // Check token type
    if (decoded.type !== 'refresh') {
      res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'Invalid token type',
      });
      return;
    }

    // Attach user to request
    req.user = {
      id: decoded.id,
      discord_id: decoded.discord_id,
      username: decoded.username,
      role: decoded.role,
    };

    next();
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === 'Token expired') {
        res.status(401).json({
          success: false,
          error: 'TokenExpired',
          message: 'Refresh token has expired. Please login again.',
        });
      } else if (error.message === 'Invalid token') {
        res.status(401).json({
          success: false,
          error: 'Unauthorized',
          message: 'Invalid refresh token',
        });
      } else {
        logger.error('Refresh token validation error:', error);
        res.status(500).json({
          success: false,
          error: 'InternalServerError',
          message: 'An error occurred during token validation',
        });
      }
    }
  }
}
