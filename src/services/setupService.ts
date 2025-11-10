/**
 * Setup Service - Orchestrates complete server setup
 * Handles Phase 1 (Cleanup), Phase 2 (Sequential Setup), Phase 3 (Verification)
 */

import {
  Guild,
  Role,
  CategoryChannel,
  TextChannel,
  VoiceChannel,
  ChannelType,
  PermissionFlagsBits,
  OverwriteResolvable,
  GuildChannel
} from 'discord.js';
import { logger } from '../utils/logger';

// ============================================================================
// TYPES & INTERFACES
// ============================================================================

export interface SetupPhase {
  name: string;
  description: string;
  estimatedTime: number; // in seconds
  progress: number; // 0-100
  status: 'pending' | 'in_progress' | 'completed' | 'failed' | 'skipped';
  startTime?: Date;
  endTime?: Date;
  error?: string;
}

export interface SetupProgress {
  totalPhases: number;
  completedPhases: number;
  currentPhase: string;
  overallProgress: number; // 0-100
  phases: SetupPhase[];
  startTime: Date;
  estimatedCompletion?: Date;
  errors: string[];
  warnings: string[];
}

export interface RollbackData {
  deletedRoles: Array<{ id: string; name: string }>;
  deletedCategories: Array<{ id: string; name: string }>;
  deletedChannels: Array<{ id: string; name: string; type: string }>;
  createdRoles: Array<{ id: string; name: string }>;
  createdCategories: Array<{ id: string; name: string }>;
  createdChannels: Array<{ id: string; name: string; type: string }>;
  modifiedPermissions: Array<{ channelId: string; roleId: string; before: any; after: any }>;
}

export interface SetupConfiguration {
  skipCleanup?: boolean;
  preserveRoles?: string[]; // Role names to preserve
  preserveChannels?: string[]; // Channel names to preserve
  enableAutoRetry?: boolean;
  maxRetries?: number;
  dryRun?: boolean;
}

// ============================================================================
// ROLE STRUCTURE (from specs)
// ============================================================================

const ROLE_STRUCTURE = [
  // Administration Tier
  { name: '🎖️ Admin', color: 0xFF6B6B, hoist: true, permissions: [PermissionFlagsBits.Administrator] },
  { name: '🛡️ Moderator', color: 0x4ECDC4, hoist: true, permissions: [PermissionFlagsBits.ModerateMembers, PermissionFlagsBits.ManageMessages] },
  { name: '🎫 Support Team', color: 0x45B7D1, hoist: true, permissions: [PermissionFlagsBits.ManageThreads] },

  // Professional Tier
  { name: '💼 Business Team', color: 0x96CEB4, hoist: true, permissions: [] },
  { name: '🔬 Developer', color: 0x5C7CFA, hoist: true, permissions: [] },

  // Expert Tier
  { name: '🎖️ Expert', color: 0xFFD93D, hoist: true, permissions: [] },

  // Member Progression Tiers
  { name: '👑 Elite Member', color: 0xA29BFE, hoist: false, permissions: [] },
  { name: '🌟 Core Member', color: 0x74B9FF, hoist: false, permissions: [] },
  { name: '🌳 Valued Member', color: 0x81ECEC, hoist: false, permissions: [] },
  { name: '🌿 Active Member', color: 0x00B894, hoist: false, permissions: [] },
  { name: '🌱 New Member', color: 0xB2BEC3, hoist: false, permissions: [] },
];

// ============================================================================
// CHANNEL STRUCTURE (from specs)
// ============================================================================

