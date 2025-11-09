import { Octokit } from '@octokit/rest';
import axios from 'axios';
import { config } from '../utils/config';
import { logger } from '../utils/logger';

export interface LokusRelease {
  version: string;
  tagName: string;
  name: string;
  body: string;
  publishedAt: string;
  assets: Array<{
    name: string;
    downloadUrl: string;
    size: number;
    platform: 'windows' | 'macos' | 'linux' | 'web' | 'universal';
  }>;
  prerelease: boolean;
  draft: boolean;
}

export interface LokusFeature {
  id: string;
  name: string;
  description: string;
  category: 'core' | 'productivity' | 'collaboration' | 'ai' | 'developer';
  status: 'stable' | 'beta' | 'experimental' | 'planned';
  icon: string;
  benefits: string[];
  useCases: string[];
  requirements?: string[];
  learnMoreUrl?: string;
}

export interface LokusRoadmapItem {
  id: string;
  title: string;
  description: string;
  category: 'feature' | 'improvement' | 'fix' | 'breaking';
  priority: 'low' | 'medium' | 'high' | 'critical';
  status: 'planning' | 'in_progress' | 'review' | 'completed' | 'cancelled';
  estimatedCompletion?: string;
  assignees: string[];
  progress: number; // 0-100
  dependencies?: string[];
  milestoneVersion?: string;
}

export interface LokusStats {
  totalDownloads: number;
  monthlyActiveUsers: number;
  githubStars: number;
  githubForks: number;
  openIssues: number;
  closedIssues: number;
  totalPullRequests: number;
  contributorsCount: number;
  lastUpdated: string;
}

class LokusService {
  private octokit: Octokit;
  private readonly OWNER = 'lokus-team'; // Update with actual GitHub org
  private readonly REPO = 'lokus';
  private readonly DOCS_URL = 'https://docs.lokus.dev';
  private readonly WEBSITE_URL = 'https://lokus.dev';
  
  constructor() {
    this.octokit = new Octokit({
      auth: config.githubToken,
    });
  }

  /**
   * Get the latest Lokus release information
   */
  async getLatestRelease(): Promise<LokusRelease | null> {
    try {
      const { data } = await this.octokit.rest.repos.getLatestRelease({
        owner: this.OWNER,
        repo: this.REPO,
      });

      const assets = data.assets.map(asset => ({
        name: asset.name,
        downloadUrl: asset.browser_download_url,
        size: asset.size,
        platform: this.detectPlatform(asset.name),
      }));

      return {
        version: data.tag_name.replace('v', ''),
        tagName: data.tag_name,
        name: data.name,
        body: data.body || '',
        publishedAt: data.published_at,
        assets,
        prerelease: data.prerelease,
        draft: data.draft,
      };
    } catch (error) {
      logger.error('Failed to fetch latest release:', error);
      return null;
    }
  }

  /**
   * Get all Lokus releases
   */
  async getAllReleases(): Promise<LokusRelease[]> {
    try {
      const { data } = await this.octokit.rest.repos.listReleases({
        owner: this.OWNER,
        repo: this.REPO,
        per_page: 10,
      });

      return data.map(release => ({
        version: release.tag_name.replace('v', ''),
        tagName: release.tag_name,
        name: release.name,
        body: release.body || '',
        publishedAt: release.published_at,
        assets: release.assets.map(asset => ({
          name: asset.name,
          downloadUrl: asset.browser_download_url,
          size: asset.size,
          platform: this.detectPlatform(asset.name),
        })),
        prerelease: release.prerelease,
        draft: release.draft,
      }));
    } catch (error) {
      logger.error('Failed to fetch releases:', error);
      return [];
    }
  }

