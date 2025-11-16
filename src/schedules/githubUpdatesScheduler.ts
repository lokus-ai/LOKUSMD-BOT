import { Client } from 'discord.js';
import { GitHubUpdatesService } from '../services/githubUpdatesService';
import logger from '../utils/logger';

export class GitHubUpdatesScheduler {
  private client: Client;
  private updatesService: GitHubUpdatesService;
  private intervalId?: NodeJS.Timeout;

  constructor(client: Client) {
    this.client = client;
    this.updatesService = new GitHubUpdatesService();
  }

  /**
   * Start the scheduler - runs every 2 hours
   */
  start(): void {
    // Run immediately on start
    this.runCheck();

    // Then run every 2 hours (2 * 60 * 60 * 1000 ms)
    this.intervalId = setInterval(() => {
      this.runCheck();
    }, 2 * 60 * 60 * 1000);

    logger.info('GitHub Updates Scheduler started (runs every 2 hours)');
  }

  /**
   * Stop the scheduler
   */
  stop(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      logger.info('GitHub Updates Scheduler stopped');
    }
  }

  /**
   * Manually trigger a check
   */
  async runCheck(): Promise<void> {
    try {
      await this.updatesService.checkAndPostUpdates(this.client);
    } catch (error) {
      logger.error('Error in GitHub updates check:', error);
    }
  }
}
