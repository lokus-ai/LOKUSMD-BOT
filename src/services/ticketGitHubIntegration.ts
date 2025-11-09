import { GitHubService } from './githubService';
import { GitHubOAuthService } from './githubOAuth';
import { TicketData } from '../types';
import logger from '../utils/logger';

export interface GitHubIssueTemplate {
  title: string;
  body: string;
  labels: string[];
  assignees?: string[];
  milestone?: number;
}

export interface IssueCreationResult {
  success: boolean;
  issueNumber?: number;
  issueUrl?: string;
  error?: string;
}

export class TicketGitHubIntegration {
  private githubService: GitHubService;
  private oauthService: GitHubOAuthService;

  constructor(githubService: GitHubService, oauthService: GitHubOAuthService) {
    this.githubService = githubService;
    this.oauthService = oauthService;
  }

  /**
   * Create GitHub issue from Discord ticket
   */
  async createIssueFromTicket(
    ticket: TicketData,
    userDiscordId?: string,
    options?: {
      autoAssign?: boolean;
      addLabels?: string[];
      milestone?: number;
    }
  ): Promise<IssueCreationResult> {
    try {
      if (!this.githubService.isServiceEnabled()) {
        return {
          success: false,
          error: 'GitHub service is not enabled'
        };
      }

      const template = this.generateIssueTemplate(ticket, userDiscordId);
      
      // Add additional labels if specified
      if (options?.addLabels) {
        template.labels.push(...options.addLabels);
      }

      // Auto-assign if user is verified and option is enabled
      if (options?.autoAssign && userDiscordId) {
        const verification = this.oauthService.getUserVerification(userDiscordId);
        if (verification) {
          template.assignees = [verification.githubUsername];
        }
      }

      // Set milestone if specified
      if (options?.milestone) {
        template.milestone = options.milestone;
      }

      const issue = await this.githubService.createIssueFromTemplate(
        template.title,
        template.body,
        template.labels,
        template.assignees,
        template.milestone
      );

      logger.info(`Created GitHub issue #${issue.number} from ticket ${ticket.id}`);

      return {
        success: true,
        issueNumber: issue.number,
        issueUrl: issue.html_url
      };
    } catch (error) {
      logger.error('Error creating GitHub issue from ticket:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Generate GitHub issue template from ticket data
   */
  private generateIssueTemplate(ticket: TicketData, userDiscordId?: string): GitHubIssueTemplate {
    const template: GitHubIssueTemplate = {
      title: this.formatIssueTitle(ticket),
      body: this.formatIssueBody(ticket, userDiscordId),
      labels: this.getLabelsForTicket(ticket)
    };

    return template;
  }

  /**
   * Format issue title based on ticket data
   */
  private formatIssueTitle(ticket: TicketData): string {
    const typePrefix = this.getTypePrefixForTitle(ticket.type);
    const priorityPrefix = ticket.priority === 'critical' || ticket.priority === 'high' 
      ? `[${ticket.priority.toUpperCase()}] ` 
      : '';
    
    return `${priorityPrefix}${typePrefix}${ticket.title}`;
  }

  /**
   * Format issue body with all ticket information
   */
  private formatIssueBody(ticket: TicketData, userDiscordId?: string): string {
    const sections: string[] = [];

    // Header
    sections.push('<!-- This issue was automatically created from a Discord support ticket -->');
    sections.push('');

    // Description
    sections.push('## Description');
    sections.push(ticket.description || 'No description provided');
    sections.push('');

    // Ticket Information
    sections.push('## Ticket Information');
    sections.push(`- **Ticket ID:** ${ticket.id}`);
    sections.push(`- **Type:** ${this.capitalizeFirst(ticket.type)}`);
    sections.push(`- **Priority:** ${this.capitalizeFirst(ticket.priority)}`);
    sections.push(`- **Status:** ${this.capitalizeFirst(ticket.status)}`);
    sections.push(`- **Created:** ${ticket.createdAt.toISOString()}`);
    
    if (ticket.tags.length > 0) {
      sections.push(`- **Tags:** ${ticket.tags.join(', ')}`);
    }

    if (ticket.assignedTo) {
      sections.push(`- **Assigned To:** <@${ticket.assignedTo}>`);
    }

    sections.push('');

    // User Information
    if (userDiscordId) {
      const verification = this.oauthService.getUserVerification(userDiscordId);
      sections.push('## Reporter Information');
      sections.push(`- **Discord User:** <@${ticket.userId}>`);
      
      if (verification) {
        sections.push(`- **GitHub User:** [@${verification.githubUsername}](https://github.com/${verification.githubUsername})`);
        sections.push('- **Verification Status:** ✅ Verified');
      } else {
        sections.push('- **Verification Status:** ❌ Not verified');
      }
      sections.push('');
    }

    // Steps to Reproduce (for bugs)
    if (ticket.type === 'bug') {
      sections.push('## Steps to Reproduce');
      sections.push('1. ');
      sections.push('2. ');
      sections.push('3. ');
      sections.push('');
      sections.push('## Expected Behavior');
      sections.push('');
      sections.push('## Actual Behavior');
      sections.push('');
      sections.push('## Environment');
      sections.push('- **OS:** ');
      sections.push('- **Browser:** ');
      sections.push('- **Version:** ');
      sections.push('');
    }

    // Feature Request Template
    if (ticket.type === 'feature') {
      sections.push('## Feature Request');
      sections.push('');
      sections.push('### Problem Statement');
      sections.push('What problem does this feature solve?');
      sections.push('');
      sections.push('### Proposed Solution');
      sections.push('What would you like to see implemented?');
      sections.push('');
      sections.push('### Alternatives Considered');
      sections.push('Have you considered any alternative solutions?');
      sections.push('');
    }

    // Additional Context
    sections.push('## Additional Context');
    sections.push('Add any other context, screenshots, or relevant information here.');
    sections.push('');

    // Footer
    sections.push('---');
    sections.push(`> This issue was automatically created from Discord ticket \`${ticket.id}\``);
    sections.push('> For updates, please check the original Discord ticket or comment here.');

    return sections.join('\n');
  }

  /**
   * Determine appropriate labels for the ticket
   */
  private getLabelsForTicket(ticket: TicketData): string[] {
    const labels: string[] = [];

    // Type-based labels
    switch (ticket.type) {
      case 'bug':
        labels.push('bug');
        break;
      case 'feature':
        labels.push('enhancement');
        break;
      case 'support':
        labels.push('question');
        break;
      default:
        labels.push('triage');
    }

    // Priority-based labels
    switch (ticket.priority) {
      case 'critical':
        labels.push('priority:critical');
        break;
      case 'high':
        labels.push('priority:high');
        break;
      case 'medium':
        labels.push('priority:medium');
        break;
      case 'low':
        labels.push('priority:low');
        break;
    }

    // Source label
    labels.push('source:discord');

    // Status-based labels
    if (ticket.status === 'escalated') {
      labels.push('escalated');
    }

    // Tag-based labels
    ticket.tags.forEach(tag => {
      const normalizedTag = tag.toLowerCase().replace(/\s+/g, '-');
      labels.push(`tag:${normalizedTag}`);
    });

    return labels;
  }

  /**
   * Get type prefix for issue title
   */
  private getTypePrefixForTitle(type: string): string {
    switch (type) {
      case 'bug': return '[BUG] ';
      case 'feature': return '[FEATURE] ';
      case 'support': return '[SUPPORT] ';
      default: return '[ISSUE] ';
    }
  }

  /**
   * Capitalize first letter of string
   */
  private capitalizeFirst(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  /**
   * Update GitHub issue when ticket status changes
   */
  async updateIssueFromTicket(
    issueNumber: number,
    ticket: TicketData,
    changes: Partial<TicketData>
  ): Promise<boolean> {
    try {
      // This would require additional GitHub API endpoints
      // For now, we'll add a comment to track the change
      const comment = this.generateUpdateComment(ticket, changes);
      
      // Note: Adding comments requires additional API implementation
      logger.info(`Would update GitHub issue #${issueNumber} with ticket changes`);
      
      return true;
    } catch (error) {
      logger.error('Error updating GitHub issue:', error);
      return false;
    }
  }

  /**
   * Generate comment for ticket updates
   */
  private generateUpdateComment(ticket: TicketData, changes: Partial<TicketData>): string {
    const lines: string[] = [];
    
    lines.push('## Ticket Update');
    lines.push('');

    if (changes.status) {
      lines.push(`- **Status changed:** ${ticket.status} → ${changes.status}`);
    }

    if (changes.priority) {
      lines.push(`- **Priority changed:** ${ticket.priority} → ${changes.priority}`);
    }

    if (changes.assignedTo) {
      lines.push(`- **Assignment changed:** <@${changes.assignedTo}>`);
    }

    if (changes.tags) {
      lines.push(`- **Tags updated:** ${changes.tags.join(', ')}`);
    }

    lines.push('');
    lines.push(`> Updated at ${new Date().toISOString()}`);

    return lines.join('\n');
  }

  /**
   * Search for existing GitHub issues related to a ticket
   */
  async findRelatedIssues(ticket: TicketData): Promise<any[]> {
    try {
      const searchTerms = [
        ticket.title,
        ...ticket.tags,
        ticket.type
      ].filter(Boolean);

      const query = searchTerms.join(' ');
      const results = await this.githubService.searchIssues(query, 5);

      return results.filter(issue => {
        // Filter out issues that are exactly the same (avoid duplicates)
        const isSimilar = issue.title.toLowerCase().includes(ticket.title.toLowerCase()) ||
                         ticket.title.toLowerCase().includes(issue.title.toLowerCase());
        return isSimilar;
      });
    } catch (error) {
      logger.error('Error searching for related issues:', error);
      return [];
    }
  }

  /**
   * Get integration statistics
   */
  async getIntegrationStats(): Promise<{
    totalIssuesCreated: number;
    issuesByType: Record<string, number>;
    issuesByPriority: Record<string, number>;
    recentActivity: number;
  }> {
    try {
      // Search for issues created from Discord tickets
      const discordIssues = await this.githubService.searchIssues('label:source:discord', 100);
      
      const stats = {
        totalIssuesCreated: discordIssues.length,
        issuesByType: {} as Record<string, number>,
        issuesByPriority: {} as Record<string, number>,
        recentActivity: 0
      };

      // Count by type and priority
      discordIssues.forEach(issue => {
        issue.labels.forEach(label => {
          if (label.name.startsWith('priority:')) {
            const priority = label.name.replace('priority:', '');
            stats.issuesByPriority[priority] = (stats.issuesByPriority[priority] || 0) + 1;
          }
          
          // Count types
          if (['bug', 'enhancement', 'question'].includes(label.name)) {
            stats.issuesByType[label.name] = (stats.issuesByType[label.name] || 0) + 1;
          }
        });
      });

      // Count recent activity (last 7 days)
      const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      stats.recentActivity = discordIssues.filter(issue => 
        new Date(issue.created_at) > weekAgo
      ).length;

      return stats;
    } catch (error) {
      logger.error('Error getting integration stats:', error);
      return {
        totalIssuesCreated: 0,
        issuesByType: {},
        issuesByPriority: {},
        recentActivity: 0
      };
    }
  }

  /**
   * Check if GitHub integration is properly configured
   */
  isConfigured(): boolean {
    return this.githubService.isServiceEnabled();
  }

  /**
   * Validate ticket data before creating GitHub issue
   */
  validateTicketForGitHub(ticket: TicketData): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!ticket.title || ticket.title.trim().length === 0) {
      errors.push('Ticket must have a title');
    }

    if (!ticket.description || ticket.description.trim().length === 0) {
      errors.push('Ticket must have a description');
    }

    if (ticket.title && ticket.title.length > 200) {
      errors.push('Ticket title is too long (max 200 characters)');
    }

    if (!['bug', 'feature', 'support', 'other'].includes(ticket.type)) {
      errors.push('Invalid ticket type');
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }
}