  /**
   * Get Lokus features
   */
  getFeatures(): LokusFeature[] {
    return [
      {
        id: 'canvas-mode',
        name: 'Infinite Canvas',
        description: 'Visualize and organize your thoughts on an unlimited canvas workspace',
        category: 'core',
        status: 'stable',
        icon: '🎨',
        benefits: [
          'Unlimited workspace for creative thinking',
          'Drag and drop interface',
          'Real-time collaboration',
          'Multiple media support'
        ],
        useCases: [
          'Mind mapping and brainstorming',
          'Project planning and roadmaps',
          'Visual note-taking',
          'Team collaboration sessions'
        ],
        learnMoreUrl: `${this.DOCS_URL}/features/canvas`
      },
      {
        id: 'ai-integration',
        name: 'AI-Powered Assistance',
        description: 'Get intelligent help with writing, research, and content creation',
        category: 'ai',
        status: 'stable',
        icon: '🤖',
        benefits: [
          'Smart content suggestions',
          'Automated research assistance',
          'Grammar and style improvements',
          'Multi-language support'
        ],
        useCases: [
          'Academic writing and research',
          'Content creation and editing',
          'Language translation',
          'Code documentation'
        ],
        requirements: ['OpenAI API key or local AI model'],
        learnMoreUrl: `${this.DOCS_URL}/features/ai`
      },
      {
        id: 'graph-view',
        name: 'Knowledge Graph',
        description: 'Explore connections between your notes with interactive graph visualization',
        category: 'core',
        status: 'stable',
        icon: '🕸️',
        benefits: [
          'Visual relationship mapping',
          'Discover hidden connections',
          'Interactive exploration',
          'Customizable layouts'
        ],
        useCases: [
          'Research and knowledge management',
          'Learning complex topics',
          'Content organization',
          'Idea discovery'
        ],
        learnMoreUrl: `${this.DOCS_URL}/features/graph`
      },
      {
        id: 'plugin-system',
        name: 'Extensible Plugins',
        description: 'Extend Lokus functionality with a powerful plugin ecosystem',
        category: 'developer',
        status: 'stable',
        icon: '🔌',
        benefits: [
          'Custom functionality',
          'Third-party integrations',
          'Community-driven development',
          'Easy installation'
        ],
        useCases: [
          'Custom workflow automation',
          'External service integration',
          'Specialized tools development',
          'Community contributions'
        ],
        learnMoreUrl: `${this.DOCS_URL}/developers/plugins`
      },
      {
        id: 'real-time-sync',
        name: 'Real-time Synchronization',
        description: 'Keep your work synchronized across all devices in real-time',
        category: 'collaboration',
        status: 'beta',
        icon: '🔄',
        benefits: [
          'Cross-device synchronization',
          'Offline support',
          'Conflict resolution',
          'Version history'
        ],
        useCases: [
          'Multi-device workflows',
          'Team collaboration',
          'Remote work',
          'Backup and recovery'
        ],
        learnMoreUrl: `${this.DOCS_URL}/features/sync`
      },
      {
        id: 'template-system',
        name: 'Smart Templates',
        description: 'Create and use intelligent templates for consistent document structure',
        category: 'productivity',
        status: 'stable',
        icon: '📋',
        benefits: [
          'Consistent formatting',
          'Time-saving automation',
          'Dynamic content insertion',
          'Template sharing'
        ],
        useCases: [
          'Meeting notes',
          'Project documentation',
          'Academic papers',
          'Blog posts'
        ],
        learnMoreUrl: `${this.DOCS_URL}/features/templates`
      }
    ];
  }

