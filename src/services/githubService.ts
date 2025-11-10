import { Octokit } from '@octokit/rest';
import { config } from '../utils/config';
import { 
  GitHubIssue, 
  GitHubPullRequest, 
  GitHubRelease, 
  GitHubRepository, 
  GitHubContributor,
  GitHubSearchResult,
  GitHubBranch,
  GitHubWorkflow,
  GitHubWorkflowRun,
  GitHubMilestone,
  GitHubLabel,
  GitHubProject,
  GitHubDiscussion,
  GitHubOAuthUser
} from '../types';
import logger from '../utils/logger';
import crypto from 'crypto';
import { EventEmitter } from 'events';

export class GitHubService extends EventEmitter {
  private octokit?: Octokit;
  private isEnabled: boolean;
  private webhookSecret?: string;
  private rateLimitRemaining: number = 5000;
  private rateLimitReset: Date = new Date();

  constructor() {
    super();
    this.isEnabled = !!config.githubToken;
    this.webhookSecret = process.env.GITHUB_WEBHOOK_SECRET;
    
    if (this.isEnabled && config.githubToken) {
      this.octokit = new Octokit({
        auth: config.githubToken,
        throttle: {
          onRateLimit: (retryAfter: number, options: any) => {
            logger.warn(`Request quota exhausted for ${options.method} ${options.url}`);
            return true;
          },
          onAbuseLimit: (retryAfter: number, options: any) => {
            logger.error(`Abuse detected for ${options.method} ${options.url}`);
            return false;
          },
        },
      });
      logger.info('GitHub Service initialized with advanced features');
      this.setupRateLimitTracking();
    } else {
      logger.warn('GitHub Service disabled - no GitHub token provided');
    }
  }

  async getIssues(state: 'open' | 'closed' | 'all' = 'open', limit: number = 5): Promise<GitHubIssue[]> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.issues.listForRepo({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        state,
        per_page: limit,
        sort: 'updated',
        direction: 'desc',
      });

