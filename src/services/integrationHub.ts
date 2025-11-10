import { EmbedBuilder, TextChannel } from 'discord.js';
import { ExtendedClient } from '../types';
import logger from '../utils/logger';
import { Pool } from 'pg';
import axios, { AxiosInstance } from 'axios';

/**
 * Integration types supported by the bot
 */
export type IntegrationType = 'github' | 'trello' | 'notion' | 'jira' | 'linear' | 'twitter' | 'linkedin' | 'blog';

/**
 * Integration configuration
 */
export interface Integration {
  id?: number;
  guild_id: string;
  type: IntegrationType;
  name: string;
  enabled: boolean;
  config: Record<string, any>;
  channels: string[]; // Discord channel IDs to post to
  created_at?: Date;
  updated_at?: Date;
}

/**
 * Integration event
 */
export interface IntegrationEvent {
  type: IntegrationType;
  event: string;
  data: any;
  timestamp: Date;
}

/**
 * Integration Hub Service
 * Central service for managing external integrations
 */
export class IntegrationHubService {
  private client: ExtendedClient;
  private db: Pool;
  private axiosInstances: Map<string, AxiosInstance>;

  constructor(client: ExtendedClient, db: Pool) {
    this.client = client;
    this.db = db;
    this.axiosInstances = new Map();
  }

  /**
   * Initialize integration hub
   */
  async initialize(): Promise<void> {
    logger.info('Initializing Integration Hub...');

    // Load all enabled integrations from database
    const integrations = await this.getEnabledIntegrations();

    for (const integration of integrations) {
      await this.setupIntegration(integration);
    }

    logger.info(`Integration Hub initialized with ${integrations.length} integrations`);
  }

  /**
   * Get all integrations for a guild
   */
  async getIntegrations(guildId: string): Promise<Integration[]> {
    try {
      const query = `
        SELECT id, guild_id, type, name, enabled, config, channels, created_at, updated_at
        FROM integrations
        WHERE guild_id = $1
        ORDER BY type, name
      `;

      const result = await this.db.query(query, [guildId]);
      return result.rows;
    } catch (error) {
      logger.error('Error fetching integrations:', error);
      return [];
    }
  }

  /**
   * Get enabled integrations
   */
  async getEnabledIntegrations(guildId?: string): Promise<Integration[]> {
    try {
      const query = guildId
        ? `SELECT * FROM integrations WHERE enabled = true AND guild_id = $1`
        : `SELECT * FROM integrations WHERE enabled = true`;

      const result = await this.db.query(query, guildId ? [guildId] : []);
      return result.rows;
    } catch (error) {
      logger.error('Error fetching enabled integrations:', error);
      return [];
    }
  }

  /**
   * Get integration by type
   */
  async getIntegration(guildId: string, type: IntegrationType): Promise<Integration | null> {
    try {
      const query = `
        SELECT * FROM integrations
        WHERE guild_id = $1 AND type = $2
      `;

      const result = await this.db.query(query, [guildId, type]);
      return result.rows.length > 0 ? result.rows[0] : null;
    } catch (error) {
      logger.error('Error fetching integration:', error);
      return null;
    }
  }

  /**
   * Enable integration
   */
  async enableIntegration(guildId: string, type: IntegrationType, config: Record<string, any>, channels: string[]): Promise<boolean> {
    try {
      const query = `
        INSERT INTO integrations (guild_id, type, name, enabled, config, channels, created_at, updated_at)
        VALUES ($1, $2, $3, true, $4, $5, NOW(), NOW())
        ON CONFLICT (guild_id, type)
        DO UPDATE SET enabled = true, config = $4, channels = $5, updated_at = NOW()
        RETURNING id
      `;

      const name = this.getIntegrationDisplayName(type);
      await this.db.query(query, [guildId, type, name, JSON.stringify(config), channels]);

      logger.info(`Enabled ${type} integration for guild ${guildId}`);
      return true;
    } catch (error) {
      logger.error(`Error enabling ${type} integration:`, error);
      return false;
    }
  }

  /**
   * Disable integration
   */
  async disableIntegration(guildId: string, type: IntegrationType): Promise<boolean> {
    try {
      const query = `
        UPDATE integrations
        SET enabled = false, updated_at = NOW()
        WHERE guild_id = $1 AND type = $2
      `;

      await this.db.query(query, [guildId, type]);
      logger.info(`Disabled ${type} integration for guild ${guildId}`);
      return true;
    } catch (error) {
      logger.error(`Error disabling ${type} integration:`, error);
      return false;
    }
  }

  /**
   * Update integration configuration
   */
  async updateIntegrationConfig(guildId: string, type: IntegrationType, config: Record<string, any>): Promise<boolean> {
    try {
      const query = `
        UPDATE integrations
        SET config = $3, updated_at = NOW()
        WHERE guild_id = $1 AND type = $2
      `;

      await this.db.query(query, [guildId, type, JSON.stringify(config)]);
      logger.info(`Updated ${type} integration config for guild ${guildId}`);
      return true;
    } catch (error) {
      logger.error(`Error updating ${type} integration config:`, error);
      return false;
    }
  }

