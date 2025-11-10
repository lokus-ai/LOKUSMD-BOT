/**
 * Authentication Routes
 * Login, logout, token refresh, and user session management
 */

import { Router, Request, Response } from 'express';
import { pool } from '../../database/connection';
import { redisConnection } from '../../database/redis';
import bcrypt from 'bcrypt';
import {
  generateAccessToken,
  generateRefreshToken,
  authenticate,
  validateRefreshToken,
  blacklistToken,
} from '../middleware/authenticate';
import { authRateLimiter } from '../middleware/rateLimiter';
import { asyncHandler, Errors } from '../middleware/errorHandler';
import logger from '../../utils/logger';
import { GitHubOAuthService } from '../../services/githubOAuth';

const router = Router();
const githubOAuthService = new GitHubOAuthService();

/**
 * POST /api/auth/login
 * Login with Discord ID (for now, we'll use Discord ID as authentication)
 */
router.post('/login', authRateLimiter, asyncHandler(async (req: Request, res: Response) => {
  const { discord_id, password } = req.body;

  if (!discord_id) {
    throw Errors.badRequest('discord_id is required');
  }

  // Get user from database
  const result = await pool.query(`
    SELECT
      id, discord_id, username, discriminator, avatar_url,
      xp, level, reputation_score
    FROM users
    WHERE discord_id = $1
  `, [discord_id]);

  if (result.rows.length === 0) {
    throw Errors.unauthorized('Invalid credentials');
  }

  const user = result.rows[0];

  // Check if user is banned
  if (user.ban_status) {
    throw Errors.forbidden('Account is banned');
  }

  // Determine user role based on admin configuration or database
  // For now, we'll check if the user is in ADMIN_DISCORD_IDS from env
  const adminIds = (process.env.ADMIN_DISCORD_IDS || '').split(',');
  const moderatorIds = (process.env.MODERATOR_DISCORD_IDS || '').split(',');

  let role = 'viewer';
  if (adminIds.includes(discord_id)) {
    role = 'admin';
  } else if (moderatorIds.includes(discord_id)) {
    role = 'moderator';
  }

  // Generate tokens
  const userForToken = {
    id: user.id,
    discord_id: user.discord_id,
    username: user.username,
    role,
  };

  const accessToken = generateAccessToken(userForToken);
  const refreshToken = generateRefreshToken(userForToken);

  // Store refresh token in Redis
  await redisConnection.set(
    `refresh_token:${user.id}`,
    refreshToken,
    30 * 24 * 60 * 60 // 30 days
  );

  // Update last login
  await pool.query(`
    UPDATE users
    SET last_active = NOW()
    WHERE id = $1
  `, [user.id]);

  logger.info(`User ${user.username} logged in successfully`);

  res.json({
    success: true,
    data: {
      user: {
        id: user.id,
        discord_id: user.discord_id,
        username: user.username,
        avatar_url: user.avatar_url,
        role,
        level: user.level,
        xp: user.xp,
      },
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: 3600, // 1 hour in seconds
    },
    message: 'Login successful',
  });
}));

/**
 * POST /api/auth/refresh
 * Refresh access token using refresh token
 */
router.post('/refresh', validateRefreshToken, asyncHandler(async (req: Request, res: Response) => {
  const { refresh_token } = req.body;
  const user = req.user!;

  // Verify refresh token exists in Redis
  const storedToken = await redisConnection.get(`refresh_token:${user.id}`);

  if (storedToken !== refresh_token) {
    throw Errors.unauthorized('Invalid refresh token');
  }

  // Generate new access token
  const accessToken = generateAccessToken(user);

  res.json({
    success: true,
    data: {
      access_token: accessToken,
      expires_in: 3600,
    },
    message: 'Token refreshed successfully',
  });
}));

/**
 * POST /api/auth/logout
 * Logout and invalidate tokens
 */
