import { CommandInteraction, Guild, Channel, Role, ChannelType } from 'discord.js';
import logger from '../utils/logger';

export interface GuildConfig {
  guildId: string;
  channels: {
    moderation?: string;
    welcome?: string;
    github?: string;
    logs?: string;
    tickets?: string;
  };
  roles: {
    autoRole?: string;
    moderator?: string;
    contributor?: string;
    muted?: string;
  };
  moderation: {
    autoMod: boolean;
    warnThreshold: number;
    muteDuration: number;
    deleteSpam: boolean;
    banThreshold: number;
    logActions: boolean;
  };
  welcome: {
    enabled: boolean;
    message?: string;
    dmUser: boolean;
    autoRole: boolean;
    embedColor: string;
  };
  tickets: {
    categoryId?: string;
    autoClose: number;
    maxPerUser: number;
    saveTranscripts: boolean;
    supportRoles: string[];
  };
  general: {
    prefix: string;
    language: string;
    timezone: string;
    debugMode: boolean;
  };
  features: {
    github: boolean;
    ai: boolean;
    analytics: boolean;
    monitoring: boolean;
  };
  updatedAt: Date;
  createdAt: Date;
}

export class ConfigService {
  private configs: Map<string, GuildConfig> = new Map();

  /**
   * Get guild configuration
   */
  async getGuildConfig(guildId: string): Promise<GuildConfig> {
    let config = this.configs.get(guildId);
    
    if (!config) {
      config = this.createDefaultConfig(guildId);
      this.configs.set(guildId, config);
      logger.info(`Created default config for guild ${guildId}`);
    }
    
    return config;
  }

  /**
   * Update a specific setting
   */
  async updateSetting(
    guildId: string, 
    setting: string, 
    value: string, 
    interaction: CommandInteraction
  ): Promise<{ success: boolean; settingName: string; displayValue: string; error?: string }> {
    const config = await this.getGuildConfig(guildId);
    const guild = interaction.guild!;

    try {
      switch (setting) {
        case 'moderation_channel':
          return this.updateChannel(config, 'moderation', value, guild);
          
        case 'welcome_channel':
          return this.updateChannel(config, 'welcome', value, guild);
          
        case 'github_channel':
          return this.updateChannel(config, 'github', value, guild);
          
        case 'log_channel':
          return this.updateChannel(config, 'logs', value, guild);
          
        case 'ticket_category':
          return this.updateTicketCategory(config, value, guild);
          
        case 'auto_role':
          return this.updateRole(config, 'autoRole', value, guild);
          
        case 'prefix':
          return this.updatePrefix(config, value);
          
        case 'welcome_message':
          return this.updateWelcomeMessage(config, value);
          
        default:
          return {
            success: false,
            settingName: setting,
            displayValue: value,
            error: 'Unknown setting'
          };
      }
    } catch (error) {
      logger.error(`Error updating setting ${setting}:`, error);
      return {
        success: false,
        settingName: setting,
        displayValue: value,
        error: 'Failed to update setting'
      };
    }
  }

  /**
   * Reset configuration settings
   */
  async resetSettings(guildId: string, category: string): Promise<{
    category: string;
    resetItems: string[];
  }> {
    const config = await this.getGuildConfig(guildId);
    const resetItems: string[] = [];

    switch (category) {
      case 'moderation':
        config.moderation = this.getDefaultModerationConfig();
        config.channels.moderation = undefined;
        resetItems.push('Moderation settings', 'Moderation channel');
        break;
        
      case 'welcome':
        config.welcome = this.getDefaultWelcomeConfig();
        config.channels.welcome = undefined;
        resetItems.push('Welcome settings', 'Welcome channel', 'Welcome message');
        break;
        
      case 'github':
        config.channels.github = undefined;
        config.features.github = false;
        resetItems.push('GitHub channel', 'GitHub integration');
        break;
        
      case 'tickets':
        config.tickets = this.getDefaultTicketConfig();
        resetItems.push('Ticket settings', 'Ticket category');
        break;
        
      case 'all':
        const defaultConfig = this.createDefaultConfig(guildId);
        Object.assign(config, defaultConfig);
        resetItems.push('All configuration settings');
        break;
    }

    config.updatedAt = new Date();
    this.configs.set(guildId, config);

    logger.info(`Reset ${category} settings for guild ${guildId}`);
    return { category, resetItems };
  }