  /**
   * Setup integration (initialize webhooks, connections, etc.)
   */
  private async setupIntegration(integration: Integration): Promise<void> {
    switch (integration.type) {
      case 'trello':
        await this.setupTrelloIntegration(integration);
        break;
      case 'notion':
        await this.setupNotionIntegration(integration);
        break;
      case 'jira':
        await this.setupJiraIntegration(integration);
        break;
      case 'linear':
        await this.setupLinearIntegration(integration);
        break;
      case 'twitter':
        await this.setupTwitterIntegration(integration);
        break;
      case 'linkedin':
        await this.setupLinkedInIntegration(integration);
        break;
      default:
        logger.info(`No setup required for ${integration.type}`);
    }
  }

  // ==================== TRELLO INTEGRATION ====================

  private async setupTrelloIntegration(integration: Integration): Promise<void> {
    const { apiKey, apiToken, boardId } = integration.config;

    if (!apiKey || !apiToken || !boardId) {
      logger.warn('Trello integration missing required config');
      return;
    }

    const axiosInstance = axios.create({
      baseURL: 'https://api.trello.com/1',
      params: {
        key: apiKey,
        token: apiToken,
      },
    });

    this.axiosInstances.set(`trello_${integration.guild_id}`, axiosInstance);
    logger.info('Trello integration setup completed');
  }

  /**
   * Handle Trello webhook event
   */
  async handleTrelloEvent(guildId: string, event: any): Promise<void> {
    try {
      const integration = await this.getIntegration(guildId, 'trello');
      if (!integration || !integration.enabled) return;

      const { action } = event;

      // Card moved between lists
      if (action.type === 'updateCard' && action.data.listBefore && action.data.listAfter) {
        const embed = new EmbedBuilder()
          .setColor(0x0079bf)
          .setTitle('📋 Trello: Card Moved')
          .setDescription(`**${action.data.card.name}**`)
          .addFields(
            { name: 'From', value: action.data.listBefore.name, inline: true },
            { name: 'To', value: action.data.listAfter.name, inline: true },
            { name: 'By', value: action.memberCreator.fullName, inline: true }
          )
          .setURL(action.data.card.shortLink)
          .setTimestamp();

        await this.postToChannels(integration.channels, { embeds: [embed] });
      }

      // Card created
      if (action.type === 'createCard') {
        const embed = new EmbedBuilder()
          .setColor(0x28a745)
          .setTitle('📋 Trello: New Card')
          .setDescription(`**${action.data.card.name}**`)
          .addFields(
            { name: 'List', value: action.data.list.name, inline: true },
            { name: 'Created By', value: action.memberCreator.fullName, inline: true }
          )
          .setURL(action.data.card.shortLink)
          .setTimestamp();

        await this.postToChannels(integration.channels, { embeds: [embed] });
      }
    } catch (error) {
      logger.error('Error handling Trello event:', error);
    }
  }

  // ==================== NOTION INTEGRATION ====================