router.post('/logout', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const user = req.user!;
  const authHeader = req.headers.authorization;
  const token = authHeader!.split(' ')[1];

  // Blacklist the access token (expires in 1 hour)
  await blacklistToken(token, 3600);

  // Remove refresh token from Redis
  await redisConnection.delete(`refresh_token:${user.id}`);

  logger.info(`User ${user.username} logged out`);

  res.json({
    success: true,
    message: 'Logout successful',
  });
}));

/**
 * GET /api/auth/me
 * Get current authenticated user
 */
router.get('/me', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const user = req.user!;

  // Get fresh user data from database
  const result = await pool.query(`
    SELECT
      id, discord_id, username, discriminator, avatar_url,
      xp, level, reputation_score, coins,
      total_messages, helpful_messages, solutions_marked,
      last_active, verification_status
    FROM users
    WHERE id = $1
  `, [user.id]);

  if (result.rows.length === 0) {
    throw Errors.notFound('User not found');
  }

  res.json({
    success: true,
    data: {
      ...result.rows[0],
      role: user.role,
    },
  });
}));

/**
 * POST /api/auth/verify-token
 * Verify if a token is valid
 */
router.post('/verify-token', asyncHandler(async (req: Request, res: Response) => {
  const { token } = req.body;

  if (!token) {
    throw Errors.badRequest('Token is required');
  }

  try {
    // Try to verify the token
    const authHeader = `Bearer ${token}`;
    req.headers.authorization = authHeader;

    // Use authenticate middleware logic
    await new Promise((resolve, reject) => {
      authenticate(req, res, (err?: any) => {
        if (err) reject(err);
        else resolve(true);
      });
    });

    res.json({
      success: true,
      valid: true,
      user: req.user,
    });
  } catch (error) {
    res.json({
      success: true,
      valid: false,
      error: error instanceof Error ? error.message : 'Invalid token',
    });
  }
}));

/**
 * GET /api/auth/sessions
 * Get active sessions for current user
 */
router.get('/sessions', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const user = req.user!;

  // Get session info from Redis
  const lastActivity = await redisConnection.get(`user:${user.id}:last_activity`);
  const refreshTokenExists = await redisConnection.exists(`refresh_token:${user.id}`);

  res.json({
    success: true,
    data: {
      active_sessions: refreshTokenExists ? 1 : 0,
      last_activity: lastActivity || new Date().toISOString(),
    },
  });
}));

/**
 * POST /api/auth/revoke-all
 * Revoke all sessions (logout from all devices)
 */
router.post('/revoke-all', authenticate, asyncHandler(async (req: Request, res: Response) => {
  const user = req.user!;

  // Remove all refresh tokens for this user
  await redisConnection.deletePattern(`refresh_token:${user.id}*`);

  logger.info(`All sessions revoked for user ${user.username}`);

  res.json({
    success: true,
    message: 'All sessions revoked successfully',
  });
}));

/**
 * GET /auth/github/callback
 * GitHub OAuth callback handler
 * Processes the OAuth authorization code and completes user verification
 */
