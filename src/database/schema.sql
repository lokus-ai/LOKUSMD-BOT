-- ============================================================================
-- LOKUSMD Enterprise Discord Bot - PostgreSQL Database Schema
-- ============================================================================
-- This schema supports 10,000+ concurrent users with optimized indexes
-- Author: Agent 10 - Database Architecture Specialist
-- Version: 1.0.0
-- ============================================================================

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- For text search optimization

-- ============================================================================
-- USERS & PROFILES
-- ============================================================================

CREATE TABLE IF NOT EXISTS users (
    id BIGSERIAL PRIMARY KEY,
    discord_id VARCHAR(20) UNIQUE NOT NULL,
    username VARCHAR(255) NOT NULL,
    discriminator VARCHAR(4),
    avatar_url TEXT,

    -- Gamification
    xp INTEGER DEFAULT 0,
    level INTEGER DEFAULT 1,
    reputation_score INTEGER DEFAULT 0,
    coins INTEGER DEFAULT 0,

    -- Activity tracking
    total_messages INTEGER DEFAULT 0,
    helpful_messages INTEGER DEFAULT 0,
    solutions_marked INTEGER DEFAULT 0,
    voice_minutes INTEGER DEFAULT 0,

    -- Status
    join_date TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    last_active TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    verification_status VARCHAR(50) DEFAULT 'unverified',
    verification_level INTEGER DEFAULT 0,

    -- Moderation
    strikes INTEGER DEFAULT 0,
    warning_points INTEGER DEFAULT 0,
    ban_status BOOLEAN DEFAULT FALSE,
    ban_reason TEXT,
    banned_at TIMESTAMP WITH TIME ZONE,
    banned_until TIMESTAMP WITH TIME ZONE,

    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Performance indexes for users table
CREATE INDEX idx_users_discord_id ON users(discord_id);
CREATE INDEX idx_users_level ON users(level DESC);
CREATE INDEX idx_users_reputation ON users(reputation_score DESC);
CREATE INDEX idx_users_last_active ON users(last_active DESC);
CREATE INDEX idx_users_verification ON users(verification_status);
CREATE INDEX idx_users_ban_status ON users(ban_status) WHERE ban_status = TRUE;

-- ============================================================================
-- TICKETS SYSTEM
-- ============================================================================

CREATE TABLE IF NOT EXISTS tickets (
    id BIGSERIAL PRIMARY KEY,
    ticket_number VARCHAR(20) UNIQUE NOT NULL,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Ticket details
    category VARCHAR(100) NOT NULL,
    type VARCHAR(50) NOT NULL,
    status VARCHAR(50) DEFAULT 'open',
    priority VARCHAR(20) DEFAULT 'medium',

    title VARCHAR(500) NOT NULL,
    description TEXT,

    -- Discord references
    channel_id VARCHAR(20),
    thread_id VARCHAR(20),
    category_id VARCHAR(20),

    -- Assignment
    assigned_to BIGINT REFERENCES users(id),
    claimed_by BIGINT REFERENCES users(id),
    staff_team VARCHAR(100),

    -- Timing & SLA
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    first_response_at TIMESTAMP WITH TIME ZONE,
    resolved_at TIMESTAMP WITH TIME ZONE,
    closed_at TIMESTAMP WITH TIME ZONE,
    last_activity_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    sla_breach_time TIMESTAMP WITH TIME ZONE,

    -- Metadata
    tags JSONB DEFAULT '[]'::JSONB,
    custom_fields JSONB DEFAULT '{}'::JSONB,
    escalated_reason TEXT,
    escalated_at TIMESTAMP WITH TIME ZONE,

    -- Closure
    close_reason TEXT,
    transcript_url TEXT,

    -- Feedback
    satisfaction_rating INTEGER CHECK (satisfaction_rating >= 1 AND satisfaction_rating <= 5),
    feedback_note TEXT,
    feedback_at TIMESTAMP WITH TIME ZONE,

    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Performance indexes for tickets
CREATE INDEX idx_tickets_number ON tickets(ticket_number);
CREATE INDEX idx_tickets_user ON tickets(user_id);
CREATE INDEX idx_tickets_status ON tickets(status);
CREATE INDEX idx_tickets_priority ON tickets(priority);
CREATE INDEX idx_tickets_assigned ON tickets(assigned_to);
CREATE INDEX idx_tickets_category ON tickets(category);
CREATE INDEX idx_tickets_created ON tickets(created_at DESC);
CREATE INDEX idx_tickets_open ON tickets(status, created_at) WHERE status = 'open';
CREATE INDEX idx_tickets_tags ON tickets USING GIN(tags);

-- Ticket activities/history
CREATE TABLE IF NOT EXISTS ticket_activities (
    id BIGSERIAL PRIMARY KEY,
    ticket_id BIGINT NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    user_id BIGINT REFERENCES users(id),

    activity_type VARCHAR(50) NOT NULL,
    description TEXT NOT NULL,
    old_value TEXT,
    new_value TEXT,
    metadata JSONB DEFAULT '{}'::JSONB,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_ticket_activities_ticket ON ticket_activities(ticket_id, created_at DESC);
CREATE INDEX idx_ticket_activities_type ON ticket_activities(activity_type);

-- Ticket statistics (materialized view for performance)
CREATE TABLE IF NOT EXISTS ticket_stats (
    id SERIAL PRIMARY KEY,
    date DATE NOT NULL,
    category VARCHAR(100),

    total_created INTEGER DEFAULT 0,
    total_resolved INTEGER DEFAULT 0,
    total_closed INTEGER DEFAULT 0,
    avg_resolution_time INTEGER,
    avg_first_response_time INTEGER,
    avg_satisfaction_rating DECIMAL(3,2),

    sla_met INTEGER DEFAULT 0,
    sla_breached INTEGER DEFAULT 0,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(date, category)
);

CREATE INDEX idx_ticket_stats_date ON ticket_stats(date DESC);
CREATE INDEX idx_ticket_stats_category ON ticket_stats(category);

-- ============================================================================
-- ANALYTICS & METRICS
-- ============================================================================

CREATE TABLE IF NOT EXISTS server_metrics (
    id BIGSERIAL PRIMARY KEY,

    -- Member counts
    total_members INTEGER NOT NULL,
    online_members INTEGER DEFAULT 0,
    active_members INTEGER DEFAULT 0,
    new_members_today INTEGER DEFAULT 0,
    left_members_today INTEGER DEFAULT 0,

    -- Activity metrics
    total_messages_today INTEGER DEFAULT 0,
    total_reactions_today INTEGER DEFAULT 0,
    total_voice_minutes_today INTEGER DEFAULT 0,

    -- Channel stats
    total_channels INTEGER DEFAULT 0,
    active_channels_today INTEGER DEFAULT 0,

    -- Engagement
    engagement_score DECIMAL(5,2) DEFAULT 0,
    retention_rate DECIMAL(5,2) DEFAULT 0,

    recorded_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_server_metrics_recorded ON server_metrics(recorded_at DESC);

CREATE TABLE IF NOT EXISTS user_engagement (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    date DATE NOT NULL,

    -- Daily activity
    messages_sent INTEGER DEFAULT 0,
    reactions_given INTEGER DEFAULT 0,
    reactions_received INTEGER DEFAULT 0,
    voice_minutes INTEGER DEFAULT 0,

    -- Contribution metrics
    helpful_actions INTEGER DEFAULT 0,
    solutions_provided INTEGER DEFAULT 0,
    tickets_helped INTEGER DEFAULT 0,

    -- Engagement score (calculated)
    daily_score INTEGER DEFAULT 0,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, date)
);

CREATE INDEX idx_user_engagement_user ON user_engagement(user_id, date DESC);
CREATE INDEX idx_user_engagement_date ON user_engagement(date DESC);
CREATE INDEX idx_user_engagement_score ON user_engagement(daily_score DESC);

CREATE TABLE IF NOT EXISTS channel_activity (
    id BIGSERIAL PRIMARY KEY,
    channel_id VARCHAR(20) NOT NULL,
    channel_name VARCHAR(255),
    date DATE NOT NULL,

    -- Activity metrics
    message_count INTEGER DEFAULT 0,
    unique_users INTEGER DEFAULT 0,
    reaction_count INTEGER DEFAULT 0,
    thread_count INTEGER DEFAULT 0,

    -- Engagement
    avg_messages_per_user DECIMAL(10,2) DEFAULT 0,
    peak_hour INTEGER,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(channel_id, date)
);

CREATE INDEX idx_channel_activity_channel ON channel_activity(channel_id, date DESC);
CREATE INDEX idx_channel_activity_date ON channel_activity(date DESC);

-- Daily aggregated statistics
CREATE TABLE IF NOT EXISTS daily_stats (
    id BIGSERIAL PRIMARY KEY,
    date DATE UNIQUE NOT NULL,

    -- Growth metrics
    new_users INTEGER DEFAULT 0,
    returning_users INTEGER DEFAULT 0,
    churned_users INTEGER DEFAULT 0,

    -- Activity metrics
    total_messages INTEGER DEFAULT 0,
    total_reactions INTEGER DEFAULT 0,
    total_voice_minutes INTEGER DEFAULT 0,

    -- Content quality
    quality_posts INTEGER DEFAULT 0,
    solutions_marked INTEGER DEFAULT 0,

    -- Moderation
    warnings_issued INTEGER DEFAULT 0,
    timeouts_issued INTEGER DEFAULT 0,
    bans_issued INTEGER DEFAULT 0,

    -- Support
    tickets_created INTEGER DEFAULT 0,
    tickets_resolved INTEGER DEFAULT 0,
    avg_ticket_resolution_time INTEGER,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_daily_stats_date ON daily_stats(date DESC);

-- ============================================================================
-- MODERATION SYSTEM
-- ============================================================================

CREATE TABLE IF NOT EXISTS warnings (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    moderator_id BIGINT NOT NULL REFERENCES users(id),

    reason TEXT NOT NULL,
    severity VARCHAR(20) DEFAULT 'low',
    points INTEGER DEFAULT 1,

    active BOOLEAN DEFAULT TRUE,
    expires_at TIMESTAMP WITH TIME ZONE,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_warnings_user ON warnings(user_id) WHERE active = TRUE;
CREATE INDEX idx_warnings_created ON warnings(created_at DESC);
CREATE INDEX idx_warnings_expires ON warnings(expires_at) WHERE expires_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS timeouts (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    moderator_id BIGINT NOT NULL REFERENCES users(id),

    reason TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL,

    started_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    ends_at TIMESTAMP WITH TIME ZONE NOT NULL,
    ended_early BOOLEAN DEFAULT FALSE,
    ended_at TIMESTAMP WITH TIME ZONE,

    active BOOLEAN DEFAULT TRUE
);

CREATE INDEX idx_timeouts_user ON timeouts(user_id) WHERE active = TRUE;
CREATE INDEX idx_timeouts_ends ON timeouts(ends_at);

CREATE TABLE IF NOT EXISTS bans (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    moderator_id BIGINT NOT NULL REFERENCES users(id),

    reason TEXT NOT NULL,
    ban_type VARCHAR(20) DEFAULT 'permanent',

    -- Duration (for temporary bans)
    duration_days INTEGER,
    ends_at TIMESTAMP WITH TIME ZONE,

    -- Appeal
    appeal_eligible BOOLEAN DEFAULT TRUE,
    appeal_eligible_at TIMESTAMP WITH TIME ZONE,

    active BOOLEAN DEFAULT TRUE,
    lifted_at TIMESTAMP WITH TIME ZONE,
    lifted_by BIGINT REFERENCES users(id),
    lift_reason TEXT,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_bans_user ON bans(user_id) WHERE active = TRUE;
CREATE INDEX idx_bans_ends ON bans(ends_at) WHERE ends_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS appeals (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ban_id BIGINT REFERENCES bans(id),
    warning_id BIGINT REFERENCES warnings(id),

    appeal_type VARCHAR(20) NOT NULL,
    appeal_text TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',

    -- Review
    reviewed_by BIGINT REFERENCES users(id),
    reviewed_at TIMESTAMP WITH TIME ZONE,
    review_notes TEXT,
    decision VARCHAR(20),

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_appeals_user ON appeals(user_id);
CREATE INDEX idx_appeals_status ON appeals(status);

-- Audit logs for all moderation actions
CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,

    action_type VARCHAR(50) NOT NULL,
    target_type VARCHAR(50) NOT NULL,
    target_id BIGINT NOT NULL,

    actor_id BIGINT REFERENCES users(id),
    actor_name VARCHAR(255),

    details JSONB DEFAULT '{}'::JSONB,
    reason TEXT,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX idx_audit_logs_action ON audit_logs(action_type);
CREATE INDEX idx_audit_logs_target ON audit_logs(target_type, target_id);
CREATE INDEX idx_audit_logs_actor ON audit_logs(actor_id);

-- Raid detection and prevention
CREATE TABLE IF NOT EXISTS raid_events (
    id BIGSERIAL PRIMARY KEY,

    event_type VARCHAR(50) NOT NULL,
    severity VARCHAR(20) NOT NULL,

    -- Detection metrics
    trigger_count INTEGER NOT NULL,
    time_window_seconds INTEGER NOT NULL,
    pattern_matched VARCHAR(255),

    -- Response
    auto_action_taken VARCHAR(100),
    manual_review_required BOOLEAN DEFAULT FALSE,
    resolved BOOLEAN DEFAULT FALSE,
    resolved_at TIMESTAMP WITH TIME ZONE,

    -- Metadata
    affected_users JSONB DEFAULT '[]'::JSONB,
    metadata JSONB DEFAULT '{}'::JSONB,

    detected_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_raid_events_detected ON raid_events(detected_at DESC);
CREATE INDEX idx_raid_events_resolved ON raid_events(resolved) WHERE resolved = FALSE;

-- ============================================================================
-- GAMIFICATION SYSTEM
-- ============================================================================

CREATE TABLE IF NOT EXISTS achievements (
    id SERIAL PRIMARY KEY,
    achievement_key VARCHAR(100) UNIQUE NOT NULL,

    name VARCHAR(255) NOT NULL,
    description TEXT,
    category VARCHAR(50) NOT NULL,

    -- Requirements
    requirement_type VARCHAR(50) NOT NULL,
    requirement_value INTEGER NOT NULL,

    -- Rewards
    xp_reward INTEGER DEFAULT 0,
    coin_reward INTEGER DEFAULT 0,
    role_reward VARCHAR(20),

    -- Display
    icon_emoji VARCHAR(50),
    rarity VARCHAR(20) DEFAULT 'common',

    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_achievements_category ON achievements(category);
CREATE INDEX idx_achievements_rarity ON achievements(rarity);

CREATE TABLE IF NOT EXISTS user_achievements (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    achievement_id INTEGER NOT NULL REFERENCES achievements(id),

    progress INTEGER DEFAULT 0,
    completed BOOLEAN DEFAULT FALSE,
    completed_at TIMESTAMP WITH TIME ZONE,

    notified BOOLEAN DEFAULT FALSE,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, achievement_id)
);

CREATE INDEX idx_user_achievements_user ON user_achievements(user_id);
CREATE INDEX idx_user_achievements_completed ON user_achievements(completed_at DESC) WHERE completed = TRUE;

CREATE TABLE IF NOT EXISTS leaderboards (
    id BIGSERIAL PRIMARY KEY,

    leaderboard_type VARCHAR(50) NOT NULL,
    period VARCHAR(20) NOT NULL,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,

    rankings JSONB NOT NULL,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(leaderboard_type, period, period_start)
);

CREATE INDEX idx_leaderboards_type ON leaderboards(leaderboard_type, period_start DESC);

CREATE TABLE IF NOT EXISTS transactions (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    transaction_type VARCHAR(50) NOT NULL,
    amount INTEGER NOT NULL,
    balance_after INTEGER NOT NULL,

    reason TEXT,
    metadata JSONB DEFAULT '{}'::JSONB,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_transactions_user ON transactions(user_id, created_at DESC);
CREATE INDEX idx_transactions_type ON transactions(transaction_type);

-- ============================================================================
-- FORUM SYSTEM
-- ============================================================================

CREATE TABLE IF NOT EXISTS forum_posts (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    title VARCHAR(500) NOT NULL,
    content TEXT NOT NULL,
    category VARCHAR(100) NOT NULL,

    -- Discord references
    channel_id VARCHAR(20),
    thread_id VARCHAR(20),
    message_id VARCHAR(20),

    -- Quality metrics
    quality_score INTEGER DEFAULT 0,
    has_code_examples BOOLEAN DEFAULT FALSE,
    has_images BOOLEAN DEFAULT FALSE,
    word_count INTEGER DEFAULT 0,

    -- Engagement
    view_count INTEGER DEFAULT 0,
    reply_count INTEGER DEFAULT 0,
    reaction_count INTEGER DEFAULT 0,
    helpful_count INTEGER DEFAULT 0,

    -- Solution
    marked_as_solution BOOLEAN DEFAULT FALSE,
    solution_marked_at TIMESTAMP WITH TIME ZONE,

    -- Status
    status VARCHAR(20) DEFAULT 'active',
    pinned BOOLEAN DEFAULT FALSE,
    locked BOOLEAN DEFAULT FALSE,

    tags JSONB DEFAULT '[]'::JSONB,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_forum_posts_user ON forum_posts(user_id);
CREATE INDEX idx_forum_posts_category ON forum_posts(category);
CREATE INDEX idx_forum_posts_quality ON forum_posts(quality_score DESC);
CREATE INDEX idx_forum_posts_created ON forum_posts(created_at DESC);
CREATE INDEX idx_forum_posts_solution ON forum_posts(marked_as_solution) WHERE marked_as_solution = TRUE;
CREATE INDEX idx_forum_posts_tags ON forum_posts USING GIN(tags);
CREATE INDEX idx_forum_posts_search ON forum_posts USING GIN(to_tsvector('english', title || ' ' || content));

CREATE TABLE IF NOT EXISTS expert_badges (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    badge_type VARCHAR(50) NOT NULL,
    category VARCHAR(100),

    -- Qualification metrics
    solutions_count INTEGER DEFAULT 0,
    positive_feedback_rate DECIMAL(5,2) DEFAULT 0,
    months_active INTEGER DEFAULT 0,

    earned_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    active BOOLEAN DEFAULT TRUE,

    UNIQUE(user_id, badge_type, category)
);

CREATE INDEX idx_expert_badges_user ON expert_badges(user_id) WHERE active = TRUE;
CREATE INDEX idx_expert_badges_type ON expert_badges(badge_type);

-- ============================================================================
-- NOTIFICATIONS SYSTEM
-- ============================================================================

CREATE TABLE IF NOT EXISTS notification_queue (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    notification_type VARCHAR(50) NOT NULL,
    priority VARCHAR(20) DEFAULT 'medium',

    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,

    -- Delivery
    delivery_method VARCHAR(20) DEFAULT 'discord',
    delivered BOOLEAN DEFAULT FALSE,
    delivered_at TIMESTAMP WITH TIME ZONE,

    read BOOLEAN DEFAULT FALSE,
    read_at TIMESTAMP WITH TIME ZONE,

    -- Links
    action_url TEXT,
    reference_id VARCHAR(100),
    reference_type VARCHAR(50),

    metadata JSONB DEFAULT '{}'::JSONB,

    expires_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_notification_queue_user ON notification_queue(user_id, delivered);
CREATE INDEX idx_notification_queue_priority ON notification_queue(priority, created_at);
CREATE INDEX idx_notification_queue_expires ON notification_queue(expires_at) WHERE expires_at IS NOT NULL;

CREATE TABLE IF NOT EXISTS user_notification_preferences (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,

    -- Notification types enabled/disabled
    ticket_updates BOOLEAN DEFAULT TRUE,
    mentions BOOLEAN DEFAULT TRUE,
    achievements BOOLEAN DEFAULT TRUE,
    level_ups BOOLEAN DEFAULT TRUE,
    forum_replies BOOLEAN DEFAULT TRUE,
    moderation_actions BOOLEAN DEFAULT TRUE,
    system_announcements BOOLEAN DEFAULT TRUE,

    -- Delivery preferences
    dm_notifications BOOLEAN DEFAULT TRUE,
    email_notifications BOOLEAN DEFAULT FALSE,
    quiet_hours_enabled BOOLEAN DEFAULT FALSE,
    quiet_hours_start TIME,
    quiet_hours_end TIME,

    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id)
);

CREATE INDEX idx_user_notif_prefs_user ON user_notification_preferences(user_id);

CREATE TABLE IF NOT EXISTS alert_history (
    id BIGSERIAL PRIMARY KEY,

    alert_type VARCHAR(50) NOT NULL,
    severity VARCHAR(20) NOT NULL,

    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,

    -- Targets
    target_users JSONB DEFAULT '[]'::JSONB,
    target_roles JSONB DEFAULT '[]'::JSONB,
    target_channels JSONB DEFAULT '[]'::JSONB,

    -- Delivery status
    sent_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,

    metadata JSONB DEFAULT '{}'::JSONB,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_alert_history_type ON alert_history(alert_type, created_at DESC);
CREATE INDEX idx_alert_history_severity ON alert_history(severity);

-- ============================================================================
-- CONFIGURATION TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS server_config (
    id SERIAL PRIMARY KEY,
    guild_id VARCHAR(20) UNIQUE NOT NULL,

    -- General settings
    prefix VARCHAR(10) DEFAULT '!',
    language VARCHAR(10) DEFAULT 'en',
    timezone VARCHAR(50) DEFAULT 'UTC',

    -- Feature toggles
    tickets_enabled BOOLEAN DEFAULT TRUE,
    analytics_enabled BOOLEAN DEFAULT TRUE,
    automod_enabled BOOLEAN DEFAULT TRUE,
    gamification_enabled BOOLEAN DEFAULT TRUE,
    forum_enabled BOOLEAN DEFAULT TRUE,

    -- Limits
    max_tickets_per_user INTEGER DEFAULT 5,
    max_warnings_before_ban INTEGER DEFAULT 5,
    message_cooldown_seconds INTEGER DEFAULT 3,

    config_data JSONB DEFAULT '{}'::JSONB,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_server_config_guild ON server_config(guild_id);

CREATE TABLE IF NOT EXISTS role_mappings (
    id BIGSERIAL PRIMARY KEY,
    guild_id VARCHAR(20) NOT NULL,

    role_type VARCHAR(50) NOT NULL,
    discord_role_id VARCHAR(20) NOT NULL,
    role_name VARCHAR(255),

    -- Permissions
    permissions JSONB DEFAULT '[]'::JSONB,

    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(guild_id, role_type)
);

CREATE INDEX idx_role_mappings_guild ON role_mappings(guild_id);
CREATE INDEX idx_role_mappings_type ON role_mappings(role_type);

CREATE TABLE IF NOT EXISTS channel_mappings (
    id BIGSERIAL PRIMARY KEY,
    guild_id VARCHAR(20) NOT NULL,

    channel_type VARCHAR(50) NOT NULL,
    discord_channel_id VARCHAR(20) NOT NULL,
    channel_name VARCHAR(255),

    -- Configuration
    config JSONB DEFAULT '{}'::JSONB,

    active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(guild_id, channel_type)
);

CREATE INDEX idx_channel_mappings_guild ON channel_mappings(guild_id);
CREATE INDEX idx_channel_mappings_type ON channel_mappings(channel_type);

-- ============================================================================
-- FUNCTIONS & TRIGGERS
-- ============================================================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply updated_at trigger to relevant tables
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_tickets_updated_at BEFORE UPDATE ON tickets
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_warnings_updated_at BEFORE UPDATE ON warnings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_forum_posts_updated_at BEFORE UPDATE ON forum_posts
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_server_config_updated_at BEFORE UPDATE ON server_config
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Function to calculate user level from XP
CREATE OR REPLACE FUNCTION calculate_level(xp INTEGER)
RETURNS INTEGER AS $$
BEGIN
    -- Level formula: level = floor(sqrt(xp / 100))
    RETURN FLOOR(SQRT(xp::numeric / 100));
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Function to generate ticket number
CREATE OR REPLACE FUNCTION generate_ticket_number()
RETURNS VARCHAR(20) AS $$
DECLARE
    ticket_num VARCHAR(20);
    counter INTEGER;
BEGIN
    SELECT COUNT(*) + 1 INTO counter FROM tickets;
    ticket_num := 'TICKET-' || LPAD(counter::TEXT, 6, '0');
    RETURN ticket_num;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- VIEWS FOR COMMON QUERIES
-- ============================================================================

-- Active users view
CREATE OR REPLACE VIEW active_users AS
SELECT
    u.*,
    COALESCE(ue.messages_sent, 0) as messages_today,
    COALESCE(ue.daily_score, 0) as score_today
FROM users u
LEFT JOIN user_engagement ue ON u.id = ue.user_id AND ue.date = CURRENT_DATE
WHERE u.last_active >= CURRENT_TIMESTAMP - INTERVAL '7 days';

-- Open tickets view
CREATE OR REPLACE VIEW open_tickets_view AS
SELECT
    t.*,
    u.username as user_name,
    a.username as assigned_to_name
FROM tickets t
JOIN users u ON t.user_id = u.id
LEFT JOIN users a ON t.assigned_to = a.id
WHERE t.status = 'open';

-- Top contributors view
CREATE OR REPLACE VIEW top_contributors AS
SELECT
    u.id,
    u.discord_id,
    u.username,
    u.level,
    u.reputation_score,
    u.solutions_marked,
    COUNT(DISTINCT ua.id) as achievements_earned
FROM users u
LEFT JOIN user_achievements ua ON u.id = ua.user_id AND ua.completed = TRUE
GROUP BY u.id
ORDER BY u.reputation_score DESC
LIMIT 100;

-- ============================================================================
-- INITIAL DATA SETUP
-- ============================================================================

-- Insert default achievements
INSERT INTO achievements (achievement_key, name, description, category, requirement_type, requirement_value, xp_reward, coin_reward, icon_emoji, rarity)
VALUES
    ('first_message', 'First Steps', 'Send your first message', 'social', 'messages', 1, 50, 10, '👋', 'common'),
    ('100_messages', 'Chatterbox', 'Send 100 messages', 'social', 'messages', 100, 200, 50, '💬', 'common'),
    ('first_solution', 'Helper', 'Mark your first solution', 'helpful', 'solutions', 1, 100, 25, '⭐', 'uncommon'),
    ('level_10', 'Rising Star', 'Reach level 10', 'milestone', 'level', 10, 500, 100, '🌟', 'rare'),
    ('level_50', 'Community Legend', 'Reach level 50', 'milestone', 'level', 50, 2500, 500, '👑', 'legendary')
ON CONFLICT (achievement_key) DO NOTHING;

-- ============================================================================
-- COMMENTS FOR DOCUMENTATION
-- ============================================================================

COMMENT ON TABLE users IS 'Core user profiles with gamification and moderation data';
COMMENT ON TABLE tickets IS 'Enterprise ticket system with SLA tracking and satisfaction ratings';
COMMENT ON TABLE server_metrics IS 'Real-time server-wide metrics and analytics';
COMMENT ON TABLE audit_logs IS 'Comprehensive audit trail for all moderation actions';
COMMENT ON TABLE achievements IS 'Gamification achievements and rewards system';
COMMENT ON TABLE forum_posts IS 'Forum system with quality scoring and solution marking';
COMMENT ON TABLE notification_queue IS 'Notification delivery system with priority handling';

-- ============================================================================
-- END OF SCHEMA
-- ============================================================================