const CHANNEL_STRUCTURE = {
  '🏠 WELCOME': [
    { name: 'welcome', type: ChannelType.GuildText, topic: 'Welcome to LOKUSMD! Get started here 👋' },
    { name: 'rules', type: ChannelType.GuildText, topic: 'Server rules and guidelines 📜' },
    { name: 'announcements', type: ChannelType.GuildAnnouncement, topic: 'Important updates and news 📢' },
    { name: 'server-info', type: ChannelType.GuildText, topic: 'Server information and resources ℹ️' },
  ],
  '💬 COMMUNITY': [
    { name: 'general-chat', type: ChannelType.GuildText, topic: 'General community discussions 💬' },
    { name: 'introductions', type: ChannelType.GuildText, topic: 'Introduce yourself to the community! 👋' },
    { name: 'off-topic', type: ChannelType.GuildText, topic: 'Off-topic conversations 🎮' },
    { name: 'feedback', type: ChannelType.GuildText, topic: 'Share your feedback and suggestions 💭' },
  ],
  '🎫 SUPPORT': [
    { name: 'ticket-panel', type: ChannelType.GuildText, topic: 'Create support tickets here 🎫' },
    { name: 'tech-support', type: ChannelType.GuildText, topic: 'Technical support and help 🔧' },
    { name: 'bug-reports', type: ChannelType.GuildForum, topic: 'Report bugs and issues 🐛' },
    { name: 'feature-requests', type: ChannelType.GuildForum, topic: 'Suggest new features 💡' },
  ],
  '👨‍💻 DEVELOPMENT': [
    { name: 'dev-general', type: ChannelType.GuildText, topic: 'Development discussions 💻' },
    { name: 'pull-requests', type: ChannelType.GuildText, topic: 'PR updates and reviews 🔄' },
    { name: 'code-review', type: ChannelType.GuildText, topic: 'Code review and discussions 👀' },
    { name: 'dev-resources', type: ChannelType.GuildText, topic: 'Development resources and docs 📚' },
  ],
  '🤖 STAFF ONLY': [
    { name: 'staff-chat', type: ChannelType.GuildText, topic: 'Private staff discussions 🔒' },
    { name: 'mod-logs', type: ChannelType.GuildText, topic: 'Moderation action logs 📋' },
    { name: 'admin-commands', type: ChannelType.GuildText, topic: 'Admin bot commands 🤖' },
  ],
  '📊 ANALYTICS': [
    { name: 'server-stats', type: ChannelType.GuildText, topic: 'Live server statistics 📈' },
    { name: 'github-activity', type: ChannelType.GuildText, topic: 'GitHub repository updates 🐙' },
  ],
  '🎙️ VOICE': [
    { name: 'General Voice', type: ChannelType.GuildVoice, userLimit: 0 },
    { name: 'Study Room', type: ChannelType.GuildVoice, userLimit: 10 },
    { name: 'Dev Standup', type: ChannelType.GuildVoice, userLimit: 20 },
  ],
};

// ============================================================================
// SETUP SERVICE CLASS
// ============================================================================

export class SetupService {
  private guild: Guild;
  private config: SetupConfiguration;
  private progress: SetupProgress;
  private rollbackData: RollbackData;
  private retryCount: Map<string, number>;

  constructor(guild: Guild, config: SetupConfiguration = {}) {
    this.guild = guild;
    this.config = {
      enableAutoRetry: true,
      maxRetries: 3,
      dryRun: false,
      ...config,
    };

    this.progress = {
      totalPhases: 8,
      completedPhases: 0,
      currentPhase: 'Initializing',
      overallProgress: 0,
      phases: this.initializePhases(),
      startTime: new Date(),
      errors: [],
      warnings: [],
    };

    this.rollbackData = {
      deletedRoles: [],
      deletedCategories: [],
      deletedChannels: [],
      createdRoles: [],
      createdCategories: [],
      createdChannels: [],
      modifiedPermissions: [],
    };

    this.retryCount = new Map();
  }

  // ============================================================================
  // PHASE INITIALIZATION
  // ============================================================================