  /**
   * Export configuration
   */
  exportConfig(config: GuildConfig): any {
    return {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      guildId: config.guildId,
      settings: {
        channels: config.channels,
        roles: config.roles,
        moderation: config.moderation,
        welcome: config.welcome,
        tickets: config.tickets,
        general: config.general,
        features: config.features
      }
    };
  }

  /**
   * Import configuration
   */
  async importConfig(guildId: string, importData: any): Promise<{
    success: boolean;
    importedSettings: string[];
    warnings: string[];
    error?: string;
  }> {
    const warnings: string[] = [];
    const importedSettings: string[] = [];

    try {
      if (!importData.settings) {
        return {
          success: false,
          importedSettings: [],
          warnings: [],
          error: 'Invalid configuration format'
        };
      }

      const config = await this.getGuildConfig(guildId);
      const settings = importData.settings;

      // Import channels (with validation)
      if (settings.channels) {
        Object.keys(settings.channels).forEach(key => {
          if (settings.channels[key]) {
            config.channels[key as keyof typeof config.channels] = settings.channels[key];
            importedSettings.push(`Channel: ${key}`);
          }
        });
      }

      // Import roles (with validation)
      if (settings.roles) {
        Object.keys(settings.roles).forEach(key => {
          if (settings.roles[key]) {
            config.roles[key as keyof typeof config.roles] = settings.roles[key];
            importedSettings.push(`Role: ${key}`);
          }
        });
      }

      // Import moderation settings
      if (settings.moderation) {
        Object.assign(config.moderation, settings.moderation);
        importedSettings.push('Moderation settings');
      }

      // Import welcome settings
      if (settings.welcome) {
        Object.assign(config.welcome, settings.welcome);
        importedSettings.push('Welcome settings');
      }

      // Import ticket settings
      if (settings.tickets) {
        Object.assign(config.tickets, settings.tickets);
        importedSettings.push('Ticket settings');
      }

      // Import general settings
      if (settings.general) {
        Object.assign(config.general, settings.general);
        importedSettings.push('General settings');
      }

      // Import features
      if (settings.features) {
        Object.assign(config.features, settings.features);
        importedSettings.push('Feature toggles');
      }

      config.updatedAt = new Date();
      this.configs.set(guildId, config);

      logger.info(`Imported configuration for guild ${guildId}`);
      return {
        success: true,
        importedSettings,
        warnings
      };
    } catch (error) {
      logger.error('Error importing configuration:', error);
      return {
        success: false,
        importedSettings: [],
        warnings: [],
        error: 'Failed to import configuration'
      };
    }
  }

  /**
   * Validate configuration
   */
  async validateConfig(guildId: string): Promise<{
    valid: boolean;
    issues: string[];
    warnings: string[];
  }> {
    const config = await this.getGuildConfig(guildId);
    const issues: string[] = [];
    const warnings: string[] = [];

    // This would validate channels exist, roles exist, etc.
    // For now, just return basic validation
    
    return {
      valid: issues.length === 0,
      issues,
      warnings
    };
  }

  // Private helper methods

  private createDefaultConfig(guildId: string): GuildConfig {
    return {
      guildId,
      channels: {},
      roles: {},
      moderation: this.getDefaultModerationConfig(),
      welcome: this.getDefaultWelcomeConfig(),
      tickets: this.getDefaultTicketConfig(),
      general: this.getDefaultGeneralConfig(),
      features: this.getDefaultFeatureConfig(),
      updatedAt: new Date(),
      createdAt: new Date()
    };
  }

  private getDefaultModerationConfig() {
    return {
      autoMod: true,
      warnThreshold: 3,
      muteDuration: 60,
      deleteSpam: true,
      banThreshold: 5,
      logActions: true
    };
  }

  private getDefaultWelcomeConfig() {
    return {
      enabled: false,
      dmUser: false,
      autoRole: false,
      embedColor: '#7289da'
    };
  }

  private getDefaultTicketConfig() {
    return {
      autoClose: 24,
      maxPerUser: 3,
      saveTranscripts: true,
      supportRoles: []
    };
  }

