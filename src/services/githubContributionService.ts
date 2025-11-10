import { Octokit } from '@octokit/rest';
import Database from 'better-sqlite3';
import * as path from 'path';
import logger from '../utils/logger';
import { config } from '../utils/config';

// ═══════════════════════════════════════════════════════════
// TYPES & INTERFACES
// ═══════════════════════════════════════════════════════════

interface GitHubUser {
  discord_id: string;
  github_username: string;
  verified: number;
  linked_at: number;
}

interface GitHubStats {
  discord_id: string;
  total_commits: number;
  total_prs: number;
  total_issues: number;
  total_reviews: number;
  lines_added: number;
  lines_deleted: number;
  last_synced: number;
}

interface GitHubContribution {
  id?: number;
  discord_id: string;
  type: 'commit' | 'pr_opened' | 'pr_merged' | 'issue' | 'review';
  repo: string;
  title: string;
  url: string;
  additions: number;
  deletions: number;
  xp_awarded: number;
  created_at: number;
  contribution_id: string; // Unique identifier to prevent duplicates
}

interface ContributionStreak {
  discord_id: string;
  current_streak: number;
  longest_streak: number;
  last_contribution_date: number;
}

interface SyncResult {
  success: boolean;
  message: string;
  contributions_added: number;
  xp_earned: XPBreakdown;
  error?: string;
}

interface XPBreakdown {
  commits: number;
  prs_opened: number;
  prs_merged: number;
  issues: number;
  reviews: number;
  total: number;
}

interface LeaderboardEntry {
  discord_id: string;
  github_username: string;
  total_commits: number;
  total_prs: number;
  total_issues: number;
  total_reviews: number;
  lines_added: number;
  lines_deleted: number;
  total_contributions: number;
  last_synced: number;
}

// ═══════════════════════════════════════════════════════════
// GITHUB CONTRIBUTION SERVICE
// ═══════════════════════════════════════════════════════════

export class GitHubContributionService {
  private octokit: Octokit | null = null;
  private db: Database.Database;
  private isEnabled: boolean = false;

  // XP Awards Configuration
  private readonly XP_AWARDS = {
    COMMIT: 20,
    PR_OPENED: 50,
    PR_MERGED: 150,
    ISSUE: 50,
    REVIEW: 75,
  };

  // Repository configuration
  private readonly REPO_OWNER = 'lokus-ai';
  private readonly REPO_NAME = 'lokus';

  constructor(dbPath?: string) {
    // Initialize database connection
    const finalDbPath = dbPath || path.join(__dirname, '../../bot-data.db');
    this.db = new Database(finalDbPath);

    // Initialize GitHub API client
    if (config.githubToken) {
      this.octokit = new Octokit({
        auth: config.githubToken,
        throttle: {
          onRateLimit: (retryAfter: number, options: any) => {
            logger.warn(`GitHub rate limit hit. Retry after ${retryAfter}s for ${options.method} ${options.url}`);
            // Retry once
            if (options.request.retryCount === 0) {
              logger.info('Retrying after rate limit...');
              return true;
            }
            return false;
          },
          onAbuseLimit: (retryAfter: number, options: any) => {
            logger.error(`GitHub abuse detection triggered for ${options.method} ${options.url}`);
            return false;
          },
        },
      });
      this.isEnabled = true;
      logger.info('GitHub Contribution Service initialized');
    } else {
      logger.warn('GitHub Contribution Service disabled - no GitHub token provided');
    }
  }

  // ═══════════════════════════════════════════════════════════
  // MAIN SYNC FUNCTION
  // ═══════════════════════════════════════════════════════════