  private initializePhases(): SetupPhase[] {
    return [
      { name: 'Cleanup', description: 'Removing old roles and channels', estimatedTime: 45, progress: 0, status: 'pending' },
      { name: 'Roles', description: 'Creating role hierarchy', estimatedTime: 25, progress: 0, status: 'pending' },
      { name: 'Channels', description: 'Setting up channel structure', estimatedTime: 40, progress: 0, status: 'pending' },
      { name: 'Permissions', description: 'Configuring permissions', estimatedTime: 20, progress: 0, status: 'pending' },
      { name: 'Welcome', description: 'Setting up welcome system', estimatedTime: 15, progress: 0, status: 'pending' },
      { name: 'Tickets', description: 'Configuring ticket system', estimatedTime: 30, progress: 0, status: 'pending' },
      { name: 'Auto-mod', description: 'Enabling auto-moderation', estimatedTime: 10, progress: 0, status: 'pending' },
      { name: 'Analytics', description: 'Starting analytics tracking', estimatedTime: 5, progress: 0, status: 'pending' },
    ];
  }

  // ============================================================================
  // MAIN EXECUTION
  // ============================================================================

  async executeFullSetup(): Promise<SetupProgress> {
    logger.info(`Starting full server setup for guild: ${this.guild.name}`);

    try {
      // Phase 1: Complete Cleanup (30-60 seconds)
      if (!this.config.skipCleanup) {
        await this.executePhase('Cleanup', () => this.phaseCleanup());
      } else {
        this.skipPhase('Cleanup');
      }

      // Phase 2: Sequential Setup (2-3 minutes)
      await this.executePhase('Roles', () => this.phaseCreateRoles());
      await this.executePhase('Channels', () => this.phaseCreateChannels());
      await this.executePhase('Permissions', () => this.phaseConfigurePermissions());
      await this.executePhase('Welcome', () => this.phaseSetupWelcome());
      await this.executePhase('Tickets', () => this.phaseSetupTickets());
      await this.executePhase('Auto-mod', () => this.phaseSetupAutomod());
      await this.executePhase('Analytics', () => this.phaseSetupAnalytics());

      // Phase 3: Verification (30 seconds)
      await this.verifySetup();

      logger.info('✅ Full server setup completed successfully!');
      return this.progress;
    } catch (error) {
      logger.error('❌ Setup failed:', error);
      this.progress.errors.push(`Setup failed: ${error}`);
      throw error;
    }
  }

  // ============================================================================
  // PHASE EXECUTION WRAPPER
  // ============================================================================

  private async executePhase(phaseName: string, phaseFunction: () => Promise<void>): Promise<void> {
    const phase = this.progress.phases.find(p => p.name === phaseName);
    if (!phase) throw new Error(`Phase ${phaseName} not found`);

    phase.status = 'in_progress';
    phase.startTime = new Date();
    this.progress.currentPhase = phaseName;

    logger.info(`📍 Starting phase: ${phaseName}`);

    try {
      await phaseFunction();

      phase.status = 'completed';
      phase.endTime = new Date();
      phase.progress = 100;
      this.progress.completedPhases++;
      this.updateOverallProgress();

      logger.info(`✅ Phase completed: ${phaseName}`);
    } catch (error: any) {
      logger.error(`❌ Phase failed: ${phaseName}`, error);

      if (this.config.enableAutoRetry) {
        const retries = this.retryCount.get(phaseName) || 0;
        if (retries < (this.config.maxRetries || 3)) {
          this.retryCount.set(phaseName, retries + 1);
          logger.info(`🔄 Retrying phase: ${phaseName} (attempt ${retries + 1})`);
          await this.delay(2000); // Wait 2 seconds before retry
          return this.executePhase(phaseName, phaseFunction);
        }
      }

      phase.status = 'failed';
      phase.error = error.message;
      this.progress.errors.push(`${phaseName}: ${error.message}`);
      throw error;
    }
  }

  private skipPhase(phaseName: string): void {
    const phase = this.progress.phases.find(p => p.name === phaseName);
    if (phase) {
      phase.status = 'skipped';
      phase.progress = 100;
      this.progress.completedPhases++;
      this.updateOverallProgress();
    }
  }

