import { CommandInteraction, ChatInputCommandInteraction } from 'discord.js';
import logger from './logger';

// Your Discord user ID - only this user can run admin commands
const ADMIN_USER_ID = '1049719035132133509';

/**
 * Check if user is the bot admin
 */
export function isAdmin(userId: string): boolean {
  return userId === ADMIN_USER_ID;
}

/**
 * Check if interaction user is admin, reply with error if not
 */
export async function checkAdminPermission(interaction: CommandInteraction | ChatInputCommandInteraction): Promise<boolean> {
  if (!isAdmin(interaction.user.id)) {
    await interaction.reply({
      content: '❌ This command can only be used by the bot administrator.',
      ephemeral: true
    });
    
    logger.warn(`Unauthorized admin command attempt by ${interaction.user.tag} (${interaction.user.id})`);
    return false;
  }
  
  return true;
}

/**
 * Admin permission decorator for commands
 */
export function requireAdmin() {
  return function (target: any, propertyName: string, descriptor: PropertyDescriptor) {
    const method = descriptor.value;
    
    descriptor.value = async function (...args: any[]) {
      const interaction = args[0] as CommandInteraction | ChatInputCommandInteraction;
      
      if (!await checkAdminPermission(interaction)) {
        return;
      }
      
      return method.apply(this, args);
    };
  };
}

/**
 * Check if user has elevated permissions (admin or moderator)
 */
export function hasModerationPermissions(interaction: CommandInteraction | ChatInputCommandInteraction): boolean {
  // Bot admin always has permissions
  if (isAdmin(interaction.user.id)) {
    return true;
  }
  
  // Check Discord permissions
  if (interaction.memberPermissions?.has('ManageGuild')) {
    return true;
  }
  
  return false;
}

/**
 * Get permission level for user
 */
export function getPermissionLevel(interaction: CommandInteraction | ChatInputCommandInteraction): 'admin' | 'moderator' | 'user' {
  if (isAdmin(interaction.user.id)) {
    return 'admin';
  }
  
  if (interaction.memberPermissions?.has(['ManageGuild', 'ModerateMembers'])) {
    return 'moderator';
  }
  
  return 'user';
}

/**
 * Log admin command usage
 */
export function logAdminCommand(interaction: CommandInteraction | ChatInputCommandInteraction, command: string): void {
  logger.info(`Admin command executed: ${command} by ${interaction.user.tag} (${interaction.user.id}) in ${interaction.guild?.name || 'DM'}`);
}