  async syncUserContributions(discordId: string): Promise<SyncResult> {
    if (!this.isEnabled || !this.octokit) {
      return {
        success: false,
        message: 'GitHub service is not available',
        contributions_added: 0,
        xp_earned: this.emptyXPBreakdown(),
        error: 'GitHub token not configured',
      };
    }

    try {
      // Get GitHub username from database
      const githubUser = this.db.prepare('SELECT * FROM github_users WHERE discord_id = ? AND verified = 1').get(discordId) as GitHubUser | undefined;

      if (!githubUser) {
        return {
          success: false,
          message: 'No verified GitHub account linked',
          contributions_added: 0,
          xp_earned: this.emptyXPBreakdown(),
          error: 'User has not linked a verified GitHub account',
        };
      }

      const githubUsername = githubUser.github_username;
      logger.info(`Syncing contributions for ${githubUsername} (Discord: ${discordId})`);

      // Fetch contributions from GitHub
      const [commits, prs, issues, reviews] = await Promise.all([
        this.fetchUserCommits(githubUsername),
        this.fetchUserPRs(githubUsername),
        this.fetchUserIssues(githubUsername),
        this.fetchUserReviews(githubUsername),
      ]);

      // Process and store contributions
      let contributionsAdded = 0;
      const xpBreakdown: XPBreakdown = {
        commits: 0,
        prs_opened: 0,
        prs_merged: 0,
        issues: 0,
        reviews: 0,
        total: 0,
      };

      // Process commits
      for (const commit of commits) {
        const added = await this.addContribution({
          discord_id: discordId,
          type: 'commit',
          repo: `${this.REPO_OWNER}/${this.REPO_NAME}`,
          title: commit.message,
          url: commit.url,
          additions: commit.additions || 0,
          deletions: commit.deletions || 0,
          xp_awarded: this.XP_AWARDS.COMMIT,
          created_at: new Date(commit.date).getTime(),
          contribution_id: `commit-${commit.sha}`,
        });

        if (added) {
          contributionsAdded++;
          xpBreakdown.commits += this.XP_AWARDS.COMMIT;
        }
      }

      // Process PRs
      for (const pr of prs) {
        // PR opened
        const openedAdded = await this.addContribution({
          discord_id: discordId,
          type: 'pr_opened',
          repo: `${this.REPO_OWNER}/${this.REPO_NAME}`,
          title: pr.title,
          url: pr.url,
          additions: pr.additions || 0,
          deletions: pr.deletions || 0,
          xp_awarded: this.XP_AWARDS.PR_OPENED,
          created_at: new Date(pr.created_at).getTime(),
          contribution_id: `pr-opened-${pr.number}`,
        });

        if (openedAdded) {
          contributionsAdded++;
          xpBreakdown.prs_opened += this.XP_AWARDS.PR_OPENED;
        }

        // PR merged (if applicable)
        if (pr.merged_at) {
          const mergedAdded = await this.addContribution({
            discord_id: discordId,
            type: 'pr_merged',
            repo: `${this.REPO_OWNER}/${this.REPO_NAME}`,
            title: pr.title,
            url: pr.url,
            additions: pr.additions || 0,
            deletions: pr.deletions || 0,
            xp_awarded: this.XP_AWARDS.PR_MERGED,
            created_at: new Date(pr.merged_at).getTime(),
            contribution_id: `pr-merged-${pr.number}`,
          });

          if (mergedAdded) {
            contributionsAdded++;
            xpBreakdown.prs_merged += this.XP_AWARDS.PR_MERGED;
          }
        }
      }

      // Process issues
      for (const issue of issues) {
        const added = await this.addContribution({
          discord_id: discordId,
          type: 'issue',
          repo: `${this.REPO_OWNER}/${this.REPO_NAME}`,
          title: issue.title,
          url: issue.url,
          additions: 0,
          deletions: 0,
          xp_awarded: this.XP_AWARDS.ISSUE,
          created_at: new Date(issue.created_at).getTime(),
          contribution_id: `issue-${issue.number}`,
        });

        if (added) {
          contributionsAdded++;
          xpBreakdown.issues += this.XP_AWARDS.ISSUE;
        }
      }

      // Process reviews
      for (const review of reviews) {
        const added = await this.addContribution({
          discord_id: discordId,
          type: 'review',
          repo: `${this.REPO_OWNER}/${this.REPO_NAME}`,
          title: `Review on PR #${review.pr_number}`,
          url: review.url,
          additions: 0,
          deletions: 0,
          xp_awarded: this.XP_AWARDS.REVIEW,
          created_at: new Date(review.submitted_at).getTime(),
          contribution_id: `review-${review.id}`,
        });

        if (added) {
          contributionsAdded++;
          xpBreakdown.reviews += this.XP_AWARDS.REVIEW;
        }
      }

      xpBreakdown.total = Object.values(xpBreakdown).reduce((a, b) => a + b, 0) - xpBreakdown.total;

      // Update aggregated stats
      await this.updateGitHubStats(discordId);

      // Update streak
      await this.calculateStreak(discordId);

      logger.info(`Sync completed for ${githubUsername}: ${contributionsAdded} new contributions, ${xpBreakdown.total} XP earned`);

      return {
        success: true,
        message: `Successfully synced ${contributionsAdded} new contributions`,
        contributions_added: contributionsAdded,
        xp_earned: xpBreakdown,
      };

    } catch (error: any) {
      logger.error('Error syncing contributions:', error);

      // Handle rate limit errors specifically
      if (error.status === 403 && error.message?.includes('rate limit')) {
        return {
          success: false,
          message: 'GitHub API rate limit exceeded. Please try again later.',
          contributions_added: 0,
          xp_earned: this.emptyXPBreakdown(),
          error: 'Rate limit exceeded',
        };
      }

      return {
        success: false,
        message: 'Failed to sync contributions',
        contributions_added: 0,
        xp_earned: this.emptyXPBreakdown(),
        error: error.message || 'Unknown error',
      };
    }
  }

