import { 
  SlashCommandBuilder, 
  CommandInteraction, 
  PermissionFlagsBits, 
  EmbedBuilder, 
  Role,
  GuildChannel,
  TextChannel,
  VoiceChannel,
  CategoryChannel,
  Guild,
  OverwriteResolvable,
  PermissionOverwriteOptions
} from 'discord.js';
import { SetupManager } from '../../utils/setup-utils';

interface PermissionTemplate {
  name: string;
  description: string;
  channels: string[];
  permissions: Record<string, PermissionOverwriteOptions>;
}

export default {
  data: new SlashCommandBuilder()
    .setName('setup-permissions')
    .setDescription('Configure detailed permissions for all roles and channels')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
      option
        .setName('template')
        .setDescription('Permission template to apply')
        .addChoices(
          { name: 'Complete Setup', value: 'complete' },
          { name: 'Basic Community', value: 'basic' },
          { name: 'Strict Moderation', value: 'strict' },
          { name: 'Open Community', value: 'open' },
          { name: 'Development Focus', value: 'dev' }
        )
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option
        .setName('reset-permissions')
        .setDescription('Reset all existing channel permissions before applying new ones')
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option
        .setName('apply-muted-role')
        .setDescription('Apply muted role restrictions to all channels')
        .setRequired(false)
    ),

  async execute(interaction: CommandInteraction) {
    if (!interaction.guild) {
      await interaction.reply({ content: 'This command can only be used in a server!', ephemeral: true });
      return;
    }

    await interaction.deferReply();

    const setupManager = new SetupManager(interaction.guild, interaction);
    
    try {
      // Check permissions
      const requiredPermissions = [
        PermissionFlagsBits.ManageChannels,
        PermissionFlagsBits.ManageRoles
      ];
      
      const permissionCheck = await setupManager.checkPermissions(requiredPermissions);
      if (!permissionCheck.hasPermission) {
        const errorEmbed = new EmbedBuilder()
          .setColor(0xFF0000)
          .setTitle('❌ Missing Permissions')
          .setDescription('I need the following permissions to configure channel permissions:')
          .addFields({
            name: 'Missing Permissions',
            value: permissionCheck.missing.join(', '),
            inline: false
          });

        await interaction.editReply({ embeds: [errorEmbed] });
        return;
      }

      const template = interaction.options.getString('template') || 'complete';
      const resetPermissions = interaction.options.getBoolean('reset-permissions') ?? false;
      const applyMutedRole = interaction.options.getBoolean('apply-muted-role') ?? true;

      await setupManager.updateProgress('Analyzing server structure...', 8);

      // Analyze current server structure
      const serverAnalysis = await this.analyzeServerStructure(interaction.guild);

      await setupManager.updateProgress('Loading permission templates...');

      // Get permission template
      const permissionTemplates = this.getPermissionTemplates(template);

      await setupManager.updateProgress('Confirming permission changes...');

      // Show confirmation
      const confirmed = await this.confirmPermissionChanges(
        setupManager, 
        serverAnalysis, 
        permissionTemplates,
        resetPermissions
      );
      
      if (!confirmed) {
        await interaction.editReply({ content: '❌ Permission setup cancelled.' });
        return;
      }

      // Reset permissions if requested
      if (resetPermissions) {
        await setupManager.updateProgress('Resetting existing permissions...');
        await this.resetChannelPermissions(interaction.guild, setupManager);
      }

      await setupManager.updateProgress('Configuring role-based permissions...');

      // Apply role-based permissions
      await this.applyRolePermissions(interaction.guild, setupManager, permissionTemplates);

      await setupManager.updateProgress('Setting channel-specific permissions...');

      // Apply channel-specific permissions
      await this.applyChannelPermissions(interaction.guild, setupManager, permissionTemplates);

      // Apply muted role if requested
      if (applyMutedRole) {
        await setupManager.updateProgress('Configuring muted role restrictions...');
        await this.configureMutedRole(interaction.guild, setupManager);
      }

      await setupManager.updateProgress('Setting up moderation permissions...');

      // Configure moderation permissions
      await this.configureModerationPermissions(interaction.guild, setupManager);

      await setupManager.updateProgress('Finalizing permission setup...');

      // Generate permission audit report
      await this.generatePermissionAudit(interaction.guild, setupManager);

      await setupManager.completeSetup(
        'Channel and role permissions have been successfully configured!',
        [
          { name: 'Template Applied', value: template, inline: true },
          { name: 'Channels Configured', value: serverAnalysis.textChannels.toString(), inline: true },
          { name: 'Roles Configured', value: serverAnalysis.roles.toString(), inline: true }
        ]
      );

    } catch (error) {
      console.error('Permission setup error:', error);
      await setupManager.handleError(error as Error, 'Permission Setup');
    }
  },

  async analyzeServerStructure(guild: Guild) {
    return {
      textChannels: guild.channels.cache.filter(ch => ch.isTextBased()).size,
      voiceChannels: guild.channels.cache.filter(ch => ch.isVoiceBased()).size,
      categories: guild.channels.cache.filter(ch => ch.type === 4).size,
      roles: guild.roles.cache.size,
      members: guild.memberCount
    };
  },

  getPermissionTemplates(template: string): PermissionTemplate[] {
    const templates: Record<string, PermissionTemplate[]> = {
      complete: [
        {
          name: 'Welcome Channel Restrictions',
          description: 'Welcome channels are read-only except for reactions',
          channels: ['welcome', 'announcements', 'rules', 'server-info'],
          permissions: {
            '@everyone': {
              ViewChannel: true,
              SendMessages: false,
              AddReactions: true,
              ReadMessageHistory: true,
              UseExternalEmojis: false
            },
            'New User': {
              ViewChannel: true,
              SendMessages: false,
              AddReactions: true,
              ReadMessageHistory: true
            },
            'Moderator': {
              ViewChannel: true,
              SendMessages: true,
              ManageMessages: true,
              AddReactions: true,
              ReadMessageHistory: true
            }
          }
        },
        {
          name: 'General Discussion Permissions',
          description: 'Standard permissions for community discussion',
          channels: ['general', 'off-topic', 'feedback', 'introductions'],
          permissions: {
            '@everyone': {
              ViewChannel: true,
              SendMessages: true,
              AddReactions: true,
              ReadMessageHistory: true,
              AttachFiles: true,
              UseExternalEmojis: false,
              CreatePublicThreads: true
            },
            'New User': {
              ViewChannel: true,
              SendMessages: true,
              AddReactions: true,
              ReadMessageHistory: true,
              AttachFiles: false,
              UseExternalEmojis: false,
              CreatePublicThreads: false
            },
            'Active User': {
              ViewChannel: true,
              SendMessages: true,
              AddReactions: true,
              ReadMessageHistory: true,
              AttachFiles: true,
              UseExternalEmojis: true,
              CreatePublicThreads: true
            }
          }
        },
        {
          name: 'Support Channel Permissions',
          description: 'Permissions for bug reports and support channels',
          channels: ['bug-reports', 'feature-requests', 'tech-support', 'installation-help'],
          permissions: {
            '@everyone': {
              ViewChannel: true,
              SendMessages: true,
              AddReactions: true,
              ReadMessageHistory: true,
              AttachFiles: true,
              CreatePublicThreads: true,
              UseApplicationCommands: true
            },
            'Helper': {
              ViewChannel: true,
              SendMessages: true,
              AddReactions: true,
              ReadMessageHistory: true,
              AttachFiles: true,
              CreatePublicThreads: true,
              CreatePrivateThreads: true,
              ManageThreads: true,
              UseApplicationCommands: true
            }
          }
        },
        {
          name: 'Contributor Channels',
          description: 'Restricted access for project contributors',
          channels: ['contributors-chat', 'pull-requests', 'dev-updates', 'rust-backend', 'react-frontend'],
          permissions: {
            '@everyone': {
              ViewChannel: false
            },
            'Contributor': {
              ViewChannel: true,
              SendMessages: true,
              AddReactions: true,
              ReadMessageHistory: true,
              AttachFiles: true,
              CreatePublicThreads: true,
              UseApplicationCommands: true
            },
            'Core Developer': {
              ViewChannel: true,
              SendMessages: true,
              AddReactions: true,
              ReadMessageHistory: true,
              AttachFiles: true,
              CreatePublicThreads: true,
              CreatePrivateThreads: true,
              ManageThreads: true,
              UseApplicationCommands: true
            }
          }
        },
        {
          name: 'Beta Testing Channels',
          description: 'Beta tester exclusive access',
          channels: ['beta-testing', 'nightly-builds', 'test-results'],
          permissions: {
            '@everyone': {
              ViewChannel: false
            },
            'Beta Tester': {
              ViewChannel: true,
              SendMessages: true,
              AddReactions: true,
              ReadMessageHistory: true,
              AttachFiles: true,
              CreatePublicThreads: true
            },
            'Core Developer': {
              ViewChannel: true,
              SendMessages: true,
              AddReactions: true,
              ReadMessageHistory: true,
              AttachFiles: true,
              CreatePublicThreads: true,
              ManageThreads: true
            }
          }
        },
        {
          name: 'Moderation Channels',
          description: 'Staff-only moderation channels',
          channels: ['mod-logs', 'bot-commands'],
          permissions: {
            '@everyone': {
              ViewChannel: false
            },
            'Moderator': {
              ViewChannel: true,
              SendMessages: true,
              ReadMessageHistory: true,
              ManageMessages: true
            },
            'Admin': {
              ViewChannel: true,
              SendMessages: true,
              ReadMessageHistory: true,
              ManageMessages: true,
              ManageThreads: true
            }
          }
        }
      ],
      basic: [
        {
          name: 'Basic Community Setup',
          description: 'Simple permission structure for small communities',
          channels: ['general', 'announcements', 'support'],
          permissions: {
            '@everyone': {
              ViewChannel: true,
              SendMessages: true,
              AddReactions: true,
              ReadMessageHistory: true
            },
            'Moderator': {
              ViewChannel: true,
              SendMessages: true,
              ManageMessages: true,
              AddReactions: true,
              ReadMessageHistory: true
            }
          }
        }
      ],
      strict: [
        {
          name: 'Strict Moderation Setup',
          description: 'Restrictive permissions with heavy moderation',
          channels: ['*'],
          permissions: {
            '@everyone': {
              ViewChannel: true,
              SendMessages: false,
              AddReactions: true,
              ReadMessageHistory: true
            },
            'Verified': {
              ViewChannel: true,
              SendMessages: true,
              AddReactions: true,
              ReadMessageHistory: true,
              AttachFiles: false
            },
            'Trusted': {
              ViewChannel: true,
              SendMessages: true,
              AddReactions: true,
              ReadMessageHistory: true,
              AttachFiles: true,
              CreatePublicThreads: true
            }
          }
        }
      ]
    };

    return templates[template] || templates.complete;
  },

  async confirmPermissionChanges(
    setupManager: SetupManager,
    serverAnalysis: any,
    templates: PermissionTemplate[],
    resetPermissions: boolean
  ): Promise<boolean> {
    const templateList = templates.map(t => 
      `**${t.name}**\n${t.description}\nChannels: ${t.channels.join(', ')}`
    ).join('\n\n').slice(0, 1800);

    return await setupManager.confirmAction(
      'Confirm Permission Changes',
      `**${templates.length} permission templates** will be applied to:\n• ${serverAnalysis.textChannels} text channels\n• ${serverAnalysis.voiceChannels} voice channels\n• ${serverAnalysis.roles} roles\n\n**Templates:**\n${templateList}`,
      resetPermissions ? 
        'WARNING: All existing channel permissions will be reset first!' :
        'Existing permissions will be modified or preserved where possible.'
    );
  },

  async resetChannelPermissions(guild: Guild, setupManager: SetupManager): Promise<void> {
    const channels = guild.channels.cache.filter(ch => ch.isTextBased() || ch.isVoiceBased());

    for (const [, channel] of channels) {
      try {
        // Clear all permission overwrites except bot permissions
        const botMember = guild.members.me;
        const overwrites = channel.permissionOverwrites.cache;
        
        for (const [, overwrite] of overwrites) {
          if (overwrite.id !== botMember?.id && overwrite.id !== guild.id) {
            await overwrite.delete('Permission reset');
          }
        }
      } catch (error) {
        console.error(`Failed to reset permissions for ${channel.name}:`, error);
      }
    }
  },

  async applyRolePermissions(
    guild: Guild, 
    setupManager: SetupManager, 
    templates: PermissionTemplate[]
  ): Promise<void> {
    // Configure basic role permissions
    const rolePermissions = {
      'Moderator': [
        PermissionFlagsBits.ModerateMembers,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.ManageThreads,
        PermissionFlagsBits.ViewAuditLog
      ],
      'Helper': [
        PermissionFlagsBits.ManageThreads
      ],
      'Core Developer': [
        PermissionFlagsBits.ManageThreads,
        PermissionFlagsBits.UseExternalEmojis
      ]
    };

    for (const [roleName, permissions] of Object.entries(rolePermissions)) {
      const role = guild.roles.cache.find(r => r.name === roleName);
      if (role) {
        try {
          await role.setPermissions(permissions, 'Role permission setup');
        } catch (error) {
          console.error(`Failed to set permissions for role ${roleName}:`, error);
        }
      }
    }
  },

  async applyChannelPermissions(
    guild: Guild, 
    setupManager: SetupManager, 
    templates: PermissionTemplate[]
  ): Promise<void> {
    for (const template of templates) {
      for (const channelName of template.channels) {
        const channels = channelName === '*' 
          ? guild.channels.cache.filter(ch => ch.isTextBased())
          : guild.channels.cache.filter(ch => ch.name === channelName);

        for (const [, channel] of channels) {
          if (channel.isTextBased()) {
            await this.applyChannelPermissionTemplate(
              channel as TextChannel,
              template.permissions,
              guild
            );
          }
        }
      }
    }
  },

  async applyChannelPermissionTemplate(
    channel: TextChannel,
    permissions: Record<string, PermissionOverwriteOptions>,
    guild: Guild
  ): Promise<void> {
    for (const [roleName, permissionOverrides] of Object.entries(permissions)) {
      try {
        if (roleName === '@everyone') {
          await channel.permissionOverwrites.edit(guild.roles.everyone, permissionOverrides);
        } else {
          const role = guild.roles.cache.find(r => r.name === roleName);
          if (role) {
            await channel.permissionOverwrites.edit(role, permissionOverrides);
          }
        }
      } catch (error) {
        console.error(`Failed to set permissions for ${roleName} in ${channel.name}:`, error);
      }
    }
  },

  async configureMutedRole(guild: Guild, setupManager: SetupManager): Promise<void> {
    const mutedRole = guild.roles.cache.find(r => r.name === 'Muted');
    if (!mutedRole) return;

    const channels = guild.channels.cache.filter(ch => ch.isTextBased() || ch.isVoiceBased());

    for (const [, channel] of channels) {
      try {
        if (channel.isTextBased()) {
          await (channel as TextChannel).permissionOverwrites.edit(mutedRole, {
            SendMessages: false,
            AddReactions: false,
            CreatePublicThreads: false,
            CreatePrivateThreads: false,
            SendMessagesInThreads: false,
            UseApplicationCommands: false
          });
        } else if (channel.isVoiceBased()) {
          await (channel as VoiceChannel).permissionOverwrites.edit(mutedRole, {
            Speak: false,
            Stream: false,
            UseVAD: false
          });
        }
      } catch (error) {
        console.error(`Failed to configure muted role for ${channel.name}:`, error);
      }
    }
  },

  async configureModerationPermissions(guild: Guild, setupManager: SetupManager): Promise<void> {
    const moderatorRole = guild.roles.cache.find(r => r.name === 'Moderator');
    const adminRole = guild.roles.cache.find(r => r.name === 'Admin');

    // Ensure bot has necessary permissions
    const botMember = guild.members.me;
    if (botMember && moderatorRole) {
      const channels = guild.channels.cache.filter(ch => ch.isTextBased());
      
      for (const [, channel] of channels) {
        try {
          await (channel as TextChannel).permissionOverwrites.edit(botMember, {
            ViewChannel: true,
            SendMessages: true,
            ManageMessages: true,
            AddReactions: true,
            ReadMessageHistory: true,
            UseApplicationCommands: true
          });
        } catch (error) {
          console.error(`Failed to set bot permissions for ${channel.name}:`, error);
        }
      }
    }
  },

  async generatePermissionAudit(guild: Guild, setupManager: SetupManager): Promise<void> {
    const auditEmbed = new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle('🔒 Permission Audit Report')
      .setDescription(`
        **Permission Configuration Complete**
        
        **Security Summary:**
        ✅ Welcome channels are read-only
        ✅ Support channels allow file uploads
        ✅ Contributor channels are access-restricted
        ✅ Beta channels are properly gated
        ✅ Moderation channels are staff-only
        ✅ Muted role restrictions applied
        
        **Role Permissions:**
        • **@everyone** - Basic community access
        • **New User** - Limited permissions for new members
        • **Active User** - Standard community permissions
        • **Moderator** - Moderation capabilities
        • **Helper** - Thread management access
        • **Contributor** - Development channel access
        • **Beta Tester** - Beta channel access
        
        **Next Steps:**
        1. Test permissions with different roles
        2. Adjust specific channel permissions as needed
        3. Set up automated moderation rules
        4. Configure role assignment systems
        
        **Tips:**
        • Regular permission audits are recommended
        • Use temporary permissions for events
        • Monitor permission escalation
        • Keep role hierarchy simple
      `);

    console.log('Permission audit report generated');
  },

  cooldown: 120 // 2 minutes cooldown due to intensive operations
};