  /**
   * Get Lokus development roadmap
   */
  getRoadmap(): LokusRoadmapItem[] {
    return [
      {
        id: 'mobile-apps',
        title: 'Mobile Applications',
        description: 'Native iOS and Android apps for Lokus',
        category: 'feature',
        priority: 'high',
        status: 'in_progress',
        estimatedCompletion: 'Q2 2024',
        assignees: ['mobile-team'],
        progress: 65,
        milestoneVersion: '2.0.0'
      },
      {
        id: 'collaborative-editing',
        title: 'Real-time Collaborative Editing',
        description: 'Multiple users editing documents simultaneously',
        category: 'feature',
        priority: 'high',
        status: 'review',
        estimatedCompletion: 'Q1 2024',
        assignees: ['backend-team', 'frontend-team'],
        progress: 85,
        milestoneVersion: '1.8.0'
      },
      {
        id: 'advanced-search',
        title: 'Advanced Search & Filtering',
        description: 'Enhanced search capabilities with filters and operators',
        category: 'improvement',
        priority: 'medium',
        status: 'completed',
        assignees: ['search-team'],
        progress: 100,
        milestoneVersion: '1.7.0'
      },
      {
        id: 'api-v2',
        title: 'REST API v2',
        description: 'Comprehensive API for third-party integrations',
        category: 'feature',
        priority: 'medium',
        status: 'planning',
        estimatedCompletion: 'Q3 2024',
        assignees: ['api-team'],
        progress: 20,
        milestoneVersion: '2.1.0'
      },
      {
        id: 'performance-optimization',
        title: 'Performance Optimization',
        description: 'Improve app startup time and memory usage',
        category: 'improvement',
        priority: 'medium',
        status: 'in_progress',
        estimatedCompletion: 'Q1 2024',
        assignees: ['performance-team'],
        progress: 40,
        milestoneVersion: '1.8.0'
      },
      {
        id: 'dark-mode-themes',
        title: 'Enhanced Theming System',
        description: 'More customization options and community themes',
        category: 'feature',
        priority: 'low',
        status: 'planning',
        estimatedCompletion: 'Q2 2024',
        assignees: ['ui-team'],
        progress: 10,
        milestoneVersion: '1.9.0'
      }
    ];
  }

  /**
   * Get Lokus statistics
   */
  async getStats(): Promise<LokusStats | null> {
    try {
      const [repoData, releases] = await Promise.all([
        this.octokit.rest.repos.get({ owner: this.OWNER, repo: this.REPO }),
        this.octokit.rest.repos.listReleases({ owner: this.OWNER, repo: this.REPO })
      ]);

      const [issues, contributors] = await Promise.all([
        this.octokit.rest.issues.listForRepo({ 
          owner: this.OWNER, 
          repo: this.REPO,
          state: 'all',
          per_page: 100
        }),
        this.octokit.rest.repos.listContributors({ 
          owner: this.OWNER, 
          repo: this.REPO 
        })
      ]);

      const openIssues = issues.data.filter(issue => issue.state === 'open' && !issue.pull_request).length;
      const closedIssues = issues.data.filter(issue => issue.state === 'closed' && !issue.pull_request).length;
      const totalPullRequests = issues.data.filter(issue => issue.pull_request).length;

      // Calculate total downloads from all releases
      const totalDownloads = releases.data.reduce((total, release) => {
        return total + release.assets.reduce((releaseTotal, asset) => releaseTotal + asset.download_count, 0);
      }, 0);

      return {
        totalDownloads,
        monthlyActiveUsers: Math.floor(totalDownloads * 0.3), // Estimate
        githubStars: repoData.data.stargazers_count,
        githubForks: repoData.data.forks_count,
        openIssues,
        closedIssues,
        totalPullRequests,
        contributorsCount: contributors.data.length,
        lastUpdated: new Date().toISOString(),
      };
    } catch (error) {
      logger.error('Failed to fetch stats:', error);
      return null;
    }
  }

  /**
   * Get documentation links organized by category
   */
  getDocumentationLinks() {
    return {
      'Getting Started': [
        { name: 'Quick Start Guide', url: `${this.DOCS_URL}/getting-started/quick-start` },
        { name: 'Installation', url: `${this.DOCS_URL}/getting-started/installation` },
        { name: 'Workspace Setup', url: `${this.DOCS_URL}/getting-started/workspace-setup` }
      ],
      'Core Features': [
        { name: 'Canvas Mode', url: `${this.DOCS_URL}/features/canvas` },
        { name: 'Knowledge Graph', url: `${this.DOCS_URL}/features/graph` },
        { name: 'Editor Features', url: `${this.DOCS_URL}/features/editor` },
        { name: 'Search & Navigation', url: `${this.DOCS_URL}/features/search` }
      ],
      'Advanced': [
        { name: 'Plugin Development', url: `${this.DOCS_URL}/developers/plugins` },
        { name: 'API Reference', url: `${this.DOCS_URL}/reference/api-overview` },
        { name: 'Configuration', url: `${this.DOCS_URL}/reference/configuration` },
        { name: 'Troubleshooting', url: `${this.DOCS_URL}/advanced/troubleshooting` }
      ],
      'AI Integration': [
        { name: 'AI Setup', url: `${this.DOCS_URL}/features/ai` },
        { name: 'MCP Integration', url: `${this.DOCS_URL}/developers/mcp/overview` },
        { name: 'Prompts & Tools', url: `${this.DOCS_URL}/developers/mcp/prompts` }
      ]
    };
  }