  // ═══════════════════════════════════════════════════════════
  // FETCH METHODS
  // ═══════════════════════════════════════════════════════════

  async fetchUserCommits(githubUsername: string): Promise<any[]> {
    if (!this.octokit) throw new Error('GitHub client not initialized');

    try {
      const response = await this.octokit.rest.repos.listCommits({
        owner: this.REPO_OWNER,
        repo: this.REPO_NAME,
        author: githubUsername,
        per_page: 100,
        since: this.getDateThreeMonthsAgo(),
      });

      const commits = [];

      for (const commit of response.data) {
        // Get commit details to get additions/deletions
        const detailResponse = await this.octokit.rest.repos.getCommit({
          owner: this.REPO_OWNER,
          repo: this.REPO_NAME,
          ref: commit.sha,
        });

        commits.push({
          sha: commit.sha,
          message: commit.commit.message.split('\n')[0], // First line only
          url: commit.html_url,
          date: commit.commit.author?.date || commit.commit.committer?.date || new Date().toISOString(),
          additions: detailResponse.data.stats?.additions || 0,
          deletions: detailResponse.data.stats?.deletions || 0,
        });
      }

      logger.info(`Fetched ${commits.length} commits for ${githubUsername}`);
      return commits;

    } catch (error: any) {
      if (error.status === 404) {
        logger.warn(`User ${githubUsername} not found or no commits in repo`);
        return [];
      }
      logger.error(`Error fetching commits for ${githubUsername}:`, error);
      throw error;
    }
  }

  async fetchUserPRs(githubUsername: string): Promise<any[]> {
    if (!this.octokit) throw new Error('GitHub client not initialized');

    try {
      // Search for PRs by author
      const searchQuery = `repo:${this.REPO_OWNER}/${this.REPO_NAME} is:pr author:${githubUsername}`;

      const response = await this.octokit.rest.search.issuesAndPullRequests({
        q: searchQuery,
        sort: 'created',
        order: 'desc',
        per_page: 100,
      });

      const prs = [];

      for (const pr of response.data.items) {
        // Get PR details for additions/deletions
        const prDetail = await this.octokit.rest.pulls.get({
          owner: this.REPO_OWNER,
          repo: this.REPO_NAME,
          pull_number: pr.number,
        });

        prs.push({
          number: pr.number,
          title: pr.title,
          url: pr.html_url,
          state: pr.state,
          created_at: pr.created_at,
          merged_at: prDetail.data.merged_at,
          additions: prDetail.data.additions || 0,
          deletions: prDetail.data.deletions || 0,
        });
      }

      logger.info(`Fetched ${prs.length} PRs for ${githubUsername}`);
      return prs;

    } catch (error: any) {
      logger.error(`Error fetching PRs for ${githubUsername}:`, error);
      throw error;
    }
  }

