/**
 * Setup Utilities
 * Helper functions for the master setup command
 */

import {
  Guild,
  Role,
  GuildChannel,
  CategoryChannel,
  TextChannel,
  VoiceChannel,
  ChannelType,
  PermissionFlagsBits,
  OverwriteResolvable,
  EmbedBuilder,
} from 'discord.js';
import { logger } from './logger';

// ============================================================================
// VALIDATION UTILITIES
// ============================================================================

/**
 * Validates bot has necessary permissions for setup
 */
export async function validateBotPermissions(guild: Guild): Promise<{
  valid: boolean;
  missing: string[];
  message: string;
}> {
  const botMember = guild.members.me;
  if (!botMember) {
    return {
      valid: false,
      missing: ['Bot not in guild'],
      message: 'Bot is not a member of this guild'
    };
  }

  const requiredPermissions = [
    PermissionFlagsBits.ManageRoles,
    PermissionFlagsBits.ManageChannels,
    PermissionFlagsBits.ManageGuild,
    PermissionFlagsBits.ViewChannel,
    PermissionFlagsBits.SendMessages,
    PermissionFlagsBits.ManageMessages,
  ];

  const missing: string[] = [];
  const permissions = botMember.permissions;

  for (const permission of requiredPermissions) {
    if (!permissions.has(permission)) {
      const permName = Object.entries(PermissionFlagsBits)
        .find(([, value]) => value === permission)?.[0] || 'Unknown';
      missing.push(permName);
    }
  }

  if (missing.length > 0) {
    return {
      valid: false,
      missing,
      message: `Missing permissions: ${missing.join(', ')}`
    };
  }

  return {
    valid: true,
    missing: [],
    message: 'All required permissions are present'
  };
}

/**
 * Checks if bot role is high enough in hierarchy
 */
export function validateRoleHierarchy(guild: Guild): {
  valid: boolean;
  message: string;
  botPosition: number;
  highestPosition: number;
} {
  const botMember = guild.members.me;
  if (!botMember) {
    return {
      valid: false,
      message: 'Bot not found in guild',
      botPosition: 0,
      highestPosition: 0
    };
  }

  const botHighestRole = botMember.roles.highest;
  const allRoles = guild.roles.cache.filter(r => r.name !== '@everyone');
  const highestRole = allRoles.sort((a, b) => b.position - a.position).first();

  if (!highestRole) {
    return {
      valid: true,
      message: 'No roles to compare',
      botPosition: botHighestRole.position,
      highestPosition: 0
    };
  }

  const valid = botHighestRole.position > highestRole.position;

  return {
    valid,
    message: valid
      ? 'Bot role position is sufficient'
      : 'Bot role needs to be moved higher in the role list',
    botPosition: botHighestRole.position,
    highestPosition: highestRole.position
  };
}

// ============================================================================
// BACKUP UTILITIES
// ============================================================================

export interface ServerBackup {
  guildId: string;
  guildName: string;
  timestamp: Date;
  roles: Array<{
    id: string;
    name: string;
    color: number;
    hoist: boolean;
    position: number;
    permissions: string;
  }>;
  categories: Array<{
    id: string;
    name: string;
    position: number;
  }>;
  channels: Array<{
    id: string;
    name: string;
    type: string;
    categoryId?: string;
    topic?: string;
    position: number;
  }>;
  permissions: Array<{
    channelId: string;
    roleId: string;
    allow: string;
    deny: string;
  }>;
}

/**
 * Creates a backup of current server structure
 */
