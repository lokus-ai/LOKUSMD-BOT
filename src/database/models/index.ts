/**
 * Database Models and Type Definitions
 * TypeScript interfaces for all database entities
 */

// ============================================================================
// USER MODELS
// ============================================================================

export interface User {
  id: number;
  discord_id: string;
  username: string;
  discriminator?: string;
  avatar_url?: string;

  // Gamification
  xp: number;
  level: number;
  reputation_score: number;
  coins: number;

  // Activity
  total_messages: number;
  helpful_messages: number;
  solutions_marked: number;
  voice_minutes: number;

  // Status
  join_date: Date;
  last_active: Date;
  verification_status: string;
  verification_level: number;

  // Moderation
  strikes: number;
  warning_points: number;
  ban_status: boolean;
  ban_reason?: string;
  banned_at?: Date;
  banned_until?: Date;

  // Metadata
  created_at: Date;
  updated_at: Date;
}

export interface CreateUserInput {
  discord_id: string;
  username: string;
  discriminator?: string;
  avatar_url?: string;
}

export interface UpdateUserInput {
  username?: string;
  avatar_url?: string;
  xp?: number;
  level?: number;
  reputation_score?: number;
  coins?: number;
  last_active?: Date;
  verification_status?: string;
}

// ============================================================================
// TICKET MODELS
// ============================================================================

export type TicketStatus = 'open' | 'in_progress' | 'waiting' | 'resolved' | 'closed';
export type TicketPriority = 'low' | 'medium' | 'high' | 'critical' | 'emergency';
export type TicketCategory = 'technical' | 'business' | 'bug' | 'feature' | 'general';

export interface Ticket {
  id: number;
  ticket_number: string;
  user_id: number;

  // Details
  category: TicketCategory;
  type: string;
  status: TicketStatus;
  priority: TicketPriority;

  title: string;
  description?: string;

  // Discord references
  channel_id?: string;
  thread_id?: string;
  category_id?: string;

  // Assignment
  assigned_to?: number;
  claimed_by?: number;
  staff_team?: string;

  // Timing
  created_at: Date;
  first_response_at?: Date;
  resolved_at?: Date;
  closed_at?: Date;
  last_activity_at: Date;
  sla_breach_time?: Date;

  // Metadata
  tags: string[];
  custom_fields: Record<string, any>;
  escalated_reason?: string;
  escalated_at?: Date;

  // Closure
  close_reason?: string;
  transcript_url?: string;

  // Feedback
  satisfaction_rating?: number;
  feedback_note?: string;
  feedback_at?: Date;

  updated_at: Date;
}

export interface CreateTicketInput {
  user_id: number;
  category: TicketCategory;
  type: string;
  priority?: TicketPriority;
  title: string;
  description?: string;
  channel_id?: string;
  thread_id?: string;
  tags?: string[];
}

export interface UpdateTicketInput {
  status?: TicketStatus;
  priority?: TicketPriority;
  assigned_to?: number;
  claimed_by?: number;
  first_response_at?: Date;
  resolved_at?: Date;
  closed_at?: Date;
  close_reason?: string;
  satisfaction_rating?: number;
  feedback_note?: string;
}

export interface TicketActivity {
  id: number;
  ticket_id: number;
  user_id?: number;

  activity_type: string;
  description: string;
  old_value?: string;
  new_value?: string;
  metadata: Record<string, any>;

  created_at: Date;
}

export interface TicketStats {
  id: number;
  date: Date;
  category?: string;

  total_created: number;
  total_resolved: number;
  total_closed: number;
  avg_resolution_time?: number;
  avg_first_response_time?: number;
  avg_satisfaction_rating?: number;

  sla_met: number;
  sla_breached: number;

  created_at: Date;
}

// ============================================================================
// ANALYTICS MODELS
// ============================================================================

export interface ServerMetrics {
  id: number;

  // Member counts
  total_members: number;
  online_members: number;
  active_members: number;
  new_members_today: number;
  left_members_today: number;

  // Activity
  total_messages_today: number;
  total_reactions_today: number;
  total_voice_minutes_today: number;

  // Channels
  total_channels: number;
  active_channels_today: number;

  // Engagement
  engagement_score: number;
  retention_rate: number;

  recorded_at: Date;
}

export interface UserEngagement {
  id: number;
  user_id: number;
  date: Date;