  async fetchUserIssues(githubUsername: string): Promise<any[]> {
    if (!this.octokit) throw new Error('GitHub client not initialized');

    try {
      // Search for issues by author
      const searchQuery = `repo:${this.REPO_OWNER}/${this.REPO_NAME} is:issue author:${githubUsername}`;

      const response = await this.octokit.rest.search.issuesAndPullRequests({
        q: searchQuery,
        sort: 'created',
        order: 'desc',
        per_page: 100,
      });

      const issues = response.data.items
        .filter(item => !item.pull_request) // Ensure it's not a PR
        .map(issue => ({
          number: issue.number,
          title: issue.title,
          url: issue.html_url,
          state: issue.state,
          created_at: issue.created_at,
        }));

      logger.info(`Fetched ${issues.length} issues for ${githubUsername}`);
      return issues;

    } catch (error: any) {
      logger.error(`Error fetching issues for ${githubUsername}:`, error);
      throw error;
    }
  }

  async fetchUserReviews(githubUsername: string): Promise<any[]> {
    if (!this.octokit) throw new Error('GitHub client not initialized');

    try {
      // Get all PRs in the repo (recent ones)
      const prsResponse = await this.octokit.rest.pulls.list({
        owner: this.REPO_OWNER,
        repo: this.REPO_NAME,
        state: 'all',
        per_page: 100,
        sort: 'updated',
        direction: 'desc',
      });

      const reviews = [];

      // Check each PR for reviews by this user
      for (const pr of prsResponse.data) {
        try {
          const reviewsResponse = await this.octokit.rest.pulls.listReviews({
            owner: this.REPO_OWNER,
            repo: this.REPO_NAME,
            pull_number: pr.number,
          });

          const userReviews = reviewsResponse.data.filter(
            review => review.user?.login === githubUsername
          );

          for (const review of userReviews) {
            reviews.push({
              id: review.id,
              pr_number: pr.number,
              url: review.html_url,
              state: review.state,
              submitted_at: review.submitted_at || new Date().toISOString(),
            });
          }
        } catch (err: any) {
          // Skip PRs we can't access
          if (err.status !== 404) {
            logger.warn(`Error fetching reviews for PR #${pr.number}:`, err.message);
          }
        }
      }

      logger.info(`Fetched ${reviews.length} reviews for ${githubUsername}`);
      return reviews;

    } catch (error: any) {
      logger.error(`Error fetching reviews for ${githubUsername}:`, error);
      throw error;
    }
  }

  // ═══════════════════════════════════════════════════════════
  // DATABASE OPERATIONS
  // ═══════════════════════════════════════════════════════════

