-- ============================================================================
-- GitHub Advanced Integration & Integration Hub Tables
-- Migration 004
-- ============================================================================

-- GitHub User Mappings (GitHub username to Discord ID)
CREATE TABLE IF NOT EXISTS github_user_mappings (
    id BIGSERIAL PRIMARY KEY,
    github_username VARCHAR(255) UNIQUE NOT NULL,
    discord_id VARCHAR(20) NOT NULL,
    guild_id VARCHAR(20),

    -- Verification
    verified BOOLEAN DEFAULT FALSE,
    verification_code VARCHAR(100),
    verified_at TIMESTAMP WITH TIME ZONE,

    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_github_user_mappings_discord ON github_user_mappings(discord_id);
CREATE INDEX idx_github_user_mappings_github ON github_user_mappings(github_username);
CREATE INDEX idx_github_user_mappings_guild ON github_user_mappings(guild_id);

-- GitHub Webhook Payloads (for debugging and retry)
CREATE TABLE IF NOT EXISTS github_webhook_payloads (
    id BIGSERIAL PRIMARY KEY,
    delivery_id VARCHAR(100) UNIQUE NOT NULL,
    event_type VARCHAR(50) NOT NULL,

    -- Payload data
    payload JSONB NOT NULL,

    -- Processing status
    status VARCHAR(20) DEFAULT 'pending', -- pending, success, failed
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_github_webhook_delivery ON github_webhook_payloads(delivery_id);
CREATE INDEX idx_github_webhook_event ON github_webhook_payloads(event_type);
CREATE INDEX idx_github_webhook_status ON github_webhook_payloads(status);
CREATE INDEX idx_github_webhook_created ON github_webhook_payloads(created_at DESC);

-- Integrations Table (central hub for all external integrations)
CREATE TABLE IF NOT EXISTS integrations (
    id BIGSERIAL PRIMARY KEY,
    guild_id VARCHAR(20) NOT NULL,

    -- Integration details
    type VARCHAR(50) NOT NULL, -- github, trello, notion, jira, linear, twitter, linkedin, blog
    name VARCHAR(255) NOT NULL,
    enabled BOOLEAN DEFAULT TRUE,

    -- Configuration (JSON object with integration-specific settings)
    config JSONB DEFAULT '{}'::JSONB,

    -- Discord channels to post to
    channels TEXT[] DEFAULT '{}',

    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    -- Ensure only one integration per type per guild
    UNIQUE(guild_id, type)
);

CREATE INDEX idx_integrations_guild ON integrations(guild_id);
CREATE INDEX idx_integrations_type ON integrations(type);
CREATE INDEX idx_integrations_enabled ON integrations(enabled) WHERE enabled = TRUE;

-- Integration Events Log (track all integration events)
CREATE TABLE IF NOT EXISTS integration_events (
    id BIGSERIAL PRIMARY KEY,
    integration_id BIGINT REFERENCES integrations(id) ON DELETE CASCADE,

    -- Event details
    event_type VARCHAR(100) NOT NULL,
    event_data JSONB NOT NULL,

    -- Processing
    status VARCHAR(20) DEFAULT 'pending', -- pending, processed, failed
    error_message TEXT,

    -- Metadata
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    processed_at TIMESTAMP WITH TIME ZONE
);

CREATE INDEX idx_integration_events_integration ON integration_events(integration_id);
CREATE INDEX idx_integration_events_type ON integration_events(event_type);
CREATE INDEX idx_integration_events_status ON integration_events(status);
CREATE INDEX idx_integration_events_created ON integration_events(created_at DESC);

-- Integration Statistics (for monitoring and analytics)
CREATE TABLE IF NOT EXISTS integration_stats (
    id BIGSERIAL PRIMARY KEY,
    integration_id BIGINT REFERENCES integrations(id) ON DELETE CASCADE,
    date DATE NOT NULL,

    -- Metrics
    total_events INTEGER DEFAULT 0,
    successful_events INTEGER DEFAULT 0,
    failed_events INTEGER DEFAULT 0,

    -- Performance
    avg_processing_time_ms INTEGER DEFAULT 0,
    max_processing_time_ms INTEGER DEFAULT 0,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(integration_id, date)
);

CREATE INDEX idx_integration_stats_integration ON integration_stats(integration_id);
CREATE INDEX idx_integration_stats_date ON integration_stats(date DESC);

-- Repository Watch Subscriptions
CREATE TABLE IF NOT EXISTS github_watch_subscriptions (
    id BIGSERIAL PRIMARY KEY,
    guild_id VARCHAR(20) NOT NULL,
    channel_id VARCHAR(20) NOT NULL,

    -- Repository details
    repo_owner VARCHAR(255) NOT NULL,
    repo_name VARCHAR(255) NOT NULL,

    -- Watch settings
    watch_events TEXT[] DEFAULT '{}', -- push, pull_request, issues, release, etc.
    enabled BOOLEAN DEFAULT TRUE,

    -- Filters
    branches TEXT[] DEFAULT '{}', -- specific branches to watch
    labels TEXT[] DEFAULT '{}', -- specific labels to watch
    ignore_authors TEXT[] DEFAULT '{}', -- GitHub usernames to ignore

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,

    UNIQUE(guild_id, channel_id, repo_owner, repo_name)
);

CREATE INDEX idx_github_watch_guild ON github_watch_subscriptions(guild_id);
CREATE INDEX idx_github_watch_channel ON github_watch_subscriptions(channel_id);
CREATE INDEX idx_github_watch_enabled ON github_watch_subscriptions(enabled) WHERE enabled = TRUE;

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- Update updated_at timestamp for github_user_mappings
CREATE TRIGGER update_github_user_mappings_updated_at
BEFORE UPDATE ON github_user_mappings
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Update updated_at timestamp for github_webhook_payloads
CREATE TRIGGER update_github_webhook_payloads_updated_at
BEFORE UPDATE ON github_webhook_payloads
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Update updated_at timestamp for integrations
CREATE TRIGGER update_integrations_updated_at
BEFORE UPDATE ON integrations
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Update updated_at timestamp for github_watch_subscriptions
CREATE TRIGGER update_github_watch_updated_at
BEFORE UPDATE ON github_watch_subscriptions
FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- COMMENTS
-- ============================================================================

COMMENT ON TABLE github_user_mappings IS 'Maps GitHub usernames to Discord user IDs for notifications';
COMMENT ON TABLE github_webhook_payloads IS 'Stores GitHub webhook payloads for debugging and retry logic';
COMMENT ON TABLE integrations IS 'Central hub for managing all external integrations';
COMMENT ON TABLE integration_events IS 'Log of all events received from integrations';
COMMENT ON TABLE integration_stats IS 'Statistics and metrics for integration monitoring';
COMMENT ON TABLE github_watch_subscriptions IS 'Repository watch subscriptions for specific channels';

-- ============================================================================
-- CLEANUP FUNCTION
-- ============================================================================

-- Function to clean up old webhook payloads (keep only last 30 days)
CREATE OR REPLACE FUNCTION cleanup_old_webhook_payloads()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM github_webhook_payloads
    WHERE created_at < NOW() - INTERVAL '30 days'
    AND status = 'success';

    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- Function to clean up old integration events (keep only last 90 days)
CREATE OR REPLACE FUNCTION cleanup_old_integration_events()
RETURNS INTEGER AS $$
DECLARE
    deleted_count INTEGER;
BEGIN
    DELETE FROM integration_events
    WHERE created_at < NOW() - INTERVAL '90 days'
    AND status = 'processed';

    GET DIAGNOSTICS deleted_count = ROW_COUNT;
    RETURN deleted_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================