export async function createServerBackup(guild: Guild): Promise<ServerBackup> {
  logger.info(`Creating backup for guild: ${guild.name}`);

  const backup: ServerBackup = {
    guildId: guild.id,
    guildName: guild.name,
    timestamp: new Date(),
    roles: [],
    categories: [],
    channels: [],
    permissions: []
  };

  // Backup roles
  for (const role of guild.roles.cache.values()) {
    if (role.name !== '@everyone' && !role.managed) {
      backup.roles.push({
        id: role.id,
        name: role.name,
        color: role.color,
        hoist: role.hoist,
        position: role.position,
        permissions: role.permissions.bitfield.toString()
      });
    }
  }

  // Backup channels and categories
  for (const channel of guild.channels.cache.values()) {
    if (channel.type === ChannelType.GuildCategory) {
      backup.categories.push({
        id: channel.id,
        name: channel.name,
        position: channel.position
      });
    } else {
      const channelData: any = {
        id: channel.id,
        name: channel.name,
        type: ChannelType[channel.type],
        position: channel.position
      };

      if (channel.parentId) {
        channelData.categoryId = channel.parentId;
      }

      if ('topic' in channel && channel.topic) {
        channelData.topic = channel.topic;
      }

      backup.channels.push(channelData);

      // Backup permissions
      if ('permissionOverwrites' in channel) {
        for (const overwrite of (channel as any).permissionOverwrites.cache.values()) {
          backup.permissions.push({
            channelId: channel.id,
            roleId: overwrite.id,
            allow: overwrite.allow.bitfield.toString(),
            deny: overwrite.deny.bitfield.toString()
          });
        }
      }
    }
  }

  logger.info(`Backup created: ${backup.roles.length} roles, ${backup.categories.length} categories, ${backup.channels.length} channels`);
  return backup;
}

/**
 * Saves backup to JSON file
 */