  private getDefaultGeneralConfig() {
    return {
      prefix: '.',
      language: 'en',
      timezone: 'UTC',
      debugMode: false
    };
  }

  private getDefaultFeatureConfig() {
    return {
      github: false,
      ai: false,
      analytics: false,
      monitoring: false
    };
  }

  private updateChannel(
    config: GuildConfig, 
    channelType: keyof GuildConfig['channels'], 
    value: string, 
    guild: Guild
  ): { success: boolean; settingName: string; displayValue: string; error?: string } {
    // Try to find channel by ID or mention
    const channelId = value.replace(/[<#>]/g, '');
    const channel = guild.channels.cache.get(channelId);

    if (!channel) {
      return {
        success: false,
        settingName: `${channelType} channel`,
        displayValue: value,
        error: 'Channel not found'
      };
    }

    if (!channel.isTextBased()) {
      return {
        success: false,
        settingName: `${channelType} channel`,
        displayValue: value,
        error: 'Channel must be a text channel'
      };
    }

    config.channels[channelType] = channel.id;
    config.updatedAt = new Date();

    return {
      success: true,
      settingName: `${channelType} channel`,
      displayValue: `<#${channel.id}>`
    };
  }

  private updateTicketCategory(
    config: GuildConfig, 
    value: string, 
    guild: Guild
  ): { success: boolean; settingName: string; displayValue: string; error?: string } {
    const categoryId = value.replace(/[<#>]/g, '');
    const category = guild.channels.cache.get(categoryId);

    if (!category) {
      return {
        success: false,
        settingName: 'ticket category',
        displayValue: value,
        error: 'Category not found'
      };
    }

    if (category.type !== ChannelType.GuildCategory) {
      return {
        success: false,
        settingName: 'ticket category',
        displayValue: value,
        error: 'Must be a category channel'
      };
    }

    config.tickets.categoryId = category.id;
    config.updatedAt = new Date();

    return {
      success: true,
      settingName: 'ticket category',
      displayValue: category.name
    };
  }

  private updateRole(
    config: GuildConfig, 
    roleType: keyof GuildConfig['roles'], 
    value: string, 
    guild: Guild
  ): { success: boolean; settingName: string; displayValue: string; error?: string } {
    const roleId = value.replace(/[<@&>]/g, '');
    const role = guild.roles.cache.get(roleId);

    if (!role) {
      return {
        success: false,
        settingName: `${roleType} role`,
        displayValue: value,
        error: 'Role not found'
      };
    }

    config.roles[roleType] = role.id;
    config.updatedAt = new Date();

    return {
      success: true,
      settingName: `${roleType} role`,
      displayValue: `<@&${role.id}>`
    };
  }

  private updatePrefix(
    config: GuildConfig, 
    value: string
  ): { success: boolean; settingName: string; displayValue: string; error?: string } {
    if (value.length > 5) {
      return {
        success: false,
        settingName: 'prefix',
        displayValue: value,
        error: 'Prefix must be 5 characters or less'
      };
    }

    config.general.prefix = value;
    config.updatedAt = new Date();

    return {
      success: true,
      settingName: 'prefix',
      displayValue: `\`${value}\``
    };
  }

  private updateWelcomeMessage(
    config: GuildConfig, 
    value: string
  ): { success: boolean; settingName: string; displayValue: string; error?: string } {
    if (value.length > 2000) {
      return {
        success: false,
        settingName: 'welcome message',
        displayValue: value,
        error: 'Message must be 2000 characters or less'
      };
    }

    config.welcome.message = value;
    config.welcome.enabled = true;
    config.updatedAt = new Date();

    return {
      success: true,
      settingName: 'welcome message',
      displayValue: value.substring(0, 100) + (value.length > 100 ? '...' : '')
    };
  }

  /**
   * Get all guild configurations (for admin purposes)
   */
  getAllConfigs(): GuildConfig[] {
    return Array.from(this.configs.values());
  }

  /**
   * Delete guild configuration
   */
  async deleteGuildConfig(guildId: string): Promise<boolean> {
    const deleted = this.configs.delete(guildId);
    if (deleted) {
      logger.info(`Deleted configuration for guild ${guildId}`);
    }
    return deleted;
  }
}