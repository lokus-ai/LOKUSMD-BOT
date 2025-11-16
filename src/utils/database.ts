import sqlite3 from 'sqlite3';
import { promisify } from 'util';
import { config } from './config';
import { TicketData, ServerStats, TicketConfig, TicketActivity, TicketStats } from '../types';
import logger from './logger';

class Database {
  private db: sqlite3.Database;
  private dbRun: (sql: string, params?: any[]) => Promise<any>;
  private dbGet: (sql: string, params?: any[]) => Promise<any>;
  private dbAll: (sql: string, params?: any[]) => Promise<any[]>;

  constructor() {
    this.db = new sqlite3.Database(config.database.path);
    this.dbRun = promisify(this.db.run.bind(this.db));
    this.dbGet = promisify(this.db.get.bind(this.db));
    this.dbAll = promisify(this.db.all.bind(this.db));
    this.init();
  }

  private async init() {
    try {
      // Create tables
      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS tickets (
          id TEXT PRIMARY KEY,
          userId TEXT NOT NULL,
          channelId TEXT NOT NULL,
          categoryId TEXT NOT NULL,
          type TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'open',
          priority TEXT NOT NULL DEFAULT 'medium',
          title TEXT NOT NULL,
          description TEXT,
          createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
          closedAt DATETIME,
          resolvedAt DATETIME,
          lastActivity DATETIME DEFAULT CURRENT_TIMESTAMP,
          assignedTo TEXT,
          claimedBy TEXT,
          tags TEXT DEFAULT '[]',
          escalatedReason TEXT,
          slaBreachTime DATETIME,
          transcriptUrl TEXT,
          rating INTEGER,
          feedbackNote TEXT
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS ticket_configs (
          guildId TEXT PRIMARY KEY,
          ticketCategoryId TEXT,
          archiveCategoryId TEXT,
          logChannelId TEXT,
          staffRoles TEXT DEFAULT '[]',
          autoCloseEnabled BOOLEAN DEFAULT 0,
          autoCloseInactivityHours INTEGER DEFAULT 24,
          autoCloseWarningHours INTEGER DEFAULT 2,
          slaEnabled BOOLEAN DEFAULT 0,
          slaLowMinutes INTEGER DEFAULT 1440,
          slaMediumMinutes INTEGER DEFAULT 480,
          slaHighMinutes INTEGER DEFAULT 120,
          slaCriticalMinutes INTEGER DEFAULT 30,
          escalationRoles TEXT DEFAULT '[]',
          maxTicketsPerUser INTEGER DEFAULT 5,
          requireReason BOOLEAN DEFAULT 1,
          enableTranscripts BOOLEAN DEFAULT 1,
          enableRatings BOOLEAN DEFAULT 1,
          categories TEXT DEFAULT '[]'
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS ticket_activities (
          id TEXT PRIMARY KEY,
          ticketId TEXT NOT NULL,
          userId TEXT NOT NULL,
          type TEXT NOT NULL,
          description TEXT NOT NULL,
          metadata TEXT DEFAULT '{}',
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (ticketId) REFERENCES tickets (id)
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS server_stats (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          memberCount INTEGER,
          onlineCount INTEGER,
          channelCount INTEGER,
          roleCount INTEGER,
          lastUpdated DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS user_warnings (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          userId TEXT NOT NULL,
          guildId TEXT NOT NULL,
          reason TEXT NOT NULL,
          moderatorId TEXT NOT NULL,
          active BOOLEAN DEFAULT 1,
          points INTEGER DEFAULT 1,
          expiresAt DATETIME,
          createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS moderation_logs (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          guildId TEXT NOT NULL,
          targetId TEXT NOT NULL,
          moderatorId TEXT NOT NULL,
          action TEXT NOT NULL,
          reason TEXT,
          duration INTEGER,
          details TEXT,
          messageCount INTEGER,
          channelId TEXT,
          createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS escalation_rules (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          guildId TEXT NOT NULL,
          warningThreshold INTEGER NOT NULL,
          action TEXT NOT NULL,
          duration INTEGER,
          reason TEXT,
          enabled BOOLEAN DEFAULT 1,
          createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS automod_config (
          guildId TEXT PRIMARY KEY,
          enabled BOOLEAN DEFAULT 0,
          spamEnabled BOOLEAN DEFAULT 1,
          spamThreshold INTEGER DEFAULT 5,
          spamTimeWindow INTEGER DEFAULT 10,
          linksEnabled BOOLEAN DEFAULT 1,
          allowedDomains TEXT DEFAULT '[]',
          inviteLinksEnabled BOOLEAN DEFAULT 1,
          profanityEnabled BOOLEAN DEFAULT 1,
          profanityWords TEXT DEFAULT '[]',
          capsEnabled BOOLEAN DEFAULT 1,
          capsThreshold INTEGER DEFAULT 70,
          duplicationEnabled BOOLEAN DEFAULT 1,
          duplicationThreshold INTEGER DEFAULT 3,
          mentionEnabled BOOLEAN DEFAULT 1,
          mentionThreshold INTEGER DEFAULT 10,
          excludedChannels TEXT DEFAULT '[]',
          excludedRoles TEXT DEFAULT '[]',
          logChannelId TEXT,
          createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
          updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS automod_violations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          guildId TEXT NOT NULL,
          userId TEXT NOT NULL,
          channelId TEXT NOT NULL,
          messageId TEXT,
          violationType TEXT NOT NULL,
          content TEXT,
          action TEXT NOT NULL,
          severity INTEGER DEFAULT 1,
          createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS mute_records (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          guildId TEXT NOT NULL,
          userId TEXT NOT NULL,
          moderatorId TEXT NOT NULL,
          reason TEXT,
          duration INTEGER,
          startTime DATETIME DEFAULT CURRENT_TIMESTAMP,
          endTime DATETIME,
          active BOOLEAN DEFAULT 1
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS website_status (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          url TEXT NOT NULL,
          status TEXT NOT NULL,
          responseTime INTEGER,
          lastChecked DATETIME DEFAULT CURRENT_TIMESTAMP,
          uptime REAL
        )
      `);

      // Enhanced monitoring tables
      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS monitoring_configs (
          id TEXT PRIMARY KEY,
          url TEXT NOT NULL,
          name TEXT NOT NULL,
          interval_minutes INTEGER DEFAULT 5,
          timeout_seconds INTEGER DEFAULT 30,
          enabled BOOLEAN DEFAULT 1,
          expected_status INTEGER DEFAULT 200,
          keywords TEXT DEFAULT '[]',
          headers TEXT DEFAULT '{}',
          alert_channels TEXT DEFAULT '[]',
          notify_on_recovery BOOLEAN DEFAULT 1,
          notify_on_degradation BOOLEAN DEFAULT 1,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS monitoring_results (
          id TEXT PRIMARY KEY,
          config_id TEXT NOT NULL,
          status TEXT NOT NULL,
          response_time INTEGER NOT NULL,
          status_code INTEGER,
          error_message TEXT,
          certificate_expiry DATETIME,
          certificate_valid BOOLEAN,
          redirect_count INTEGER DEFAULT 0,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (config_id) REFERENCES monitoring_configs (id)
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS monitoring_alerts (
          id TEXT PRIMARY KEY,
          config_id TEXT NOT NULL,
          type TEXT NOT NULL,
          message TEXT NOT NULL,
          severity TEXT NOT NULL,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          resolved BOOLEAN DEFAULT 0,
          resolved_at DATETIME,
          notifications_sent INTEGER DEFAULT 0,
          escalated BOOLEAN DEFAULT 0,
          FOREIGN KEY (config_id) REFERENCES monitoring_configs (id)
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS monitoring_incidents (
          id TEXT PRIMARY KEY,
          config_id TEXT NOT NULL,
          start_time DATETIME DEFAULT CURRENT_TIMESTAMP,
          end_time DATETIME,
          duration_minutes INTEGER,
          status TEXT DEFAULT 'ongoing',
          severity TEXT NOT NULL,
          affected_checks INTEGER DEFAULT 1,
          error_messages TEXT DEFAULT '[]',
          recovery_message TEXT,
          notifications_sent INTEGER DEFAULT 0,
          FOREIGN KEY (config_id) REFERENCES monitoring_configs (id)
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS performance_metrics (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          config_id TEXT NOT NULL,
          response_time INTEGER NOT NULL,
          dns_time INTEGER,
          connect_time INTEGER,
          tls_time INTEGER,
          transfer_time INTEGER,
          total_time INTEGER NOT NULL,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (config_id) REFERENCES monitoring_configs (id)
        )
      `);

      // Analytics tables
      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS analytics_messages (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id TEXT NOT NULL,
          channel_id TEXT NOT NULL,
          guild_id TEXT NOT NULL,
          message_length INTEGER NOT NULL,
          has_attachments BOOLEAN DEFAULT 0,
          has_mentions BOOLEAN DEFAULT 0,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS analytics_voice_sessions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id TEXT NOT NULL,
          channel_id TEXT NOT NULL,
          guild_id TEXT NOT NULL,
          join_time DATETIME NOT NULL,
          leave_time DATETIME,
          duration_minutes INTEGER,
          status TEXT DEFAULT 'active'
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS analytics_commands (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id TEXT NOT NULL,
          guild_id TEXT NOT NULL,
          command_name TEXT NOT NULL,
          subcommand TEXT,
          success BOOLEAN DEFAULT 1,
          error_message TEXT,
          execution_time_ms INTEGER,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS analytics_member_changes (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          user_id TEXT NOT NULL,
          guild_id TEXT NOT NULL,
          change_type TEXT NOT NULL,
          username TEXT,
          timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      // Create indices for better query performance
      await this.dbRun(`CREATE INDEX IF NOT EXISTS idx_analytics_messages_timestamp ON analytics_messages(timestamp)`);
      await this.dbRun(`CREATE INDEX IF NOT EXISTS idx_analytics_messages_channel ON analytics_messages(channel_id)`);
      await this.dbRun(`CREATE INDEX IF NOT EXISTS idx_analytics_messages_user ON analytics_messages(user_id)`);
      await this.dbRun(`CREATE INDEX IF NOT EXISTS idx_analytics_voice_timestamp ON analytics_voice_sessions(join_time)`);
      await this.dbRun(`CREATE INDEX IF NOT EXISTS idx_analytics_voice_user ON analytics_voice_sessions(user_id)`);
      await this.dbRun(`CREATE INDEX IF NOT EXISTS idx_analytics_commands_timestamp ON analytics_commands(timestamp)`);
      await this.dbRun(`CREATE INDEX IF NOT EXISTS idx_analytics_commands_name ON analytics_commands(command_name)`);
      await this.dbRun(`CREATE INDEX IF NOT EXISTS idx_analytics_members_timestamp ON analytics_member_changes(timestamp)`);

      // GitHub updates tracking table
      await this.dbRun(`
        CREATE TABLE IF NOT EXISTS github_updates (
          id TEXT PRIMARY KEY,
          event_type TEXT NOT NULL,
          event_id TEXT NOT NULL,
          title TEXT NOT NULL,
          description TEXT,
          url TEXT,
          author TEXT,
          created_at DATETIME NOT NULL,
          posted_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          UNIQUE(event_type, event_id)
        )
      `);

      await this.dbRun(`CREATE INDEX IF NOT EXISTS idx_github_updates_created ON github_updates(created_at)`);
      await this.dbRun(`CREATE INDEX IF NOT EXISTS idx_github_updates_type ON github_updates(event_type)`);

      logger.info('Database initialized successfully');
    } catch (error) {
      logger.error('Database initialization failed:', error);
    }
  }

  // Enhanced ticket methods
  async createTicket(ticketData: Omit<TicketData, 'createdAt'>): Promise<void> {
    await this.dbRun(`
      INSERT INTO tickets (
        id, userId, channelId, categoryId, type, status, priority, 
        title, description, createdAt, lastActivity, assignedTo, claimedBy, 
        tags, escalatedReason, slaBreachTime, transcriptUrl, rating, feedbackNote
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      ticketData.id,
      ticketData.userId,
      ticketData.channelId,
      ticketData.categoryId,
      ticketData.type,
      ticketData.status,
      ticketData.priority || 'medium',
      ticketData.title,
      ticketData.description,
      new Date().toISOString(),
      new Date().toISOString(),
      ticketData.assignedTo || null,
      ticketData.claimedBy || null,
      JSON.stringify(ticketData.tags || []),
      ticketData.escalatedReason || null,
      ticketData.slaBreachTime?.toISOString() || null,
      ticketData.transcriptUrl || null,
      ticketData.rating || null,
      ticketData.feedbackNote || null
    ]);
  }

  async getTicket(id: string): Promise<TicketData | null> {
    const ticket = await this.dbGet('SELECT * FROM tickets WHERE id = ?', [id]);
    return ticket || null;
  }

  async getOpenTickets(): Promise<TicketData[]> {
    return await this.dbAll('SELECT * FROM tickets WHERE status = "open"');
  }

  async closeTicket(id: string): Promise<void> {
    await this.dbRun(
      'UPDATE tickets SET status = "closed", closedAt = CURRENT_TIMESTAMP WHERE id = ?',
      [id]
    );
  }

  // Server stats methods
  async updateServerStats(stats: Omit<ServerStats, 'lastUpdated'>): Promise<void> {
    const { memberCount, onlineCount, channelCount, roleCount } = stats;
    await this.dbRun(
      'INSERT INTO server_stats (memberCount, onlineCount, channelCount, roleCount) VALUES (?, ?, ?, ?)',
      [memberCount, onlineCount, channelCount, roleCount]
    );
  }

  async getLatestServerStats(): Promise<ServerStats | null> {
    const stats = await this.dbGet(
      'SELECT * FROM server_stats ORDER BY lastUpdated DESC LIMIT 1'
    );
    return stats || null;
  }

  // Warning methods
  async addWarning(userId: string, guildId: string, reason: string, moderatorId: string, points: number = 1, expiresAt?: string): Promise<void> {
    await this.dbRun(
      'INSERT INTO user_warnings (userId, guildId, reason, moderatorId, points, expiresAt) VALUES (?, ?, ?, ?, ?, ?)',
      [userId, guildId, reason, moderatorId, points, expiresAt || null]
    );
  }

  async getUserWarnings(userId: string, guildId: string): Promise<any[]> {
    return await this.dbAll(
      'SELECT * FROM user_warnings WHERE userId = ? AND guildId = ? AND active = 1 ORDER BY createdAt DESC',
      [userId, guildId]
    );
  }

  async getWarningCount(userId: string, guildId: string): Promise<number> {
    const result = await this.dbGet(
      'SELECT COUNT(*) as count FROM user_warnings WHERE userId = ? AND guildId = ? AND active = 1',
      [userId, guildId]
    );
    return result?.count || 0;
  }

  async getWarningPoints(userId: string, guildId: string): Promise<number> {
    const result = await this.dbGet(
      'SELECT SUM(points) as total FROM user_warnings WHERE userId = ? AND guildId = ? AND active = 1',
      [userId, guildId]
    );
    return result?.total || 0;
  }

  async removeWarning(warningId: number): Promise<void> {
    await this.dbRun('UPDATE user_warnings SET active = 0 WHERE id = ?', [warningId]);
  }

  async clearUserWarnings(userId: string, guildId: string): Promise<void> {
    await this.dbRun('UPDATE user_warnings SET active = 0 WHERE userId = ? AND guildId = ?', [userId, guildId]);
  }

  // Moderation log methods
  async logModerationAction(
    guildId: string,
    targetId: string,
    moderatorId: string,
    action: string,
    reason?: string,
    duration?: number,
    details?: string,
    messageCount?: number,
    channelId?: string
  ): Promise<void> {
    await this.dbRun(
      'INSERT INTO moderation_logs (guildId, targetId, moderatorId, action, reason, duration, details, messageCount, channelId) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [guildId, targetId, moderatorId, action, reason || null, duration || null, details || null, messageCount || null, channelId || null]
    );
  }

  async getModerationLogs(guildId: string, limit: number = 50): Promise<any[]> {
    return await this.dbAll(
      'SELECT * FROM moderation_logs WHERE guildId = ? ORDER BY createdAt DESC LIMIT ?',
      [guildId, limit]
    );
  }

  async getUserModerationHistory(userId: string, guildId: string): Promise<any[]> {
    return await this.dbAll(
      'SELECT * FROM moderation_logs WHERE targetId = ? AND guildId = ? ORDER BY createdAt DESC',
      [userId, guildId]
    );
  }

  // Escalation rules methods
  async addEscalationRule(guildId: string, warningThreshold: number, action: string, duration?: number, reason?: string): Promise<void> {
    await this.dbRun(
      'INSERT INTO escalation_rules (guildId, warningThreshold, action, duration, reason) VALUES (?, ?, ?, ?, ?)',
      [guildId, warningThreshold, action, duration || null, reason || null]
    );
  }

  async getEscalationRules(guildId: string): Promise<any[]> {
    return await this.dbAll(
      'SELECT * FROM escalation_rules WHERE guildId = ? AND enabled = 1 ORDER BY warningThreshold ASC',
      [guildId]
    );
  }

  async removeEscalationRule(ruleId: number): Promise<void> {
    await this.dbRun('UPDATE escalation_rules SET enabled = 0 WHERE id = ?', [ruleId]);
  }

  // Automod config methods
  async getAutomodConfig(guildId: string): Promise<any> {
    return await this.dbGet('SELECT * FROM automod_config WHERE guildId = ?', [guildId]);
  }

  async updateAutomodConfig(guildId: string, config: any): Promise<void> {
    const configKeys = Object.keys(config);
    const setClause = configKeys.map(key => `${key} = ?`).join(', ');
    const values = configKeys.map(key => config[key]);
    
    await this.dbRun(
      `INSERT OR REPLACE INTO automod_config (guildId, ${configKeys.join(', ')}, updatedAt) VALUES (?, ${configKeys.map(() => '?').join(', ')}, CURRENT_TIMESTAMP)`,
      [guildId, ...values]
    );
  }

  // Automod violations methods
  async logAutomodViolation(
    guildId: string,
    userId: string,
    channelId: string,
    violationType: string,
    action: string,
    messageId?: string,
    content?: string,
    severity: number = 1
  ): Promise<void> {
    await this.dbRun(
      'INSERT INTO automod_violations (guildId, userId, channelId, messageId, violationType, content, action, severity) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [guildId, userId, channelId, messageId || null, violationType, content || null, action, severity]
    );
  }

  async getUserViolations(userId: string, guildId: string): Promise<any[]> {
    return await this.dbAll(
      'SELECT * FROM automod_violations WHERE userId = ? AND guildId = ? ORDER BY createdAt DESC',
      [userId, guildId]
    );
  }

  // Mute records methods
  async addMuteRecord(guildId: string, userId: string, moderatorId: string, duration: number, reason?: string): Promise<void> {
    const endTime = new Date(Date.now() + duration).toISOString();
    await this.dbRun(
      'INSERT INTO mute_records (guildId, userId, moderatorId, reason, duration, endTime) VALUES (?, ?, ?, ?, ?, ?)',
      [guildId, userId, moderatorId, reason || null, duration, endTime]
    );
  }

  async getActiveMutes(guildId: string): Promise<any[]> {
    return await this.dbAll(
      'SELECT * FROM mute_records WHERE guildId = ? AND active = 1 AND endTime > CURRENT_TIMESTAMP',
      [guildId]
    );
  }

  async removeMute(guildId: string, userId: string): Promise<void> {
    await this.dbRun('UPDATE mute_records SET active = 0 WHERE guildId = ? AND userId = ?', [guildId, userId]);
  }

  // Website status methods
  async updateWebsiteStatus(url: string, status: string, responseTime: number, uptime: number): Promise<void> {
    await this.dbRun(
      'INSERT INTO website_status (url, status, responseTime, uptime) VALUES (?, ?, ?, ?)',
      [url, status, responseTime, uptime]
    );
  }

  async getLatestWebsiteStatus(url: string): Promise<any> {
    return await this.dbGet(
      'SELECT * FROM website_status WHERE url = ? ORDER BY lastChecked DESC LIMIT 1',
      [url]
    );
  }

  // Enhanced monitoring methods
  async createMonitoringConfig(config: any): Promise<void> {
    await this.dbRun(`
      INSERT INTO monitoring_configs (
        id, url, name, interval_minutes, timeout_seconds, enabled,
        expected_status, keywords, headers, alert_channels,
        notify_on_recovery, notify_on_degradation
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      config.id, config.url, config.name, config.interval, config.timeout,
      config.enabled ? 1 : 0, config.expectedStatus,
      JSON.stringify(config.keywords || []),
      JSON.stringify(config.headers || {}),
      JSON.stringify(config.alertChannels || []),
      config.notifyOnRecovery ? 1 : 0,
      config.notifyOnDegradation ? 1 : 0
    ]);
  }

  async getMonitoringConfig(id: string): Promise<any> {
    const config = await this.dbGet('SELECT * FROM monitoring_configs WHERE id = ?', [id]);
    if (config) {
      config.keywords = JSON.parse(config.keywords || '[]');
      config.headers = JSON.parse(config.headers || '{}');
      config.alertChannels = JSON.parse(config.alert_channels || '[]');
      config.enabled = Boolean(config.enabled);
      config.notifyOnRecovery = Boolean(config.notify_on_recovery);
      config.notifyOnDegradation = Boolean(config.notify_on_degradation);
    }
    return config;
  }

  async getAllMonitoringConfigs(): Promise<any[]> {
    const configs = await this.dbAll('SELECT * FROM monitoring_configs ORDER BY name');
    return configs.map(config => ({
      ...config,
      keywords: JSON.parse(config.keywords || '[]'),
      headers: JSON.parse(config.headers || '{}'),
      alertChannels: JSON.parse(config.alert_channels || '[]'),
      enabled: Boolean(config.enabled),
      notifyOnRecovery: Boolean(config.notify_on_recovery),
      notifyOnDegradation: Boolean(config.notify_on_degradation)
    }));
  }

  async updateMonitoringConfig(id: string, updates: any): Promise<void> {
    const setClause = Object.keys(updates).map(key => {
      if (key === 'keywords' || key === 'headers' || key === 'alertChannels') {
        return `${key} = ?`;
      }
      return `${key} = ?`;
    }).join(', ');
    
    const values = Object.values(updates).map(value => {
      if (Array.isArray(value) || typeof value === 'object') {
        return JSON.stringify(value);
      }
      return value;
    });

    await this.dbRun(
      `UPDATE monitoring_configs SET ${setClause}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [...values, id]
    );
  }

  async deleteMonitoringConfig(id: string): Promise<void> {
    await this.dbRun('DELETE FROM monitoring_configs WHERE id = ?', [id]);
    await this.dbRun('DELETE FROM monitoring_results WHERE config_id = ?', [id]);
    await this.dbRun('DELETE FROM monitoring_alerts WHERE config_id = ?', [id]);
    await this.dbRun('DELETE FROM monitoring_incidents WHERE config_id = ?', [id]);
    await this.dbRun('DELETE FROM performance_metrics WHERE config_id = ?', [id]);
  }

  async saveMonitoringResult(result: any): Promise<void> {
    await this.dbRun(`
      INSERT INTO monitoring_results (
        id, config_id, status, response_time, status_code,
        error_message, certificate_expiry, certificate_valid, redirect_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      result.id, result.configId, result.status, result.responseTime,
      result.statusCode, result.errorMessage, result.certificateExpiry,
      result.certificateValid ? 1 : 0, result.redirectCount || 0
    ]);
  }

  async getMonitoringResults(configId: string, limit?: number, since?: Date): Promise<any[]> {
    let query = 'SELECT * FROM monitoring_results WHERE config_id = ?';
    const params: any[] = [configId];

    if (since) {
      query += ' AND timestamp >= ?';
      params.push(since.toISOString());
    }

    query += ' ORDER BY timestamp DESC';

    if (limit) {
      query += ' LIMIT ?';
      params.push(limit);
    }

    return await this.dbAll(query, params);
  }

  async getRecentMonitoringResults(configId: string, minutes: number = 60): Promise<any[]> {
    const since = new Date(Date.now() - minutes * 60 * 1000);
    return this.getMonitoringResults(configId, undefined, since);
  }

  async saveMonitoringAlert(alert: any): Promise<void> {
    await this.dbRun(`
      INSERT INTO monitoring_alerts (
        id, config_id, type, message, severity, resolved,
        resolved_at, notifications_sent, escalated
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      alert.id, alert.configId, alert.type, alert.message, alert.severity,
      alert.resolved ? 1 : 0, alert.resolvedAt, alert.notificationsSent,
      alert.escalated ? 1 : 0
    ]);
  }

  async updateMonitoringAlert(id: string, updates: any): Promise<void> {
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates);
    
    await this.dbRun(
      `UPDATE monitoring_alerts SET ${setClause} WHERE id = ?`,
      [...values, id]
    );
  }

  async getActiveAlerts(configId?: string): Promise<any[]> {
    let query = 'SELECT * FROM monitoring_alerts WHERE resolved = 0';
    const params: any[] = [];

    if (configId) {
      query += ' AND config_id = ?';
      params.push(configId);
    }

    query += ' ORDER BY timestamp DESC';
    return await this.dbAll(query, params);
  }

  async saveMonitoringIncident(incident: any): Promise<void> {
    await this.dbRun(`
      INSERT INTO monitoring_incidents (
        id, config_id, start_time, end_time, duration_minutes, status,
        severity, affected_checks, error_messages, recovery_message, notifications_sent
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      incident.id, incident.configId, incident.startTime, incident.endTime,
      incident.duration, incident.status, incident.severity, incident.affectedChecks,
      JSON.stringify(incident.errorMessages || []), incident.recoveryMessage,
      incident.notificationsSent
    ]);
  }

  async updateMonitoringIncident(id: string, updates: any): Promise<void> {
    const setClause = Object.keys(updates).map(key => `${key} = ?`).join(', ');
    const values = Object.values(updates).map(value => {
      if (Array.isArray(value)) return JSON.stringify(value);
      return value;
    });
    
    await this.dbRun(
      `UPDATE monitoring_incidents SET ${setClause} WHERE id = ?`,
      [...values, id]
    );
  }

  async getActiveIncidents(configId?: string): Promise<any[]> {
    let query = 'SELECT * FROM monitoring_incidents WHERE status = "ongoing"';
    const params: any[] = [];

    if (configId) {
      query += ' AND config_id = ?';
      params.push(configId);
    }

    query += ' ORDER BY start_time DESC';
    return await this.dbAll(query, params);
  }

  async savePerformanceMetrics(metrics: any): Promise<void> {
    await this.dbRun(`
      INSERT INTO performance_metrics (
        config_id, response_time, dns_time, connect_time,
        tls_time, transfer_time, total_time
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [
      metrics.configId, metrics.responseTime, metrics.dnsTime,
      metrics.connectTime, metrics.tlsTime, metrics.transferTime, metrics.totalTime
    ]);
  }

  async getPerformanceMetrics(configId: string, since?: Date, limit?: number): Promise<any[]> {
    let query = 'SELECT * FROM performance_metrics WHERE config_id = ?';
    const params: any[] = [configId];

    if (since) {
      query += ' AND timestamp >= ?';
      params.push(since.toISOString());
    }

    query += ' ORDER BY timestamp DESC';

    if (limit) {
      query += ' LIMIT ?';
      params.push(limit);
    }

    return await this.dbAll(query, params);
  }

  async calculateUptimeStats(configId: string, period: string): Promise<any> {
    let hours = 24; // default to 24h
    
    switch (period) {
      case '1h': hours = 1; break;
      case '24h': hours = 24; break;
      case '7d': hours = 24 * 7; break;
      case '30d': hours = 24 * 30; break;
      case '90d': hours = 24 * 90; break;
      case 'all': hours = 0; break;
    }

    const since = hours > 0 ? new Date(Date.now() - hours * 60 * 60 * 1000) : null;
    const results = await this.getMonitoringResults(configId, undefined, since || undefined);

    if (results.length === 0) {
      return {
        configId,
        period,
        uptime: 100,
        downtime: 0,
        incidents: 0,
        averageResponseTime: 0,
        p95ResponseTime: 0,
        p99ResponseTime: 0,
        totalChecks: 0,
        successfulChecks: 0,
        failedChecks: 0
      };
    }

    const upResults = results.filter(r => r.status === 'up');
    const responseTimes = results.map(r => r.response_time).sort((a, b) => a - b);
    
    const uptime = (upResults.length / results.length) * 100;
    const averageResponseTime = Math.round(responseTimes.reduce((sum, time) => sum + time, 0) / responseTimes.length);
    const p95Index = Math.ceil(responseTimes.length * 0.95) - 1;
    const p99Index = Math.ceil(responseTimes.length * 0.99) - 1;

    // Calculate incidents (consecutive down periods)
    let incidents = 0;
    let inIncident = false;
    
    for (const result of results.reverse()) {
      if (result.status === 'down' && !inIncident) {
        incidents++;
        inIncident = true;
      } else if (result.status === 'up' && inIncident) {
        inIncident = false;
      }
    }

    return {
      configId,
      period,
      uptime: Math.round(uptime * 100) / 100,
      downtime: Math.round(((100 - uptime) / 100) * hours * 60 * 100) / 100,
      incidents,
      averageResponseTime,
      p95ResponseTime: responseTimes[p95Index] || 0,
      p99ResponseTime: responseTimes[p99Index] || 0,
      totalChecks: results.length,
      successfulChecks: upResults.length,
      failedChecks: results.length - upResults.length
    };
  }

  // Analytics methods
  async logMessage(userId: string, channelId: string, guildId: string, messageLength: number, hasAttachments: boolean, hasMentions: boolean): Promise<void> {
    await this.dbRun(
      'INSERT INTO analytics_messages (user_id, channel_id, guild_id, message_length, has_attachments, has_mentions) VALUES (?, ?, ?, ?, ?, ?)',
      [userId, channelId, guildId, messageLength, hasAttachments ? 1 : 0, hasMentions ? 1 : 0]
    );
  }

  async logVoiceJoin(userId: string, channelId: string, guildId: string): Promise<void> {
    await this.dbRun(
      'INSERT INTO analytics_voice_sessions (user_id, channel_id, guild_id, join_time, status) VALUES (?, ?, ?, CURRENT_TIMESTAMP, "active")',
      [userId, channelId, guildId]
    );
  }

  async logVoiceLeave(userId: string, channelId: string, guildId: string): Promise<void> {
    // Find the most recent active session and close it
    const session = await this.dbGet(
      'SELECT id, join_time FROM analytics_voice_sessions WHERE user_id = ? AND channel_id = ? AND guild_id = ? AND status = "active" ORDER BY join_time DESC LIMIT 1',
      [userId, channelId, guildId]
    );

    if (session) {
      const joinTime = new Date(session.join_time).getTime();
      const leaveTime = Date.now();
      const durationMinutes = Math.round((leaveTime - joinTime) / 60000);

      await this.dbRun(
        'UPDATE analytics_voice_sessions SET leave_time = CURRENT_TIMESTAMP, duration_minutes = ?, status = "completed" WHERE id = ?',
        [durationMinutes, session.id]
      );
    }
  }

  async logCommand(userId: string, guildId: string, commandName: string, subcommand: string | null, success: boolean, errorMessage: string | null, executionTimeMs: number): Promise<void> {
    await this.dbRun(
      'INSERT INTO analytics_commands (user_id, guild_id, command_name, subcommand, success, error_message, execution_time_ms) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [userId, guildId, commandName, subcommand, success ? 1 : 0, errorMessage, executionTimeMs]
    );
  }

  async logMemberChange(userId: string, guildId: string, changeType: 'join' | 'leave', username: string): Promise<void> {
    await this.dbRun(
      'INSERT INTO analytics_member_changes (user_id, guild_id, change_type, username) VALUES (?, ?, ?, ?)',
      [userId, guildId, changeType, username]
    );
  }

  // Analytics query methods
  async getMessageStats(guildId: string, hours: number): Promise<any> {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

    const totalMessages = await this.dbGet(
      'SELECT COUNT(*) as count FROM analytics_messages WHERE guild_id = ? AND timestamp >= ?',
      [guildId, since]
    );

    const messagesByChannel = await this.dbAll(
      'SELECT channel_id, COUNT(*) as count FROM analytics_messages WHERE guild_id = ? AND timestamp >= ? GROUP BY channel_id ORDER BY count DESC LIMIT 10',
      [guildId, since]
    );

    const topUsers = await this.dbAll(
      'SELECT user_id, COUNT(*) as count FROM analytics_messages WHERE guild_id = ? AND timestamp >= ? GROUP BY user_id ORDER BY count DESC LIMIT 10',
      [guildId, since]
    );

    return {
      totalMessages: totalMessages.count,
      messagesByChannel,
      topUsers
    };
  }

  async getVoiceStats(guildId: string, hours: number): Promise<any> {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

    const totalSessions = await this.dbGet(
      'SELECT COUNT(*) as count, SUM(duration_minutes) as total_minutes FROM analytics_voice_sessions WHERE guild_id = ? AND join_time >= ?',
      [guildId, since]
    );

    const topUsers = await this.dbAll(
      'SELECT user_id, SUM(duration_minutes) as total_minutes FROM analytics_voice_sessions WHERE guild_id = ? AND join_time >= ? AND status = "completed" GROUP BY user_id ORDER BY total_minutes DESC LIMIT 10',
      [guildId, since]
    );

    return {
      totalSessions: totalSessions.count,
      totalMinutes: totalSessions.total_minutes || 0,
      topUsers
    };
  }

  async getCommandStats(guildId: string, hours: number): Promise<any> {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

    const totalCommands = await this.dbGet(
      'SELECT COUNT(*) as total, SUM(CASE WHEN success = 1 THEN 1 ELSE 0 END) as successful FROM analytics_commands WHERE guild_id = ? AND timestamp >= ?',
      [guildId, since]
    );

    const topCommands = await this.dbAll(
      'SELECT command_name, COUNT(*) as count FROM analytics_commands WHERE guild_id = ? AND timestamp >= ? GROUP BY command_name ORDER BY count DESC LIMIT 10',
      [guildId, since]
    );

    return {
      totalCommands: totalCommands.total,
      successfulCommands: totalCommands.successful,
      failedCommands: totalCommands.total - totalCommands.successful,
      topCommands
    };
  }

  async getMemberGrowth(guildId: string, days: number): Promise<any> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    const joins = await this.dbGet(
      'SELECT COUNT(*) as count FROM analytics_member_changes WHERE guild_id = ? AND change_type = "join" AND timestamp >= ?',
      [guildId, since]
    );

    const leaves = await this.dbGet(
      'SELECT COUNT(*) as count FROM analytics_member_changes WHERE guild_id = ? AND change_type = "leave" AND timestamp >= ?',
      [guildId, since]
    );

    return {
      joins: joins.count,
      leaves: leaves.count,
      netGrowth: joins.count - leaves.count
    };
  }

  async getActivityHeatmap(guildId: string, days: number): Promise<any[]> {
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();

    // Get message counts grouped by hour of day
    const heatmap = await this.dbAll(`
      SELECT
        CAST(strftime('%H', timestamp) AS INTEGER) as hour,
        COUNT(*) as count
      FROM analytics_messages
      WHERE guild_id = ? AND timestamp >= ?
      GROUP BY hour
      ORDER BY hour
    `, [guildId, since]);

    return heatmap;
  }

  // GitHub updates methods
  async hasGitHubUpdate(eventType: string, eventId: string): Promise<boolean> {
    const result = await this.dbGet(
      'SELECT id FROM github_updates WHERE event_type = ? AND event_id = ?',
      [eventType, eventId]
    );
    return !!result;
  }

  async logGitHubUpdate(eventType: string, eventId: string, title: string, description: string, url: string, author: string, createdAt: string): Promise<void> {
    const id = `${eventType}-${eventId}`;
    await this.dbRun(
      'INSERT OR IGNORE INTO github_updates (id, event_type, event_id, title, description, url, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [id, eventType, eventId, title, description, url, author, createdAt]
    );
  }

  async getRecentGitHubUpdates(limit: number = 50): Promise<any[]> {
    return await this.dbAll(
      'SELECT * FROM github_updates ORDER BY created_at DESC LIMIT ?',
      [limit]
    );
  }

  close(): void {
    this.db.close((err) => {
      if (err) {
        logger.error('Error closing database:', err);
      } else {
        logger.info('Database connection closed');
      }
    });
  }
}

export const database = new Database();
export default database;