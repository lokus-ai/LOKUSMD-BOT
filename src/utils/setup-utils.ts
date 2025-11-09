import { 
  Guild, 
  Role, 
  GuildChannel, 
  CommandInteraction, 
  EmbedBuilder, 
  ActionRowBuilder, 
  ButtonBuilder, 
  ButtonStyle, 
  PermissionFlagsBits,
  ChannelType,
  ComponentType,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder
} from 'discord.js';

export interface SetupProgress {
  currentStep: number;
  totalSteps: number;
  stepName: string;
  completed: boolean;
  errors: string[];
}

export interface RollbackData {
  createdRoles: string[];
  createdChannels: string[];
  modifiedPermissions: Array<{
    channelId: string;
    permissions: any[];
  }>;
}

export class SetupManager {
  private guild: Guild;
  private interaction: CommandInteraction;
  private progress: SetupProgress;
  private rollbackData: RollbackData;

  constructor(guild: Guild, interaction: CommandInteraction) {
    this.guild = guild;
    this.interaction = interaction;
    this.progress = {
      currentStep: 0,
      totalSteps: 0,
      stepName: '',
      completed: false,
      errors: []
    };
    this.rollbackData = {
      createdRoles: [],
      createdChannels: [],
      modifiedPermissions: []
    };
  }

  async updateProgress(stepName: string, totalSteps?: number): Promise<void> {
    if (totalSteps) this.progress.totalSteps = totalSteps;
    this.progress.currentStep++;
    this.progress.stepName = stepName;

    const embed = new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle('🔧 Server Setup in Progress')
      .setDescription(`**Step ${this.progress.currentStep}/${this.progress.totalSteps}:** ${stepName}`)
      .addFields(
        { name: 'Progress', value: this.createProgressBar(), inline: false },
        { name: 'Status', value: '⚙️ Working...', inline: true }
      )
      .setTimestamp();

    try {
      await this.interaction.editReply({ embeds: [embed] });
    } catch (error) {
      console.error('Failed to update progress:', error);
    }
  }

  private createProgressBar(): string {
    const total = 20;
    const filled = Math.round((this.progress.currentStep / this.progress.totalSteps) * total);
    const empty = total - filled;
    const percentage = Math.round((this.progress.currentStep / this.progress.totalSteps) * 100);
    
    return `[${'█'.repeat(filled)}${'░'.repeat(empty)}] ${percentage}%`;
  }

  async confirmAction(
    title: string,
    description: string,
    warning?: string
  ): Promise<boolean> {
    const embed = new EmbedBuilder()
      .setColor(0xFFAA00)
      .setTitle(`⚠️ ${title}`)
      .setDescription(description);

    if (warning) {
      embed.addFields({ name: '🚨 Warning', value: warning, inline: false });
    }

    const row = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('confirm_action')
          .setLabel('✅ Confirm')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('cancel_action')
          .setLabel('❌ Cancel')
          .setStyle(ButtonStyle.Danger)
      );

    await this.interaction.editReply({ embeds: [embed], components: [row] });