router.get('/github/callback', asyncHandler(async (req: Request, res: Response) => {
  const { code, state, error, error_description } = req.query;

  // Check if GitHub returned an error (user denied or other error)
  if (error) {
    logger.warn(`GitHub OAuth error: ${error} - ${error_description}`);

    return res.status(400).send(`
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>GitHub Authorization Failed</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
          }
          .container {
            background: white;
            border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            padding: 40px;
            max-width: 600px;
            width: 100%;
            text-align: center;
          }
          .icon {
            font-size: 64px;
            margin-bottom: 20px;
          }
          h1 {
            color: #e74c3c;
            font-size: 28px;
            margin-bottom: 16px;
          }
          p {
            color: #555;
            font-size: 16px;
            line-height: 1.6;
            margin-bottom: 12px;
          }
          .error-details {
            background: #f8f9fa;
            border-left: 4px solid #e74c3c;
            padding: 16px;
            margin: 24px 0;
            text-align: left;
          }
          .error-code {
            font-family: 'Courier New', monospace;
            color: #c7254e;
            background: #f9f2f4;
            padding: 2px 6px;
            border-radius: 3px;
          }
          .button {
            display: inline-block;
            background: #667eea;
            color: white;
            padding: 12px 32px;
            border-radius: 8px;
            text-decoration: none;
            font-weight: 600;
            margin-top: 20px;
            transition: background 0.3s;
          }
          .button:hover {
            background: #5568d3;
          }
          .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #eee;
            color: #888;
            font-size: 14px;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="icon">❌</div>
          <h1>Authorization Failed</h1>
          <p>GitHub authorization was not completed successfully.</p>

          <div class="error-details">
            <p><strong>Error:</strong> <span class="error-code">${error}</span></p>
            ${error_description ? `<p><strong>Details:</strong> ${error_description}</p>` : ''}
          </div>

          <p>Possible reasons:</p>
          <ul style="text-align: left; display: inline-block; margin: 16px 0;">
            <li>You cancelled the authorization process</li>
            <li>The authorization request expired</li>
            <li>There was a temporary GitHub service issue</li>
          </ul>

          <p style="margin-top: 20px;">You can close this window and try again using <strong>/auth verify</strong> in Discord.</p>

          <div class="footer">
            <p>If you continue to experience issues, please contact our support team.</p>
          </div>
        </div>
      </body>
      </html>
    `);
  }

  // Validate required parameters
  if (!code || typeof code !== 'string') {
    logger.warn('GitHub OAuth callback: Missing authorization code');
    throw Errors.badRequest('Missing authorization code');
  }

  if (!state || typeof state !== 'string') {
    logger.warn('GitHub OAuth callback: Missing state parameter');
    throw Errors.badRequest('Missing state parameter');
  }

  try {
    // Exchange code for access token and complete verification
    const result = await githubOAuthService.exchangeCodeForToken(code, state);

    if (!result) {
      // Failed to exchange code - could be invalid/expired state or GitHub API error
      logger.warn(`GitHub OAuth callback: Failed to exchange code for token (state: ${state})`);

      return res.status(400).send(`
        <!DOCTYPE html>
        <html lang="en">
        <head>
          <meta charset="UTF-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>Verification Failed</title>
          <style>
            * { margin: 0; padding: 0; box-sizing: border-box; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
              background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
              min-height: 100vh;
              display: flex;
              align-items: center;
              justify-content: center;
              padding: 20px;
            }
            .container {
              background: white;
              border-radius: 16px;
              box-shadow: 0 20px 60px rgba(0,0,0,0.3);
              padding: 40px;
              max-width: 600px;
              width: 100%;
              text-align: center;
            }
            .icon {
              font-size: 64px;
              margin-bottom: 20px;
            }
            h1 {
              color: #e67e22;
              font-size: 28px;
              margin-bottom: 16px;
            }
            p {
              color: #555;
              font-size: 16px;
              line-height: 1.6;
              margin-bottom: 12px;
            }
            .reasons {
              background: #fff8e1;
              border-left: 4px solid #ffa726;
              padding: 20px;
              margin: 24px 0;
              text-align: left;
            }
            .reasons ul {
              margin-left: 20px;
              margin-top: 12px;
            }
            .reasons li {
              margin-bottom: 8px;
            }
            .button {
              display: inline-block;
              background: #667eea;
              color: white;
              padding: 12px 32px;
              border-radius: 8px;
              text-decoration: none;
              font-weight: 600;
              margin-top: 20px;
              transition: background 0.3s;
            }
            .button:hover {
              background: #5568d3;
            }
            .footer {
              margin-top: 30px;
              padding-top: 20px;
              border-top: 1px solid #eee;
              color: #888;
              font-size: 14px;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="icon">⚠️</div>
            <h1>Verification Failed</h1>
            <p>We couldn't complete your GitHub verification.</p>

            <div class="reasons">
              <p><strong>Common causes:</strong></p>
              <ul>
                <li><strong>Expired authorization link:</strong> The verification request expired (links are valid for 10 minutes)</li>
                <li><strong>Invalid state parameter:</strong> The verification request was not recognized or already used</li>
                <li><strong>GitHub API error:</strong> Temporary issue with GitHub's authentication service</li>
                <li><strong>Already verified:</strong> This authorization request was already completed</li>
              </ul>
            </div>

            <p><strong>What to do next:</strong></p>
            <p style="margin-top: 12px;">Return to Discord and use <strong>/auth verify</strong> to start a new verification process with a fresh authorization link.</p>

            <div class="footer">
              <p>Need help? Contact our support team in Discord.</p>
              <p style="margin-top: 8px;">You can safely close this window.</p>
            </div>
          </div>
        </body>
        </html>
      `);
    }

    // Verification successful!
    const { discordUserId, user, verification } = result;

    logger.info(`GitHub OAuth verification successful for Discord user ${discordUserId} -> GitHub ${user.login}`);

    // Return success page with user information
    return res.status(200).send(`
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Verification Successful</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
          }
          .container {
            background: white;
            border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            padding: 40px;
            max-width: 600px;
            width: 100%;
            text-align: center;
            animation: slideIn 0.5s ease-out;
          }
          @keyframes slideIn {
            from {
              opacity: 0;
              transform: translateY(30px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }
          .icon {
            font-size: 64px;
            margin-bottom: 20px;
            animation: bounce 1s ease-in-out;
          }
          @keyframes bounce {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(-20px); }
          }
          h1 {
            color: #27ae60;
            font-size: 32px;
            margin-bottom: 16px;
          }
          p {
            color: #555;
            font-size: 16px;
            line-height: 1.6;
            margin-bottom: 12px;
          }
          .user-info {
            background: #f8f9fa;
            border-radius: 12px;
            padding: 24px;
            margin: 24px 0;
            display: flex;
            align-items: center;
            text-align: left;
          }
          .avatar {
            width: 80px;
            height: 80px;
            border-radius: 50%;
            margin-right: 20px;
            border: 4px solid #27ae60;
          }
          .user-details {
            flex: 1;
          }
          .user-details h3 {
            color: #24292e;
            font-size: 20px;
            margin-bottom: 8px;
          }
          .user-details p {
            margin: 4px 0;
            font-size: 14px;
          }
          .features {
            background: #e8f5e9;
            border-radius: 12px;
            padding: 20px;
            margin: 24px 0;
            text-align: left;
          }
          .features h3 {
            color: #27ae60;
            margin-bottom: 12px;
            font-size: 18px;
          }
          .features ul {
            list-style: none;
          }
          .features li {
            padding: 8px 0;
            padding-left: 28px;
            position: relative;
          }
          .features li:before {
            content: "✓";
            position: absolute;
            left: 0;
            color: #27ae60;
            font-weight: bold;
            font-size: 18px;
          }
          .next-steps {
            background: #e3f2fd;
            border-radius: 12px;
            padding: 20px;
            margin: 24px 0;
            text-align: left;
          }
          .next-steps h3 {
            color: #1976d2;
            margin-bottom: 12px;
            font-size: 18px;
          }
          .next-steps ol {
            margin-left: 20px;
          }
          .next-steps li {
            margin: 8px 0;
            line-height: 1.5;
          }
          .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #eee;
            color: #888;
            font-size: 14px;
          }
          .close-message {
            background: #fff3cd;
            border-radius: 8px;
            padding: 16px;
            margin-top: 20px;
            font-weight: 600;
            color: #856404;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="icon">✅</div>
          <h1>Verification Successful!</h1>
          <p>Your GitHub account has been successfully linked to your Discord account.</p>

          <div class="user-info">
            <img src="${user.avatar_url}" alt="${user.login}" class="avatar" onerror="this.style.display='none'" />
            <div class="user-details">
              <h3>@${user.login}</h3>
              ${user.name ? `<p><strong>Name:</strong> ${user.name}</p>` : ''}
              ${user.email ? `<p><strong>Email:</strong> ${user.email}</p>` : ''}
              <p><strong>Public Repos:</strong> ${user.public_repos}</p>
              <p><strong>Followers:</strong> ${user.followers} | <strong>Following:</strong> ${user.following}</p>
            </div>
          </div>

          <div class="features">
            <h3>🎉 You now have access to:</h3>
            <ul>
              <li><strong>Enhanced Repository Access</strong> - View your private repositories</li>
              <li><strong>Contributor Verification</strong> - Prove you're a project contributor</li>
              <li><strong>Priority Support</strong> - Get faster help in Discord</li>
              <li><strong>Exclusive Commands</strong> - Access GitHub management features</li>
            </ul>
          </div>

          <div class="next-steps">
            <h3>📋 Next Steps:</h3>
            <ol>
              <li>Return to Discord and check your verification status with <strong>/auth status</strong></li>
              <li>View your GitHub profile with <strong>/auth profile</strong></li>
              <li>List your repositories with <strong>/auth repositories</strong></li>
              <li>Check contributor status with <strong>/auth contributor</strong></li>
            </ol>
          </div>

          <div class="close-message">
            ✨ You can safely close this window and return to Discord!
          </div>

          <div class="footer">
            <p>Verified on ${new Date().toLocaleString()}</p>
            <p style="margin-top: 8px;">You can revoke access anytime using <strong>/auth revoke</strong> in Discord</p>
          </div>
        </div>

        <script>
          // Auto-close after 10 seconds (optional, user may prefer to keep it open)
          setTimeout(() => {
            const msg = document.querySelector('.close-message');
            if (msg) {
              msg.innerHTML = '✨ This window will close automatically in a few seconds...';
            }
          }, 8000);
        </script>
      </body>
      </html>
    `);

  } catch (error) {
    // Unexpected error during the OAuth process
    logger.error('GitHub OAuth callback error:', error);

    return res.status(500).send(`
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Server Error</title>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
            min-height: 100vh;
            display: flex;
            align-items: center;
            justify-content: center;
            padding: 20px;
          }
          .container {
            background: white;
            border-radius: 16px;
            box-shadow: 0 20px 60px rgba(0,0,0,0.3);
            padding: 40px;
            max-width: 600px;
            width: 100%;
            text-align: center;
          }
          .icon {
            font-size: 64px;
            margin-bottom: 20px;
          }
          h1 {
            color: #c0392b;
            font-size: 28px;
            margin-bottom: 16px;
          }
          p {
            color: #555;
            font-size: 16px;
            line-height: 1.6;
            margin-bottom: 12px;
          }
          .error-box {
            background: #ffebee;
            border-left: 4px solid #c0392b;
            padding: 20px;
            margin: 24px 0;
            text-align: left;
          }
          .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #eee;
            color: #888;
            font-size: 14px;
          }
        </style>
      </head>
      <body>
        <div class="container">
          <div class="icon">🔧</div>
          <h1>Server Error</h1>
          <p>An unexpected error occurred while processing your GitHub verification.</p>

          <div class="error-box">
            <p><strong>This is a temporary server-side issue.</strong></p>
            <p style="margin-top: 12px;">Our team has been notified and is working to resolve it.</p>
          </div>

          <p>Please try the following:</p>
          <ul style="text-align: left; display: inline-block; margin: 16px 0;">
            <li>Wait a few minutes and try again</li>
            <li>Start a new verification in Discord with <strong>/auth verify</strong></li>
            <li>Contact support if the issue persists</li>
          </ul>

          <div class="footer">
            <p>Error ID: ${Date.now()}</p>
            <p style="margin-top: 8px;">You can safely close this window.</p>
          </div>
        </div>
      </body>
      </html>
    `);
  }
}));

export default router;
