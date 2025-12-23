/**
 * Authorization Middleware
 * Role-based access control for protected routes
 */

import { Request, Response, NextFunction } from 'express';
import logger from '../../utils/logger';

/**
 * User roles hierarchy
 */
export enum UserRole {
  VIEWER = 'viewer',
  MODERATOR = 'moderator',
  ADMIN = 'admin',
  SUPER_ADMIN = 'super_admin',
}

/**
 * Role hierarchy levels (higher = more permissions)
 */
const ROLE_LEVELS: Record<UserRole, number> = {
  [UserRole.VIEWER]: 1,
  [UserRole.MODERATOR]: 2,
  [UserRole.ADMIN]: 3,
  [UserRole.SUPER_ADMIN]: 4,
};

/**
 * Check if user has required role level
 */
function hasRequiredRole(userRole: string, requiredRole: UserRole): boolean {
  const userLevel = ROLE_LEVELS[userRole as UserRole] || 0;
  const requiredLevel = ROLE_LEVELS[requiredRole];

  return userLevel >= requiredLevel;
}

/**
 * Authorization middleware factory
 * Requires user to have at least the specified role
 */
export function authorize(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    try {
      // Check if user is authenticated
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Unauthorized',
          message: 'Authentication required',
        });
        return;
      }

      // Check if user has required role
      const userRole = req.user.role;
      const hasPermission = roles.some((role) => hasRequiredRole(userRole, role));

      if (!hasPermission) {
        logger.warn(`Authorization failed for user ${req.user.username}: insufficient permissions`);
        res.status(403).json({
          success: false,
          error: 'Forbidden',
          message: 'Insufficient permissions to access this resource',
          required_roles: roles,
        });
        return;
      }

      // User has permission, continue
      next();
    } catch (error) {
      logger.error('Authorization error:', error);
      res.status(500).json({
        success: false,
        error: 'InternalServerError',
        message: 'An error occurred during authorization',
      });
    }
  };
}

/**
 * Require admin role
 */
export const requireAdmin = authorize(UserRole.ADMIN, UserRole.SUPER_ADMIN);

/**
 * Require moderator role (includes admin)
 */
export const requireModerator = authorize(
  UserRole.MODERATOR,
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN
);

/**
 * Require viewer role (minimum access)
 */
export const requireViewer = authorize(
  UserRole.VIEWER,
  UserRole.MODERATOR,
  UserRole.ADMIN,
  UserRole.SUPER_ADMIN
);

/**
 * Check if user is accessing their own resource
 * Allows access if user ID matches or user is admin
 */
export function requireOwnerOrAdmin(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Unauthorized',
        message: 'Authentication required',
      });
      return;
    }

    // Get target user ID from params
    const targetUserId = parseInt(req.params.userId || req.params.id);

    // Check if user is accessing their own resource
    const isOwner = req.user.id === targetUserId;

    // Check if user is admin
    const isAdmin = hasRequiredRole(req.user.role, UserRole.ADMIN);

    if (!isOwner && !isAdmin) {
      res.status(403).json({
        success: false,
        error: 'Forbidden',
        message: 'You can only access your own resources',
      });
      return;
    }

    next();
  } catch (error) {
    logger.error('Owner/Admin authorization error:', error);
    res.status(500).json({
      success: false,
      error: 'InternalServerError',
      message: 'An error occurred during authorization',
    });
  }
}

/**
 * Permission checker middleware
 * Check if user has specific permission
 */
export function requirePermission(permission: string) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          error: 'Unauthorized',
          message: 'Authentication required',
        });
        return;
      }

      // TODO: Implement permission checking from database
      // For now, admins have all permissions
      const isAdmin = hasRequiredRole(req.user.role, UserRole.ADMIN);

      if (!isAdmin) {
        res.status(403).json({
          success: false,
          error: 'Forbidden',
          message: `Permission required: ${permission}`,
        });
        return;
      }

      next();
    } catch (error) {
      logger.error('Permission check error:', error);
      res.status(500).json({
        success: false,
        error: 'InternalServerError',
        message: 'An error occurred during permission check',
      });
    }
  };
}

/**
 * Rate limit by user role
 * Different rate limits for different roles
 */
export function getRateLimitByRole(userRole: string): number {
  switch (userRole) {
    case UserRole.SUPER_ADMIN:
      return 1000; // 1000 requests per window
    case UserRole.ADMIN:
      return 500;
    case UserRole.MODERATOR:
      return 200;
    case UserRole.VIEWER:
    default:
      return 100;
  }
}
