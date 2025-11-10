import axios from 'axios';
import * as crypto from 'crypto';
import Database from 'better-sqlite3';
import * as path from 'path';
import { GitHubOAuthUser } from '../types';
import logger from '../utils/logger';

export interface OAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  scopes: string[];
}

export interface OAuthTokenResponse {
  access_token: string;
  token_type: string;
  scope: string;
  refresh_token?: string;
  expires_in?: number;
}

export interface UserVerification {
  discordUserId: string;
  githubUserId: number;
  githubUsername: string;
  accessToken: string;
  refreshToken?: string;
  expiresAt?: Date;
  verifiedAt: Date;
  permissions: string[];
}

export class GitHubOAuthService {
  private config: OAuthConfig;
  private verifiedUsers: Map<string, UserVerification> = new Map();
  private pendingAuth: Map<string, { discordUserId: string; state: string; timestamp: Date }> = new Map();
  private db: Database.Database;

  constructor() {
    this.config = {
      clientId: process.env.GITHUB_CLIENT_ID || '',
      clientSecret: process.env.GITHUB_CLIENT_SECRET || '',
      redirectUri: process.env.GITHUB_REDIRECT_URI || 'http://localhost:3000/auth/github/callback',
      scopes: ['read:user', 'user:email', 'repo', 'read:org']
    };

    if (!this.config.clientId || !this.config.clientSecret) {
      logger.warn('GitHub OAuth not fully configured. Some features may not work.');
    }

    // Initialize database connection
    const dbPath = path.join(__dirname, '../../bot-data.db');
    this.db = new Database(dbPath);

    // Ensure the github_users table has required columns
    this.initializeDatabase();

    // Load existing verifications from database
    this.loadVerificationsFromDatabase();
  }

  /**
   * Initialize database schema to ensure required columns exist
   */
  private initializeDatabase(): void {
    try {
      // Add missing columns if they don't exist
      const tableInfo = this.db.prepare("PRAGMA table_info(github_users)").all() as any[];
      const existingColumns = tableInfo.map((col: any) => col.name);

      if (!existingColumns.includes('github_id')) {
        this.db.exec('ALTER TABLE github_users ADD COLUMN github_id INTEGER');
        logger.info('Added github_id column to github_users table');
      }

      if (!existingColumns.includes('access_token')) {
        this.db.exec('ALTER TABLE github_users ADD COLUMN access_token TEXT');
        logger.info('Added access_token column to github_users table');
      }

      if (!existingColumns.includes('refresh_token')) {
        this.db.exec('ALTER TABLE github_users ADD COLUMN refresh_token TEXT');
        logger.info('Added refresh_token column to github_users table');
      }

      if (!existingColumns.includes('token_expires_at')) {
        this.db.exec('ALTER TABLE github_users ADD COLUMN token_expires_at INTEGER');
        logger.info('Added token_expires_at column to github_users table');
      }

      if (!existingColumns.includes('permissions')) {
        this.db.exec('ALTER TABLE github_users ADD COLUMN permissions TEXT');
        logger.info('Added permissions column to github_users table');
      }

      if (!existingColumns.includes('verified_at')) {
        this.db.exec('ALTER TABLE github_users ADD COLUMN verified_at INTEGER');
        logger.info('Added verified_at column to github_users table');
      }

      logger.info('Database schema initialized successfully');
    } catch (error) {
      logger.error('Error initializing database schema:', error);
    }
  }