  /**
   * Check if a new version is available
   */
  async checkForUpdates(currentVersion: string): Promise<{ hasUpdate: boolean; latestVersion?: string; downloadUrl?: string }> {
    try {
      const release = await this.getLatestRelease();
      if (!release) {
        return { hasUpdate: false };
      }

      const hasUpdate = this.compareVersions(currentVersion, release.version) < 0;
      
      return {
        hasUpdate,
        latestVersion: hasUpdate ? release.version : undefined,
        downloadUrl: hasUpdate ? `${this.WEBSITE_URL}/download` : undefined
      };
    } catch (error) {
      logger.error('Failed to check for updates:', error);
      return { hasUpdate: false };
    }
  }

  /**
   * Detect platform from asset filename
   */
  private detectPlatform(filename: string): 'windows' | 'macos' | 'linux' | 'web' | 'universal' {
    const lower = filename.toLowerCase();
    
    if (lower.includes('windows') || lower.includes('.exe') || lower.includes('.msi')) {
      return 'windows';
    }
    if (lower.includes('macos') || lower.includes('darwin') || lower.includes('.dmg') || lower.includes('.app')) {
      return 'macos';
    }
    if (lower.includes('linux') || lower.includes('.appimage') || lower.includes('.deb') || lower.includes('.rpm')) {
      return 'linux';
    }
    if (lower.includes('web') || lower.includes('browser')) {
      return 'web';
    }
    
    return 'universal';
  }

  /**
   * Compare version strings
   */
  private compareVersions(version1: string, version2: string): number {
    const v1Parts = version1.replace(/^v/, '').split('.').map(Number);
    const v2Parts = version2.replace(/^v/, '').split('.').map(Number);
    
    for (let i = 0; i < Math.max(v1Parts.length, v2Parts.length); i++) {
      const v1Part = v1Parts[i] || 0;
      const v2Part = v2Parts[i] || 0;
      
      if (v1Part < v2Part) return -1;
      if (v1Part > v2Part) return 1;
    }
    
    return 0;
  }

  /**
   * Format file size in human readable format
   */
  formatFileSize(bytes: number): string {
    const sizes = ['B', 'KB', 'MB', 'GB'];
    if (bytes === 0) return '0 B';
    
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return Math.round(bytes / Math.pow(1024, i) * 100) / 100 + ' ' + sizes[i];
  }

  /**
   * Get platform-specific download URLs
   */
  getPlatformDownloads() {
    return {
      windows: `${this.WEBSITE_URL}/download/windows`,
      macos: `${this.WEBSITE_URL}/download/macos`,
      linux: `${this.WEBSITE_URL}/download/linux`,
      web: `${this.WEBSITE_URL}/app`,
      github: `https://github.com/${this.OWNER}/${this.REPO}/releases/latest`
    };
  }

  /**
   * Get support resources
   */
  getSupportResources() {
    return {
      documentation: this.DOCS_URL,
      github: `https://github.com/${this.OWNER}/${this.REPO}`,
      discussions: `https://github.com/${this.OWNER}/${this.REPO}/discussions`,
      issues: `https://github.com/${this.OWNER}/${this.REPO}/issues`,
      community: 'https://discord.gg/lokus',
      email: 'support@lokus.dev'
    };
  }
}

export const lokusService = new LokusService();