  // Activity
  messages_sent: number;
  reactions_given: number;
  reactions_received: number;
  voice_minutes: number;

  // Contributions
  helpful_actions: number;
  solutions_provided: number;
  tickets_helped: number;

  // Score
  daily_score: number;

  created_at: Date;
}

export interface ChannelActivity {
  id: number;
  channel_id: string;
  channel_name?: string;
  date: Date;

  // Metrics
  message_count: number;
  unique_users: number;
  reaction_count: number;
  thread_count: number;

  // Engagement
  avg_messages_per_user: number;
  peak_hour?: number;

  created_at: Date;
}

export interface DailyStats {
  id: number;
  date: Date;

  // Growth
  new_users: number;
  returning_users: number;
  churned_users: number;

  // Activity
  total_messages: number;
  total_reactions: number;
  total_voice_minutes: number;

  // Quality
  quality_posts: number;
  solutions_marked: number;

  // Moderation
  warnings_issued: number;
  timeouts_issued: number;
  bans_issued: number;

  // Support
  tickets_created: number;
  tickets_resolved: number;
  avg_ticket_resolution_time?: number;

  created_at: Date;
}

// ============================================================================
// MODERATION MODELS
// ============================================================================

export type WarningSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface Warning {
  id: number;
  user_id: number;
  moderator_id: number;

  reason: string;
  severity: WarningSeverity;
  points: number;

  active: boolean;
  expires_at?: Date;

  created_at: Date;
  updated_at: Date;
}

export interface Timeout {
  id: number;
  user_id: number;
  moderator_id: number;

  reason: string;
  duration_minutes: number;

  started_at: Date;
  ends_at: Date;
  ended_early: boolean;
  ended_at?: Date;

  active: boolean;
}

export type BanType = 'permanent' | 'temporary';

export interface Ban {
  id: number;
  user_id: number;
  moderator_id: number;

  reason: string;
  ban_type: BanType;

  duration_days?: number;
  ends_at?: Date;

  appeal_eligible: boolean;
  appeal_eligible_at?: Date;

  active: boolean;
  lifted_at?: Date;
  lifted_by?: number;
  lift_reason?: string;

  created_at: Date;
}

export type AppealStatus = 'pending' | 'under_review' | 'approved' | 'denied';
export type AppealDecision = 'approved' | 'denied' | 'reduced';

export interface Appeal {
  id: number;
  user_id: number;
  ban_id?: number;
  warning_id?: number;

  appeal_type: string;
  appeal_text: string;
  status: AppealStatus;

  reviewed_by?: number;
  reviewed_at?: Date;
  review_notes?: string;
  decision?: AppealDecision;

  created_at: Date;
}

export interface AuditLog {
  id: number;

  action_type: string;
  target_type: string;
  target_id: number;

  actor_id?: number;
  actor_name?: string;

  details: Record<string, any>;
  reason?: string;

  created_at: Date;
}

export type RaidSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface RaidEvent {
  id: number;

  event_type: string;
  severity: RaidSeverity;

  trigger_count: number;
  time_window_seconds: number;
  pattern_matched?: string;

  auto_action_taken?: string;
  manual_review_required: boolean;
  resolved: boolean;
  resolved_at?: Date;

  affected_users: string[];
  metadata: Record<string, any>;

  detected_at: Date;
}

// ============================================================================
// GAMIFICATION MODELS
// ============================================================================

export type AchievementRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface Achievement {
  id: number;
  achievement_key: string;

  name: string;
  description?: string;
  category: string;

  requirement_type: string;
  requirement_value: number;

  xp_reward: number;
  coin_reward: number;
  role_reward?: string;

  icon_emoji?: string;
  rarity: AchievementRarity;

  active: boolean;
  created_at: Date;
}

export interface UserAchievement {
  id: number;
  user_id: number;
  achievement_id: number;

  progress: number;
  completed: boolean;
  completed_at?: Date;

  notified: boolean;

  created_at: Date;
}

export interface Leaderboard {
  id: number;

  leaderboard_type: string;
  period: string;
  period_start: Date;
  period_end: Date;

  rankings: Array<{
    user_id: number;
    username: string;
    score: number;
    rank: number;
  }>;

  created_at: Date;
}

export interface Transaction {
  id: number;
  user_id: number;

