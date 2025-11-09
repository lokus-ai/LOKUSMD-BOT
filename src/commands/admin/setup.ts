import { SlashCommandBuilder, CommandInteraction, PermissionFlagsBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, ComponentType } from 'discord.js';
import { SetupManager } from '../../utils/setup-utils';
import { checkAdminPermission, logAdminCommand } from '../../utils/permissions';

export default {
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Server setup and management commands with dot prefix support')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addStringOption(option =>
      option
        .setName('command')
        .setDescription('Setup command to run')
        .addChoices(
          { name: '.setup welcome', value: 'welcome' },
          { name: '.setup roles', value: 'roles' },
          { name: '.setup channels', value: 'channels' },
          { name: '.setup permissions', value: 'permissions' },
          { name: '.setup rules', value: 'rules' },
          { name: '.setup complete', value: 'complete' },
          { name: 'Interactive Menu', value: 'menu' }
        )
        .setRequired(false)
    ),

  async execute(interaction: CommandInteraction) {
    // Check admin permissions first
    if (!await checkAdminPermission(interaction)) {
      return;
    }

    if (!interaction.guild) {
      await interaction.reply({ content: 'This command can only be used in a server!', ephemeral: true });
      return;
    }

    logAdminCommand(interaction, 'setup');

    const command = interaction.options.getString('command');
    
    await interaction.deferReply();

    const setupManager = new SetupManager(interaction.guild, interaction);

    try {
      if (!command || command === 'menu') {
        await this.showInteractiveMenu(setupManager);
        return;
      }

      switch (command) {
        case 'complete':
          await this.redirectToCompleteSetup(setupManager);
          break;
        case 'channels':
          await this.redirectToChannelsSetup(setupManager);
          break;
        case 'roles':
          await this.redirectToRolesSetup(setupManager);
          break;
        case 'welcome':
          await this.redirectToWelcomeSetup(setupManager);
          break;
        case 'permissions':
          await this.redirectToPermissionsSetup(setupManager);
          break;
        case 'rules':
          await this.redirectToRulesSetup(setupManager);
          break;
        default:
          await this.showInteractiveMenu(setupManager);
      }
    } catch (error) {
      console.error('Setup error:', error);
      await setupManager.handleError(error as Error, 'Setup Command');
    }
  },

  async showInteractiveMenu(setupManager: SetupManager): Promise<void> {
    const menuEmbed = new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle('🛠️ Lokus Server Setup Menu')
      .setDescription(`
        **Choose a setup command to run:**
        
        Use the buttons below to run specific setup commands, or use the dropdown for more options.
        
        **Available Setup Commands:**
        • **.setup welcome** - Configure welcome system with reaction roles
        • **.setup roles** - Create comprehensive role hierarchy
        • **.setup channels** - Set up organized channel structure
        • **.setup permissions** - Configure detailed permissions
        • **.setup rules** - Post comprehensive community guidelines
        • **.setup complete** - Full automated server setup wizard
        
        **Quick Actions:**
      `)
      .addFields(
        { name: '🚀 Complete Setup', value: 'Full server configuration (recommended for new servers)', inline: true },
        { name: '⚡ Quick Setup', value: 'Essential channels and roles only', inline: true },
        { name: '🎯 Custom Setup', value: 'Choose specific components to set up', inline: true }
      );

    const quickButtons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('setup_complete_quick')
          .setLabel('🚀 Complete Setup')
          .setStyle(ButtonStyle.Success),
        new ButtonBuilder()
          .setCustomId('setup_essential')
          .setLabel('⚡ Essential Only')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('setup_custom')
          .setLabel('🎯 Custom Setup')
          .setStyle(ButtonStyle.Secondary)
      );

    await setupManager.completeSetup(
      'Interactive setup menu displayed. Use the buttons to choose your setup option!',
      [
        { name: 'Available Commands', value: '6', inline: true },
        { name: 'Quick Options', value: '3', inline: true },
        { name: 'Status', value: '✅ Ready', inline: true }
      ]
    );
  },

  async redirectToCompleteSetup(setupManager: SetupManager): Promise<void> {
    await setupManager.completeSetup(
      '🚀 For complete server setup, please use: `/setup-complete`',
      [
        { name: 'Command', value: '`/setup-complete`', inline: true },
        { name: 'Features', value: 'Full automated wizard', inline: true },
        { name: 'Time', value: '~10 minutes', inline: true }
      ]
    );
  },

  async redirectToRolesSetup(setupManager: SetupManager): Promise<void> {
    await setupManager.completeSetup(
      '👑 For role setup, please use: `/setup-roles`',
      [
        { name: 'Command', value: '`/setup-roles`', inline: true },
        { name: 'Features', value: 'Comprehensive role hierarchy', inline: true },
        { name: 'Options', value: 'Multiple presets available', inline: true }
      ]
    );
  },

  async redirectToChannelsSetup(setupManager: SetupManager): Promise<void> {
    await setupManager.completeSetup(
      '📁 For channel setup, please use: `/setup-channels`',
      [
        { name: 'Command', value: '`/setup-channels`', inline: true },
        { name: 'Features', value: 'Organized channel structure', inline: true },
        { name: 'Categories', value: '8 organized categories', inline: true }
      ]
    );
  },

  async redirectToWelcomeSetup(setupManager: SetupManager): Promise<void> {
    await setupManager.completeSetup(
      '🎉 For welcome setup, please use: `/setup-welcome`',
      [
        { name: 'Command', value: '`/setup-welcome`', inline: true },
        { name: 'Features', value: 'Reaction roles & automation', inline: true },
        { name: 'Styles', value: '5 welcome styles available', inline: true }
      ]
    );
  },

  async redirectToPermissionsSetup(setupManager: SetupManager): Promise<void> {
    await setupManager.completeSetup(
      '🔒 For permissions setup, please use: `/setup-permissions`',
      [
        { name: 'Command', value: '`/setup-permissions`', inline: true },
        { name: 'Features', value: 'Detailed channel & role permissions', inline: true },
        { name: 'Templates', value: '5 permission templates', inline: true }
      ]
    );
  },

  async redirectToRulesSetup(setupManager: SetupManager): Promise<void> {
    await setupManager.completeSetup(
      '📜 For rules setup, please use: `/setup-rules`',
      [
        { name: 'Command', value: '`/setup-rules`', inline: true },
        { name: 'Features', value: 'Comprehensive community guidelines', inline: true },
        { name: 'Styles', value: '5 rule styles & templates', inline: true }
      ]
    );
  },

  // Legacy methods kept for compatibility
  async createAllChannels(guild: any) {
    const channelStructure = {
      '🏠 WELCOME & INFO': [
        { name: 'welcome', type: 'text', description: 'Welcome new members and get roles' },
        { name: 'announcements', type: 'text', description: 'Important server announcements' },
        { name: 'rules', type: 'text', description: 'Community guidelines and server rules' },
        { name: 'server-info', type: 'text', description: 'Bot commands and helpful information' },
      ],
      '💬 GENERAL DISCUSSION': [
        { name: 'general', type: 'text', description: 'Main chat for Lokus discussions' },
        { name: 'introductions', type: 'text', description: 'Introduce yourself to the community' },
        { name: 'off-topic', type: 'text', description: 'Non-Lokus related conversations' },
        { name: 'feedback', type: 'text', description: 'General product feedback and suggestions' },
      ],
      '🛠 DEVELOPMENT & SUPPORT': [
        { name: 'bug-reports', type: 'text', description: 'Report bugs with templates' },
        { name: 'feature-requests', type: 'text', description: 'Suggest new features' },
        { name: 'tech-support', type: 'text', description: 'Get help with installation and usage' },
        { name: 'installation-help', type: 'text', description: 'Setup and installation assistance' },
      ],
      '👨‍💻 CONTRIBUTORS': [
        { name: 'contributors-chat', type: 'text', description: 'Developer discussions (Contributors only)' },
        { name: 'pull-requests', type: 'text', description: 'PR discussions and reviews' },
        { name: 'dev-updates', type: 'text', description: 'Development progress updates' },
        { name: 'rust-backend', type: 'text', description: 'Tauri/Rust specific discussions' },
        { name: 'react-frontend', type: 'text', description: 'React/TypeScript discussions' },
      ],
      '🔌 EXTENSIONS & AI': [
        { name: 'plugin-development', type: 'text', description: 'Plugin creation help and discussion' },
        { name: 'ai-mcp-integration', type: 'text', description: 'AI and MCP discussions' },
        { name: 'custom-scripts', type: 'text', description: 'User scripts and automations' },
      ],
      '🎨 SHOWCASE': [
        { name: 'user-creations', type: 'text', description: 'Share your notes, graphs, and setups' },
        { name: 'templates', type: 'text', description: 'Template sharing and discussion' },
        { name: 'workflows', type: 'text', description: 'Productivity workflows and tips' },
      ],
      '🧪 BETA & TESTING': [
        { name: 'beta-testing', type: 'text', description: 'Beta version testing (Beta Testers only)' },
        { name: 'nightly-builds', type: 'text', description: 'Experimental features discussion' },
        { name: 'test-results', type: 'text', description: 'QA and testing reports' },
      ],
      '🎙️ VOICE CHANNELS': [
        { name: 'General Hangout', type: 'voice', description: 'Casual voice chat' },
        { name: 'Study Together', type: 'voice', description: 'Focus sessions with Lokus' },
        { name: 'Office Hours', type: 'voice', description: 'Scheduled help sessions' },
        { name: 'Dev Standup', type: 'voice', description: 'Team sync meetings' },
        { name: 'Pair Programming', type: 'voice', description: 'Collaborative coding' },
        { name: 'Community Meeting', type: 'voice', description: 'Monthly town halls' },
        { name: 'Workshop Room', type: 'voice', description: 'Tutorial sessions' },
        { name: 'Join to Create', type: 'voice', description: 'Auto-create temporary channels' },
      ],
      '🤖 BOT & LOGS': [
        { name: 'mod-logs', type: 'text', description: 'Moderation logs and actions' },
        { name: 'bot-commands', type: 'text', description: 'Bot command testing' },
        { name: 'github-updates', type: 'text', description: 'GitHub notifications' },
        { name: 'status-monitor', type: 'text', description: 'Website status monitoring' },
      ],
    };

    for (const [categoryName, channels] of Object.entries(channelStructure)) {
      // Create category
      const category = await guild.channels.create({
        name: categoryName,
        type: ChannelType.GuildCategory,
      });

      // Create channels in category
      for (const channel of channels) {
        const description = aiService.isServiceEnabled() 
          ? await aiService.generateChannelDescription(channel.name, channel.description)
          : channel.description;

        await guild.channels.create({
          name: channel.name,
          type: channel.type === 'voice' ? ChannelType.GuildVoice : ChannelType.GuildText,
          parent: category,
          topic: channel.type === 'text' ? description : undefined,
        });
      }
    }
  },

  async createAllRoles(guild: any) {
    const roleStructure = [
      // Administration (highest permissions)
      { name: 'Owner', color: 0xFF0000, permissions: ['Administrator'], hoist: true },
      { name: 'Admin', color: 0xFF4500, permissions: ['ManageGuild', 'ManageRoles', 'ManageChannels', 'BanMembers', 'KickMembers'], hoist: true },
      { name: 'Moderator', color: 0xFF6347, permissions: ['ModerateMembers', 'ManageMessages', 'ViewAuditLog'], hoist: true },
      
      // Development Team
      { name: 'Core Developer', color: 0x0099FF, permissions: ['ManageThreads'], hoist: true },
      { name: 'Rust Developer', color: 0xCE422B, permissions: [], hoist: false },
      { name: 'Frontend Developer', color: 0x61DAFB, permissions: [], hoist: false },
      { name: 'Plugin Developer', color: 0x9B59B6, permissions: [], hoist: false },
      { name: 'Documentation Team', color: 0x2ECC71, permissions: ['ManageThreads'], hoist: false },
      
      // Community
      { name: 'Beta Tester', color: 0xF39C12, permissions: [], hoist: true },
      { name: 'Helper', color: 0x3498DB, permissions: ['ManageThreads'], hoist: true },
      { name: 'Contributor', color: 0x1ABC9C, permissions: [], hoist: true },
      { name: 'Bug Hunter', color: 0xE74C3C, permissions: [], hoist: false },
      { name: 'Feature Suggester', color: 0x9B59B6, permissions: [], hoist: false },
      
      // User Tiers
      { name: 'Pro User', color: 0xFFD700, permissions: [], hoist: false },
      { name: 'Active User', color: 0x95A5A6, permissions: [], hoist: false },
      { name: 'New User', color: 0x99AAB5, permissions: [], hoist: false },
      
      // Special
      { name: 'Sponsor', color: 0xFFD700, permissions: [], hoist: true },
      { name: 'Content Creator', color: 0xFF69B4, permissions: [], hoist: false },
      { name: 'GitHub User', color: 0x333333, permissions: [], hoist: false },
      { name: 'Developer', color: 0x5865F2, permissions: [], hoist: false },
      { name: 'Designer', color: 0xFF1493, permissions: [], hoist: false },
      
      // Utility
      { name: 'Muted', color: 0x36393F, permissions: [], hoist: false },
      { name: 'Bot', color: 0x7289DA, permissions: [], hoist: false },
    ];

    for (const roleData of roleStructure) {
      const existingRole = guild.roles.cache.find((role: any) => role.name === roleData.name);
      if (!existingRole) {
        await guild.roles.create({
          name: roleData.name,
          color: roleData.color,
          hoist: roleData.hoist,
          mentionable: roleData.hoist,
        });
      }
    }
  },

  async configureAllPermissions(guild: any) {
    // This would set up detailed permissions for each channel
    // Implementation would be quite extensive, so this is a simplified version
    
    const everyoneRole = guild.roles.everyone;
    const newUserRole = guild.roles.cache.find((role: any) => role.name === 'New User');
    const contributorRole = guild.roles.cache.find((role: any) => role.name === 'Contributor');
    const betaTesterRole = guild.roles.cache.find((role: any) => role.name === 'Beta Tester');

    // Configure specific channel permissions
    const channels = guild.channels.cache;
    
    for (const [id, channel] of channels) {
      if (channel.name === 'announcements') {
        await (channel as any).permissionOverwrites.create(everyoneRole, {
          SendMessages: false,
          AddReactions: true,
        });
      } else if (channel.name === 'rules') {
        await (channel as any).permissionOverwrites.create(everyoneRole, {
          SendMessages: false,
          AddReactions: false,
        });
      } else if (channel.name === 'contributors-chat') {
        await (channel as any).permissionOverwrites.create(everyoneRole, {
          ViewChannel: false,
        });
        if (contributorRole) {
          await (channel as any).permissionOverwrites.create(contributorRole, {
            ViewChannel: true,
            SendMessages: true,
          });
        }
      } else if (channel.name === 'beta-testing') {
        await (channel as any).permissionOverwrites.create(everyoneRole, {
          ViewChannel: false,
        });
        if (betaTesterRole) {
          await (channel as any).permissionOverwrites.create(betaTesterRole, {
            ViewChannel: true,
            SendMessages: true,
          });
        }
      }
    }
  },

  async createWelcomeSetup(guild: any) {
    const welcomeChannel = guild.channels.cache.find((ch: any) => ch.name === 'welcome');
    if (!welcomeChannel) return;

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('🎉 Welcome to the Lokus Community!')
      .setDescription(`
        **Welcome to our Discord server!**
        
        📝 **About Lokus:**
        Local-first, high-performance markdown note-taking app built with React + Rust
        
        🚀 **What makes us special:**
        • 100x faster search than alternatives
        • Built-in AI with 68+ tools
        • 3D knowledge graphs
        • Notion-like database views
        • Infinite canvas for visual thinking
        
        🔗 **Get Started:**
        1. 📜 Read our <#rules> 
        2. 🏷️ Get your roles below (react with emojis)
        3. 👋 Introduce yourself in <#introductions>
        4. ❓ Ask questions in <#tech-support>
        
        **Links:**
        🌐 Website: https://lokus.dev
        📚 Docs: https://docs.lokus.dev
        
        **Choose Your Roles:**
        React with emojis to get roles:
        
        🐙 - **GitHub User** (have a GitHub account)
        🛠️ - **Developer** (code contributor)
        🧪 - **Beta Tester** (test new features)
        📝 - **Content Creator** (blog/video about Lokus)
        💝 - **Sponsor** (financial supporter)
        🎨 - **Designer** (UI/UX contributor)
        📖 - **Documentation** (help with docs)
        
        Need help? Mention @Helper or ask in <#tech-support>!
      `)
      .setThumbnail(guild.iconURL())
      .setFooter({ text: 'Welcome to the community! 🚀' });

    const message = await welcomeChannel.send({ embeds: [embed] });
    
    // Add reactions for role assignment
    const reactions = ['🐙', '🛠️', '🧪', '📝', '💝', '🎨', '📖'];
    for (const reaction of reactions) {
      await message.react(reaction);
    }

    // Create rules message in rules channel
    const rulesChannel = guild.channels.cache.find((ch: any) => ch.name === 'rules');
    if (rulesChannel) {
      const rulesEmbed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle('📜 Lokus Community Guidelines')
        .setDescription(`
          **🤝 1. BE RESPECTFUL & KIND**
          • Treat everyone with respect and kindness
          • No harassment, discrimination, hate speech, or toxicity
          • Constructive criticism is welcome; personal attacks are not
          
          **📍 2. USE APPROPRIATE CHANNELS**
          • <#bug-reports> → Bug reports (use the template!)
          • <#feature-requests> → New feature suggestions
          • <#tech-support> → Installation help and troubleshooting
          • <#general> → General Lokus discussion
          • <#off-topic> → Non-Lokus conversations
          
          **🔍 3. SEARCH BEFORE ASKING**
          • Check pinned messages in channels
          • Search chat history (Ctrl+F)
          • Review documentation at docs.lokus.dev
          
          **📝 4. PROVIDE HELPFUL CONTEXT**
          When reporting bugs or asking for help, include:
          • Lokus version (Help → About)
          • Operating System + version
          • Steps to reproduce the issue
          • Expected vs actual behavior
          • Screenshots/videos if relevant
          
          **🚫 5. NO SPAM OR EXCESSIVE PROMOTION**
          • Don't repeat messages or use excessive caps
          • No advertising unrelated products/services
          • Self-promotion of Lokus-related content is okay in moderation
          
          **⏰ 6. BE PATIENT**
          • This is a community-driven open source project
          • Maintainers and helpers are volunteers
          • Response times vary; bumping questions after 24hrs is okay
          
          **🛡️ 7. DISCORD TERMS OF SERVICE**
          • All Discord ToS and Community Guidelines apply
          • Minimum age: 13 years old
          • No NSFW content anywhere in the server
          
          **⚡ 8. ENFORCEMENT**
          Rule violations result in:
          1st: Warning + message deletion
          2nd: 10-minute timeout
          3rd: 1-hour timeout
          4th: 24-hour timeout
          5th+: Kick or ban (moderator discretion)
          
          **Thank you for being part of the Lokus community! 🚀**
        `)
        .setFooter({ text: 'Last updated: ' + new Date().toLocaleDateString() });

      await rulesChannel.send({ embeds: [rulesEmbed] });
    }
  },

  cooldown: 30

  // Note: This is the legacy setup command. 
  // For new features, use the individual setup commands:
  // - /setup-welcome
  // - /setup-roles
  // - /setup-channels
  // - /setup-permissions
  // - /setup-rules
  // - /setup-complete
};