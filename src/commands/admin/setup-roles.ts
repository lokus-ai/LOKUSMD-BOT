import { 
  SlashCommandBuilder, 
  CommandInteraction, 
  PermissionFlagsBits, 
  EmbedBuilder, 
  ActionRowBuilder, 
  ButtonBuilder, 
  ButtonStyle,
  ComponentType,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  Role,
  Guild
} from 'discord.js';
import { SetupManager, RoleHierarchy } from '../../utils/setup-utils';

interface RoleConfig {
  name: string;
  color: number;
  hoist: boolean;
  mentionable: boolean;
  permissions: bigint[];
  description: string;
  category: string;
  position?: number;
}

export default {
  data: new SlashCommandBuilder()
    .setName('setup-roles')
    .setDescription('Create comprehensive role hierarchy with proper permissions')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
      option
        .setName('preset')
        .setDescription('Role preset configuration')
        .addChoices(
          { name: 'Complete Hierarchy', value: 'complete' },
          { name: 'Basic Setup', value: 'basic' },
          { name: 'Development Team', value: 'dev' },
          { name: 'Community Only', value: 'community' },
          { name: 'Custom Selection', value: 'custom' }
        )
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option
        .setName('replace-existing')
        .setDescription('Replace existing roles with same names')
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option
        .setName('set-positions')
        .setDescription('Automatically set role hierarchy positions')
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
      const requiredPermissions = [PermissionFlagsBits.ManageRoles];
      const permissionCheck = await setupManager.checkPermissions(requiredPermissions);
      
      if (!permissionCheck.hasPermission) {
        const errorEmbed = new EmbedBuilder()
          .setColor(0xFF0000)
          .setTitle('❌ Missing Permissions')
          .setDescription('I need the **Manage Roles** permission to set up roles.')
          .addFields({
            name: 'Missing Permissions',
            value: permissionCheck.missing.join(', '),
            inline: false
          });

        await interaction.editReply({ embeds: [errorEmbed] });
        return;
      }

      const preset = interaction.options.getString('preset') || 'complete';
      const replaceExisting = interaction.options.getBoolean('replace-existing') ?? false;
      const setPositions = interaction.options.getBoolean('set-positions') ?? true;

      await setupManager.updateProgress('Loading role configurations...', 6);

      // Get role configuration based on preset
      let selectedRoles: RoleConfig[];
      
      if (preset === 'custom') {
        selectedRoles = await this.selectCustomRoles(interaction, setupManager);
        if (selectedRoles.length === 0) {
          await interaction.editReply({ content: '❌ No roles selected. Setup cancelled.' });
          return;
        }
      } else {
        selectedRoles = this.getRolePreset(preset);
      }

      await setupManager.updateProgress('Creating role hierarchy...');

      // Show confirmation with role list
      const confirmed = await this.confirmRoleCreation(
        setupManager, 
        selectedRoles, 
        replaceExisting
      );
      
      if (!confirmed) {
        await interaction.editReply({ content: '❌ Role setup cancelled.' });
        return;
      }

      await setupManager.updateProgress('Creating roles...');

      // Create roles
      const createdRoles = await this.createRoles(
        interaction.guild, 
        setupManager, 
        selectedRoles, 
        replaceExisting
      );

      await setupManager.updateProgress('Setting role positions...');

      // Set role positions if requested
      if (setPositions && createdRoles.length > 0) {
        await this.setRolePositions(interaction.guild, setupManager, createdRoles);
      }

      await setupManager.updateProgress('Configuring role permissions...');

      // Configure special permissions
      await this.configureSpecialPermissions(interaction.guild, setupManager, createdRoles);

      await setupManager.updateProgress('Finalizing role setup...');

      // Generate role management guide
      await this.generateRoleGuide(interaction.guild, setupManager, createdRoles);

      await setupManager.completeSetup(
        'Role hierarchy has been successfully created!',
        [
          { name: 'Roles Created', value: createdRoles.length.toString(), inline: true },
          { name: 'Preset Used', value: preset, inline: true },
          { name: 'Hierarchy Set', value: setPositions ? '✅ Yes' : '❌ No', inline: true }
        ]
      );

    } catch (error) {
      console.error('Role setup error:', error);
      await setupManager.handleError(error as Error, 'Role Setup');
    }
  },

  getRolePreset(preset: string): RoleConfig[] {
    const allRoles: RoleConfig[] = [
      // Administrative Roles
      {
        name: 'Owner',
        color: 0xFF0000,
        hoist: true,
        mentionable: true,
        permissions: [PermissionFlagsBits.Administrator],
        description: 'Server owner with full administrative access',
        category: 'admin',
        position: 100
      },
      {
        name: 'Admin',
        color: 0xFF4500,
        hoist: true,
        mentionable: true,
        permissions: [
          PermissionFlagsBits.ManageGuild,
          PermissionFlagsBits.ManageRoles,
          PermissionFlagsBits.ManageChannels,
          PermissionFlagsBits.BanMembers,
          PermissionFlagsBits.KickMembers,
          PermissionFlagsBits.ManageMessages,
          PermissionFlagsBits.ViewAuditLog
        ],
        description: 'Server administrators with extensive permissions',
        category: 'admin',
        position: 90
      },
      {
        name: 'Moderator',
        color: 0xFF6347,
        hoist: true,
        mentionable: true,
        permissions: [
          PermissionFlagsBits.ModerateMembers,
          PermissionFlagsBits.ManageMessages,
          PermissionFlagsBits.ManageThreads,
          PermissionFlagsBits.ViewAuditLog,
          PermissionFlagsBits.UseSlashCommands
        ],
        description: 'Community moderators who maintain order',
        category: 'admin',
        position: 80
      },

      // Development Team
      {
        name: 'Core Developer',
        color: 0x0099FF,
        hoist: true,
        mentionable: true,
        permissions: [
          PermissionFlagsBits.ManageThreads,
          PermissionFlagsBits.UseExternalEmojis,
          PermissionFlagsBits.AttachFiles
        ],
        description: 'Core development team members',
        category: 'development',
        position: 70
      },
      {
        name: 'Rust Developer',
        color: 0xCE422B,
        hoist: false,
        mentionable: true,
        permissions: [PermissionFlagsBits.UseExternalEmojis],
        description: 'Rust/Tauri backend developers',
        category: 'development',
        position: 65
      },
      {
        name: 'Frontend Developer',
        color: 0x61DAFB,
        hoist: false,
        mentionable: true,
        permissions: [PermissionFlagsBits.UseExternalEmojis],
        description: 'React/TypeScript frontend developers',
        category: 'development',
        position: 64
      },
      {
        name: 'Plugin Developer',
        color: 0x9B59B6,
        hoist: false,
        mentionable: true,
        permissions: [PermissionFlagsBits.UseExternalEmojis],
        description: 'Plugin and extension developers',
        category: 'development',
        position: 63
      },
      {
        name: 'Documentation Team',
        color: 0x2ECC71,
        hoist: false,
        mentionable: true,
        permissions: [
          PermissionFlagsBits.ManageThreads,
          PermissionFlagsBits.UseExternalEmojis
        ],
        description: 'Documentation writers and maintainers',
        category: 'development',
        position: 62
      },

      // Community Roles
      {
        name: 'Beta Tester',
        color: 0xF39C12,
        hoist: true,
        mentionable: true,
        permissions: [PermissionFlagsBits.UseExternalEmojis],
        description: 'Beta testers with access to preview features',
        category: 'community',
        position: 55
      },
      {
        name: 'Helper',
        color: 0x3498DB,
        hoist: true,
        mentionable: true,
        permissions: [
          PermissionFlagsBits.ManageThreads,
          PermissionFlagsBits.UseExternalEmojis
        ],
        description: 'Community helpers who assist other members',
        category: 'community',
        position: 50
      },
      {
        name: 'Contributor',
        color: 0x1ABC9C,
        hoist: true,
        mentionable: true,
        permissions: [PermissionFlagsBits.UseExternalEmojis],
        description: 'Active contributors to the project',
        category: 'community',
        position: 45
      },
      {
        name: 'Bug Hunter',
        color: 0xE74C3C,
        hoist: false,
        mentionable: false,
        permissions: [],
        description: 'Members who actively report bugs',
        category: 'community',
        position: 40
      },
      {
        name: 'Feature Suggester',
        color: 0x9B59B6,
        hoist: false,
        mentionable: false,
        permissions: [],
        description: 'Members who suggest valuable features',
        category: 'community',
        position: 39
      },

      // User Tiers
      {
        name: 'Pro User',
        color: 0xFFD700,
        hoist: false,
        mentionable: false,
        permissions: [PermissionFlagsBits.UseExternalEmojis],
        description: 'Advanced users with extensive Lokus experience',
        category: 'user',
        position: 30
      },
      {
        name: 'Active User',
        color: 0x95A5A6,
        hoist: false,
        mentionable: false,
        permissions: [],
        description: 'Regular active community members',
        category: 'user',
        position: 25
      },
      {
        name: 'New User',
        color: 0x99AAB5,
        hoist: false,
        mentionable: false,
        permissions: [],
        description: 'New members to the community',
        category: 'user',
        position: 20
      },

      // Special Roles
      {
        name: 'Sponsor',
        color: 0xFFD700,
        hoist: true,
        mentionable: true,
        permissions: [PermissionFlagsBits.UseExternalEmojis],
        description: 'Financial supporters of the project',
        category: 'special',
        position: 60
      },
      {
        name: 'Content Creator',
        color: 0xFF69B4,
        hoist: false,
        mentionable: true,
        permissions: [PermissionFlagsBits.UseExternalEmojis],
        description: 'Content creators who promote Lokus',
        category: 'special',
        position: 35
      },
      {
        name: 'GitHub User',
        color: 0x24292e,
        hoist: false,
        mentionable: false,
        permissions: [],
        description: 'Members with GitHub accounts',
        category: 'special',
        position: 15
      },
      {
        name: 'Developer',
        color: 0x5865F2,
        hoist: false,
        mentionable: false,
        permissions: [],
        description: 'General developers interested in the project',
        category: 'special',
        position: 15
      },
      {
        name: 'Designer',
        color: 0xFF1493,
        hoist: false,
        mentionable: false,
        permissions: [],
        description: 'UI/UX designers who contribute',
        category: 'special',
        position: 15
      },

      // Utility Roles
      {
        name: 'Muted',
        color: 0x36393F,
        hoist: false,
        mentionable: false,
        permissions: [],
        description: 'Temporarily muted members',
        category: 'utility',
        position: 5
      },
      {
        name: 'Bot',
        color: 0x7289DA,
        hoist: false,
        mentionable: false,
        permissions: [],
        description: 'Bot accounts',
        category: 'utility',
        position: 10
      }
    ];

    switch (preset) {
      case 'basic':
        return allRoles.filter(role => 
          ['admin', 'community', 'user'].includes(role.category)
        ).slice(0, 10);
      
      case 'dev':
        return allRoles.filter(role => 
          ['admin', 'development', 'special'].includes(role.category)
        );
      
      case 'community':
        return allRoles.filter(role => 
          ['community', 'user', 'special'].includes(role.category)
        );
      
      case 'complete':
      default:
        return allRoles;
    }
  },

  async selectCustomRoles(
    interaction: CommandInteraction,
    setupManager: SetupManager
  ): Promise<RoleConfig[]> {
    const allRoles = this.getRolePreset('complete');
    const categories = ['admin', 'development', 'community', 'user', 'special', 'utility'];
    
    const selectedRoles: RoleConfig[] = [];
    
    for (const category of categories) {
      const categoryRoles = allRoles.filter(role => role.category === category);
      const categoryName = category.charAt(0).toUpperCase() + category.slice(1);
      
      const selected = await setupManager.selectOptions(
        `Select ${categoryName} Roles`,
        `Choose which ${category} roles to create:`,
        categoryRoles.map(role => ({
          label: role.name,
          value: role,
          description: role.description
        }))
      );
      
      selectedRoles.push(...selected);
    }
    
    return selectedRoles;
  },

  async confirmRoleCreation(
    setupManager: SetupManager,
    roles: RoleConfig[],
    replaceExisting: boolean
  ): Promise<boolean> {
    const roleList = roles.map(role => 
      `**${role.name}** - ${role.description}`
    ).join('\n').slice(0, 1900) + (roles.length > 20 ? '\n...' : '');

    return await setupManager.confirmAction(
      'Confirm Role Creation',
      `**${roles.length} roles** will be created:\n\n${roleList}`,
      replaceExisting ? 
        'Existing roles with the same names will be deleted and recreated!' :
        'Existing roles with the same names will be skipped.'
    );
  },

  async createRoles(
    guild: Guild,
    setupManager: SetupManager,
    roleConfigs: RoleConfig[],
    replaceExisting: boolean
  ): Promise<Role[]> {
    const createdRoles: Role[] = [];

    for (const roleConfig of roleConfigs) {
      try {
        // Check if role exists
        const existingRole = guild.roles.cache.find(role => role.name === roleConfig.name);
        
        if (existingRole && replaceExisting) {
          await existingRole.delete('Replacing during role setup');
        } else if (existingRole && !replaceExisting) {
          console.log(`Role "${roleConfig.name}" already exists, skipping...`);
          createdRoles.push(existingRole);
          continue;
        }

        const role = await setupManager.safeRoleCreate({
          name: roleConfig.name,
          color: roleConfig.color,
          hoist: roleConfig.hoist,
          mentionable: roleConfig.mentionable,
          permissions: roleConfig.permissions.map(p => p.toString()),
          reason: `Role hierarchy setup - ${roleConfig.description}`
        });

        if (role) {
          createdRoles.push(role);
        }

      } catch (error) {
        console.error(`Failed to create role ${roleConfig.name}:`, error);
      }
    }

    return createdRoles;
  },

  async setRolePositions(
    guild: Guild,
    setupManager: SetupManager,
    roles: Role[]
  ): Promise<void> {
    try {
      // Sort roles by desired position (highest first)
      const roleConfigs = this.getRolePreset('complete');
      const sortedRoles = roles.sort((a, b) => {
        const aConfig = roleConfigs.find(r => r.name === a.name);
        const bConfig = roleConfigs.find(r => r.name === b.name);
        return (bConfig?.position || 0) - (aConfig?.position || 0);
      });

      // Set positions in batches to avoid rate limits
      for (let i = 0; i < sortedRoles.length; i += 5) {
        const batch = sortedRoles.slice(i, i + 5);
        
        const positions = batch.map((role, index) => ({
          role: role.id,
          position: guild.roles.highest.position - (i + index + 1)
        }));

        await guild.roles.setPositions(positions);
        
        // Small delay to respect rate limits
        await new Promise(resolve => setTimeout(resolve, 1000));
      }

    } catch (error) {
      console.error('Failed to set role positions:', error);
    }
  },

  async configureSpecialPermissions(
    guild: Guild,
    setupManager: SetupManager,
    roles: Role[]
  ): Promise<void> {
    // Configure muted role permissions
    const mutedRole = roles.find(role => role.name === 'Muted');
    if (mutedRole) {
      // In a real implementation, you would set muted permissions for all channels
      console.log('Configuring muted role permissions...');
    }

    // Configure bot role permissions
    const botRole = roles.find(role => role.name === 'Bot');
    if (botRole) {
      console.log('Configuring bot role permissions...');
    }
  },

  async generateRoleGuide(
    guild: Guild,
    setupManager: SetupManager,
    roles: Role[]
  ): Promise<void> {
    const guideEmbed = new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle('📋 Role Management Guide')
      .setDescription(`
        **${roles.length} roles** have been created in your server!
        
        **Role Categories:**
        🔴 **Admin** - Server management and moderation
        🔵 **Development** - Project contributors and developers
        🟢 **Community** - Active community members
        🟡 **Users** - General user hierarchy
        🟣 **Special** - Sponsors, creators, and special members
        ⚫ **Utility** - Moderation and bot roles
        
        **Management Tips:**
        • Use \`/role assign @user @role\` to assign roles
        • Reaction roles are set up in the welcome channel
        • Some roles are assigned automatically
        • Review role permissions regularly
        
        **Next Steps:**
        1. Configure channel permissions with \`/setup-permissions\`
        2. Set up welcome system with \`/setup-welcome\`
        3. Create server channels with \`/setup-channels\`
      `)
      .addFields(
        { 
          name: 'Administrative Roles', 
          value: roles.filter(r => ['Owner', 'Admin', 'Moderator'].includes(r.name))
            .map(r => `<@&${r.id}>`).join(', ') || 'None created', 
          inline: false 
        },
        { 
          name: 'Development Team', 
          value: roles.filter(r => ['Core Developer', 'Rust Developer', 'Frontend Developer'].includes(r.name))
            .map(r => `<@&${r.id}>`).join(', ') || 'None created', 
          inline: false 
        }
      );

    console.log('Role guide generated for server setup');
  },

  cooldown: 30
};