  private async addContribution(contribution: GitHubContribution): Promise<boolean> {
    try {
      // Check if contribution already exists (prevent duplicates)
      const existing = this.db.prepare(
        'SELECT id FROM github_contributions WHERE discord_id = ? AND contribution_id = ?'
      ).get(contribution.discord_id, contribution.contribution_id);

      if (existing) {
        return false; // Already exists
      }

      // Insert new contribution
      this.db.prepare(`
        INSERT INTO github_contributions (
          discord_id, type, repo, title, url, additions, deletions, xp_awarded, created_at, contribution_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        contribution.discord_id,
        contribution.type,
        contribution.repo,
        contribution.title,
        contribution.url,
        contribution.additions,
        contribution.deletions,
        contribution.xp_awarded,
        contribution.created_at,
        contribution.contribution_id
      );

      return true;

    } catch (error: any) {
      logger.error('Error adding contribution:', error);
      return false;
    }
  }

  private async updateGitHubStats(discordId: string): Promise<void> {
    try {
      // Count contributions by type
      const stats = this.db.prepare(`
        SELECT
          SUM(CASE WHEN type = 'commit' THEN 1 ELSE 0 END) as total_commits,
          SUM(CASE WHEN type IN ('pr_opened', 'pr_merged') THEN 1 ELSE 0 END) as total_prs,
          SUM(CASE WHEN type = 'issue' THEN 1 ELSE 0 END) as total_issues,
          SUM(CASE WHEN type = 'review' THEN 1 ELSE 0 END) as total_reviews,
          SUM(additions) as lines_added,
          SUM(deletions) as lines_deleted
        FROM github_contributions
        WHERE discord_id = ?
      `).get(discordId) as any;

      // Update or insert stats
      this.db.prepare(`
        INSERT INTO github_stats (
          discord_id, total_commits, total_prs, total_issues, total_reviews,
          lines_added, lines_deleted, last_synced
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(discord_id) DO UPDATE SET
          total_commits = excluded.total_commits,
          total_prs = excluded.total_prs,
          total_issues = excluded.total_issues,
          total_reviews = excluded.total_reviews,
          lines_added = excluded.lines_added,
          lines_deleted = excluded.lines_deleted,
          last_synced = excluded.last_synced
      `).run(
        discordId,
        stats.total_commits || 0,
        stats.total_prs || 0,
        stats.total_issues || 0,
        stats.total_reviews || 0,
        stats.lines_added || 0,
        stats.lines_deleted || 0,
        Date.now()
      );

      logger.info(`Updated GitHub stats for Discord ID: ${discordId}`);

    } catch (error: any) {
      logger.error('Error updating GitHub stats:', error);
      throw error;
    }
  }

  async calculateStreak(discordId: string): Promise<void> {
    try {
      // Get all contribution dates for this user
      const contributions = this.db.prepare(`
        SELECT DISTINCT DATE(created_at / 1000, 'unixepoch', 'start of day') as contribution_date
        FROM github_contributions
        WHERE discord_id = ?
        ORDER BY contribution_date DESC
      `).all(discordId) as Array<{ contribution_date: string }>;

      if (contributions.length === 0) {
        // No contributions, reset streak
        this.db.prepare(`
          INSERT INTO contribution_streaks (discord_id, current_streak, longest_streak, last_contribution_date)
          VALUES (?, 0, 0, 0)
          ON CONFLICT(discord_id) DO UPDATE SET
            current_streak = 0,
            last_contribution_date = 0
        `).run(discordId);
        return;
      }

      // Calculate current streak
      let currentStreak = 0;
      let longestStreak = 0;
      let tempStreak = 1;
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const lastContributionDate = new Date(contributions[0].contribution_date);
      const daysSinceLastContribution = Math.floor((today.getTime() - lastContributionDate.getTime()) / (1000 * 60 * 60 * 24));

      // Check if streak is still active (contribution today or yesterday)
      if (daysSinceLastContribution <= 1) {
        currentStreak = 1;

        // Count consecutive days
        for (let i = 1; i < contributions.length; i++) {
          const currentDate = new Date(contributions[i - 1].contribution_date);
          const prevDate = new Date(contributions[i].contribution_date);
          const daysDiff = Math.floor((currentDate.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24));

          if (daysDiff === 1) {
            currentStreak++;
            tempStreak++;
          } else {
            longestStreak = Math.max(longestStreak, tempStreak);
            tempStreak = 1;
          }
        }
      }

      longestStreak = Math.max(longestStreak, currentStreak, tempStreak);

      // Update streak in database
      this.db.prepare(`
        INSERT INTO contribution_streaks (
          discord_id, current_streak, longest_streak, last_contribution_date
        ) VALUES (?, ?, ?, ?)
        ON CONFLICT(discord_id) DO UPDATE SET
          current_streak = excluded.current_streak,
          longest_streak = CASE
            WHEN excluded.longest_streak > longest_streak THEN excluded.longest_streak
            ELSE longest_streak
          END,
          last_contribution_date = excluded.last_contribution_date
      `).run(
        discordId,
        currentStreak,
        longestStreak,
        lastContributionDate.getTime()
      );

      logger.info(`Updated streak for Discord ID ${discordId}: Current: ${currentStreak}, Longest: ${longestStreak}`);

    } catch (error: any) {
      logger.error('Error calculating streak:', error);
      throw error;
    }
  }

  // ═══════════════════════════════════════════════════════════
  // QUERY METHODS
  // ═══════════════════════════════════════════════════════════

  async getContributionStats(discordId: string): Promise<GitHubStats | null> {
    try {
      const stats = this.db.prepare('SELECT * FROM github_stats WHERE discord_id = ?').get(discordId) as GitHubStats | undefined;
      return stats || null;
    } catch (error: any) {
      logger.error('Error getting contribution stats:', error);
      return null;
    }
  }

  async getAllContributors(): Promise<LeaderboardEntry[]> {
    try {
      const contributors = this.db.prepare(`
        SELECT
          gs.discord_id,
          gu.github_username,
          gs.total_commits,
          gs.total_prs,
          gs.total_issues,
          gs.total_reviews,
          gs.lines_added,
          gs.lines_deleted,
          gs.last_synced,
          (gs.total_commits + gs.total_prs + gs.total_issues + gs.total_reviews) as total_contributions
        FROM github_stats gs
        INNER JOIN github_users gu ON gs.discord_id = gu.discord_id
        WHERE gu.verified = 1
        ORDER BY total_contributions DESC
      `).all() as LeaderboardEntry[];

      return contributors;
    } catch (error: any) {
      logger.error('Error getting all contributors:', error);
      return [];
    }
  }

  async getUserStreak(discordId: string): Promise<ContributionStreak | null> {
    try {
      const streak = this.db.prepare('SELECT * FROM contribution_streaks WHERE discord_id = ?').get(discordId) as ContributionStreak | undefined;
      return streak || null;
    } catch (error: any) {
      logger.error('Error getting user streak:', error);
      return null;
    }
  }

  async getRecentContributions(discordId: string, limit: number = 10): Promise<GitHubContribution[]> {
    try {
      const contributions = this.db.prepare(`
        SELECT * FROM github_contributions
        WHERE discord_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `).all(discordId, limit) as GitHubContribution[];

      return contributions;
    } catch (error: any) {
      logger.error('Error getting recent contributions:', error);
      return [];
    }
  }

  async getContributionsByType(discordId: string, type: GitHubContribution['type']): Promise<GitHubContribution[]> {
    try {
      const contributions = this.db.prepare(`
        SELECT * FROM github_contributions
        WHERE discord_id = ? AND type = ?
        ORDER BY created_at DESC
      `).all(discordId, type) as GitHubContribution[];

      return contributions;
    } catch (error: any) {
      logger.error('Error getting contributions by type:', error);
      return [];
    }
  }

  // ═══════════════════════════════════════════════════════════
  // UTILITY METHODS
  // ═══════════════════════════════════════════════════════════

  private getDateThreeMonthsAgo(): string {
    const date = new Date();
    date.setMonth(date.getMonth() - 3);
    return date.toISOString();
  }

  private emptyXPBreakdown(): XPBreakdown {
    return {
      commits: 0,
      prs_opened: 0,
      prs_merged: 0,
      issues: 0,
      reviews: 0,
      total: 0,
    };
  }

  isServiceEnabled(): boolean {
    return this.isEnabled;
  }

  getXPAwards() {
    return { ...this.XP_AWARDS };
  }

  async getRateLimit(): Promise<any> {
    if (!this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const { data } = await this.octokit.rest.rateLimit.get();
      return {
        core: {
          limit: data.rate.limit,
          remaining: data.rate.remaining,
          reset: new Date(data.rate.reset * 1000),
          used: data.rate.used,
        },
      };
    } catch (error: any) {
      logger.error('Error fetching rate limit:', error);
      throw error;
    }
  }

  // Close database connection
  close(): void {
    if (this.db) {
      this.db.close();
      logger.info('GitHub Contribution Service database connection closed');
    }
  }
}

// Export singleton instance
export const githubContributionService = new GitHubContributionService();