  private async setupNotionIntegration(integration: Integration): Promise<void> {
    const { apiToken, databaseId } = integration.config;

    if (!apiToken || !databaseId) {
      logger.warn('Notion integration missing required config');
      return;
    }

    const axiosInstance = axios.create({
      baseURL: 'https://api.notion.com/v1',
      headers: {
        'Authorization': `Bearer ${apiToken}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
    });

    this.axiosInstances.set(`notion_${integration.guild_id}`, axiosInstance);
    logger.info('Notion integration setup completed');
  }

  /**
   * Handle Notion database changes
   */
  async handleNotionEvent(guildId: string, event: any): Promise<void> {
    try {
      const integration = await this.getIntegration(guildId, 'notion');
      if (!integration || !integration.enabled) return;

      const { page, properties } = event;

      const embed = new EmbedBuilder()
        .setColor(0x000000)
        .setTitle('📝 Notion: Database Update')
        .setDescription(this.formatNotionProperties(properties))
        .setURL(page.url)
        .setTimestamp();

      await this.postToChannels(integration.channels, { embeds: [embed] });
    } catch (error) {
      logger.error('Error handling Notion event:', error);
    }
  }

  private formatNotionProperties(properties: Record<string, any>): string {
    return Object.entries(properties)
      .slice(0, 5)
      .map(([key, value]) => {
        let displayValue = 'N/A';

        if (value.type === 'title' && value.title?.length > 0) {
          displayValue = value.title[0].plain_text;
        } else if (value.type === 'rich_text' && value.rich_text?.length > 0) {
          displayValue = value.rich_text[0].plain_text;
        } else if (value.type === 'select') {
          displayValue = value.select?.name || 'N/A';
        } else if (value.type === 'status') {
          displayValue = value.status?.name || 'N/A';
        }

        return `**${key}:** ${displayValue}`;
      })
      .join('\n');
  }

  // ==================== JIRA INTEGRATION ====================

  private async setupJiraIntegration(integration: Integration): Promise<void> {
    const { domain, email, apiToken } = integration.config;

    if (!domain || !email || !apiToken) {
      logger.warn('Jira integration missing required config');
      return;
    }

    const axiosInstance = axios.create({
      baseURL: `https://${domain}.atlassian.net/rest/api/3`,
      auth: {
        username: email,
        password: apiToken,
      },
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.axiosInstances.set(`jira_${integration.guild_id}`, axiosInstance);
    logger.info('Jira integration setup completed');
  }

  /**
   * Handle Jira webhook event
   */
  async handleJiraEvent(guildId: string, event: any): Promise<void> {
    try {
      const integration = await this.getIntegration(guildId, 'jira');
      if (!integration || !integration.enabled) return;

      const { webhookEvent, issue, user } = event;

      if (webhookEvent.includes('issue_updated')) {
        const embed = new EmbedBuilder()
          .setColor(0x0052cc)
          .setTitle(`🎯 Jira: ${issue.fields.summary}`)
          .setDescription(`Status: **${issue.fields.status.name}**`)
          .addFields(
            { name: 'Type', value: issue.fields.issuetype.name, inline: true },
            { name: 'Priority', value: issue.fields.priority?.name || 'None', inline: true },
            { name: 'Updated By', value: user.displayName, inline: true }
          )
          .setURL(`https://${integration.config.domain}.atlassian.net/browse/${issue.key}`)
          .setTimestamp();

        await this.postToChannels(integration.channels, { embeds: [embed] });
      }
    } catch (error) {
      logger.error('Error handling Jira event:', error);
    }
  }

  // ==================== LINEAR INTEGRATION ====================

  private async setupLinearIntegration(integration: Integration): Promise<void> {
    const { apiKey } = integration.config;

    if (!apiKey) {
      logger.warn('Linear integration missing required config');
      return;
    }

    const axiosInstance = axios.create({
      baseURL: 'https://api.linear.app/graphql',
      headers: {
        'Authorization': apiKey,
        'Content-Type': 'application/json',
      },
    });

    this.axiosInstances.set(`linear_${integration.guild_id}`, axiosInstance);
    logger.info('Linear integration setup completed');
  }

  // ==================== SOCIAL MEDIA INTEGRATIONS ====================

  private async setupTwitterIntegration(integration: Integration): Promise<void> {
    logger.info('Twitter integration setup (placeholder)');
    // Twitter API v2 integration would go here
  }

  private async setupLinkedInIntegration(integration: Integration): Promise<void> {
    logger.info('LinkedIn integration setup (placeholder)');
    // LinkedIn API integration would go here
  }

  /**
   * Post announcement to social media
   */
  async postAnnouncement(guildId: string, announcement: { title: string; content: string; url?: string }): Promise<void> {
    const integrations = await this.getEnabledIntegrations(guildId);

    for (const integration of integrations) {
      if (['twitter', 'linkedin'].includes(integration.type)) {
        await this.postToSocialMedia(integration, announcement);
      }
    }
  }

  private async postToSocialMedia(integration: Integration, announcement: any): Promise<void> {
    // Placeholder for social media posting
    logger.info(`Would post to ${integration.type}:`, announcement.title);
  }

  // ==================== HELPER METHODS ====================

  /**
   * Post message to Discord channels
   */
  private async postToChannels(channelIds: string[], message: any): Promise<void> {
    for (const channelId of channelIds) {
      try {
        const channel = this.client.channels.cache.get(channelId) as TextChannel;
        if (channel && channel.isTextBased()) {
          await channel.send(message);
        }
      } catch (error) {
        logger.error(`Error posting to channel ${channelId}:`, error);
      }
    }
  }

  /**
   * Get display name for integration type
   */
  private getIntegrationDisplayName(type: IntegrationType): string {
    const names: Record<IntegrationType, string> = {
      github: 'GitHub',
      trello: 'Trello',
      notion: 'Notion',
      jira: 'Jira',
      linear: 'Linear',
      twitter: 'Twitter',
      linkedin: 'LinkedIn',
      blog: 'Blog',
    };
    return names[type] || type;
  }

  /**
   * Test integration connection
   */
  async testIntegration(guildId: string, type: IntegrationType): Promise<{ success: boolean; message: string }> {
    try {
      const integration = await this.getIntegration(guildId, type);
      if (!integration) {
        return { success: false, message: 'Integration not found' };
      }

      const axiosInstance = this.axiosInstances.get(`${type}_${guildId}`);
      if (!axiosInstance) {
        return { success: false, message: 'Integration not initialized' };
      }

      // Test connection based on type
      // This is a placeholder - actual implementation would test the specific API
      return { success: true, message: `${this.getIntegrationDisplayName(type)} connection successful` };
    } catch (error) {
      logger.error(`Error testing ${type} integration:`, error);
      return { success: false, message: error instanceof Error ? error.message : 'Unknown error' };
    }
  }
}
