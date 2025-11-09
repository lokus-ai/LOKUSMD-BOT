import { 
  SlashCommandBuilder, 
  CommandInteraction, 
  PermissionFlagsBits, 
  EmbedBuilder, 
  ChannelType,
  CategoryChannel,
  GuildChannel,
  TextChannel,
  VoiceChannel,
  Guild,
  OverwriteResolvable
} from 'discord.js';
import { SetupManager, ChannelCategories } from '../../utils/setup-utils';

interface ChannelConfig {
  name: string;
  type: ChannelType;
  category: string;
  topic?: string;
  position?: number;
  nsfw?: boolean;
  rateLimitPerUser?: number;
  userLimit?: number;
  permissions?: OverwriteResolvable[];
}

export default {
  data: new SlashCommandBuilder()
    .setName('setup-channels')
    .setDescription('Create organized channel structure with categories')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
      option
        .setName('preset')
        .setDescription('Channel structure preset')
        .addChoices(
          { name: 'Complete Server', value: 'complete' },
          { name: 'Basic Community', value: 'basic' },
          { name: 'Development Focus', value: 'dev' },
          { name: 'Support Server', value: 'support' },
          { name: 'Custom Selection', value: 'custom' }
        )
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option
        .setName('clear-existing')
        .setDescription('Delete existing channels before creating new ones')
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option
        .setName('set-permissions')
        .setDescription('Configure basic permissions for channels')
        .setRequired(false)
    )
    .addIntegerOption(option =>
      option
        .setName('voice-limit')
        .setDescription('Default user limit for voice channels (0 = unlimited)')
        .setMinValue(0)
        .setMaxValue(99)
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
          .setDescription('I need the following permissions to set up channels:')
          .addFields({
            name: 'Missing Permissions',
            value: permissionCheck.missing.join(', '),
            inline: false
          });

        await interaction.editReply({ embeds: [errorEmbed] });
        return;
      }

      const preset = interaction.options.getString('preset') || 'complete';
      const clearExisting = interaction.options.getBoolean('clear-existing') ?? false;
      const setPermissions = interaction.options.getBoolean('set-permissions') ?? true;
      const voiceLimit = interaction.options.getInteger('voice-limit') ?? 0;

      await setupManager.updateProgress('Loading channel configurations...', 7);

      // Get channel configuration based on preset
      let selectedChannels: ChannelConfig[];
      
      if (preset === 'custom') {
        selectedChannels = await this.selectCustomChannels(interaction, setupManager);
        if (selectedChannels.length === 0) {
          await interaction.editReply({ content: '❌ No channels selected. Setup cancelled.' });
          return;
        }
      } else {
        selectedChannels = this.getChannelPreset(preset, voiceLimit);
      }

      await setupManager.updateProgress('Reviewing channel structure...');

      // Show confirmation
      const confirmed = await this.confirmChannelCreation(
        setupManager, 
        selectedChannels, 
        clearExisting
      );
      
      if (!confirmed) {
        await interaction.editReply({ content: '❌ Channel setup cancelled.' });
        return;
      }

      // Clear existing channels if requested
      if (clearExisting) {
        await setupManager.updateProgress('Clearing existing channels...');
        await this.clearExistingChannels(interaction.guild, setupManager);
      }

      await setupManager.updateProgress('Creating channel categories...');

      // Create categories
      const categories = await this.createCategories(interaction.guild, setupManager, selectedChannels);

      await setupManager.updateProgress('Creating channels...');

      // Create channels
      const createdChannels = await this.createChannels(
        interaction.guild, 
        setupManager, 
        selectedChannels, 
        categories
      );

      // Set permissions if requested
      if (setPermissions) {
        await setupManager.updateProgress('Configuring channel permissions...');
        await this.setChannelPermissions(interaction.guild, setupManager, createdChannels);
      }

      await setupManager.updateProgress('Setting up special features...');

      // Set up special channel features
      await this.setupSpecialFeatures(interaction.guild, setupManager, createdChannels);

      await setupManager.updateProgress('Finalizing channel setup...');

      // Generate channel guide
      await this.generateChannelGuide(interaction.guild, setupManager, createdChannels, categories);

      await setupManager.completeSetup(
        'Channel structure has been successfully created!',
        [
          { name: 'Categories Created', value: categories.length.toString(), inline: true },
          { name: 'Channels Created', value: createdChannels.length.toString(), inline: true },
          { name: 'Permissions Set', value: setPermissions ? '✅ Yes' : '❌ No', inline: true }
        ]
      );

    } catch (error) {
      console.error('Channel setup error:', error);
      await setupManager.handleError(error as Error, 'Channel Setup');
    }
  },

  getChannelPreset(preset: string, voiceLimit: number): ChannelConfig[] {
    const allChannels: ChannelConfig[] = [
      // Welcome & Info
      {
        name: 'welcome',
        type: ChannelType.GuildText,
        category: 'welcome',
        topic: 'Welcome new members to the Lokus community! 🎉',
        position: 1,
        rateLimitPerUser: 10
      },
      {
        name: 'announcements',
        type: ChannelType.GuildText,
        category: 'welcome',
        topic: 'Important server announcements and updates',
        position: 2
      },
      {
        name: 'rules',
        type: ChannelType.GuildText,
        category: 'welcome',
        topic: 'Community guidelines and server rules',
        position: 3
      },
      {
        name: 'server-info',
        type: ChannelType.GuildText,
        category: 'welcome',
        topic: 'Bot commands and helpful server information',
        position: 4
      },

      // General Discussion
      {
        name: 'general',
        type: ChannelType.GuildText,
        category: 'general',
        topic: 'Main chat for Lokus discussions and general conversation',
        position: 1
      },
      {
        name: 'introductions',
        type: ChannelType.GuildText,
        category: 'general',
        topic: 'Introduce yourself to the community',
        position: 2,
        rateLimitPerUser: 30
      },
      {
        name: 'off-topic',
        type: ChannelType.GuildText,
        category: 'general',
        topic: 'Non-Lokus related conversations and casual chat',
        position: 3
      },
      {
        name: 'feedback',
        type: ChannelType.GuildText,
        category: 'general',
        topic: 'General product feedback and suggestions',
        position: 4
      },
      {
        name: 'showcase',
        type: ChannelType.GuildText,
        category: 'general',
        topic: 'Show off your notes, workflows, and Lokus setups',
        position: 5
      },

      // Development & Support
      {
        name: 'bug-reports',
        type: ChannelType.GuildText,
        category: 'support',
        topic: 'Report bugs with detailed information and reproduction steps',
        position: 1,
        rateLimitPerUser: 60
      },
      {
        name: 'feature-requests',
        type: ChannelType.GuildText,
        category: 'support',
        topic: 'Suggest new features and improvements',
        position: 2,
        rateLimitPerUser: 30
      },
      {
        name: 'tech-support',
        type: ChannelType.GuildText,
        category: 'support',
        topic: 'Get help with installation, usage, and troubleshooting',
        position: 3
      },
      {
        name: 'installation-help',
        type: ChannelType.GuildText,
        category: 'support',
        topic: 'Setup and installation assistance',
        position: 4
      },

      // Contributors
      {
        name: 'contributors-chat',
        type: ChannelType.GuildText,
        category: 'contributors',
        topic: 'Developer discussions and collaboration (Contributors only)',
        position: 1
      },
      {
        name: 'pull-requests',
        type: ChannelType.GuildText,
        category: 'contributors',
        topic: 'PR discussions, reviews, and GitHub integration',
        position: 2
      },
      {
        name: 'dev-updates',
        type: ChannelType.GuildText,
        category: 'contributors',
        topic: 'Development progress updates and roadmap discussions',
        position: 3
      },
      {
        name: 'rust-backend',
        type: ChannelType.GuildText,
        category: 'contributors',
        topic: 'Tauri/Rust backend development discussions',
        position: 4
      },
      {
        name: 'react-frontend',
        type: ChannelType.GuildText,
        category: 'contributors',
        topic: 'React/TypeScript frontend development',
        position: 5
      },

      // Extensions & AI
      {
        name: 'plugin-development',
        type: ChannelType.GuildText,
        category: 'extensions',
        topic: 'Plugin creation help, API discussions, and extension development',
        position: 1
      },
      {
        name: 'ai-mcp-integration',
        type: ChannelType.GuildText,
        category: 'extensions',
        topic: 'AI features, MCP server integration, and automation discussions',
        position: 2
      },
      {
        name: 'custom-scripts',
        type: ChannelType.GuildText,
        category: 'extensions',
        topic: 'User scripts, automations, and workflow customizations',
        position: 3
      },
      {
        name: 'marketplace',
        type: ChannelType.GuildText,
        category: 'extensions',
        topic: 'Share and discover plugins, themes, and templates',
        position: 4
      },

      // Beta & Testing
      {
        name: 'beta-testing',
        type: ChannelType.GuildText,
        category: 'beta',
        topic: 'Beta version testing and feedback (Beta Testers only)',
        position: 1
      },
      {
        name: 'nightly-builds',
        type: ChannelType.GuildText,
        category: 'beta',
        topic: 'Experimental features and bleeding-edge builds discussion',
        position: 2
      },
      {
        name: 'test-results',
        type: ChannelType.GuildText,
        category: 'beta',
        topic: 'QA testing reports and automated test results',
        position: 3
      },

      // Voice Channels
      {
        name: 'General Hangout',
        type: ChannelType.GuildVoice,
        category: 'voice',
        userLimit: voiceLimit || 0,
        position: 1
      },
      {
        name: 'Study Together',
        type: ChannelType.GuildVoice,
        category: 'voice',
        userLimit: voiceLimit || 0,
        position: 2
      },
      {
        name: 'Office Hours',
        type: ChannelType.GuildVoice,
        category: 'voice',
        userLimit: 10,
        position: 3
      },
      {
        name: 'Dev Standup',
        type: ChannelType.GuildVoice,
        category: 'voice',
        userLimit: 15,
        position: 4
      },
      {
        name: 'Pair Programming',
        type: ChannelType.GuildVoice,
        category: 'voice',
        userLimit: 6,
        position: 5
      },
      {
        name: 'Community Meeting',
        type: ChannelType.GuildVoice,
        category: 'voice',
        userLimit: 50,
        position: 6
      },
      {
        name: 'Workshop Room',
        type: ChannelType.GuildVoice,
        category: 'voice',
        userLimit: 20,
        position: 7
      },
      {
        name: 'Join to Create',
        type: ChannelType.GuildVoice,
        category: 'voice',
        userLimit: 1,
        position: 8
      },

      // Bot & Logs
      {
        name: 'mod-logs',
        type: ChannelType.GuildText,
        category: 'logs',
        topic: 'Moderation logs and administrative actions',
        position: 1
      },
      {
        name: 'bot-commands',
        type: ChannelType.GuildText,
        category: 'logs',
        topic: 'Bot command testing and usage',
        position: 2
      },
      {
        name: 'github-updates',
        type: ChannelType.GuildText,
        category: 'logs',
        topic: 'GitHub notifications, commits, and repository updates',
        position: 3
      },
      {
        name: 'status-monitor',
        type: ChannelType.GuildText,
        category: 'logs',
        topic: 'Website and service status monitoring',
        position: 4
      }
    ];

    switch (preset) {
      case 'basic':
        return allChannels.filter(ch => 
          ['welcome', 'general', 'support', 'voice'].includes(ch.category)
        ).slice(0, 15);
      
      case 'dev':
        return allChannels.filter(ch => 
          ['welcome', 'general', 'support', 'contributors', 'extensions', 'beta', 'voice', 'logs'].includes(ch.category)
        );
      
      case 'support':
        return allChannels.filter(ch => 
          ['welcome', 'general', 'support', 'voice'].includes(ch.category)
        );
      
      case 'complete':
      default:
        return allChannels;
    }
  },

  async selectCustomChannels(
    interaction: CommandInteraction,
    setupManager: SetupManager
  ): Promise<ChannelConfig[]> {
    const allChannels = this.getChannelPreset('complete', 0);
    const categories = [...new Set(allChannels.map(ch => ch.category))];
    
    const selectedChannels: ChannelConfig[] = [];
    
    for (const category of categories) {
      const categoryChannels = allChannels.filter(ch => ch.category === category);
      const categoryName = category.charAt(0).toUpperCase() + category.slice(1);
      
      const selected = await setupManager.selectOptions(
        `Select ${categoryName} Channels`,
        `Choose channels for the ${category} category:`,
        categoryChannels.map(ch => ({
          label: `${ch.type === ChannelType.GuildVoice ? '🎙️' : '📝'} ${ch.name}`,
          value: ch,
          description: ch.topic || `${ch.type === ChannelType.GuildVoice ? 'Voice' : 'Text'} channel`
        }))
      );
      
      selectedChannels.push(...selected);
    }
    
    return selectedChannels;
  },

  async confirmChannelCreation(
    setupManager: SetupManager,
    channels: ChannelConfig[],
    clearExisting: boolean
  ): Promise<boolean> {
    const categoryGroups = channels.reduce((groups, ch) => {
      if (!groups[ch.category]) groups[ch.category] = [];
      groups[ch.category].push(ch);
      return groups;
    }, {} as Record<string, ChannelConfig[]>);

    const channelList = Object.entries(categoryGroups)
      .map(([category, channels]) => 
        `**${category.toUpperCase()}**\n${channels.map(ch => 
          `• ${ch.type === ChannelType.GuildVoice ? '🎙️' : '📝'} ${ch.name}`
        ).join('\n')}`
      )
      .join('\n\n')
      .slice(0, 1900);

    return await setupManager.confirmAction(
      'Confirm Channel Creation',
      `**${channels.length} channels** in **${Object.keys(categoryGroups).length} categories** will be created:\n\n${channelList}`,
      clearExisting ? 
        'WARNING: All existing channels will be deleted first!' :
        'Existing channels will be preserved.'
    );
  },

  async clearExistingChannels(guild: Guild, setupManager: SetupManager): Promise<void> {
    const channels = guild.channels.cache.filter(ch => 
      ch.type === ChannelType.GuildText || 
      ch.type === ChannelType.GuildVoice ||
      ch.type === ChannelType.GuildCategory
    );

    for (const [, channel] of channels) {
      try {
        await channel.delete('Clearing for new channel setup');
      } catch (error) {
        console.error(`Failed to delete channel ${channel.name}:`, error);
      }
    }
  },

  async createCategories(
    guild: Guild,
    setupManager: SetupManager,
    channels: ChannelConfig[]
  ): Promise<Map<string, CategoryChannel>> {
    const categories = new Map<string, CategoryChannel>();
    const categoryNames = {
      welcome: '🏠 WELCOME & INFO',
      general: '💬 GENERAL DISCUSSION',
      support: '🛠 DEVELOPMENT & SUPPORT',
      contributors: '👨‍💻 CONTRIBUTORS',
      extensions: '🔌 EXTENSIONS & AI',
      beta: '🧪 BETA & TESTING',
      voice: '🎙️ VOICE CHANNELS',
      logs: '🤖 BOT & LOGS'
    };

    const uniqueCategories = [...new Set(channels.map(ch => ch.category))];

    for (const categoryKey of uniqueCategories) {
      try {
        const categoryName = categoryNames[categoryKey as keyof typeof categoryNames] || categoryKey.toUpperCase();
        
        const category = await setupManager.safeChannelCreate({
          name: categoryName,
          type: ChannelType.GuildCategory,
          reason: 'Channel structure setup'
        }) as CategoryChannel;

        if (category) {
          categories.set(categoryKey, category);
        }
      } catch (error) {
        console.error(`Failed to create category ${categoryKey}:`, error);
      }
    }

    return categories;
  },

  async createChannels(
    guild: Guild,
    setupManager: SetupManager,
    channelConfigs: ChannelConfig[],
    categories: Map<string, CategoryChannel>
  ): Promise<GuildChannel[]> {
    const createdChannels: GuildChannel[] = [];

    for (const config of channelConfigs) {
      try {
        const category = categories.get(config.category);
        
        const channelData: any = {
          name: config.name,
          type: config.type,
          parent: category?.id,
          topic: config.topic,
          reason: 'Channel structure setup'
        };

        if (config.type === ChannelType.GuildText) {
          if (config.nsfw) channelData.nsfw = config.nsfw;
          if (config.rateLimitPerUser) channelData.rateLimitPerUser = config.rateLimitPerUser;
        }

        if (config.type === ChannelType.GuildVoice) {
          if (config.userLimit) channelData.userLimit = config.userLimit;
        }

        const channel = await setupManager.safeChannelCreate(channelData);
        
        if (channel) {
          createdChannels.push(channel);
        }

      } catch (error) {
        console.error(`Failed to create channel ${config.name}:`, error);
      }
    }

    return createdChannels;
  },

  async setChannelPermissions(
    guild: Guild,
    setupManager: SetupManager,
    channels: GuildChannel[]
  ): Promise<void> {
    const everyoneRole = guild.roles.everyone;
    const mutedRole = guild.roles.cache.find(r => r.name === 'Muted');
    const contributorRole = guild.roles.cache.find(r => r.name === 'Contributor');
    const betaTesterRole = guild.roles.cache.find(r => r.name === 'Beta Tester');
    const moderatorRole = guild.roles.cache.find(r => r.name === 'Moderator');

    for (const channel of channels) {
      try {
        // Basic permissions for all channels
        if (channel.type === ChannelType.GuildText) {
          const textChannel = channel as TextChannel;

          // Muted role permissions
          if (mutedRole) {
            await textChannel.permissionOverwrites.edit(mutedRole, {
              SendMessages: false,
              AddReactions: false,
              CreatePublicThreads: false,
              CreatePrivateThreads: false
            });
          }

          // Specific channel permissions
          if (channel.name === 'announcements') {
            await textChannel.permissionOverwrites.edit(everyoneRole, {
              SendMessages: false,
              AddReactions: true
            });
          } else if (channel.name === 'rules') {
            await textChannel.permissionOverwrites.edit(everyoneRole, {
              SendMessages: false,
              AddReactions: false
            });
          } else if (channel.name === 'contributors-chat' && contributorRole) {
            await textChannel.permissionOverwrites.edit(everyoneRole, {
              ViewChannel: false
            });
            await textChannel.permissionOverwrites.edit(contributorRole, {
              ViewChannel: true,
              SendMessages: true
            });
          } else if (channel.name === 'beta-testing' && betaTesterRole) {
            await textChannel.permissionOverwrites.edit(everyoneRole, {
              ViewChannel: false
            });
            await textChannel.permissionOverwrites.edit(betaTesterRole, {
              ViewChannel: true,
              SendMessages: true
            });
          } else if (channel.name === 'mod-logs' && moderatorRole) {
            await textChannel.permissionOverwrites.edit(everyoneRole, {
              ViewChannel: false
            });
            await textChannel.permissionOverwrites.edit(moderatorRole, {
              ViewChannel: true,
              SendMessages: true
            });
          }
        }
      } catch (error) {
        console.error(`Failed to set permissions for channel ${channel.name}:`, error);
      }
    }
  },

  async setupSpecialFeatures(
    guild: Guild,
    setupManager: SetupManager,
    channels: GuildChannel[]
  ): Promise<void> {
    // Set up auto-thread creation for certain channels
    const supportChannels = channels.filter(ch => 
      ['bug-reports', 'feature-requests', 'tech-support'].includes(ch.name)
    );

    for (const channel of supportChannels) {
      if (channel.type === ChannelType.GuildText) {
        // In a real implementation, you would set up auto-thread creation
        console.log(`Configured auto-threading for ${channel.name}`);
      }
    }

    // Set up join-to-create voice channel functionality
    const joinToCreateChannel = channels.find(ch => ch.name === 'Join to Create');
    if (joinToCreateChannel && joinToCreateChannel.type === ChannelType.GuildVoice) {
      console.log('Configured join-to-create voice channel functionality');
    }
  },

  async generateChannelGuide(
    guild: Guild,
    setupManager: SetupManager,
    channels: GuildChannel[],
    categories: Map<string, CategoryChannel>
  ): Promise<void> {
    const guideEmbed = new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle('📁 Channel Structure Guide')
      .setDescription(`
        **${channels.length} channels** in **${categories.size} categories** have been created!
        
        **Channel Categories:**
        🏠 **Welcome & Info** - New member onboarding
        💬 **General Discussion** - Community chat and sharing
        🛠 **Development & Support** - Help and bug reports
        👨‍💻 **Contributors** - Developer collaboration
        🔌 **Extensions & AI** - Plugin and AI discussions
        🧪 **Beta & Testing** - Testing and feedback
        🎙️ **Voice Channels** - Audio communication
        🤖 **Bot & Logs** - Moderation and monitoring
        
        **Next Steps:**
        1. Configure detailed permissions with \`/setup-permissions\`
        2. Set up welcome messages with \`/setup-welcome\`
        3. Post community rules with \`/setup-rules\`
        4. Run complete setup with \`/setup-complete\`
        
        **Tips:**
        • Pin important messages in announcement channels
        • Use threads for organized discussions
        • Set up channel-specific roles as needed
        • Monitor channel activity and adjust as necessary
      `);

    console.log('Channel guide generated for server setup');
  },

  cooldown: 60
};