  transaction_type: string;
  amount: number;
  balance_after: number;

  reason?: string;
  metadata: Record<string, any>;

  created_at: Date;
}

// ============================================================================
// FORUM MODELS
// ============================================================================

export type ForumPostStatus = 'active' | 'archived' | 'deleted' | 'locked';

export interface ForumPost {
  id: number;
  user_id: number;

  title: string;
  content: string;
  category: string;

  // Discord
  channel_id?: string;
  thread_id?: string;
  message_id?: string;

  // Quality
  quality_score: number;
  has_code_examples: boolean;
  has_images: boolean;
  word_count: number;

  // Engagement
  view_count: number;
  reply_count: number;
  reaction_count: number;
  helpful_count: number;

  // Solution
  marked_as_solution: boolean;
  solution_marked_at?: Date;

  // Status
  status: ForumPostStatus;
  pinned: boolean;
  locked: boolean;

  tags: string[];

  created_at: Date;
  updated_at: Date;
}

export interface ExpertBadge {
  id: number;
  user_id: number;

  badge_type: string;
  category?: string;

  solutions_count: number;
  positive_feedback_rate: number;
  months_active: number;

  earned_at: Date;
  active: boolean;
}

// ============================================================================
// NOTIFICATION MODELS
// ============================================================================

export type NotificationPriority = 'low' | 'medium' | 'high' | 'critical';
export type NotificationMethod = 'discord' | 'email' | 'sms' | 'push';

export interface Notification {
  id: number;
  user_id: number;

  notification_type: string;
  priority: NotificationPriority;

  title: string;
  message: string;

  delivery_method: NotificationMethod;
  delivered: boolean;
  delivered_at?: Date;

  read: boolean;
  read_at?: Date;

  action_url?: string;
  reference_id?: string;
  reference_type?: string;

  metadata: Record<string, any>;

  expires_at?: Date;
  created_at: Date;
}

export interface UserNotificationPreferences {
  id: number;
  user_id: number;

  // Notification types
  ticket_updates: boolean;
  mentions: boolean;
  achievements: boolean;
  level_ups: boolean;
  forum_replies: boolean;
  moderation_actions: boolean;
  system_announcements: boolean;

  // Delivery
  dm_notifications: boolean;
  email_notifications: boolean;
  quiet_hours_enabled: boolean;
  quiet_hours_start?: string;
  quiet_hours_end?: string;

  updated_at: Date;
}

export interface AlertHistory {
  id: number;

  alert_type: string;
  severity: string;

  title: string;
  message: string;

  target_users: string[];
  target_roles: string[];
  target_channels: string[];

  sent_count: number;
  failed_count: number;

  metadata: Record<string, any>;

  created_at: Date;
}

// ============================================================================
// CONFIGURATION MODELS
// ============================================================================

export interface ServerConfig {
  id: number;
  guild_id: string;

  // General
  prefix: string;
  language: string;
  timezone: string;

  // Features
  tickets_enabled: boolean;
  analytics_enabled: boolean;
  automod_enabled: boolean;
  gamification_enabled: boolean;
  forum_enabled: boolean;

  // Limits
  max_tickets_per_user: number;
  max_warnings_before_ban: number;
  message_cooldown_seconds: number;

  config_data: Record<string, any>;

  created_at: Date;
  updated_at: Date;
}

export interface RoleMapping {
  id: number;
  guild_id: string;

  role_type: string;
  discord_role_id: string;
  role_name?: string;

  permissions: string[];

  active: boolean;
  created_at: Date;
}

export interface ChannelMapping {
  id: number;
  guild_id: string;

  channel_type: string;
  discord_channel_id: string;
  channel_name?: string;

  config: Record<string, any>;

  active: boolean;
  created_at: Date;
}

// ============================================================================
// UTILITY TYPES
// ============================================================================

export type Pagination<T> = {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

export type SortOrder = 'ASC' | 'DESC';

export interface QueryOptions {
  page?: number;
  pageSize?: number;
  sortBy?: string;
  sortOrder?: SortOrder;
  filters?: Record<string, any>;
}

// ============================================================================
// EXPORT ALL MODELS
// ============================================================================

export * from './user';
export * from './ticket';
export * from './analytics';
export * from './moderation';
export * from './gamification';
export * from './forum';
export * from './notification';
export * from './config';