      return response.data.filter(issue => !issue.pull_request).map(issue => ({
        id: issue.id,
        number: issue.number,
        title: issue.title,
        body: issue.body || '',
        state: issue.state as 'open' | 'closed',
        user: {
          login: issue.user?.login || 'unknown',
          avatar_url: issue.user?.avatar_url || '',
        },
        html_url: issue.html_url,
        created_at: issue.created_at,
        updated_at: issue.updated_at,
        labels: issue.labels.map(label => ({
          name: typeof label === 'string' ? label : label.name || '',
          color: typeof label === 'string' ? '' : label.color || '',
        })),
      }));
    } catch (error) {
      logger.error('Error fetching GitHub issues:', error);
      throw error;
    }
  }

  async getPullRequests(state: 'open' | 'closed' | 'all' = 'open', limit: number = 5): Promise<GitHubPullRequest[]> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.pulls.list({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        state,
        per_page: limit,
        sort: 'updated',
        direction: 'desc',
      });

      return response.data.map(pr => ({
        id: pr.id,
        number: pr.number,
        title: pr.title,
        body: pr.body || '',
        state: pr.merged_at ? 'merged' : pr.state as 'open' | 'closed',
        user: {
          login: pr.user?.login || 'unknown',
          avatar_url: pr.user?.avatar_url || '',
        },
        html_url: pr.html_url,
        created_at: pr.created_at,
        updated_at: pr.updated_at,
        merged_at: pr.merged_at || undefined,
        draft: pr.draft,
      }));
    } catch (error) {
      logger.error('Error fetching GitHub pull requests:', error);
      throw error;
    }
  }

  async getLatestRelease(): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.repos.getLatestRelease({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
      });

      return {
        id: response.data.id,
        tag_name: response.data.tag_name,
        name: response.data.name,
        body: response.data.body,
        html_url: response.data.html_url,
        published_at: response.data.published_at,
        prerelease: response.data.prerelease,
        assets: response.data.assets.map(asset => ({
          name: asset.name,
          download_count: asset.download_count,
          browser_download_url: asset.browser_download_url,
          size: asset.size,
        })),
      };
    } catch (error) {
      logger.error('Error fetching latest release:', error);
      throw error;
    }
  }

  async getRepositoryStats(): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const [repoResponse, contributorsResponse, languagesResponse] = await Promise.all([
        this.octokit.rest.repos.get({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
        }),
        this.octokit.rest.repos.listContributors({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
          per_page: 10,
        }),
        this.octokit.rest.repos.listLanguages({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
        }),
      ]);

      const repo = repoResponse.data;

      return {
        name: repo.name,
        full_name: repo.full_name,
        description: repo.description,
        html_url: repo.html_url,
        stars: repo.stargazers_count,
        forks: repo.forks_count,
        watchers: repo.watchers_count,
        open_issues: repo.open_issues_count,
        size: repo.size,
        language: repo.language,
        created_at: repo.created_at,
        updated_at: repo.updated_at,
        contributors: contributorsResponse.data.slice(0, 5).map(contributor => ({
          login: contributor.login,
          avatar_url: contributor.avatar_url,
          contributions: contributor.contributions,
          html_url: contributor.html_url,
        })),
        languages: languagesResponse.data,
        license: repo.license?.name || 'None',
        default_branch: repo.default_branch,
      };
    } catch (error) {
      logger.error('Error fetching repository stats:', error);
      throw error;
    }
  }

  async searchIssues(query: string, limit: number = 5): Promise<GitHubIssue[]> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const searchQuery = `repo:${config.githubRepo.owner}/${config.githubRepo.name} is:issue ${query}`;
      
      const response = await this.octokit.rest.search.issuesAndPullRequests({
        q: searchQuery,
        sort: 'updated',
        order: 'desc',
        per_page: limit,
      });

      return response.data.items.filter(item => !item.pull_request).map(issue => ({
        id: issue.id,
        number: issue.number,
        title: issue.title,
        body: issue.body || '',
        state: issue.state as 'open' | 'closed',
        user: {
          login: issue.user?.login || 'unknown',
          avatar_url: issue.user?.avatar_url || '',
        },
        html_url: issue.html_url,
        created_at: issue.created_at,
        updated_at: issue.updated_at,
        labels: issue.labels.map(label => ({
          name: typeof label === 'string' ? label : label.name || '',
          color: typeof label === 'string' ? '' : label.color || '',
        })),
      }));
    } catch (error) {
      logger.error('Error searching GitHub issues:', error);
      throw error;
    }
  }

  async createIssue(title: string, body: string, labels?: string[]): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.issues.create({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        title,
        body,
        labels: labels || [],
      });

      return {
        id: response.data.id,
        number: response.data.number,
        title: response.data.title,
        html_url: response.data.html_url,
        state: response.data.state,
      };
    } catch (error) {
      logger.error('Error creating GitHub issue:', error);
      throw error;
    }
  }

  isServiceEnabled(): boolean {
    return this.isEnabled;
  }

  getRepoUrl(): string {
    return `https://github.com/${config.githubRepo.owner}/${config.githubRepo.name}`;
  }

  // Rate Limiting and Monitoring
  private async setupRateLimitTracking(): Promise<void> {
    if (!this.octokit) return;

    try {
      const { data } = await this.octokit.rest.rateLimit.get();
      this.rateLimitRemaining = data.rate.remaining;
      this.rateLimitReset = new Date(data.rate.reset * 1000);
      
      logger.info(`GitHub rate limit: ${this.rateLimitRemaining}/${data.rate.limit} remaining, resets at ${this.rateLimitReset}`);
    } catch (error) {
      logger.error('Failed to setup rate limit tracking:', error);
    }
  }

  async getRateLimit(): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const { data } = await this.octokit.rest.rateLimit.get();
      return {
        core: {
          limit: data.rate.limit,
          remaining: data.rate.remaining,
          reset: new Date(data.rate.reset * 1000),
          used: data.rate.used
        },
        search: {
          limit: data.search.limit,
          remaining: data.search.remaining,
          reset: new Date(data.search.reset * 1000),
          used: data.search.used
        },
        graphql: {
          limit: data.graphql.limit,
          remaining: data.graphql.remaining,
          reset: new Date(data.graphql.reset * 1000),
          used: data.graphql.used
        }
      };
    } catch (error) {
      logger.error('Error fetching rate limit:', error);
      throw error;
    }
  }

  // Enhanced Release Management
  async getAllReleases(limit: number = 10): Promise<GitHubRelease[]> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.repos.listReleases({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        per_page: limit,
      });

      return response.data.map(release => ({
        id: release.id,
        tag_name: release.tag_name,
        name: release.name || release.tag_name,
        body: release.body || '',
        html_url: release.html_url,
        published_at: release.published_at || '',
        prerelease: release.prerelease,
        draft: release.draft,
        author: {
          login: release.author?.login || 'unknown',
          avatar_url: release.author?.avatar_url || '',
        },
        assets: release.assets.map(asset => ({
          id: asset.id,
          name: asset.name,
          content_type: asset.content_type,
          size: asset.size,
          download_count: asset.download_count,
          browser_download_url: asset.browser_download_url,
          created_at: asset.created_at,
        })),
      }));
    } catch (error) {
      logger.error('Error fetching releases:', error);
      throw error;
    }
  }

  async getReleaseByTag(tag: string): Promise<GitHubRelease | null> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.repos.getReleaseByTag({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        tag,
      });

      const release = response.data;
      return {
        id: release.id,
        tag_name: release.tag_name,
        name: release.name || release.tag_name,
        body: release.body || '',
        html_url: release.html_url,
        published_at: release.published_at || '',
        prerelease: release.prerelease,
        draft: release.draft,
        author: {
          login: release.author?.login || 'unknown',
          avatar_url: release.author?.avatar_url || '',
        },
        assets: release.assets.map(asset => ({
          id: asset.id,
          name: asset.name,
          content_type: asset.content_type,
          size: asset.size,
          download_count: asset.download_count,
          browser_download_url: asset.browser_download_url,
          created_at: asset.created_at,
        })),
      };
    } catch (error) {
      if (error instanceof Error && 'status' in error && error.status === 404) {
        return null;
      }
      logger.error('Error fetching release by tag:', error);
      throw error;
    }
  }

  // Advanced Repository Statistics
  async getAdvancedStats(): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const [
        repoResponse,
        contributorsResponse,
        languagesResponse,
        commitsResponse,
        releasesResponse,
        branchesResponse,
        tagsResponse
      ] = await Promise.all([
        this.octokit.rest.repos.get({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
        }),
        this.octokit.rest.repos.listContributors({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
          per_page: 20,
        }),
        this.octokit.rest.repos.listLanguages({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
        }),
        this.octokit.rest.repos.listCommits({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
          per_page: 1,
          since: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString(),
        }),
        this.octokit.rest.repos.listReleases({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
          per_page: 5,
        }),
        this.octokit.rest.repos.listBranches({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
          per_page: 10,
        }),
        this.octokit.rest.repos.listTags({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
          per_page: 5,
        })
      ]);

      const repo = repoResponse.data;
      const totalLanguageBytes = Object.values(languagesResponse.data).reduce((a: number, b: any) => a + b, 0);

      return {
        basic: {
          name: repo.name,
          full_name: repo.full_name,
          description: repo.description,
          html_url: repo.html_url,
          stars: repo.stargazers_count,
          forks: repo.forks_count,
          watchers: repo.watchers_count,
          open_issues: repo.open_issues_count,
          size: repo.size,
          language: repo.language,
          created_at: repo.created_at,
          updated_at: repo.updated_at,
          pushed_at: repo.pushed_at,
          license: repo.license?.name || 'None',
          default_branch: repo.default_branch,
          topics: repo.topics || [],
        },
        contributors: {
          total: contributorsResponse.data.length,
          top: contributorsResponse.data.slice(0, 10).map((contributor: any) => ({
            login: contributor.login,
            avatar_url: contributor.avatar_url,
            contributions: contributor.contributions,
            html_url: contributor.html_url,
            type: contributor.type,
          })),
        },
        languages: {
          breakdown: Object.entries(languagesResponse.data).map(([lang, bytes]: [string, any]) => ({
            name: lang,
            bytes,
            percentage: ((bytes / totalLanguageBytes) * 100).toFixed(1),
          })),
          primary: repo.language,
        },
        activity: {
          recent_commits: commitsResponse.data.length,
          total_releases: releasesResponse.data.length,
          total_branches: branchesResponse.data.length,
          total_tags: tagsResponse.data.length,
        },
        branches: branchesResponse.data.map((branch: any) => ({
          name: branch.name,
          protected: branch.protected,
          commit_sha: branch.commit.sha,
        })),
        recent_releases: releasesResponse.data.map((release: any) => ({
          tag_name: release.tag_name,
          name: release.name,
          published_at: release.published_at,
          prerelease: release.prerelease,
        })),
      };
    } catch (error) {
      logger.error('Error fetching advanced repository stats:', error);
      throw error;
    }
  }

  // Workflow and CI/CD Integration
  async getWorkflows(): Promise<GitHubWorkflow[]> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.actions.listRepoWorkflows({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
      });

      return response.data.workflows.map(workflow => ({
        id: workflow.id,
        name: workflow.name,
        path: workflow.path,
        state: workflow.state as any,
        created_at: workflow.created_at,
        updated_at: workflow.updated_at,
        url: workflow.url,
        html_url: workflow.html_url,
        badge_url: workflow.badge_url,
      }));
    } catch (error) {
      logger.error('Error fetching workflows:', error);
      throw error;
    }
  }

  async getWorkflowRuns(limit: number = 10): Promise<GitHubWorkflowRun[]> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.actions.listWorkflowRunsForRepo({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        per_page: limit,
      });

      return response.data.workflow_runs.map(run => ({
        id: run.id,
        name: run.name || 'Workflow Run',
        head_branch: run.head_branch,
        head_sha: run.head_sha,
        status: run.status as any,
        conclusion: run.conclusion as any,
        workflow_id: run.workflow_id,
        url: run.url,
        html_url: run.html_url,
        created_at: run.created_at,
        updated_at: run.updated_at,
        run_number: run.run_number,
        run_attempt: run.run_attempt || 1,
      }));
    } catch (error) {
      logger.error('Error fetching workflow runs:', error);
      throw error;
    }
  }

  // Milestone and Project Management
  async getMilestones(state: 'open' | 'closed' | 'all' = 'open'): Promise<GitHubMilestone[]> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.issues.listMilestones({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        state,
        sort: 'due_on',
        direction: 'asc',
      });

      return response.data.map(milestone => ({
        id: milestone.id,
        number: milestone.number,
        title: milestone.title,
        description: milestone.description || '',
        state: milestone.state as 'open' | 'closed',
        created_at: milestone.created_at,
        updated_at: milestone.updated_at,
        due_on: milestone.due_on,
        closed_at: milestone.closed_at,
        creator: {
          login: milestone.creator?.login || 'unknown',
          avatar_url: milestone.creator?.avatar_url || '',
        },
        open_issues: milestone.open_issues,
        closed_issues: milestone.closed_issues,
      }));
    } catch (error) {
      logger.error('Error fetching milestones:', error);
      throw error;
    }
  }

  async getLabels(): Promise<GitHubLabel[]> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.issues.listLabelsForRepo({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
      });

      return response.data.map(label => ({
        id: label.id,
        name: label.name,
        color: label.color,
        description: label.description || '',
        default: label.default || false,
      }));
    } catch (error) {
      logger.error('Error fetching labels:', error);
      throw error;
    }
  }

  // Advanced Search
  async searchRepositoryContent(query: string, type: 'code' | 'commits' | 'issues' | 'topics' = 'code'): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const searchQuery = `repo:${config.githubRepo.owner}/${config.githubRepo.name} ${query}`;
      
      switch (type) {
        case 'code':
          const codeResponse = await this.octokit.rest.search.code({
            q: searchQuery,
            per_page: 10,
          });
          return {
            total_count: codeResponse.data.total_count,
            items: codeResponse.data.items.map(item => ({
              name: item.name,
              path: item.path,
              html_url: item.html_url,
              repository: item.repository?.name,
            })),
          };

        case 'commits':
          const commitsResponse = await this.octokit.rest.search.commits({
            q: searchQuery,
            per_page: 10,
          });
          return {
            total_count: commitsResponse.data.total_count,
            items: commitsResponse.data.items.map(commit => ({
              sha: commit.sha,
              message: commit.commit.message,
              author: commit.commit.author?.name,
              date: commit.commit.author?.date,
              html_url: commit.html_url,
            })),
          };

        case 'issues':
          return await this.searchIssues(query);

        case 'topics':
          const topicsResponse = await this.octokit.rest.search.topics({
            q: searchQuery,
          });
          return {
            total_count: topicsResponse.data.total_count,
            items: topicsResponse.data.items.map(topic => ({
              name: topic.name,
              display_name: topic.display_name,
              description: topic.description,
              created_at: topic.created_at,
            })),
          };

        default:
          throw new Error(`Unsupported search type: ${type}`);
      }
    } catch (error) {
      logger.error(`Error searching ${type}:`, error);
      throw error;
    }
  }

  // Webhook Validation
  validateWebhookSignature(payload: string, signature: string): boolean {
    if (!this.webhookSecret) {
      logger.warn('Webhook secret not configured');
      return false;
    }

    const expectedSignature = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(payload, 'utf8')
      .digest('hex');

    const computedSignature = `sha256=${expectedSignature}`;
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(computedSignature)
    );
  }

  // OAuth Integration
  async getUserFromToken(accessToken: string): Promise<GitHubOAuthUser> {
    const tempOctokit = new Octokit({
      auth: accessToken,
    });

    try {
      const response = await tempOctokit.rest.users.getAuthenticated();
      const user = response.data;

      return {
        id: user.id,
        login: user.login,
        name: user.name || '',
        email: user.email || '',
        avatar_url: user.avatar_url,
        html_url: user.html_url,
        company: user.company || undefined,
        location: user.location || undefined,
        bio: user.bio || undefined,
        public_repos: user.public_repos,
        followers: user.followers,
        following: user.following,
        created_at: user.created_at,
      };
    } catch (error) {
      logger.error('Error fetching user from OAuth token:', error);
      throw error;
    }
  }

  // Issue and PR Creation with Templates
  async createIssueFromTemplate(
    title: string, 
    body: string, 
    labels?: string[], 
    assignees?: string[], 
    milestone?: number
  ): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.issues.create({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        title,
        body,
        labels: labels || [],
        assignees: assignees || [],
        milestone: milestone || undefined,
      });

      const issue = response.data;
      return {
        id: issue.id,
        number: issue.number,
        title: issue.title,
        html_url: issue.html_url,
        state: issue.state,
        user: {
          login: issue.user?.login || 'unknown',
          avatar_url: issue.user?.avatar_url || '',
        },
        created_at: issue.created_at,
        labels: issue.labels.map(label => ({
          name: typeof label === 'string' ? label : label.name || '',
          color: typeof label === 'string' ? '' : label.color || '',
        })),
      };
    } catch (error) {
      logger.error('Error creating GitHub issue:', error);
      throw error;
    }
  }

  // Event emission for real-time updates
  emitWebhookEvent(event: string, payload: any): void {
    this.emit('webhook', { event, payload });
    this.emit(event, payload);
  }

  // Enhanced PR Methods with Code Diff
  async getPullRequestDetails(prNumber: number): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const [prResponse, filesResponse, reviewsResponse, commitsResponse] = await Promise.all([
        this.octokit.rest.pulls.get({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
          pull_number: prNumber,
        }),
        this.octokit.rest.pulls.listFiles({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
          pull_number: prNumber,
          per_page: 100,
        }),
        this.octokit.rest.pulls.listReviews({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
          pull_number: prNumber,
        }),
        this.octokit.rest.pulls.listCommits({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
          pull_number: prNumber,
        })
      ]);

      const pr = prResponse.data;
      const files = filesResponse.data;
      const reviews = reviewsResponse.data;
      const commits = commitsResponse.data;

      return {
        id: pr.id,
        number: pr.number,
        title: pr.title,
        body: pr.body || '',
        state: pr.merged_at ? 'merged' : pr.state as 'open' | 'closed',
        user: {
          login: pr.user?.login || 'unknown',
          avatar_url: pr.user?.avatar_url || '',
          html_url: pr.user?.html_url || '',
        },
        html_url: pr.html_url,
        created_at: pr.created_at,
        updated_at: pr.updated_at,
        merged_at: pr.merged_at || undefined,
        draft: pr.draft,
        head: {
          ref: pr.head.ref,
          sha: pr.head.sha,
        },
        base: {
          ref: pr.base.ref,
          sha: pr.base.sha,
        },
        additions: pr.additions,
        deletions: pr.deletions,
        changed_files: pr.changed_files,
        commits: pr.commits,
        files: files.map(file => ({
          filename: file.filename,
          status: file.status,
          additions: file.additions,
          deletions: file.deletions,
          changes: file.changes,
          patch: file.patch,
          blob_url: file.blob_url,
        })),
        reviews: reviews.map(review => ({
          id: review.id,
          user: {
            login: review.user?.login || 'unknown',
            avatar_url: review.user?.avatar_url || '',
          },
          state: review.state,
          body: review.body || '',
          submitted_at: review.submitted_at,
        })),
        commits_data: commits.map(commit => ({
          sha: commit.sha,
          message: commit.commit.message,
          author: {
            name: commit.commit.author?.name || 'unknown',
            email: commit.commit.author?.email || '',
            date: commit.commit.author?.date || '',
          },
          html_url: commit.html_url,
        })),
        requested_reviewers: pr.requested_reviewers?.map(reviewer => ({
          login: reviewer.login,
          avatar_url: reviewer.avatar_url,
        })) || [],
        labels: pr.labels.map(label => ({
          name: typeof label === 'string' ? label : label.name || '',
          color: typeof label === 'string' ? '' : label.color || '',
        })),
      };
    } catch (error) {
      logger.error(`Error fetching PR #${prNumber} details:`, error);
      throw error;
    }
  }

  async getCodeDiff(prNumber: number, maxLines: number = 10): Promise<string> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const filesResponse = await this.octokit.rest.pulls.listFiles({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        pull_number: prNumber,
        per_page: 5,
      });

      const files = filesResponse.data;
      if (files.length === 0) return 'No file changes';

      let diffPreview = '';
      let lineCount = 0;

      for (const file of files.slice(0, 3)) {
        if (!file.patch) continue;

        const lines = file.patch.split('\n').slice(0, maxLines - lineCount);
        diffPreview += `**${file.filename}**\n\`\`\`diff\n${lines.join('\n')}\n\`\`\`\n`;
        lineCount += lines.length;

        if (lineCount >= maxLines) break;
      }

      return diffPreview || 'No diff preview available';
    } catch (error) {
      logger.error('Error fetching code diff:', error);
      return 'Error fetching diff';
    }
  }

  // Commit Activity Methods
  async getRecentCommits(limit: number = 10, branch?: string): Promise<any[]> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.repos.listCommits({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        per_page: limit,
        sha: branch,
      });

      return response.data.map(commit => ({
        sha: commit.sha,
        short_sha: commit.sha.substring(0, 7),
        message: commit.commit.message,
        author: {
          name: commit.commit.author?.name || 'unknown',
          email: commit.commit.author?.email || '',
          username: commit.author?.login || '',
          avatar_url: commit.author?.avatar_url || '',
        },
        committer: {
          name: commit.commit.committer?.name || 'unknown',
          date: commit.commit.committer?.date || '',
        },
        html_url: commit.html_url,
        date: commit.commit.author?.date || '',
        stats: commit.stats || { additions: 0, deletions: 0, total: 0 },
        files: commit.files?.map(file => ({
          filename: file.filename,
          status: file.status,
          additions: file.additions,
          deletions: file.deletions,
        })) || [],
      }));
    } catch (error) {
      logger.error('Error fetching recent commits:', error);
      throw error;
    }
  }

  async getCommitDetails(sha: string): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.repos.getCommit({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        ref: sha,
      });

      const commit = response.data;
      return {
        sha: commit.sha,
        short_sha: commit.sha.substring(0, 7),
        message: commit.commit.message,
        author: {
          name: commit.commit.author?.name || 'unknown',
          email: commit.commit.author?.email || '',
          username: commit.author?.login || '',
          avatar_url: commit.author?.avatar_url || '',
        },
        committer: {
          name: commit.commit.committer?.name || 'unknown',
          date: commit.commit.committer?.date || '',
        },
        html_url: commit.html_url,
        date: commit.commit.author?.date || '',
        stats: commit.stats || { additions: 0, deletions: 0, total: 0 },
        files: commit.files?.map(file => ({
          filename: file.filename,
          status: file.status,
          additions: file.additions,
          deletions: file.deletions,
          patch: file.patch,
        })) || [],
      };
    } catch (error) {
      logger.error('Error fetching commit details:', error);
      throw error;
    }
  }

  // Issue Assignment Methods
  async assignIssue(issueNumber: number, assignees: string[]): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.issues.addAssignees({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        issue_number: issueNumber,
        assignees,
      });

      return {
        success: true,
        issue_number: issueNumber,
        assignees: response.data.assignees?.map(a => a.login) || [],
      };
    } catch (error) {
      logger.error('Error assigning issue:', error);
      throw error;
    }
  }

  async unassignIssue(issueNumber: number, assignees: string[]): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.issues.removeAssignees({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        issue_number: issueNumber,
        assignees,
      });

      return {
        success: true,
        issue_number: issueNumber,
      };
    } catch (error) {
      logger.error('Error unassigning issue:', error);
      throw error;
    }
  }

  // Repository Watching
  async getRepositoryEvents(limit: number = 20): Promise<any[]> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.activity.listRepoEvents({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        per_page: limit,
      });

      return response.data.map(event => ({
        id: event.id,
        type: event.type,
        actor: {
          login: event.actor.login,
          avatar_url: event.actor.avatar_url,
        },
        created_at: event.created_at,
        payload: event.payload,
      }));
    } catch (error) {
      logger.error('Error fetching repository events:', error);
      throw error;
    }
  }

  // CODEOWNERS Parsing
  async getCodeowners(): Promise<Map<string, string[]>> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const paths = ['CODEOWNERS', '.github/CODEOWNERS', 'docs/CODEOWNERS'];
      let content: string | null = null;

      for (const path of paths) {
        try {
          const response = await this.octokit.rest.repos.getContent({
            owner: config.githubRepo.owner,
            repo: config.githubRepo.name,
            path,
          });

          if ('content' in response.data) {
            content = Buffer.from(response.data.content, 'base64').toString('utf-8');
            break;
          }
        } catch (err) {
          // File not found, try next path
          continue;
        }
      }

      if (!content) {
        return new Map();
      }

      const codeowners = new Map<string, string[]>();
      const lines = content.split('\n');

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) continue;

        const parts = trimmed.split(/\s+/);
        if (parts.length < 2) continue;

        const pattern = parts[0];
        const owners = parts.slice(1);
        codeowners.set(pattern, owners);
      }

      return codeowners;
    } catch (error) {
      logger.error('Error fetching CODEOWNERS:', error);
      return new Map();
    }
  }

  // Get PR reviewers from CODEOWNERS
  async getSuggestedReviewers(prNumber: number): Promise<string[]> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const [prFiles, codeowners] = await Promise.all([
        this.octokit.rest.pulls.listFiles({
          owner: config.githubRepo.owner,
          repo: config.githubRepo.name,
          pull_number: prNumber,
        }),
        this.getCodeowners(),
      ]);

      const reviewers = new Set<string>();

      for (const file of prFiles.data) {
        for (const [pattern, owners] of codeowners) {
          // Simple pattern matching (can be improved)
          if (this.matchesPattern(file.filename, pattern)) {
            owners.forEach(owner => reviewers.add(owner.replace('@', '')));
          }
        }
      }

      return Array.from(reviewers);
    } catch (error) {
      logger.error('Error getting suggested reviewers:', error);
      return [];
    }
  }

  private matchesPattern(filename: string, pattern: string): boolean {
    // Simple glob-like pattern matching
    const regex = pattern
      .replace(/\./g, '\\.')
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');
    return new RegExp(`^${regex}$`).test(filename);
  }

  // Request PR Reviews
  async requestReviewers(prNumber: number, reviewers: string[]): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      const response = await this.octokit.rest.pulls.requestReviewers({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        pull_number: prNumber,
        reviewers,
      });

      return {
        success: true,
        requested_reviewers: response.data.requested_reviewers?.map(r => r.login) || [],
      };
    } catch (error) {
      logger.error('Error requesting reviewers:', error);
      throw error;
    }
  }

  // Deployment/Workflow Triggering
  async triggerWorkflow(workflowId: string | number, ref: string = 'main', inputs?: Record<string, any>): Promise<any> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      await this.octokit.rest.actions.createWorkflowDispatch({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        workflow_id: workflowId,
        ref,
        inputs: inputs || {},
      });

      return {
        success: true,
        message: `Workflow ${workflowId} triggered on ${ref}`,
      };
    } catch (error) {
      logger.error('Error triggering workflow:', error);
      throw error;
    }
  }

  // Security & Vulnerability Alerts
  async getVulnerabilityAlerts(): Promise<any[]> {
    if (!this.isEnabled || !this.octokit) {
      throw new Error('GitHub service is not available');
    }

    try {
      // Note: Requires GitHub Advanced Security
      const response = await this.octokit.rest.dependabot.listAlertsForRepo({
        owner: config.githubRepo.owner,
        repo: config.githubRepo.name,
        state: 'open',
      });

      return response.data.map(alert => ({
        number: alert.number,
        state: alert.state,
        severity: alert.security_advisory.severity,
        summary: alert.security_advisory.summary,
        description: alert.security_advisory.description,
        vulnerable_package: alert.security_vulnerability.package.name,
        html_url: alert.html_url,
        created_at: alert.created_at,
      }));
    } catch (error) {
      // API might not be available without proper permissions
      logger.warn('Vulnerability alerts not available:', error);
      return [];
    }
  }
}