  /**
   * Save user verification to database
   */
  private saveVerificationToDatabase(
    discordId: string,
    githubUsername: string,
    githubId: number,
    accessToken: string,
    refreshToken?: string,
    expiresAt?: Date,
    permissions?: string[]
  ): void {
    try {
      // Encrypt access token (simple base64 encoding for now, consider using crypto for production)
      const encryptedToken = Buffer.from(accessToken).toString('base64');
      const encryptedRefreshToken = refreshToken ? Buffer.from(refreshToken).toString('base64') : null;

      const stmt = this.db.prepare(`
        INSERT OR REPLACE INTO github_users (
          discord_id,
          github_username,
          github_id,
          access_token,
          refresh_token,
          token_expires_at,
          permissions,
          verified,
          verified_at,
          linked_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        discordId,
        githubUsername,
        githubId,
        encryptedToken,
        encryptedRefreshToken,
        expiresAt ? expiresAt.getTime() : null,
        permissions ? JSON.stringify(permissions) : null,
        1, // verified = true
        Date.now(),
        Date.now()
      );

      logger.info(`Saved verification to database: Discord ${discordId} -> GitHub ${githubUsername}`);
    } catch (error) {
      logger.error('Error saving verification to database:', error);
      throw error;
    }
  }

  /**
   * Load all verified users from database on startup
   */
  private loadVerificationsFromDatabase(): void {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM github_users WHERE verified = 1
      `);

      const users = stmt.all() as any[];

      for (const user of users) {
        try {
          // Decrypt access token
          const accessToken = Buffer.from(user.access_token || '', 'base64').toString('utf-8');
          const refreshToken = user.refresh_token ? Buffer.from(user.refresh_token, 'base64').toString('utf-8') : undefined;

          const verification: UserVerification = {
            discordUserId: user.discord_id,
            githubUserId: user.github_id,
            githubUsername: user.github_username,
            accessToken: accessToken,
            refreshToken: refreshToken,
            expiresAt: user.token_expires_at ? new Date(user.token_expires_at) : undefined,
            verifiedAt: new Date(user.verified_at || user.linked_at),
            permissions: user.permissions ? JSON.parse(user.permissions) : []
          };

          this.verifiedUsers.set(user.discord_id, verification);
        } catch (error) {
          logger.error(`Error loading verification for Discord user ${user.discord_id}:`, error);
        }
      }

      logger.info(`Loaded ${this.verifiedUsers.size} verified users from database`);
    } catch (error) {
      logger.error('Error loading verifications from database:', error);
    }
  }

  /**
   * Revoke verification and mark as unverified in database
   */
  private revokeVerificationInDatabase(discordId: string): void {
    try {
      const stmt = this.db.prepare(`
        UPDATE github_users
        SET verified = 0, access_token = NULL, refresh_token = NULL
        WHERE discord_id = ?
      `);

      stmt.run(discordId);

      logger.info(`Revoked verification in database for Discord user ${discordId}`);
    } catch (error) {
      logger.error('Error revoking verification in database:', error);
    }
  }

  /**
   * Generate OAuth authorization URL for Discord user
   */
  generateAuthUrl(discordUserId: string): string {
    const state = this.generateState();
    const authData = {
      discordUserId,
      state,
      timestamp: new Date()
    };

    this.pendingAuth.set(state, authData);

    // Clean up old pending auth entries (older than 10 minutes)
    this.cleanupPendingAuth();

    const params = new URLSearchParams({
      client_id: this.config.clientId,
      redirect_uri: this.config.redirectUri,
      scope: this.config.scopes.join(' '),
      state: state,
      allow_signup: 'true'
    });

    return `https://github.com/login/oauth/authorize?${params.toString()}`;
  }

  /**
   * Exchange authorization code for access token
   */
  async exchangeCodeForToken(code: string, state: string): Promise<{ discordUserId: string; user: GitHubOAuthUser; verification: UserVerification } | null> {
    try {
      // Verify state parameter
      const pendingAuth = this.pendingAuth.get(state);
      if (!pendingAuth) {
        logger.warn(`Invalid or expired OAuth state: ${state}`);
        return null;
      }

      // Check if auth is not too old (10 minutes)
      const timeDiff = Date.now() - pendingAuth.timestamp.getTime();
      if (timeDiff > 10 * 60 * 1000) {
        this.pendingAuth.delete(state);
        logger.warn(`Expired OAuth state: ${state}`);
        return null;
      }

      // Exchange code for token
      const tokenResponse = await this.getAccessToken(code);
      if (!tokenResponse) {
        return null;
      }

      // Get user information
      const githubUser = await this.getUserInfo(tokenResponse.access_token);
      if (!githubUser) {
        return null;
      }

      // Create verification record
      const verification: UserVerification = {
        discordUserId: pendingAuth.discordUserId,
        githubUserId: githubUser.id,
        githubUsername: githubUser.login,
        accessToken: tokenResponse.access_token,
        refreshToken: tokenResponse.refresh_token,
        expiresAt: tokenResponse.expires_in ? new Date(Date.now() + tokenResponse.expires_in * 1000) : undefined,
        verifiedAt: new Date(),
        permissions: this.parseScopes(tokenResponse.scope)
      };

      // Store verification in memory
      this.verifiedUsers.set(pendingAuth.discordUserId, verification);

      // Save to database
      this.saveVerificationToDatabase(
        pendingAuth.discordUserId,
        githubUser.login,
        githubUser.id,
        tokenResponse.access_token,
        tokenResponse.refresh_token,
        verification.expiresAt,
        verification.permissions
      );

      this.pendingAuth.delete(state);

      logger.info(`User verified: Discord ${pendingAuth.discordUserId} -> GitHub ${githubUser.login}`);

      return {
        discordUserId: pendingAuth.discordUserId,
        user: githubUser,
        verification
      };
    } catch (error) {
      logger.error('Error exchanging OAuth code for token:', error);
      return null;
    }
  }

