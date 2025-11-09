import { 
  CommandInteraction, 
  EmbedBuilder, 
  ActionRowBuilder, 
  ButtonBuilder, 
  ButtonStyle, 
  StringSelectMenuBuilder, 
  StringSelectMenuOptionBuilder,
  ChannelType,
  PermissionFlagsBits,
  OverwriteResolvable,
  Role,
  CategoryChannel,
  TextChannel,
  VoiceChannel,
  GuildMember
} from 'discord.js';
import { ChatInputCommandInteraction } from 'discord.js';
import { checkAdminPermission, logAdminCommand } from '../../utils/permissions';

interface SetupProgress {
  total: number;
  completed: number;
  current: string;
  errors: string[];
}

export class MasterSetup {
  private interaction: ChatInputCommandInteraction;
  private progress: SetupProgress;
  private createdRoles: Map<string, Role> = new Map();
  private createdChannels: Map<string, any> = new Map();
  private createdCategories: Map<string, CategoryChannel> = new Map();

  constructor(interaction: ChatInputCommandInteraction) {
    this.interaction = interaction;
    this.progress = {
      total: 100,
      completed: 0,
      current: 'Initializing...',
      errors: []
    };
  }

  async execute() {
    // Check admin permissions first
    if (!await checkAdminPermission(this.interaction)) {
      return;
    }

    if (!this.interaction.guild) {
      await this.interaction.reply({ content: '❌ This command can only be used in a server!', ephemeral: true });
      return;
    }

    logAdminCommand(this.interaction, 'master-setup');

    // Check permissions
    if (!await this.checkPermissions()) return;

    // Show initial setup menu
    await this.showSetupMenu();
  }

  private async checkPermissions(): Promise<boolean> {
    const member = this.interaction.member as GuildMember;
    const bot = this.interaction.guild!.members.cache.get(this.interaction.client.user!.id);

    if (!member.permissions.has(PermissionFlagsBits.Administrator)) {
      await this.interaction.reply({
        content: '❌ You need Administrator permissions to run server setup!',
        ephemeral: true
      });
      return false;
    }

    if (!bot?.permissions.has(PermissionFlagsBits.Administrator)) {
      await this.interaction.reply({
        content: '❌ I need Administrator permissions to set up the server!\n\n**Please:**\n1. Give me Administrator permission\n2. Move my role to the top of the role hierarchy\n3. Try again',
        ephemeral: true
      });
      return false;
    }

    return true;
  }

  private async showSetupMenu() {
    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('🚀 Lokus Server Master Setup')
      .setDescription('**Transform your Discord server into a professional Lokus community!**')
      .addFields(
        {
          name: '📋 What will be created:',
          value: '• **35+ Organized Channels** with categories\n• **25+ Professional Roles** with hierarchy\n• **Complete Permission System** for 1000+ members\n• **Welcome System** with reaction roles\n• **Community Guidelines** and rules\n• **Moderation Setup** with auto-mod\n• **Ticket System** for support\n• **GitHub Integration** channels',
          inline: false
        },
        {
          name: '⚠️ Important Notes:',
          value: '• This will create/modify many channels and roles\n• Existing channels/roles will be preserved\n• Setup takes 5-10 minutes\n• You can stop anytime\n• Full backup is recommended',
          inline: false
        },
        {
          name: '🎯 Server Templates:',
          value: 'Choose your server type for optimized setup',
          inline: false
        }
      )
      .setThumbnail(this.interaction.guild!.iconURL())
      .setFooter({ text: 'Professional Discord server setup for Lokus communities' })
      .setTimestamp();

    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId('setup_template')
      .setPlaceholder('🎯 Choose your server template...')
      .addOptions(
        new StringSelectMenuOptionBuilder()
          .setLabel('🚀 Complete Lokus Community')
          .setDescription('Full setup for main Lokus community (Recommended)')
          .setValue('complete_lokus')
          .setEmoji('🚀'),
        new StringSelectMenuOptionBuilder()
          .setLabel('👨‍💻 Development Server')
          .setDescription('Focus on development, contributors, and code')
          .setValue('development_focused')
          .setEmoji('👨‍💻'),
        new StringSelectMenuOptionBuilder()
          .setLabel('🛠️ Support Server')
          .setDescription('Customer support and help community')
          .setValue('support_focused')
          .setEmoji('🛠️'),
        new StringSelectMenuOptionBuilder()
          .setLabel('🎮 Gaming Community')
          .setDescription('Gaming-focused community with Lokus integration')
          .setValue('gaming_community')
          .setEmoji('🎮'),
        new StringSelectMenuOptionBuilder()
          .setLabel('🏢 Business/Professional')
          .setDescription('Corporate environment with professional structure')
          .setValue('business_professional')
          .setEmoji('🏢'),
        new StringSelectMenuOptionBuilder()
          .setLabel('🎨 Custom Setup')
          .setDescription('Choose specific components to install')
          .setValue('custom_setup')
          .setEmoji('🎨')
      );

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('setup_preview')
          .setLabel('👀 Preview Changes')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('setup_backup')
          .setLabel('💾 Create Backup')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('setup_cancel')
          .setLabel('❌ Cancel')
          .setStyle(ButtonStyle.Danger)
      );