export function saveBackupToFile(backup: ServerBackup): string {
  const fs = require('fs');
  const path = require('path');

  const backupDir = path.join(process.cwd(), 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const filename = `backup_${backup.guildId}_${Date.now()}.json`;
  const filepath = path.join(backupDir, filename);

  fs.writeFileSync(filepath, JSON.stringify(backup, null, 2));
  logger.info(`Backup saved to: ${filepath}`);

  return filepath;
}

// ============================================================================
// CLEANUP UTILITIES
// ============================================================================

export interface CleanupResults {
  deletedRoles: number;
  deletedCategories: number;
  deletedChannels: number;
  preservedRoles: number;
  preservedChannels: number;
  errors: string[];
}

/**
 * Performs cleanup of server structures
 */
export async function cleanupServer(
  guild: Guild,
  options: {
    preserveRoles?: string[];
    preserveChannels?: string[];
    dryRun?: boolean;
  } = {}
): Promise<CleanupResults> {
  const results: CleanupResults = {
    deletedRoles: 0,
    deletedCategories: 0,
    deletedChannels: 0,
    preservedRoles: 0,
    preservedChannels: 0,
    errors: []
  };

  logger.info(`Starting cleanup for guild: ${guild.name} (Dry run: ${options.dryRun || false})`);

  // Delete roles
  const rolesToDelete = guild.roles.cache.filter(role =>
    role.name !== '@everyone' &&
    !role.managed &&
    !options.preserveRoles?.includes(role.name)
  );

  for (const role of rolesToDelete.values()) {
    try {
      if (!options.dryRun) {
        await role.delete('Server setup cleanup');
      }
      results.deletedRoles++;
      logger.info(`  Deleted role: ${role.name}`);
    } catch (error: any) {
      results.errors.push(`Failed to delete role ${role.name}: ${error.message}`);
      logger.error(`Failed to delete role ${role.name}:`, error);
    }
  }

  results.preservedRoles = guild.roles.cache.size - results.deletedRoles;

  // Delete channels (non-category first)
  const channelsToDelete = guild.channels.cache.filter(channel =>
    channel.type !== ChannelType.GuildCategory &&
    !options.preserveChannels?.includes(channel.name)
  );

  for (const channel of channelsToDelete.values()) {
    try {
      if (!options.dryRun) {
        await channel.delete('Server setup cleanup');
      }
      results.deletedChannels++;
      logger.info(`  Deleted channel: ${channel.name}`);
    } catch (error: any) {
      results.errors.push(`Failed to delete channel ${channel.name}: ${error.message}`);
      logger.error(`Failed to delete channel ${channel.name}:`, error);
    }
  }

  // Delete categories last
  const categoriesToDelete = guild.channels.cache.filter(channel =>
    channel.type === ChannelType.GuildCategory
  );

  for (const category of categoriesToDelete.values()) {
    try {
      if (!options.dryRun) {
        await category.delete('Server setup cleanup');
      }
      results.deletedCategories++;
      logger.info(`  Deleted category: ${category.name}`);
    } catch (error: any) {
      results.errors.push(`Failed to delete category ${category.name}: ${error.message}`);
      logger.error(`Failed to delete category ${category.name}:`, error);
    }
  }

  results.preservedChannels = guild.channels.cache.size - results.deletedChannels - results.deletedCategories;

  logger.info(`Cleanup complete: ${results.deletedRoles} roles, ${results.deletedCategories} categories, ${results.deletedChannels} channels deleted`);
  return results;
}

// ============================================================================
// VERIFICATION UTILITIES
// ============================================================================

export interface VerificationResults {
  allRolesCreated: boolean;
  allCategoriesCreated: boolean;
  allChannelsCreated: boolean;
  permissionsConfigured: boolean;
  missingRoles: string[];
  missingCategories: string[];
  missingChannels: string[];
  warnings: string[];
}

/**
 * Verifies setup was successful
 */
export async function verifySetup(
  guild: Guild,
  expectedStructure: {
    roles: string[];
    categories: string[];
    channels: string[];
  }
): Promise<VerificationResults> {
  const results: VerificationResults = {
    allRolesCreated: false,
    allCategoriesCreated: false,
    allChannelsCreated: false,
    permissionsConfigured: false,
    missingRoles: [],
    missingCategories: [],
    missingChannels: [],
    warnings: []
  };

  logger.info(`Verifying setup for guild: ${guild.name}`);

  // Check roles
  for (const roleName of expectedStructure.roles) {
    const role = guild.roles.cache.find(r => r.name === roleName);
    if (!role) {
      results.missingRoles.push(roleName);
    }
  }
  results.allRolesCreated = results.missingRoles.length === 0;

  // Check categories
  for (const categoryName of expectedStructure.categories) {
    const category = guild.channels.cache.find(
      c => c.name === categoryName && c.type === ChannelType.GuildCategory
    );
    if (!category) {
      results.missingCategories.push(categoryName);
    }
  }
  results.allCategoriesCreated = results.missingCategories.length === 0;

  // Check channels
  for (const channelName of expectedStructure.channels) {
    const channel = guild.channels.cache.find(c => c.name === channelName);
    if (!channel) {
      results.missingChannels.push(channelName);
    }
  }
  results.allChannelsCreated = results.missingChannels.length === 0;

  // Check permissions (basic check)
  const staffCategory = guild.channels.cache.find(
    c => c.name.includes('STAFF') && c.type === ChannelType.GuildCategory
  );

  if (staffCategory && 'permissionOverwrites' in staffCategory) {
    const everyoneOverwrite = (staffCategory as any).permissionOverwrites.cache.find(
      (o: any) => o.id === guild.roles.everyone.id
    );
    results.permissionsConfigured = everyoneOverwrite?.deny.has(PermissionFlagsBits.ViewChannel) || false;
  }

  logger.info(`Verification complete. Roles: ${results.allRolesCreated}, Categories: ${results.allCategoriesCreated}, Channels: ${results.allChannelsCreated}`);
  return results;
}

// ============================================================================
// PROGRESS BAR UTILITIES
// ============================================================================

/**
 * Creates a visual progress bar
 */
export function createProgressBar(current: number, total: number, length: number = 30): string {
  const percentage = Math.min(100, Math.max(0, (current / total) * 100));
  const filled = Math.floor((percentage / 100) * length);
  const empty = length - filled;
  return `[${'█'.repeat(filled)}${'░'.repeat(empty)}] ${Math.round(percentage)}%`;
}

/**
 * Formats time duration
 */
export function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${seconds}s`;
  }
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}m ${remainingSeconds}s`;
}