    try {
      const confirmation = await this.interaction.followUp({
        content: 'Waiting for confirmation...',
        ephemeral: true
      });

      const collector = confirmation.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 30000,
        filter: (i) => i.user.id === this.interaction.user.id
      });

      return new Promise((resolve) => {
        collector.on('collect', async (i) => {
          if (i.customId === 'confirm_action') {
            await i.update({ content: '✅ Confirmed! Proceeding...', components: [] });
            resolve(true);
          } else {
            await i.update({ content: '❌ Action cancelled.', components: [] });
            resolve(false);
          }
        });

        collector.on('end', (collected) => {
          if (collected.size === 0) {
            resolve(false);
          }
        });
      });
    } catch (error) {
      console.error('Confirmation error:', error);
      return false;
    }
  }

  async selectOptions<T>(
    title: string,
    description: string,
    options: Array<{ label: string; value: T; description?: string }>
  ): Promise<T[]> {
    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId('select_options')
      .setPlaceholder('Select options...')
      .setMinValues(0)
      .setMaxValues(options.length)
      .addOptions(
        options.map((option, index) =>
          new StringSelectMenuOptionBuilder()
            .setLabel(option.label)
            .setValue(index.toString())
            .setDescription(option.description || option.label)
        )
      );

    const row = new ActionRowBuilder<StringSelectMenuBuilder>()
      .addComponents(selectMenu);

    const embed = new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle(title)
      .setDescription(description);

    await this.interaction.editReply({ embeds: [embed], components: [row] });

    try {
      const response = await this.interaction.followUp({
        content: 'Make your selections...',
        ephemeral: true
      });

      const collector = response.createMessageComponentCollector({
        componentType: ComponentType.StringSelect,
        time: 60000,
        filter: (i) => i.user.id === this.interaction.user.id
      });

      return new Promise((resolve) => {
        collector.on('collect', async (i) => {
          const selectedIndices = i.values.map(v => parseInt(v));
          const selectedOptions = selectedIndices.map(index => options[index].value);
          
          await i.update({ 
            content: `✅ Selected ${selectedOptions.length} option(s)`, 
            components: [] 
          });
          
          resolve(selectedOptions);
        });

        collector.on('end', (collected) => {
          if (collected.size === 0) {
            resolve([]);
          }
        });
      });
    } catch (error) {
      console.error('Selection error:', error);
      return [];
    }
  }

  async safeRoleCreate(roleData: {
    name: string;
    color?: number;
    hoist?: boolean;
    mentionable?: boolean;
    permissions?: string[];
    reason?: string;
  }): Promise<Role | null> {
    try {
      // Check if role already exists
      const existingRole = this.guild.roles.cache.find(role => role.name === roleData.name);
      if (existingRole) {
        console.log(`Role "${roleData.name}" already exists, skipping...`);
        return existingRole;
      }

      const role = await this.guild.roles.create({
        name: roleData.name,
        color: roleData.color,
        hoist: roleData.hoist || false,
        mentionable: roleData.mentionable || false,
        permissions: roleData.permissions as any || [],
        reason: roleData.reason || 'Automated server setup'
      });

      this.rollbackData.createdRoles.push(role.id);
      return role;
    } catch (error) {
      this.progress.errors.push(`Failed to create role "${roleData.name}": ${error}`);
      console.error(`Failed to create role "${roleData.name}":`, error);
      return null;
    }
  }

  async safeChannelCreate(channelData: {
    name: string;
    type: ChannelType;
    parent?: string;
    topic?: string;
    reason?: string;
    permissions?: any[];
  }): Promise<GuildChannel | null> {
    try {
      // Check if channel already exists
      const existingChannel = this.guild.channels.cache.find(
        channel => channel.name === channelData.name && channel.type === channelData.type
      );
      if (existingChannel) {
        console.log(`Channel "${channelData.name}" already exists, skipping...`);
        return existingChannel;
      }

      const channel = await this.guild.channels.create({
        name: channelData.name,
        type: channelData.type,
        parent: channelData.parent,
        topic: channelData.topic,
        reason: channelData.reason || 'Automated server setup',
        permissionOverwrites: channelData.permissions
      });

      this.rollbackData.createdChannels.push(channel.id);
      return channel;
    } catch (error) {
      this.progress.errors.push(`Failed to create channel "${channelData.name}": ${error}`);
      console.error(`Failed to create channel "${channelData.name}":`, error);
      return null;
    }
  }

  async rollback(): Promise<void> {
    const embed = new EmbedBuilder()
      .setColor(0xFF0000)
      .setTitle('🔄 Rolling Back Changes')
      .setDescription('Undoing all changes made during setup...');

    await this.interaction.editReply({ embeds: [embed], components: [] });

    try {
      // Delete created channels
      for (const channelId of this.rollbackData.createdChannels) {
        try {
          const channel = this.guild.channels.cache.get(channelId);
          if (channel) await channel.delete('Setup rollback');
        } catch (error) {
          console.error(`Failed to delete channel ${channelId}:`, error);
        }
      }

      // Delete created roles
      for (const roleId of this.rollbackData.createdRoles) {
        try {
          const role = this.guild.roles.cache.get(roleId);
          if (role) await role.delete('Setup rollback');
        } catch (error) {
          console.error(`Failed to delete role ${roleId}:`, error);
        }
      }

      const rollbackEmbed = new EmbedBuilder()
        .setColor(0x28A745)
        .setTitle('✅ Rollback Complete')
        .setDescription('All changes have been successfully undone.')
        .addFields(
          { name: 'Deleted Channels', value: this.rollbackData.createdChannels.length.toString(), inline: true },
          { name: 'Deleted Roles', value: this.rollbackData.createdRoles.length.toString(), inline: true }
        );

      await this.interaction.editReply({ embeds: [rollbackEmbed] });
    } catch (error) {
      console.error('Rollback failed:', error);
      const errorEmbed = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle('❌ Rollback Failed')
        .setDescription('Some changes could not be undone. Please manually review the server.');

      await this.interaction.editReply({ embeds: [errorEmbed] });
    }
  }

  async completeSetup(successMessage: string, additionalFields?: Array<{name: string, value: string, inline?: boolean}>): Promise<void> {
    this.progress.completed = true;

    const embed = new EmbedBuilder()
      .setColor(0x28A745)
      .setTitle('✅ Setup Complete!')
      .setDescription(successMessage)
      .addFields(
        { name: 'Steps Completed', value: `${this.progress.totalSteps}/${this.progress.totalSteps}`, inline: true },
        { name: 'Status', value: '✅ Success', inline: true },
        ...(additionalFields || [])
      )
      .setTimestamp();

    if (this.progress.errors.length > 0) {
      embed.addFields({
        name: '⚠️ Warnings',
        value: this.progress.errors.slice(0, 5).join('\n') + 
               (this.progress.errors.length > 5 ? `\n... and ${this.progress.errors.length - 5} more` : ''),
        inline: false
      });
    }

    await this.interaction.editReply({ embeds: [embed], components: [] });
  }

  async handleError(error: Error, stepName: string): Promise<void> {
    this.progress.errors.push(`${stepName}: ${error.message}`);
    console.error(`Setup error in ${stepName}:`, error);

    const embed = new EmbedBuilder()
      .setColor(0xFF0000)
      .setTitle('❌ Setup Error')
      .setDescription(`An error occurred during: **${stepName}**`)
      .addFields(
        { name: 'Error', value: error.message.slice(0, 1000), inline: false },
        { name: 'Options', value: '• Try again\n• Skip this step\n• Cancel setup', inline: false }
      );

    const row = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('retry_step')
          .setLabel('🔄 Retry')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('skip_step')
          .setLabel('⏭️ Skip')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('cancel_setup')
          .setLabel('❌ Cancel & Rollback')
          .setStyle(ButtonStyle.Danger)
      );

    await this.interaction.editReply({ embeds: [embed], components: [row] });
  }

  // Utility function to check if the bot has required permissions
  async checkPermissions(requiredPermissions: bigint[]): Promise<{ hasPermission: boolean; missing: string[] }> {
    const botMember = this.guild.members.me;
    if (!botMember) {
      return { hasPermission: false, missing: ['Bot not found in guild'] };
    }

    const missing: string[] = [];
    
    for (const permission of requiredPermissions) {
      if (!botMember.permissions.has(permission)) {
        const permissionName = Object.entries(PermissionFlagsBits)
          .find(([, value]) => value === permission)?.[0] || 'Unknown Permission';
        missing.push(permissionName);
      }
    }

    return {
      hasPermission: missing.length === 0,
      missing
    };
  }

  // Get setup progress for status tracking
  getProgress(): SetupProgress {
    return { ...this.progress };
  }

  // Get rollback data for debugging
  getRollbackData(): RollbackData {
    return { ...this.rollbackData };
  }
}

