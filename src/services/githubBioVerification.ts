import axios from 'axios';
import crypto from 'crypto';
import logger from '../utils/logger';

export interface PendingVerification {
  discordId: string;
  githubUsername: string;
  code: string;
  timestamp: Date;
  expiresAt: Date;
}

export interface VerificationResult {
  success: boolean;
  message: string;
  discordId?: string;
  githubUsername?: string;
  verifiedAt?: Date;
}

/**
 * Service for GitHub bio verification
 * Users add a verification code to their GitHub bio to prove account ownership
 */
export class GitHubBioVerificationService {
  private pendingVerifications: Map<string, PendingVerification> = new Map();
  private verifiedUsers: Map<string, { discordId: string; githubUsername: string; verifiedAt: Date }> = new Map();
  private readonly CODE_EXPIRY_MINUTES = 10;
  private readonly CODE_PREFIX = 'LOKUS';

  constructor() {
    // Clean up expired verifications periodically (every 5 minutes)
    setInterval(() => {
      this.cleanupExpiredVerifications();
    }, 5 * 60 * 1000);
  }

  /**
   * Generate a unique verification code for a Discord user
   * Format: LOKUS-ABC123 (prefix + 6 random characters)
   */
  generateVerificationCode(discordId: string): string {
    // Generate 6 random alphanumeric characters
    const randomPart = crypto
      .randomBytes(4)
      .toString('base64')
      .replace(/[^a-zA-Z0-9]/g, '')
      .substring(0, 6)
      .toUpperCase();

    const code = `${this.CODE_PREFIX}-${randomPart}`;

    // Store pending verification
    const expiresAt = new Date(Date.now() + this.CODE_EXPIRY_MINUTES * 60 * 1000);
    const pending: PendingVerification = {
      discordId,
      githubUsername: '', // Will be set when user provides it
      code,
      timestamp: new Date(),
      expiresAt
    };

    this.pendingVerifications.set(discordId, pending);

    logger.info(`Generated verification code for Discord user ${discordId}: ${code}`);

    return code;
  }

  /**
   * Update the GitHub username for a pending verification
   */
  setPendingUsername(discordId: string, githubUsername: string): boolean {
    const pending = this.pendingVerifications.get(discordId);
    if (!pending) {
      return false;
    }

    pending.githubUsername = githubUsername;
    this.pendingVerifications.set(discordId, pending);
    return true;
  }

  /**
   * Check if a user has a pending verification
   */
  hasPendingVerification(discordId: string): boolean {
    const pending = this.pendingVerifications.get(discordId);
    if (!pending) {
      return false;
    }

    // Check if expired
    if (new Date() > pending.expiresAt) {
      this.pendingVerifications.delete(discordId);
      return false;
    }

    return true;
  }

  /**
   * Get pending verification for a Discord user
   */
  getPendingVerification(discordId: string): PendingVerification | null {
    const pending = this.pendingVerifications.get(discordId);
    if (!pending) {
      return null;
    }

    // Check if expired
    if (new Date() > pending.expiresAt) {
      this.pendingVerifications.delete(discordId);
      return null;
    }

    return pending;
  }

