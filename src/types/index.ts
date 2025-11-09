import { SlashCommandBuilder, CommandInteraction, Client, Collection } from 'discord.js';

export interface Command {
  data: SlashCommandBuilder;
  execute: (interaction: CommandInteraction) => Promise<void>;
  cooldown?: number;
}

export interface ExtendedClient extends Client {
  commands: Collection<string, Command>;
  cooldowns: Collection<string, Collection<string, number>>;
}

export interface BotConfig {
  token: string;
  clientId: string;
  guildId: string;
  prefix: string;
  githubToken?: string;
  githubRepo: {
    owner: string;
    name: string;
  };
  openaiApiKey?: string;
  websiteUrl: string;
  docsUrl: string;
  channels: {
    logs: string;
    announcements: string;
    github: string;
    status: string;
  };
  database: {
    path: string;
  };
}

export interface GitHubIssue {
  id: number;
  number: number;
  title: string;
  body: string;
  state: 'open' | 'closed';
  user: {
    login: string;
    avatar_url: string;
  };
  html_url: string;
  created_at: string;
  updated_at: string;
  labels: Array<{
    name: string;
    color: string;
  }>;
}

export interface GitHubPullRequest {
  id: number;
  number: number;
  title: string;
  body: string;
  state: 'open' | 'closed' | 'merged';
  user: {
    login: string;
    avatar_url: string;
  };
  html_url: string;
  created_at: string;
  updated_at: string;
  merged_at?: string;
  draft: boolean;
}

export interface WebsiteStatus {
  url: string;
  status: 'online' | 'offline' | 'degraded';
  responseTime: number;
  lastChecked: Date;
  uptime: number;
}

export interface TicketData {
  id: string;
  userId: string;
  channelId: string;
  categoryId: string;
  type: 'bug' | 'feature' | 'support' | 'other';
  status: 'open' | 'closed' | 'resolved' | 'escalated' | 'awaiting_user' | 'awaiting_staff';
  priority: 'low' | 'medium' | 'high' | 'critical';
  title: string;
  description: string;
  createdAt: Date;
  closedAt?: Date;
  resolvedAt?: Date;
  lastActivity: Date;
  assignedTo?: string;
  claimedBy?: string;
  tags: string[];
  escalatedReason?: string;
  slaBreachTime?: Date;
  transcriptUrl?: string;
  rating?: number;
  feedbackNote?: string;
}

export interface TicketConfig {
  guildId: string;
  ticketCategoryId?: string;
  archiveCategoryId?: string;
  logChannelId?: string;
  staffRoles: string[];
  autoClose: {
    enabled: boolean;
    inactivityHours: number;
    warningHours: number;
  };
  sla: {
    enabled: boolean;
    responseTimeMinutes: {
      low: number;
      medium: number;
      high: number;
      critical: number;
    };
    escalationRoles: string[];
  };
  categories: TicketCategory[];
  maxTicketsPerUser: number;
  requireReason: boolean;
  enableTranscripts: boolean;
  enableRatings: boolean;
}

export interface TicketCategory {
  id: string;
  name: string;
  emoji: string;
  description: string;
  color: number;
  staffRoles: string[];
  autoAssign: boolean;
  defaultPriority: 'low' | 'medium' | 'high' | 'critical';
  questions: TicketQuestion[];
}

export interface TicketQuestion {
  id: string;
  question: string;
  required: boolean;
  type: 'text' | 'select' | 'multiline';
  options?: string[];
  maxLength?: number;
}

export interface TicketActivity {
  id: string;
  ticketId: string;
  userId: string;
  type: 'created' | 'closed' | 'assigned' | 'unassigned' | 'priority_changed' | 'status_changed' | 'note_added' | 'user_added' | 'user_removed';
  description: string;
  metadata?: Record<string, any>;
  timestamp: Date;
}

export interface TicketStats {
  total: number;
  open: number;
  closed: number;
  resolved: number;
  escalated: number;
  averageResponseTime: number;
  averageResolutionTime: number;
  slaBreaches: number;
  satisfactionRating: number;
  categoryBreakdown: Record<string, number>;
  statusBreakdown: Record<string, number>;
  priorityBreakdown: Record<string, number>;
}