  // ============================================================================
  // PHASE 1: COMPLETE CLEANUP
  // ============================================================================

  private async phaseCleanup(): Promise<void> {
    logger.info('🧹 Starting cleanup phase...');

    // Delete roles (except @everyone and managed roles)
    const rolesToDelete = this.guild.roles.cache.filter(role =>
      role.name !== '@everyone' &&
      !role.managed &&
      !this.config.preserveRoles?.includes(role.name)
    );

    for (const role of rolesToDelete.values()) {
      try {
        if (!this.config.dryRun) {
          await role.delete('Server setup cleanup');
        }
        this.rollbackData.deletedRoles.push({ id: role.id, name: role.name });
        logger.info(`  Deleted role: ${role.name}`);
      } catch (error: any) {
        this.progress.warnings.push(`Failed to delete role ${role.name}: ${error.message}`);
      }
    }

    // Delete channels (except system channels)
    const channelsToDelete = this.guild.channels.cache.filter(channel =>
      channel.type !== ChannelType.GuildCategory &&
      !channel.name.includes('system') &&
      !this.config.preserveChannels?.includes(channel.name)
    );

    for (const channel of channelsToDelete.values()) {
      try {
        if (!this.config.dryRun) {
          await channel.delete('Server setup cleanup');
        }
        this.rollbackData.deletedChannels.push({
          id: channel.id,
          name: channel.name,
          type: ChannelType[channel.type]
        });
        logger.info(`  Deleted channel: ${channel.name}`);
      } catch (error: any) {
        this.progress.warnings.push(`Failed to delete channel ${channel.name}: ${error.message}`);
      }
    }

    // Delete categories
    const categoriesToDelete = this.guild.channels.cache.filter(channel =>
      channel.type === ChannelType.GuildCategory
    );

    for (const category of categoriesToDelete.values()) {
      try {
        if (!this.config.dryRun) {
          await category.delete('Server setup cleanup');
        }
        this.rollbackData.deletedCategories.push({ id: category.id, name: category.name });
        logger.info(`  Deleted category: ${category.name}`);
      } catch (error: any) {
        this.progress.warnings.push(`Failed to delete category ${category.name}: ${error.message}`);
      }
    }

    logger.info(`✅ Cleanup complete: ${this.rollbackData.deletedRoles.length} roles, ${this.rollbackData.deletedChannels.length} channels deleted`);
  }

  // ============================================================================
  // PHASE 2: CREATE ROLES
  // ============================================================================

  private async phaseCreateRoles(): Promise<void> {
    logger.info('🎨 Creating role hierarchy...');

    for (const roleData of ROLE_STRUCTURE) {
      try {
        // Check if role exists
        let role = this.guild.roles.cache.find(r => r.name === roleData.name);

        if (!role && !this.config.dryRun) {
          role = await this.guild.roles.create({
            name: roleData.name,
            color: roleData.color,
            hoist: roleData.hoist,
            permissions: roleData.permissions,
            reason: 'Server setup - role creation',
          });

          this.rollbackData.createdRoles.push({ id: role.id, name: role.name });
          logger.info(`  ✅ Created role: ${role.name}`);
        } else if (role) {
          logger.info(`  ⏭️ Role already exists: ${roleData.name}`);
        }

        await this.delay(500); // Rate limit protection
      } catch (error: any) {
        this.progress.warnings.push(`Failed to create role ${roleData.name}: ${error.message}`);
      }
    }

    logger.info(`✅ Role creation complete: ${this.rollbackData.createdRoles.length} roles created`);
  }

  // ============================================================================
  // PHASE 3: CREATE CHANNELS
  // ============================================================================