  /**
   * Get access token from GitHub
   */
  private async getAccessToken(code: string): Promise<OAuthTokenResponse | null> {
    try {
      const response = await axios.post('https://github.com/login/oauth/access_token', {
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        code: code,
        redirect_uri: this.config.redirectUri
      }, {
        headers: {
          'Accept': 'application/json'
        }
      });

      if (response.data.error) {
        logger.error('GitHub OAuth error:', response.data);
        return null;
      }

      return response.data;
    } catch (error) {
      logger.error('Error getting access token from GitHub:', error);
      return null;
    }
  }

  /**
   * Get GitHub user information
   */
  private async getUserInfo(accessToken: string): Promise<GitHubOAuthUser | null> {
    try {
      const [userResponse, emailResponse] = await Promise.all([
        axios.get('https://api.github.com/user', {
          headers: {
            'Authorization': `token ${accessToken}`,
            'Accept': 'application/vnd.github.v3+json'
          }
        }),
        axios.get('https://api.github.com/user/emails', {
          headers: {
            'Authorization': `token ${accessToken}`,
            'Accept': 'application/vnd.github.v3+json'
          }
        })
      ]);

      const user = userResponse.data;
      const emails = emailResponse.data;

      // Find primary email
      const primaryEmail = emails.find((email: any) => email.primary)?.email || user.email || '';

      return {
        id: user.id,
        login: user.login,
        name: user.name || '',
        email: primaryEmail,
        avatar_url: user.avatar_url,
        html_url: user.html_url,
        company: user.company,
        location: user.location,
        bio: user.bio,
        public_repos: user.public_repos,
        followers: user.followers,
        following: user.following,
        created_at: user.created_at
      };
    } catch (error) {
      logger.error('Error getting GitHub user info:', error);
      return null;
    }
  }

  /**
   * Check if Discord user is verified with GitHub
   */
  isUserVerified(discordUserId: string): boolean {
    const verification = this.verifiedUsers.get(discordUserId);
    if (!verification) return false;

    // Check if token is expired
    if (verification.expiresAt && verification.expiresAt < new Date()) {
      return false;
    }

    return true;
  }

  /**
   * Get verification info for Discord user
   */
  getUserVerification(discordUserId: string): UserVerification | null {
    return this.verifiedUsers.get(discordUserId) || null;
  }

  /**
   * Get GitHub user info for verified Discord user
   */
  async getVerifiedGitHubUser(discordUserId: string): Promise<GitHubOAuthUser | null> {
    const verification = this.getUserVerification(discordUserId);
    if (!verification || !this.isUserVerified(discordUserId)) {
      return null;
    }

    return await this.getUserInfo(verification.accessToken);
  }

  /**
   * Revoke verification for Discord user
   */
  async revokeVerification(discordUserId: string): Promise<boolean> {
    const verification = this.verifiedUsers.get(discordUserId);
    if (!verification) return false;

    try {
      // Revoke GitHub token
      await axios.delete(`https://api.github.com/applications/${this.config.clientId}/token`, {
        auth: {
          username: this.config.clientId,
          password: this.config.clientSecret
        },
        data: {
          access_token: verification.accessToken
        },
        headers: {
          'Accept': 'application/vnd.github.v3+json'
        }
      });

      // Remove from local storage
      this.verifiedUsers.delete(discordUserId);

      // Update database
      this.revokeVerificationInDatabase(discordUserId);

      logger.info(`Revoked verification for Discord user ${discordUserId}`);
      return true;
    } catch (error) {
      logger.error('Error revoking GitHub token:', error);
      // Still remove from local storage and database even if GitHub revocation failed
      this.verifiedUsers.delete(discordUserId);
      this.revokeVerificationInDatabase(discordUserId);
      return false;
    }
  }