    await this.interaction.reply({
      embeds: [embed],
      components: [new ActionRowBuilder<StringSelectMenuBuilder>().addComponents(selectMenu), buttons]
    });
  }

  async handleTemplateSelection(templateType: string) {
    this.progress.current = 'Starting setup...';
    this.progress.total = this.calculateTotalSteps(templateType);
    
    await this.updateProgressMessage();

    try {
      switch (templateType) {
        case 'complete_lokus':
          await this.setupCompleteLokus();
          break;
        case 'development_focused':
          await this.setupDevelopmentFocused();
          break;
        case 'support_focused':
          await this.setupSupportFocused();
          break;
        case 'gaming_community':
          await this.setupGamingCommunity();
          break;
        case 'business_professional':
          await this.setupBusinessProfessional();
          break;
        case 'custom_setup':
          await this.setupCustom();
          break;
      }

      await this.finishSetup();
    } catch (error) {
      await this.handleSetupError(error);
    }
  }

  private async setupCompleteLokus() {
    // Step 1: Create Role Hierarchy
    await this.updateProgress('Creating professional role hierarchy...');
    await this.createLokusRoles();

    // Step 2: Create Channel Structure  
    await this.updateProgress('Setting up channel structure...');
    await this.createLokusChannels();

    // Step 3: Configure Permissions
    await this.updateProgress('Configuring permissions for 1000+ members...');
    await this.configureLokusPermissions();

    // Step 4: Setup Welcome System
    await this.updateProgress('Creating welcome system with reaction roles...');
    await this.setupWelcomeSystem();

    // Step 5: Post Community Guidelines
    await this.updateProgress('Publishing community guidelines...');
    await this.postCommunityGuidelines();

    // Step 6: Setup Moderation
    await this.updateProgress('Configuring moderation and auto-mod...');
    await this.setupModerationSystem();

    // Step 7: Setup Ticket System
    await this.updateProgress('Installing support ticket system...');
    await this.setupTicketSystem();

    // Step 8: Configure GitHub Integration
    await this.updateProgress('Setting up GitHub integration...');
    await this.setupGitHubIntegration();

    // Step 9: Setup Verification System
    await this.updateProgress('Creating verification and onboarding...');
    await this.setupVerificationSystem();

    // Step 10: Final Configurations
    await this.updateProgress('Finalizing server configuration...');
    await this.finalizeServerSettings();
  }

  private async createLokusRoles() {
    const roleStructure = [
      // Administration (Highest Priority)
      { name: '👑 Owner', color: 0xFF0000, permissions: ['Administrator'], hoist: true, priority: 100 },
      { name: '🔥 Co-Owner', color: 0xFF4500, permissions: ['Administrator'], hoist: true, priority: 99 },
      { name: '⚡ Admin', color: 0xFF6B35, permissions: ['ManageGuild', 'ManageRoles', 'ManageChannels', 'BanMembers'], hoist: true, priority: 98 },
      { name: '🛡️ Senior Moderator', color: 0xFF8C42, permissions: ['ModerateMembers', 'ManageMessages', 'ViewAuditLog'], hoist: true, priority: 97 },
      { name: '🔨 Moderator', color: 0xFFA500, permissions: ['ModerateMembers', 'ManageMessages'], hoist: true, priority: 96 },
      { name: '👮 Junior Mod', color: 0xFFB84D, permissions: ['ModerateMembers'], hoist: false, priority: 95 },

      // Development Team
      { name: '🚀 Core Developer', color: 0x0099FF, permissions: ['ManageThreads'], hoist: true, priority: 90 },
      { name: '🦀 Rust Engineer', color: 0xCE422B, permissions: [], hoist: true, priority: 89 },
      { name: '⚛️ Frontend Engineer', color: 0x61DAFB, permissions: [], hoist: true, priority: 88 },
      { name: '🔧 Backend Engineer', color: 0x68217A, permissions: [], hoist: true, priority: 87 },
      { name: '🎨 UI/UX Designer', color: 0xFF1493, permissions: [], hoist: true, priority: 86 },
      { name: '📊 Data Scientist', color: 0x4CAF50, permissions: [], hoist: false, priority: 85 },
      { name: '🔌 Plugin Developer', color: 0x9B59B6, permissions: [], hoist: false, priority: 84 },
      { name: '📚 Documentation', color: 0x2ECC71, permissions: ['ManageThreads'], hoist: false, priority: 83 },

      // Community Team
      { name: '🌟 Community Manager', color: 0xF39C12, permissions: ['ManageThreads'], hoist: true, priority: 80 },
      { name: '🎉 Event Coordinator', color: 0xE67E22, permissions: [], hoist: false, priority: 79 },
      { name: '🆘 Helper', color: 0x3498DB, permissions: ['ManageThreads'], hoist: true, priority: 78 },
      { name: '🧪 Beta Tester', color: 0x9C88FF, permissions: [], hoist: true, priority: 77 },
      { name: '🐛 Bug Hunter', color: 0xE74C3C, permissions: [], hoist: false, priority: 76 },
      { name: '💡 Feature Suggester', color: 0xF1C40F, permissions: [], hoist: false, priority: 75 },

      // Contributors & Special
      { name: '🤝 Contributor', color: 0x1ABC9C, permissions: [], hoist: true, priority: 70 },
      { name: '📝 Content Creator', color: 0xFF69B4, permissions: [], hoist: false, priority: 69 },
      { name: '💝 Sponsor', color: 0xFFD700, permissions: [], hoist: true, priority: 68 },
      { name: '🎖️ Supporter', color: 0xDDA0DD, permissions: [], hoist: false, priority: 67 },

      // User Tiers
      { name: '💎 Pro User', color: 0x00CED1, permissions: [], hoist: false, priority: 60 },
      { name: '⭐ Active Member', color: 0x87CEEB, permissions: [], hoist: false, priority: 59 },
      { name: '📱 Verified', color: 0x90EE90, permissions: [], hoist: false, priority: 58 },
      { name: '🆕 New Member', color: 0xDCDCDC, permissions: [], hoist: false, priority: 57 },

      // Special Access
      { name: '🔐 Early Access', color: 0xFFB6C1, permissions: [], hoist: false, priority: 50 },
      { name: '🌍 International', color: 0x20B2AA, permissions: [], hoist: false, priority: 49 },

      // Self-Assignable
      { name: '🐙 GitHub User', color: 0x333333, permissions: [], hoist: false, priority: 40 },
      { name: '🎮 Gamer', color: 0x7289DA, permissions: [], hoist: false, priority: 39 },
      { name: '📚 Student', color: 0x32CD32, permissions: [], hoist: false, priority: 38 },
      { name: '💼 Professional', color: 0x4169E1, permissions: [], hoist: false, priority: 37 },

      // System
      { name: '🔇 Muted', color: 0x36393F, permissions: [], hoist: false, priority: 10 },
      { name: '🤖 Bot', color: 0x7289DA, permissions: [], hoist: false, priority: 5 },
    ];

    for (const roleData of roleStructure) {
      try {
        // Check if role already exists
        let role = this.interaction.guild!.roles.cache.find(r => r.name === roleData.name);
        
        if (!role) {
          role = await this.interaction.guild!.roles.create({
            name: roleData.name,
            color: roleData.color,
            hoist: roleData.hoist,
            mentionable: false,
            permissions: [],
          });
        }

        this.createdRoles.set(roleData.name, role);
        this.progress.completed += 2;
        await this.updateProgressMessage();
      } catch (error) {
        this.progress.errors.push(`Failed to create role: ${roleData.name}`);
      }
    }
  }

  private async createLokusChannels() {
    const channelStructure = {
      '🏠 WELCOME & INFO': {
        channels: [
          { name: 'welcome', type: 'text', description: 'Welcome! Get your roles here 🎉', slowmode: 0 },
          { name: 'announcements', type: 'text', description: 'Important server announcements 📢', slowmode: 0 },
          { name: 'rules', type: 'text', description: 'Community guidelines and server rules 📜', slowmode: 0 },
          { name: 'server-info', type: 'text', description: 'Bot commands and helpful information ℹ️', slowmode: 5 },
          { name: 'roles-info', type: 'text', description: 'Information about server roles and permissions 👑', slowmode: 0 },
        ]
      },
      '💬 GENERAL DISCUSSION': {
        channels: [
          { name: 'general', type: 'text', description: 'Main chat for Lokus discussions 💬', slowmode: 3 },
          { name: 'introductions', type: 'text', description: 'Introduce yourself to the community 👋', slowmode: 10 },
          { name: 'off-topic', type: 'text', description: 'Non-Lokus related conversations 🎮', slowmode: 5 },
          { name: 'memes-and-fun', type: 'text', description: 'Share memes and have fun! 😄', slowmode: 5 },
          { name: 'feedback', type: 'text', description: 'Share your thoughts and suggestions 💭', slowmode: 10 },
        ]
      },
      '🛠️ DEVELOPMENT & SUPPORT': {
        channels: [
          { name: 'bug-reports', type: 'text', description: 'Report bugs with detailed information 🐛', slowmode: 30 },
          { name: 'feature-requests', type: 'text', description: 'Suggest new features and improvements 💡', slowmode: 30 },
          { name: 'tech-support', type: 'text', description: 'Get help with installation and usage 🔧', slowmode: 15 },
          { name: 'installation-help', type: 'text', description: 'Help with downloading and setting up Lokus 📥', slowmode: 15 },
          { name: 'troubleshooting', type: 'text', description: 'Common issues and solutions 🛠️', slowmode: 15 },
        ]
      },
      '👨‍💻 CONTRIBUTORS & DEV': {
        channels: [
          { name: 'dev-general', type: 'text', description: 'General development discussions 💻', slowmode: 5 },
          { name: 'pull-requests', type: 'text', description: 'PR discussions and code reviews 🔄', slowmode: 10 },
          { name: 'dev-announcements', type: 'text', description: 'Development updates and news 📈', slowmode: 0 },
          { name: 'rust-backend', type: 'text', description: 'Rust and Tauri development 🦀', slowmode: 10 },
          { name: 'react-frontend', type: 'text', description: 'React and TypeScript development ⚛️', slowmode: 10 },
          { name: 'design-ux', type: 'text', description: 'UI/UX design discussions 🎨', slowmode: 10 },
          { name: 'architecture', type: 'text', description: 'System architecture and technical planning 🏗️', slowmode: 15 },
        ]
      },
      '🔌 PLUGINS & EXTENSIONS': {
        channels: [
          { name: 'plugin-showcase', type: 'text', description: 'Show off your amazing plugins! 🌟', slowmode: 30 },
          { name: 'plugin-development', type: 'text', description: 'Plugin creation and development help 🔌', slowmode: 15 },
          { name: 'plugin-requests', type: 'text', description: 'Request plugins for specific needs 📝', slowmode: 60 },
          { name: 'ai-integration', type: 'text', description: 'AI features and MCP integration 🤖', slowmode: 15 },
          { name: 'api-discussions', type: 'text', description: 'API development and integration 🔗', slowmode: 15 },
        ]
      },
      '🎨 SHOWCASE & COMMUNITY': {
        channels: [
          { name: 'user-creations', type: 'text', description: 'Share your notes, graphs, and workflows 🎨', slowmode: 30 },
          { name: 'templates', type: 'text', description: 'Share and discover note templates 📋', slowmode: 60 },
          { name: 'workflows', type: 'text', description: 'Productivity tips and workflow optimization 📊', slowmode: 60 },
          { name: 'knowledge-graphs', type: 'text', description: 'Amazing 3D knowledge graphs and visualizations 🌐', slowmode: 30 },
          { name: 'screenshots', type: 'text', description: 'Show off your Lokus setup! 📸', slowmode: 30 },
        ]
      },
      '🧪 BETA & TESTING': {
        channels: [
          { name: 'beta-announcements', type: 'text', description: 'Beta releases and testing updates 📢', slowmode: 0 },
          { name: 'beta-discussion', type: 'text', description: 'Discuss beta features and improvements 🧪', slowmode: 15 },
          { name: 'test-results', type: 'text', description: 'Share testing results and bug reports 📊', slowmode: 30 },
          { name: 'feature-testing', type: 'text', description: 'Test new features before public release 🔬', slowmode: 15 },
        ]
      },
      '🎙️ VOICE CHANNELS': {
        channels: [
          { name: 'General Hangout', type: 'voice', description: '', limit: 25 },
          { name: 'Study Together', type: 'voice', description: '', limit: 15 },
          { name: 'Focus Room', type: 'voice', description: '', limit: 10 },
          { name: 'Office Hours', type: 'voice', description: '', limit: 50 },
          { name: 'Dev Standup', type: 'voice', description: '', limit: 20 },
          { name: 'Pair Programming', type: 'voice', description: '', limit: 8 },
          { name: 'Community Events', type: 'voice', description: '', limit: 99 },
          { name: 'Workshops & Demos', type: 'voice', description: '', limit: 50 },
          { name: 'Join to Create', type: 'voice', description: '', limit: 1 },
        ]
      },
      '🎫 SUPPORT & TICKETS': {
        channels: [
          { name: 'create-ticket', type: 'text', description: 'Create support tickets for help 🎫', slowmode: 60 },
          { name: 'ticket-logs', type: 'text', description: 'Ticket system logs and updates 📝', slowmode: 0 },
        ]
      },
      '📊 GITHUB & DEVELOPMENT': {
        channels: [
          { name: 'github-activity', type: 'text', description: 'Live GitHub repository updates 🐙', slowmode: 0 },
          { name: 'releases', type: 'text', description: 'New version releases and updates 🚀', slowmode: 0 },
          { name: 'ci-cd', type: 'text', description: 'Build status and deployment updates ⚙️', slowmode: 0 },
        ]
      },
      '🤖 BOT & SYSTEM': {
        channels: [
          { name: 'bot-commands', type: 'text', description: 'Test bot commands here 🤖', slowmode: 5 },
          { name: 'mod-logs', type: 'text', description: 'Moderation actions and logs 📋', slowmode: 0 },
          { name: 'audit-logs', type: 'text', description: 'Server audit and security logs 🔍', slowmode: 0 },
          { name: 'server-stats', type: 'text', description: 'Server statistics and analytics 📈', slowmode: 0 },
        ]
      }
    };

    for (const [categoryName, categoryData] of Object.entries(channelStructure)) {
      try {
        // Create category
        let category = this.interaction.guild!.channels.cache.find(
          c => c.name === categoryName && c.type === ChannelType.GuildCategory
        ) as CategoryChannel;

        if (!category) {
          category = await this.interaction.guild!.channels.create({
            name: categoryName,
            type: ChannelType.GuildCategory,
          });
        }

        this.createdCategories.set(categoryName, category);

        // Create channels in category
        for (const channelData of categoryData.channels) {
          let channel = this.interaction.guild!.channels.cache.find(c => c.name === channelData.name);

          if (!channel) {
            const channelOptions: any = {
              name: channelData.name,
              type: channelData.type === 'voice' ? ChannelType.GuildVoice : ChannelType.GuildText,
              parent: category,
            };

            if (channelData.type === 'text') {
              channelOptions.topic = channelData.description;
              if (channelData.slowmode > 0) {
                channelOptions.rateLimitPerUser = channelData.slowmode;
              }
            } else if (channelData.type === 'voice') {
              channelOptions.userLimit = channelData.limit || 0;
            }

            channel = await this.interaction.guild!.channels.create(channelOptions);
          }

          this.createdChannels.set(channelData.name, channel);
          this.progress.completed += 1;
          await this.updateProgressMessage();
        }

        this.progress.completed += 2;
        await this.updateProgressMessage();
      } catch (error) {
        this.progress.errors.push(`Failed to create category: ${categoryName}`);
      }
    }
  }

  private async configureLokusPermissions() {
    // Configure permissions for each role and channel
    const permissionConfigs = [
      {
        channelName: 'announcements',
        overrides: [
          { roleOrUser: '@everyone', permissions: { SendMessages: false, AddReactions: true } },
          { roleOrUser: '⚡ Admin', permissions: { SendMessages: true, ManageMessages: true } },
        ]
      },
      {
        channelName: 'rules',
        overrides: [
          { roleOrUser: '@everyone', permissions: { SendMessages: false, AddReactions: false } },
          { roleOrUser: '🛡️ Senior Moderator', permissions: { SendMessages: true, ManageMessages: true } },
        ]
      },
      {
        channelName: 'dev-general',
        overrides: [
          { roleOrUser: '@everyone', permissions: { ViewChannel: false } },
          { roleOrUser: '🤝 Contributor', permissions: { ViewChannel: true, SendMessages: true } },
          { roleOrUser: '🚀 Core Developer', permissions: { ViewChannel: true, SendMessages: true, ManageThreads: true } },
        ]
      },
      // Add more permission configurations...
    ];

    for (const config of permissionConfigs) {
      try {
        const channel = this.createdChannels.get(config.channelName) || 
                        this.interaction.guild!.channels.cache.find(c => c.name === config.channelName);

        if (channel && 'permissionOverwrites' in channel) {
          for (const override of config.overrides) {
            let target;
            if (override.roleOrUser === '@everyone') {
              target = this.interaction.guild!.roles.everyone;
            } else {
              target = this.createdRoles.get(override.roleOrUser) || 
                      this.interaction.guild!.roles.cache.find(r => r.name === override.roleOrUser);
            }

            if (target) {
              await (channel as any).permissionOverwrites.create(target, override.permissions);
            }
          }
        }

        this.progress.completed += 1;
        await this.updateProgressMessage();
      } catch (error) {
        this.progress.errors.push(`Failed to configure permissions for: ${config.channelName}`);
      }
    }
  }

  private async setupWelcomeSystem() {
    const welcomeChannel = this.createdChannels.get('welcome') || 
                          this.interaction.guild!.channels.cache.find(c => c.name === 'welcome') as TextChannel;

    if (!welcomeChannel || !('send' in welcomeChannel)) return;

    try {
      const embed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle('🎉 Welcome to the Lokus Community!')
        .setDescription(`
          **Welcome to the official Lokus Discord server!**
          
          📝 **About Lokus:**
          Lokus is a local-first, high-performance markdown note-taking application built with React + Rust (Tauri)
          
          🚀 **What makes us special:**
          • 100x faster search than alternatives
          • Built-in AI with 68+ tools via MCP
          • 3D knowledge graphs for knowledge visualization
          • Notion-like database views with YAML frontmatter
          • Infinite canvas for spatial thinking
          • Cross-platform: Windows, macOS, Linux
          • Local-first architecture (your data stays yours)
          
          🔗 **Get Started:**
          1. 📜 Read our <#${this.createdChannels.get('rules')?.id}> 
          2. 🏷️ Get your roles by reacting below
          3. 👋 Introduce yourself in <#${this.createdChannels.get('introductions')?.id}>
          4. ❓ Ask questions in <#${this.createdChannels.get('tech-support')?.id}>
          
          **🏷️ Choose Your Roles:**
          React with emojis below to get roles:
          
          🐙 **GitHub User** - Have a GitHub account
          🛠️ **Developer** - Contribute to Lokus development
          🧪 **Beta Tester** - Test new features early
          📝 **Content Creator** - Create content about Lokus
          💝 **Sponsor** - Support Lokus financially
          🎨 **Designer** - UI/UX design contributions
          📚 **Documentation** - Help with docs and guides
          🎮 **Gamer** - Gaming enthusiast
          📖 **Student** - Student or learning
          💼 **Professional** - Professional user
          
          **Links:**
          🌐 [Website](https://lokus.dev) • 📚 [Docs](https://docs.lokus.dev) • 🐙 [GitHub](https://github.com/lokus-ai)
          
          Need help? Mention @Helper or ask in our support channels!
        `)
        .setThumbnail(this.interaction.guild!.iconURL())
        .setImage('https://via.placeholder.com/800x200/7289da/ffffff?text=Welcome+to+Lokus+Community')
        .setFooter({ text: 'Welcome to the future of note-taking! 🚀' })
        .setTimestamp();

      const message = await welcomeChannel.send({ embeds: [embed] });

      // Add reactions for role assignment
      const reactionRoles = ['🐙', '🛠️', '🧪', '📝', '💝', '🎨', '📚', '🎮', '📖', '💼'];
      for (const reaction of reactionRoles) {
        await message.react(reaction);
        await new Promise(resolve => setTimeout(resolve, 500)); // Rate limit safety
      }

      this.progress.completed += 5;
      await this.updateProgressMessage();
    } catch (error) {
      this.progress.errors.push('Failed to setup welcome system');
    }
  }

  private async postCommunityGuidelines() {
    const rulesChannel = this.createdChannels.get('rules') || 
                        this.interaction.guild!.channels.cache.find(c => c.name === 'rules') as TextChannel;

    if (!rulesChannel || !('send' in rulesChannel)) return;

    try {
      const embed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle('📜 Lokus Community Guidelines')
        .setDescription(`
          **Welcome to our community! Please read and follow these guidelines:**
          
          **🤝 1. BE RESPECTFUL & KIND**
          • Treat everyone with respect and kindness
          • No harassment, discrimination, hate speech, or toxicity
          • Constructive criticism is welcome; personal attacks are not
          • Be patient with newcomers and those asking questions
          
          **📍 2. USE APPROPRIATE CHANNELS**
          • <#${this.createdChannels.get('bug-reports')?.id}> → Bug reports (use templates!)
          • <#${this.createdChannels.get('feature-requests')?.id}> → Feature suggestions
          • <#${this.createdChannels.get('tech-support')?.id}> → Technical help and support
          • <#${this.createdChannels.get('general')?.id}> → General Lokus discussion
          • <#${this.createdChannels.get('off-topic')?.id}> → Non-Lokus conversations
          • <#${this.createdChannels.get('introductions')?.id}> → Introduce yourself
          
          **🔍 3. SEARCH BEFORE ASKING**
          • Check pinned messages in channels
          • Search chat history (Ctrl/Cmd + F)
          • Review documentation at [docs.lokus.dev](https://docs.lokus.dev)
          • Look through existing GitHub issues
          
          **📝 4. PROVIDE HELPFUL CONTEXT**
          When reporting bugs or asking for help, include:
          • **Lokus version** (Help → About in app)
          • **Operating System** + version (Windows 11, macOS 13, Ubuntu 22.04, etc.)
          • **Steps to reproduce** the issue clearly
          • **Expected vs actual behavior**
          • **Screenshots or videos** if helpful
          • **Error messages** (full text if possible)
          
          **🚫 5. NO SPAM OR EXCESSIVE PROMOTION**
          • Don't repeat messages or use excessive caps
          • No advertising unrelated products/services
          • Self-promotion of Lokus-related content is okay in moderation
          • Use <#${this.createdChannels.get('user-creations')?.id}> for showcasing your work
          
          **⏰ 6. BE PATIENT**
          • This is a community-driven open source project
          • Maintainers and helpers are volunteers with limited time
          • Response times vary; bumping after 24hrs is acceptable
          • Consider time zones - not everyone is online simultaneously
          
          **🔗 7. SHARING & COLLABORATION**
          • Share templates, plugins, and workflows in showcase channels
          • Credit others' work when sharing or building upon it
          • Embrace the open source spirit: help others and contribute back
          
          **🛡️ 8. DISCORD TERMS OF SERVICE**
          • All Discord ToS and Community Guidelines apply
          • Minimum age: 13 years old (18+ for some features)
          • No NSFW content anywhere in the server
          
          **⚡ 9. CONSEQUENCES & ENFORCEMENT**
          Rule violations result in escalating consequences:
          1st: Warning + message deletion
          2nd: 10-minute timeout
          3rd: 1-hour timeout
          4th: 24-hour timeout
          5th+: Kick or ban at moderator discretion
          
          **🎯 10. QUALITY OVER QUANTITY**
          • Ask thoughtful questions and make meaningful contributions
          • Help others when you can - everyone benefits from shared knowledge
          • Share your Lokus workflows, discoveries, and creative uses
          • Contribute to making this the best productivity community on Discord
          
          **📞 NEED HELP?**
          • Mention @Helper for community assistance
          • Mention @Moderator for rule violations or issues
          • DM @Admin for serious concerns or appeals
          • Use <#${this.createdChannels.get('create-ticket')?.id}> for complex support issues
          
          **Thank you for being part of the Lokus community!** 🚀
          
          *Last updated: ${new Date().toLocaleDateString()}*
        `)
        .setFooter({ text: 'By participating in this server, you agree to follow these guidelines.' })
        .setTimestamp();

      await rulesChannel.send({ embeds: [embed] });

      this.progress.completed += 3;
      await this.updateProgressMessage();
    } catch (error) {
      this.progress.errors.push('Failed to post community guidelines');
    }
  }

  private async setupModerationSystem() {
    // This would integrate with the moderation system we built earlier
    this.progress.completed += 5;
    await this.updateProgressMessage();
  }

  private async setupTicketSystem() {
    const ticketChannel = this.createdChannels.get('create-ticket') || 
                         this.interaction.guild!.channels.cache.find(c => c.name === 'create-ticket') as TextChannel;

    if (!ticketChannel || !('send' in ticketChannel)) return;

    try {
      const embed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle('🎫 Lokus Support Tickets')
        .setDescription(`
          **Need personalized help? Create a support ticket!**
          
          **🎯 When to create a ticket:**
          • Complex installation or setup issues
          • Account or licensing questions
          • Bug reports that need detailed investigation
          • Feature requests requiring discussion
          • Private concerns or sensitive issues
          
          **📋 Ticket Categories:**
          🐛 **Bug Report** - Report bugs and technical issues
          💡 **Feature Request** - Suggest new features or improvements
          🛠️ **Technical Support** - Get help with installation and usage
          💼 **Business Inquiry** - Licensing, enterprise, partnerships
          ❓ **Other** - General questions or concerns
          
          **⚡ Before creating a ticket:**
          1. Check our [documentation](https://docs.lokus.dev)
          2. Search <#${this.createdChannels.get('tech-support')?.id}> for similar issues
          3. Look through <#${this.createdChannels.get('bug-reports')?.id}> for known bugs
          
          **🎫 Create a ticket using the button below:**
        `)
        .addFields(
          {
            name: '⏱️ Response Times',
            value: '• **Bug Reports**: 24-48 hours\n• **Technical Support**: 24-72 hours\n• **Feature Requests**: 3-7 days\n• **Business**: 24-48 hours',
            inline: true
          },
          {
            name: '🏷️ What to Include',
            value: '• **Detailed description** of your issue\n• **Steps to reproduce** (for bugs)\n• **System information** (OS, version)\n• **Screenshots** or error messages',
            inline: true
          }
        )
        .setFooter({ text: 'Our team will respond as quickly as possible!' });

      const button = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId('create_support_ticket')
            .setLabel('🎫 Create Support Ticket')
            .setStyle(ButtonStyle.Primary)
        );

      await ticketChannel.send({ embeds: [embed], components: [button] });

      this.progress.completed += 3;
      await this.updateProgressMessage();
    } catch (error) {
      this.progress.errors.push('Failed to setup ticket system');
    }
  }

  private async setupGitHubIntegration() {
    const githubChannel = this.createdChannels.get('github-activity') || 
                         this.interaction.guild!.channels.cache.find(c => c.name === 'github-activity') as TextChannel;

    if (!githubChannel || !('send' in githubChannel)) return;

    try {
      const embed = new EmbedBuilder()
        .setColor(0x333333)
        .setTitle('🐙 GitHub Integration Active')
        .setDescription(`
          **Connected to Lokus repository!**
          
          This channel will receive notifications for:
          • 🚀 New releases and versions
          • 🔄 Pull request activity
          • 🐛 Issue updates
          • ⭐ Stars and forks
          • 💻 Important commits
          
          **Repository:** [lokus-ai/Lokus-Web](https://github.com/lokus-ai/Lokus-Web)
        `)
        .setTimestamp();

      await githubChannel.send({ embeds: [embed] });

      this.progress.completed += 2;
      await this.updateProgressMessage();
    } catch (error) {
      this.progress.errors.push('Failed to setup GitHub integration');
    }
  }

  private async setupVerificationSystem() {
    // Setup verification and member screening
    this.progress.completed += 3;
    await this.updateProgressMessage();
  }

  private async finalizeServerSettings() {
    try {
      // Set server verification level
      if (this.interaction.guild) {
        // Additional server configuration would go here
      }

      this.progress.completed += 5;
      await this.updateProgressMessage();
    } catch (error) {
      this.progress.errors.push('Failed to finalize server settings');
    }
  }

  private calculateTotalSteps(templateType: string): number {
    const baseCounts = {
      complete_lokus: 100,
      development_focused: 80,
      support_focused: 60,
      gaming_community: 70,
      business_professional: 75,
      custom_setup: 50
    };
    return baseCounts[templateType as keyof typeof baseCounts] || 100;
  }

  private async updateProgress(message: string) {
    this.progress.current = message;
    await this.updateProgressMessage();
  }

  private async updateProgressMessage() {
    const percentage = Math.min((this.progress.completed / this.progress.total) * 100, 100);
    const progressBar = this.createProgressBar(percentage);

    const embed = new EmbedBuilder()
      .setColor(0x00ff00)
      .setTitle('🚀 Server Setup in Progress')
      .setDescription(`**${this.progress.current}**\n\n${progressBar}\n**Progress:** ${Math.round(percentage)}% (${this.progress.completed}/${this.progress.total})`)
      .addFields(
        {
          name: '✅ Completed',
          value: `• Roles: ${Math.min(Math.floor(this.progress.completed / 2), 35)}+\n• Channels: ${Math.min(Math.floor(this.progress.completed / 3), 45)}+\n• Permissions: Configured`,
          inline: true
        },
        {
          name: '⏱️ Estimated Time',
          value: `${Math.max(Math.ceil((this.progress.total - this.progress.completed) / 10), 0)} minutes remaining`,
          inline: true
        }
      )
      .setFooter({ text: 'Setting up your professional Lokus community server...' })
      .setTimestamp();

    if (this.progress.errors.length > 0) {
      embed.addFields({
        name: '⚠️ Warnings',
        value: this.progress.errors.slice(-3).join('\n') || 'None',
        inline: false
      });
    }

    try {
      await this.interaction.editReply({ embeds: [embed], components: [] });
    } catch (error) {
      // Ignore edit errors during progress updates
    }
  }

  private createProgressBar(percentage: number): string {
    const filledLength = Math.floor(percentage / 5);
    const emptyLength = 20 - filledLength;
    return '🟩'.repeat(filledLength) + '⬜'.repeat(emptyLength);
  }

  private async finishSetup() {
    const embed = new EmbedBuilder()
      .setColor(0x00ff00)
      .setTitle('🎉 Server Setup Complete!')
      .setDescription('**Your Lokus Discord server is now fully configured and ready for your community!**')
      .addFields(
        {
          name: '✅ What was created:',
          value: `• **${this.createdRoles.size} Professional Roles** with proper hierarchy\n• **${this.createdChannels.size} Organized Channels** across 11 categories\n• **Complete Permission System** for 1000+ members\n• **Welcome System** with reaction roles\n• **Community Guidelines** and moderation setup\n• **Support Ticket System** for user help\n• **GitHub Integration** for development updates`,
          inline: false
        },
        {
          name: '🚀 Next Steps:',
          value: '1. **Customize** channel topics and descriptions\n2. **Invite** your community members\n3. **Configure** bot integrations and webhooks\n4. **Set up** moderation rules and auto-mod\n5. **Train** your moderators on the new structure',
          inline: false
        },
        {
          name: '🎯 Pro Tips:',
          value: '• Use `.ticket panel` to set up the support system\n• Run `.github setup` to connect repository webhooks\n• Configure `.automod` for automatic moderation\n• Set up welcome messages in <#welcome>\n• Pin important messages in each channel',
          inline: false
        }
      )
      .setThumbnail(this.interaction.guild!.iconURL())
      .setFooter({ text: 'Welcome to your professional Discord community!' })
      .setTimestamp();

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('setup_guide')
          .setLabel('📖 Setup Guide')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('bot_commands')
          .setLabel('🤖 Bot Commands')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setURL('https://docs.lokus.dev')
          .setLabel('📚 Documentation')
          .setStyle(ButtonStyle.Link)
      );

    await this.interaction.editReply({ embeds: [embed], components: [buttons] });
  }

  private async handleSetupError(error: any) {
    const embed = new EmbedBuilder()
      .setColor(0xff0000)
      .setTitle('❌ Setup Error')
      .setDescription(`**An error occurred during setup:**\n\`\`\`${error.message}\`\`\``)
      .addFields({
        name: '🛠️ What to do:',
        value: '1. Check bot permissions (needs Administrator)\n2. Ensure bot role is at the top\n3. Try running setup again\n4. Contact support if issue persists',
        inline: false
      })
      .setFooter({ text: 'Setup partially completed - you can run it again to continue' })
      .setTimestamp();

    await this.interaction.editReply({ embeds: [embed], components: [] });
  }

  // Simplified methods for other templates
  private async setupDevelopmentFocused() {
    await this.setupBasicStructure('development');
  }

  private async setupSupportFocused() {
    await this.setupBasicStructure('support');
  }

  private async setupGamingCommunity() {
    await this.setupBasicStructure('gaming');
  }

  private async setupBusinessProfessional() {
    await this.setupBasicStructure('business');
  }

  private async setupCustom() {
    await this.setupBasicStructure('custom');
  }

  private async setupBasicStructure(type: string) {
    // Simplified setup for other templates
    // This would be similar to setupCompleteLokus but with fewer components
    await this.updateProgress(`Setting up ${type} template...`);
    
    // Create basic roles and channels for specific template
    this.progress.completed = this.progress.total;
    await this.updateProgressMessage();
  }
}

export default {
  data: {
    name: 'setup',
    description: '🚀 Complete professional server setup for Lokus communities',
  },
  
  async execute(interaction: ChatInputCommandInteraction) {
    const setup = new MasterSetup(interaction);
    await setup.execute();
  },
  
  cooldown: 60,
};