  /**
   * Fetch GitHub user profile and check bio for verification code
   */
  async checkBioForCode(githubUsername: string, expectedCode: string): Promise<boolean> {
    try {
      logger.info(`Checking GitHub bio for user ${githubUsername} with code ${expectedCode}`);

      // Fetch GitHub user profile
      const response = await axios.get(`https://api.github.com/users/${githubUsername}`, {
        headers: {
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'Lokus-Discord-Bot'
        }
      });

      if (response.status !== 200) {
        logger.warn(`Failed to fetch GitHub profile for ${githubUsername}: ${response.status}`);
        return false;
      }

      const userData = response.data;
      const bio = userData.bio || '';

      logger.info(`GitHub bio for ${githubUsername}: ${bio}`);

      // Check if bio contains the verification code
      const codeFound = bio.includes(expectedCode);

      if (codeFound) {
        logger.info(`Verification code found in bio for ${githubUsername}`);
      } else {
        logger.info(`Verification code NOT found in bio for ${githubUsername}`);
      }

      return codeFound;
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 404) {
          logger.warn(`GitHub user not found: ${githubUsername}`);
        } else {
          logger.error(`Error fetching GitHub profile for ${githubUsername}:`, error.message);
        }
      } else {
        logger.error(`Unexpected error checking GitHub bio:`, error);
      }
      return false;
    }
  }

  /**
   * Complete the verification process
   * Checks if the code is in the user's GitHub bio and verifies the user
   */
  async verifyUser(discordId: string, githubUsername: string): Promise<VerificationResult> {
    try {
      // Check if user already verified
      if (this.isUserVerified(discordId)) {
        const existing = this.getVerifiedUser(discordId);
        return {
          success: false,
          message: `You are already verified as GitHub user @${existing?.githubUsername}`
        };
      }

      // Check for pending verification
      const pending = this.getPendingVerification(discordId);
      if (!pending) {
        return {
          success: false,
          message: 'No pending verification found. Please start the verification process first with `/github verify-bio <username>`'
        };
      }

      // Check if username matches (if set)
      if (pending.githubUsername && pending.githubUsername !== githubUsername) {
        return {
          success: false,
          message: `Username mismatch. Expected @${pending.githubUsername} but got @${githubUsername}`
        };
      }

      // Check GitHub bio for verification code
      const codeFound = await this.checkBioForCode(githubUsername, pending.code);

      if (!codeFound) {
        return {
          success: false,
          message: `Verification code **${pending.code}** not found in GitHub bio. Please make sure you've added it to your bio at https://github.com/${githubUsername} and try again.`
        };
      }

      // Verification successful
      const verifiedAt = new Date();
      this.verifiedUsers.set(discordId, {
        discordId,
        githubUsername,
        verifiedAt
      });

      // Remove pending verification
      this.pendingVerifications.delete(discordId);

      logger.info(`Successfully verified Discord user ${discordId} as GitHub user ${githubUsername}`);

      return {
        success: true,
        message: `Successfully verified as GitHub user @${githubUsername}!`,
        discordId,
        githubUsername,
        verifiedAt
      };
    } catch (error) {
      logger.error('Error during verification:', error);
      return {
        success: false,
        message: 'An error occurred during verification. Please try again later.'
      };
    }
  }

  /**
   * Check if a Discord user is verified
   */
  isUserVerified(discordId: string): boolean {
    return this.verifiedUsers.has(discordId);
  }

  /**
   * Get verified user information
   */
  getVerifiedUser(discordId: string): { discordId: string; githubUsername: string; verifiedAt: Date } | null {
    return this.verifiedUsers.get(discordId) || null;
  }

  /**
   * Get GitHub username for a verified Discord user
   */
  getGitHubUsername(discordId: string): string | null {
    const verified = this.verifiedUsers.get(discordId);
    return verified ? verified.githubUsername : null;
  }

  /**
   * Revoke verification for a Discord user
   */
  revokeVerification(discordId: string): boolean {
    const hadVerification = this.verifiedUsers.has(discordId);
    if (hadVerification) {
      this.verifiedUsers.delete(discordId);
      logger.info(`Revoked verification for Discord user ${discordId}`);
    }
    return hadVerification;
  }

  /**
   * Cancel pending verification
   */
  cancelPendingVerification(discordId: string): boolean {
    const hadPending = this.pendingVerifications.has(discordId);
    if (hadPending) {
      this.pendingVerifications.delete(discordId);
      logger.info(`Cancelled pending verification for Discord user ${discordId}`);
    }
    return hadPending;
  }

  /**
   * Clean up expired pending verifications
   */
  private cleanupExpiredVerifications(): void {
    const now = new Date();
    let expiredCount = 0;

    for (const [discordId, pending] of this.pendingVerifications.entries()) {
      if (now > pending.expiresAt) {
        this.pendingVerifications.delete(discordId);
        expiredCount++;
      }
    }

    if (expiredCount > 0) {
      logger.info(`Cleaned up ${expiredCount} expired verification(s)`);
    }
  }

  /**
   * Get statistics about verifications
   */
  getStats(): {
    totalVerified: number;
    totalPending: number;
    recentVerifications: number;
  } {
    const now = new Date();
    const last24Hours = new Date(now.getTime() - 24 * 60 * 60 * 1000);

    const recentVerifications = Array.from(this.verifiedUsers.values())
      .filter(v => v.verifiedAt > last24Hours).length;

    return {
      totalVerified: this.verifiedUsers.size,
      totalPending: this.pendingVerifications.size,
      recentVerifications
    };
  }

  /**
   * Get time remaining for a pending verification
   */
  getTimeRemaining(discordId: string): number | null {
    const pending = this.pendingVerifications.get(discordId);
    if (!pending) {
      return null;
    }

    const now = new Date();
    const remaining = pending.expiresAt.getTime() - now.getTime();

    return remaining > 0 ? Math.floor(remaining / 1000 / 60) : 0; // Return minutes
  }

  /**
   * Validate GitHub username format
   */
  isValidGitHubUsername(username: string): boolean {
    // GitHub username requirements:
    // - Only alphanumeric characters or hyphens
    // - Cannot start or end with hyphen
    // - Maximum 39 characters
    const githubUsernameRegex = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
    return githubUsernameRegex.test(username);
  }

  /**
   * Check if GitHub user exists
   */
  async doesGitHubUserExist(username: string): Promise<boolean> {
    try {
      const response = await axios.get(`https://api.github.com/users/${username}`, {
        headers: {
          'Accept': 'application/vnd.github.v3+json',
          'User-Agent': 'Lokus-Discord-Bot'
        }
      });
      return response.status === 200;
    } catch (error) {
      if (axios.isAxiosError(error) && error.response?.status === 404) {
        return false;
      }
      logger.error(`Error checking if GitHub user exists: ${username}`, error);
      return false;
    }
  }
}

// Export singleton instance
export const githubBioVerification = new GitHubBioVerificationService();