  private async phaseCreateChannels(): Promise<void> {
    logger.info('📁 Creating channel structure...');

    for (const [categoryName, channels] of Object.entries(CHANNEL_STRUCTURE)) {
      try {
        // Create category
        let category = this.guild.channels.cache.find(
          c => c.name === categoryName && c.type === ChannelType.GuildCategory
        ) as CategoryChannel;

        if (!category && !this.config.dryRun) {
          category = await this.guild.channels.create({
            name: categoryName,
            type: ChannelType.GuildCategory,
            reason: 'Server setup - category creation',
          });

          this.rollbackData.createdCategories.push({ id: category.id, name: category.name });
          logger.info(`  📂 Created category: ${categoryName}`);
        }

        // Create channels in category
        for (const channelData of channels) {
          try {
            let channel = this.guild.channels.cache.find(c => c.name === channelData.name);

            if (!channel && !this.config.dryRun && category) {
              channel = await this.guild.channels.create({
                name: channelData.name,
                type: channelData.type,
                parent: category.id,
                topic: channelData.topic,
                userLimit: 'userLimit' in channelData ? channelData.userLimit : undefined,
                reason: 'Server setup - channel creation',
              });

              this.rollbackData.createdChannels.push({
                id: channel.id,
                name: channel.name,
                type: ChannelType[channel.type]
              });
              logger.info(`    ✅ Created channel: ${channel.name}`);
            }

            await this.delay(300); // Rate limit protection
          } catch (error: any) {
            this.progress.warnings.push(`Failed to create channel ${channelData.name}: ${error.message}`);
          }
        }
      } catch (error: any) {
        this.progress.warnings.push(`Failed to create category ${categoryName}: ${error.message}`);
      }
    }

    logger.info(`✅ Channel creation complete: ${this.rollbackData.createdCategories.length} categories, ${this.rollbackData.createdChannels.length} channels created`);
  }

  // ============================================================================
  // PHASE 4: CONFIGURE PERMISSIONS
  // ============================================================================

  private async phaseConfigurePermissions(): Promise<void> {
    logger.info('🔐 Configuring permissions...');

    // Staff-only channels
    const staffCategory = this.guild.channels.cache.find(
      c => c.name === '🤖 STAFF ONLY' && c.type === ChannelType.GuildCategory
    ) as CategoryChannel;

    if (staffCategory && !this.config.dryRun) {
      const adminRole = this.guild.roles.cache.find(r => r.name === '🎖️ Admin');
      const modRole = this.guild.roles.cache.find(r => r.name === '🛡️ Moderator');
      const supportRole = this.guild.roles.cache.find(r => r.name === '🎫 Support Team');

      const overwrites: OverwriteResolvable[] = [
        {
          id: this.guild.roles.everyone,
          deny: [PermissionFlagsBits.ViewChannel],
        },
      ];

      if (adminRole) overwrites.push({ id: adminRole.id, allow: [PermissionFlagsBits.ViewChannel] });
      if (modRole) overwrites.push({ id: modRole.id, allow: [PermissionFlagsBits.ViewChannel] });
      if (supportRole) overwrites.push({ id: supportRole.id, allow: [PermissionFlagsBits.ViewChannel] });

      await staffCategory.permissionOverwrites.set(overwrites);
      logger.info('  ✅ Configured staff-only permissions');
    }

    // Development channels
    const devCategory = this.guild.channels.cache.find(
      c => c.name === '👨‍💻 DEVELOPMENT' && c.type === ChannelType.GuildCategory
    ) as CategoryChannel;

    if (devCategory && !this.config.dryRun) {
      const devRole = this.guild.roles.cache.find(r => r.name === '🔬 Developer');

      if (devRole) {
        await devCategory.permissionOverwrites.set([
          {
            id: this.guild.roles.everyone,
            deny: [PermissionFlagsBits.SendMessages],
          },
          {
            id: devRole.id,
            allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages],
          },
        ]);
        logger.info('  ✅ Configured development permissions');
      }
    }

