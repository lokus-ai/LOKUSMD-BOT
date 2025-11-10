/**
 * Error Handler Middleware
 * Centralized error handling for all routes
 */

import { Request, Response, NextFunction } from 'express';
import logger from '../../utils/logger';

/**
 * Custom API Error class
 */
export class APIError extends Error {
  statusCode: number;
  code: string;
  details?: any;

  constructor(message: string, statusCode: number = 500, code: string = 'InternalServerError', details?: any) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.name = 'APIError';

    // Maintains proper stack trace
    Error.captureStackTrace(this, this.constructor);
  }
}

/**
 * Error handler middleware
 */
export function errorHandler(
  err: Error | APIError,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Log error
  if (err instanceof APIError && err.statusCode < 500) {
    // Client errors - log as warning
    logger.warn(`API Error [${err.code}]: ${err.message}`, {
      path: req.path,
      method: req.method,
      statusCode: err.statusCode,
    });
  } else {
    // Server errors - log as error with full stack
    logger.error('Unhandled error in request:', {
      error: err.message,
      stack: err.stack,
      path: req.path,
      method: req.method,
      body: req.body,
      query: req.query,
      user: req.user?.id,
    });
  }

  // Handle API errors
  if (err instanceof APIError) {
    res.status(err.statusCode).json({
      success: false,
      error: err.code,
      message: err.message,
      details: err.details,
      ...(process.env.NODE_ENV === 'development' && {
        stack: err.stack,
      }),
    });
    return;
  }

  // Handle validation errors
  if (err.name === 'ValidationError') {
    res.status(400).json({
      success: false,
      error: 'ValidationError',
      message: 'Validation failed',
      details: err.message,
    });
    return;
  }

  // Handle JWT errors
  if (err.name === 'JsonWebTokenError') {
    res.status(401).json({
      success: false,
      error: 'Unauthorized',
      message: 'Invalid authentication token',
    });
    return;
  }

  if (err.name === 'TokenExpiredError') {
    res.status(401).json({
      success: false,
      error: 'TokenExpired',
      message: 'Authentication token has expired',
    });
    return;
  }

  // Handle database errors
  if (err.message.includes('ECONNREFUSED') || err.message.includes('database')) {
    res.status(503).json({
      success: false,
      error: 'ServiceUnavailable',
      message: 'Database connection failed. Please try again later.',
    });
    return;
  }

  // Handle Redis errors
  if (err.message.includes('Redis')) {
    logger.error('Redis error:', err);
    // Don't expose Redis errors to client
    res.status(500).json({
      success: false,
      error: 'InternalServerError',
      message: 'An internal error occurred. Please try again later.',
    });
    return;
  }

  // Default error response
  res.status(500).json({
    success: false,
    error: 'InternalServerError',
    message: process.env.NODE_ENV === 'development'
      ? err.message
      : 'An unexpected error occurred. Please try again later.',
    ...(process.env.NODE_ENV === 'development' && {
      stack: err.stack,
    }),
  });
}

/**
 * Not found handler
 */
export function notFoundHandler(req: Request, res: Response, next: NextFunction): void {
  const error = new APIError(
    `Cannot ${req.method} ${req.path}`,
    404,
    'NotFound'
  );
  next(error);
}

/**
 * Async handler wrapper
 * Catches async errors and passes to error handler
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Error factory functions
 */
export const Errors = {
  badRequest: (message: string, details?: any) =>
    new APIError(message, 400, 'BadRequest', details),

  unauthorized: (message: string = 'Authentication required') =>
    new APIError(message, 401, 'Unauthorized'),

  forbidden: (message: string = 'Insufficient permissions') =>
    new APIError(message, 403, 'Forbidden'),

  notFound: (message: string = 'Resource not found') =>
    new APIError(message, 404, 'NotFound'),

  conflict: (message: string, details?: any) =>
    new APIError(message, 409, 'Conflict', details),

  tooManyRequests: (message: string = 'Too many requests') =>
    new APIError(message, 429, 'TooManyRequests'),

  internalError: (message: string = 'Internal server error') =>
    new APIError(message, 500, 'InternalServerError'),

  serviceUnavailable: (message: string = 'Service temporarily unavailable') =>
    new APIError(message, 503, 'ServiceUnavailable'),
};