export interface AIPrompt {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface ServerStats {
  memberCount: number;
  onlineCount: number;
  channelCount: number;
  roleCount: number;
  lastUpdated: Date;
}

// GitHub Integration Types
export interface GitHubRelease {
  id: number;
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  published_at: string;
  prerelease: boolean;
  draft: boolean;
  author: {
    login: string;
    avatar_url: string;
  };
  assets: GitHubAsset[];
}

export interface GitHubAsset {
  id: number;
  name: string;
  content_type: string;
  size: number;
  download_count: number;
  browser_download_url: string;
  created_at: string;
}

export interface GitHubRepository {
  id: number;
  name: string;
  full_name: string;
  description: string;
  html_url: string;
  clone_url: string;
  ssh_url: string;
  stars: number;
  forks: number;
  watchers: number;
  open_issues: number;
  size: number;
  language: string;
  created_at: string;
  updated_at: string;
  pushed_at: string;
  default_branch: string;
  license: string;
  topics: string[];
}

export interface GitHubContributor {
  login: string;
  id: number;
  avatar_url: string;
  html_url: string;
  contributions: number;
  type: string;
}

export interface GitHubWebhookPayload {
  action: string;
  repository: GitHubRepository;
  sender: {
    login: string;
    avatar_url: string;
    html_url: string;
  };
  issue?: GitHubIssue;
  pull_request?: GitHubPullRequest;
  release?: GitHubRelease;
  ref?: string;
  commits?: GitHubCommit[];
}

export interface GitHubCommit {
  id: string;
  message: string;
  timestamp: string;
  url: string;
  author: {
    name: string;
    email: string;
    username?: string;
  };
  committer: {
    name: string;
    email: string;
    username?: string;
  };
  added: string[];
  removed: string[];
  modified: string[];
}

export interface GitHubOAuthUser {
  id: number;
  login: string;
  name: string;
  email: string;
  avatar_url: string;
  html_url: string;
  company?: string;
  location?: string;
  bio?: string;
  public_repos: number;
  followers: number;
  following: number;
  created_at: string;
}

export interface GitHubSearchResult {
  total_count: number;
  incomplete_results: boolean;
  items: (GitHubIssue | GitHubPullRequest)[];
}

export interface GitHubBranch {
  name: string;
  commit: {
    sha: string;
    url: string;
  };
  protected: boolean;
}

export interface GitHubWorkflow {
  id: number;
  name: string;
  path: string;
  state: 'active' | 'deleted' | 'disabled_fork' | 'disabled_inactivity' | 'disabled_manually';
  created_at: string;
  updated_at: string;
  url: string;
  html_url: string;
  badge_url: string;
}

export interface GitHubWorkflowRun {
  id: number;
  name: string;
  head_branch: string;
  head_sha: string;
  status: 'queued' | 'in_progress' | 'completed';
  conclusion: 'success' | 'failure' | 'neutral' | 'cancelled' | 'skipped' | 'timed_out' | 'action_required' | null;
  workflow_id: number;
  url: string;
  html_url: string;
  created_at: string;
  updated_at: string;
  run_number: number;
  run_attempt: number;
}

export interface GitHubMilestone {
  id: number;
  number: number;
  title: string;
  description: string;
  state: 'open' | 'closed';
  created_at: string;
  updated_at: string;
  due_on: string | null;
  closed_at: string | null;
  creator: {
    login: string;
    avatar_url: string;
  };
  open_issues: number;
  closed_issues: number;
}

export interface GitHubLabel {
  id: number;
  name: string;
  color: string;
  description: string;
  default: boolean;
}

export interface GitHubProject {
  id: number;
  number: number;
  name: string;
  body: string;
  state: 'open' | 'closed';
  created_at: string;
  updated_at: string;
  html_url: string;
  creator: {
    login: string;
    avatar_url: string;
  };
}

export interface GitHubDiscussion {
  id: number;
  number: number;
  title: string;
  body: string;
  state: 'open' | 'locked' | 'converting' | 'transferring';
  locked: boolean;
  comments: number;
  created_at: string;
  updated_at: string;
  author: {
    login: string;
    avatar_url: string;
  };
  html_url: string;
  category: {
    name: string;
    emoji: string;
    description: string;
  };
}

export interface WebhookConfig {
  id: string;
  name: string;
  url: string;
  secret: string;
  events: string[];
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface NotificationSettings {
  enabled: boolean;
  channels: {
    issues: string;
    pullRequests: string;
    releases: string;
    commits: string;
    discussions: string;
    workflow: string;
    general: string;
  };
  filters: {
    ignoreDrafts: boolean;
    ignoreAuthors: string[];
    onlyLabels: string[];
    minPriority: 'low' | 'medium' | 'high' | 'critical';
  };
  mentions: {
    onAssignment: boolean;
    onReview: boolean;
    onMention: boolean;
  };
}

// Enhanced monitoring interfaces
export interface MonitoringConfig {
  id: string;
  url: string;
  name: string;
  interval: number; // in minutes
  timeout: number; // in seconds
  enabled: boolean;
  expectedStatus?: number;
  keywords?: string[];
  headers?: Record<string, string>;
  alertChannels: string[];
  notifyOnRecovery: boolean;
  notifyOnDegradation: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface MonitoringResult {
  id: string;
  configId: string;
  status: 'up' | 'down' | 'degraded';
  responseTime: number;
  statusCode?: number;
  errorMessage?: string;
  certificateExpiry?: Date;
  certificateValid?: boolean;
  redirectCount?: number;
  timestamp: Date;
}

export interface UptimeStats {
  configId: string;
  period: '1h' | '24h' | '7d' | '30d' | '90d' | 'all';
  uptime: number; // percentage
  downtime: number; // total downtime in minutes
  incidents: number; // number of outages
  averageResponseTime: number;
  p95ResponseTime: number;
  p99ResponseTime: number;
  totalChecks: number;
  successfulChecks: number;
  failedChecks: number;
  lastIncident?: Date;
  longestOutage?: number; // in minutes
}

export interface MonitoringAlert {
  id: string;
  configId: string;
  type: 'down' | 'up' | 'degraded' | 'certificate' | 'performance';
  message: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  timestamp: Date;
  resolved: boolean;
  resolvedAt?: Date;
  notificationsSent: number;
  escalated: boolean;
}

export interface PerformanceMetrics {
  configId: string;
  responseTime: number;
  timestamp: Date;
  dnsTime?: number;
  connectTime?: number;
  tlsTime?: number;
  transferTime?: number;
  totalTime: number;
}

export interface MonitoringIncident {
  id: string;
  configId: string;
  startTime: Date;
  endTime?: Date;
  duration?: number; // in minutes
  status: 'ongoing' | 'resolved';
  severity: 'low' | 'medium' | 'high' | 'critical';
  affectedChecks: number;
  errorMessages: string[];
  recoveryMessage?: string;
  notificationsSent: number;
}

export interface StatusPageEntry {
  service: string;
  status: 'operational' | 'degraded' | 'partial-outage' | 'major-outage';
  uptime: number;
  responseTime: number;
  lastUpdated: Date;
  incidents: number;
  description?: string;
}

// Lokus App Integration Types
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

export interface LokusSupportTicket {
  id: string;
  subject: string;
  category: 'bug' | 'feature' | 'support' | 'installation' | 'account';
  description: string;
  systemInfo?: string;
  contactEmail?: string;
  userId: string;
  username: string;
  status: 'open' | 'in_progress' | 'waiting_user' | 'resolved' | 'closed';
  priority: 'low' | 'medium' | 'high' | 'critical';
  createdAt: Date;
  updatedAt: Date;
  resolvedAt?: Date;
  assignedTo?: string;
  tags: string[];
  responses: LokusSupportResponse[];
}

export interface LokusSupportResponse {
  id: string;
  ticketId: string;
  message: string;
  author: {
    id: string;
    username: string;
    isStaff: boolean;
  };
  timestamp: Date;
  type: 'user_response' | 'staff_response' | 'system_message';
  attachments?: string[];
  internal?: boolean; // Staff-only notes
}

export interface LokusDocumentationLink {
  name: string;
  url: string;
  description?: string;
  category: string;
  tags?: string[];
  difficulty?: 'beginner' | 'intermediate' | 'advanced';
  lastUpdated?: Date;
}

export interface LokusUpdateCheck {
  hasUpdate: boolean;
  currentVersion?: string;
  latestVersion?: string;
  downloadUrl?: string;
  releaseNotes?: string;
  severity?: 'low' | 'medium' | 'high' | 'critical';
  updateType?: 'patch' | 'minor' | 'major';
}

export interface LokusPlatformDownload {
  platform: 'windows' | 'macos' | 'linux' | 'web';
  url: string;
  filename?: string;
  size?: number;
  architecture?: string[];
  requirements?: string;
  installer_type?: 'exe' | 'msi' | 'dmg' | 'appimage' | 'deb' | 'rpm' | 'web';
}

export interface LokusFeatureComparison {
  feature: string;
  lokus: boolean | string;
  competitors: Record<string, boolean | string>;
  advantage?: string;
  notes?: string;
}

export interface LokusUsageAnalytics {
  feature: string;
  usage_percentage: number;
  user_satisfaction: number; // 0-100
  most_used_platforms: string[];
  growth_trend: 'increasing' | 'stable' | 'decreasing';
  user_feedback_summary: string;
}

export interface LokusCommunityMetrics {
  discord_members: number;
  github_stars: number;
  github_forks: number;
  reddit_members?: number;
  twitter_followers?: number;
  total_downloads: number;
  active_monthly_users: number;
  community_contributions: {
    plugins: number;
    themes: number;
    documentation: number;
    translations: number;
  };
  support_response_time: number; // average hours
  community_satisfaction: number; // 0-100 rating
}