  /**
   * Check if user has specific GitHub permissions
   */
  hasPermission(discordUserId: string, permission: string): boolean {
    const verification = this.getUserVerification(discordUserId);
    if (!verification || !this.isUserVerified(discordUserId)) {
      return false;
    }

    return verification.permissions.includes(permission);
  }

  /**
   * Get user's GitHub repositories (if they have repo access)
   */
  async getUserRepositories(discordUserId: string, type: 'all' | 'owner' | 'member' = 'owner'): Promise<any[] | null> {
    const verification = this.getUserVerification(discordUserId);
    if (!verification || !this.isUserVerified(discordUserId)) {
      return null;
    }

    if (!this.hasPermission(discordUserId, 'repo')) {
      return null;
    }

    try {
      const response = await axios.get('https://api.github.com/user/repos', {
        headers: {
          'Authorization': `token ${verification.accessToken}`,
          'Accept': 'application/vnd.github.v3+json'
        },
        params: {
          type: type,
          sort: 'updated',
          per_page: 50
        }
      });

      return response.data;
    } catch (error) {
      logger.error('Error fetching user repositories:', error);
      return null;
    }
  }

  /**
   * Check if user is a contributor to specific repository
   */
  async isRepositoryContributor(discordUserId: string, owner: string, repo: string): Promise<boolean> {
    const verification = this.getUserVerification(discordUserId);
    if (!verification || !this.isUserVerified(discordUserId)) {
      return false;
    }

    try {
      // Check if user is a collaborator
      const response = await axios.get(`https://api.github.com/repos/${owner}/${repo}/collaborators/${verification.githubUsername}`, {
        headers: {
          'Authorization': `token ${verification.accessToken}`,
          'Accept': 'application/vnd.github.v3+json'
        }
      });

      return response.status === 204;
    } catch (error) {
      // 404 means user is not a collaborator
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return false;
      }
      logger.error('Error checking repository contributor status:', error);
      return false;
    }
  }

  /**
   * Get verification statistics
   */
  getVerificationStats(): {
    totalVerified: number;
    recentVerifications: number;
    pendingAuths: number;
  } {
    const now = new Date();
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const recentVerifications = Array.from(this.verifiedUsers.values())
      .filter(v => v.verifiedAt > last24Hours).length;

    return {
      totalVerified: this.verifiedUsers.size,
      recentVerifications,
      pendingAuths: this.pendingAuth.size
    };
  }

  /**
   * Generate cryptographically secure state parameter
   */
  private generateState(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Parse OAuth scopes from response
   */
  private parseScopes(scopeString: string): string[] {
    return scopeString ? scopeString.split(',').map(s => s.trim()) : [];
  }

  /**
   * Clean up expired pending auth entries
   */
  private cleanupPendingAuth(): void {
    const now = new Date();
    const expiry = 10 * 60 * 1000; // 10 minutes

    for (const [state, auth] of this.pendingAuth.entries()) {
      if (now.getTime() - auth.timestamp.getTime() > expiry) {
        this.pendingAuth.delete(state);
      }
    }
  }

  /**
   * Refresh access token if possible
   */
  async refreshAccessToken(discordUserId: string): Promise<boolean> {
    const verification = this.getUserVerification(discordUserId);
    if (!verification || !verification.refreshToken) {
      return false;
    }

    try {
      const response = await axios.post('https://github.com/login/oauth/access_token', {
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        refresh_token: verification.refreshToken,
        grant_type: 'refresh_token'
      }, {
        headers: {
          'Accept': 'application/json'
        }
      });

      if (response.data.access_token) {
        verification.accessToken = response.data.access_token;
        if (response.data.refresh_token) {
          verification.refreshToken = response.data.refresh_token;
        }
        if (response.data.expires_in) {
          verification.expiresAt = new Date(Date.now() + response.data.expires_in * 1000);
        }

        // Update in-memory verification
        this.verifiedUsers.set(discordUserId, verification);

        // Update database with new token
        this.saveVerificationToDatabase(
          discordUserId,
          verification.githubUsername,
          verification.githubUserId,
          verification.accessToken,
          verification.refreshToken,
          verification.expiresAt,
          verification.permissions
        );

        return true;
      }

      return false;
    } catch (error) {
      logger.error('Error refreshing access token:', error);
      return false;
    }
  }

  /**
   * Check if OAuth is properly configured
   */
  isConfigured(): boolean {
    return !!(this.config.clientId && this.config.clientSecret);
  }
}