/**
 * Calculates estimated time remaining
 */
export function calculateETA(
  completedSteps: number,
  totalSteps: number,
  elapsedTime: number
): number {
  if (completedSteps === 0) return 0;
  const timePerStep = elapsedTime / completedSteps;
  const remainingSteps = totalSteps - completedSteps;
  return Math.ceil(timePerStep * remainingSteps);
}

// ============================================================================
// ERROR HANDLING UTILITIES
// ============================================================================

/**
 * Wraps async function with retry logic
 */
export async function withRetry<T>(
  fn: () => Promise<T>,
  options: {
    maxRetries?: number;
    delayMs?: number;
    onRetry?: (attempt: number, error: any) => void;
  } = {}
): Promise<T> {
  const maxRetries = options.maxRetries || 3;
  const delayMs = options.delayMs || 1000;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === maxRetries) {
        throw error;
      }

      if (options.onRetry) {
        options.onRetry(attempt, error);
      }

      logger.warn(`Attempt ${attempt} failed, retrying in ${delayMs}ms...`, error);
      await delay(delayMs);
    }
  }

  throw new Error('Max retries exceeded');
}

/**
 * Delay helper
 */
export function delay(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Rate limit helper
 */
export class RateLimiter {
  private queue: Array<() => Promise<any>> = [];
  private processing = false;
  private delayMs: number;

  constructor(delayMs: number = 500) {
    this.delayMs = delayMs;
  }

  async add<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.push(async () => {
        try {
          const result = await fn();
          resolve(result);
        } catch (error) {
          reject(error);
        }
      });

      if (!this.processing) {
        this.process();
      }
    });
  }

  private async process(): Promise<void> {
    this.processing = true;

    while (this.queue.length > 0) {
      const fn = this.queue.shift();
      if (fn) {
        await fn();
        await delay(this.delayMs);
      }
    }

    this.processing = false;
  }
}

// ============================================================================
// LOGGING UTILITIES
// ============================================================================

/**
 * Creates a setup report
 */
export function generateSetupReport(data: {
  guildName: string;
  duration: number;
  rolesCreated: number;
  categoriesCreated: number;
  channelsCreated: number;
  errors: string[];
  warnings: string[];
}): string {
  const lines = [
    '='.repeat(60),
    'SERVER SETUP REPORT',
    '='.repeat(60),
    '',
    `Server: ${data.guildName}`,
    `Duration: ${formatDuration(data.duration)}`,
    '',
    'RESULTS:',
    `  Roles Created: ${data.rolesCreated}`,
    `  Categories Created: ${data.categoriesCreated}`,
    `  Channels Created: ${data.channelsCreated}`,
    '',
  ];

  if (data.errors.length > 0) {
    lines.push('ERRORS:');
    data.errors.forEach(error => lines.push(`  - ${error}`));
    lines.push('');
  }

  if (data.warnings.length > 0) {
    lines.push('WARNINGS:');
    data.warnings.forEach(warning => lines.push(`  - ${warning}`));
    lines.push('');
  }

  lines.push('='.repeat(60));

  return lines.join('\n');
}

/**
 * Saves setup log to file
 */
export function saveSetupLog(guildId: string, report: string): string {
  const fs = require('fs');
  const path = require('path');

  const logsDir = path.join(process.cwd(), 'logs', 'setup');
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }

  const filename = `setup_${guildId}_${Date.now()}.log`;
  const filepath = path.join(logsDir, filename);

  fs.writeFileSync(filepath, report);
  logger.info(`Setup log saved to: ${filepath}`);

  return filepath;
}

// ============================================================================
// EXPORT ALL UTILITIES
// ============================================================================

export default {
  validateBotPermissions,
  validateRoleHierarchy,
  createServerBackup,
  saveBackupToFile,
  cleanupServer,
  verifySetup,
  createProgressBar,
  formatDuration,
  calculateETA,
  withRetry,
  delay,
  RateLimiter,
  generateSetupReport,
  saveSetupLog,
};