// Utility functions for role and channel management
export const RoleHierarchy = {
  // Admin roles (highest to lowest)
  ADMIN: ['Owner', 'Admin', 'Moderator'],
  
  // Development team
  DEVELOPMENT: [
    'Core Developer',
    'Rust Developer', 
    'Frontend Developer',
    'Plugin Developer',
    'Documentation Team'
  ],
  
  // Community roles
  COMMUNITY: [
    'Beta Tester',
    'Helper', 
    'Contributor',
    'Bug Hunter',
    'Feature Suggester'
  ],
  
  // User tiers
  USER_TIERS: ['Pro User', 'Active User', 'New User'],
  
  // Special roles
  SPECIAL: [
    'Sponsor',
    'Content Creator',
    'GitHub User',
    'Developer',
    'Designer'
  ],
  
  // Utility roles
  UTILITY: ['Muted', 'Bot']
};

export const ChannelCategories = {
  WELCOME: {
    name: '🏠 WELCOME & INFO',
    channels: [
      { name: 'welcome', type: ChannelType.GuildText },
      { name: 'announcements', type: ChannelType.GuildText },
      { name: 'rules', type: ChannelType.GuildText },
      { name: 'server-info', type: ChannelType.GuildText }
    ]
  },
  GENERAL: {
    name: '💬 GENERAL DISCUSSION',
    channels: [
      { name: 'general', type: ChannelType.GuildText },
      { name: 'introductions', type: ChannelType.GuildText },
      { name: 'off-topic', type: ChannelType.GuildText },
      { name: 'feedback', type: ChannelType.GuildText }
    ]
  },
  DEVELOPMENT: {
    name: '🛠 DEVELOPMENT & SUPPORT',
    channels: [
      { name: 'bug-reports', type: ChannelType.GuildText },
      { name: 'feature-requests', type: ChannelType.GuildText },
      { name: 'tech-support', type: ChannelType.GuildText },
      { name: 'installation-help', type: ChannelType.GuildText }
    ]
  },
  CONTRIBUTORS: {
    name: '👨‍💻 CONTRIBUTORS',
    channels: [
      { name: 'contributors-chat', type: ChannelType.GuildText },
      { name: 'pull-requests', type: ChannelType.GuildText },
      { name: 'dev-updates', type: ChannelType.GuildText },
      { name: 'rust-backend', type: ChannelType.GuildText },
      { name: 'react-frontend', type: ChannelType.GuildText }
    ]
  },
  EXTENSIONS: {
    name: '🔌 EXTENSIONS & AI',
    channels: [
      { name: 'plugin-development', type: ChannelType.GuildText },
      { name: 'ai-mcp-integration', type: ChannelType.GuildText },
      { name: 'custom-scripts', type: ChannelType.GuildText }
    ]
  },
  SHOWCASE: {
    name: '🎨 SHOWCASE',
    channels: [
      { name: 'user-creations', type: ChannelType.GuildText },
      { name: 'templates', type: ChannelType.GuildText },
      { name: 'workflows', type: ChannelType.GuildText }
    ]
  },
  BETA: {
    name: '🧪 BETA & TESTING',
    channels: [
      { name: 'beta-testing', type: ChannelType.GuildText },
      { name: 'nightly-builds', type: ChannelType.GuildText },
      { name: 'test-results', type: ChannelType.GuildText }
    ]
  },
  VOICE: {
    name: '🎙️ VOICE CHANNELS',
    channels: [
      { name: 'General Hangout', type: ChannelType.GuildVoice },
      { name: 'Study Together', type: ChannelType.GuildVoice },
      { name: 'Office Hours', type: ChannelType.GuildVoice },
      { name: 'Dev Standup', type: ChannelType.GuildVoice },
      { name: 'Pair Programming', type: ChannelType.GuildVoice },
      { name: 'Community Meeting', type: ChannelType.GuildVoice },
      { name: 'Workshop Room', type: ChannelType.GuildVoice },
      { name: 'Join to Create', type: ChannelType.GuildVoice }
    ]
  },
  LOGS: {
    name: '🤖 BOT & LOGS',
    channels: [
      { name: 'mod-logs', type: ChannelType.GuildText },
      { name: 'bot-commands', type: ChannelType.GuildText },
      { name: 'github-updates', type: ChannelType.GuildText },
      { name: 'status-monitor', type: ChannelType.GuildText }
    ]
  }
};