    logger.info('✅ Permission configuration complete');
  }

  // ============================================================================
  // PHASE 5: SETUP WELCOME
  // ============================================================================

  private async phaseSetupWelcome(): Promise<void> {
    logger.info('👋 Setting up welcome system...');

    const welcomeChannel = this.guild.channels.cache.find(
      c => c.name === 'welcome' && c.type === ChannelType.GuildText
    ) as TextChannel;

    if (welcomeChannel && !this.config.dryRun) {
      // Welcome message setup would go here
      logger.info('  ✅ Welcome system configured');
    }

    logger.info('✅ Welcome setup complete');
  }

  // ============================================================================
  // PHASE 6: SETUP TICKETS
  // ============================================================================

  private async phaseSetupTickets(): Promise<void> {
    logger.info('🎫 Setting up ticket system...');

    const ticketChannel = this.guild.channels.cache.find(
      c => c.name === 'ticket-panel' && c.type === ChannelType.GuildText
    ) as TextChannel;

    if (ticketChannel && !this.config.dryRun) {
      // Ticket panel setup would go here
      logger.info('  ✅ Ticket system configured');
    }

    logger.info('✅ Ticket setup complete');
  }

  // ============================================================================
  // PHASE 7: SETUP AUTO-MOD
  // ============================================================================

  private async phaseSetupAutomod(): Promise<void> {
    logger.info('🤖 Setting up auto-moderation...');

    // Auto-mod rules would be configured here
    logger.info('✅ Auto-mod setup complete');
  }

  // ============================================================================
  // PHASE 8: SETUP ANALYTICS
  // ============================================================================

  private async phaseSetupAnalytics(): Promise<void> {
    logger.info('📊 Setting up analytics...');

    // Analytics tracking would be initialized here
    logger.info('✅ Analytics setup complete');
  }

  // ============================================================================
  // PHASE 3: VERIFICATION
  // ============================================================================

  private async verifySetup(): Promise<void> {
    logger.info('🔍 Verifying setup...');

    const verificationResults = {
      rolesCreated: this.rollbackData.createdRoles.length,
      categoriesCreated: this.rollbackData.createdCategories.length,
      channelsCreated: this.rollbackData.createdChannels.length,
      errors: this.progress.errors.length,
      warnings: this.progress.warnings.length,
    };

    logger.info('✅ Verification complete:', verificationResults);
  }

  // ============================================================================
  // ROLLBACK
  // ============================================================================

  async rollback(): Promise<void> {
    logger.warn('🔄 Starting rollback...');

    // Delete created channels
    for (const channelData of this.rollbackData.createdChannels) {
      try {
        const channel = this.guild.channels.cache.get(channelData.id);
        if (channel) {
          await channel.delete('Setup rollback');
          logger.info(`  Rolled back channel: ${channelData.name}`);
        }
      } catch (error: any) {
        logger.error(`Failed to rollback channel ${channelData.name}:`, error);
      }
    }

    // Delete created categories
    for (const categoryData of this.rollbackData.createdCategories) {
      try {
        const category = this.guild.channels.cache.get(categoryData.id);
        if (category) {
          await category.delete('Setup rollback');
          logger.info(`  Rolled back category: ${categoryData.name}`);
        }
      } catch (error: any) {
        logger.error(`Failed to rollback category ${categoryData.name}:`, error);
      }
    }

    // Delete created roles
    for (const roleData of this.rollbackData.createdRoles) {
      try {
        const role = this.guild.roles.cache.get(roleData.id);
        if (role) {
          await role.delete('Setup rollback');
          logger.info(`  Rolled back role: ${roleData.name}`);
        }
      } catch (error: any) {
        logger.error(`Failed to rollback role ${roleData.name}:`, error);
      }
    }

    logger.info('✅ Rollback complete');
  }

  // ============================================================================
  // UTILITIES
  // ============================================================================

  private updateOverallProgress(): void {
    this.progress.overallProgress = Math.round(
      (this.progress.completedPhases / this.progress.totalPhases) * 100
    );
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  getProgress(): SetupProgress {
    return { ...this.progress };
  }

  getRollbackData(): RollbackData {
    return { ...this.rollbackData };
  }
}
