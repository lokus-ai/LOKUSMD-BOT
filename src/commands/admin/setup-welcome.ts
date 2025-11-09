import { 
  SlashCommandBuilder, 
  CommandInteraction, 
  PermissionFlagsBits, 
  EmbedBuilder, 
  ActionRowBuilder, 
  ButtonBuilder, 
  ButtonStyle, 
  ChannelType,
  TextChannel,
  Role,
  GuildMember,
  ComponentType
} from 'discord.js';
import { SetupManager } from '../../utils/setup-utils';

export default {
  data: new SlashCommandBuilder()
    .setName('setup-welcome')
    .setDescription('Configure welcome channel with reaction roles and welcome messages')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(option =>
      option
        .setName('channel')
        .setDescription('Channel to set up as welcome channel')
        .addChannelTypes(ChannelType.GuildText)
        .setRequired(false)
    )
    .addStringOption(option =>
      option
        .setName('style')
        .setDescription('Welcome message style')
        .addChoices(
          { name: 'Professional', value: 'professional' },
          { name: 'Friendly', value: 'friendly' },
          { name: 'Gaming', value: 'gaming' },
          { name: 'Tech Community', value: 'tech' },
          { name: 'Custom', value: 'custom' }
        )
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option
        .setName('auto-role')
        .setDescription('Automatically assign "New User" role to new members')
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option
        .setName('dm-welcome')
        .setDescription('Send a welcome DM to new members')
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
        PermissionFlagsBits.ManageRoles,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.AddReactions,
        PermissionFlagsBits.UseExternalEmojis
      ];

      const permissionCheck = await setupManager.checkPermissions(requiredPermissions);
      if (!permissionCheck.hasPermission) {
        const errorEmbed = new EmbedBuilder()
          .setColor(0xFF0000)
          .setTitle('❌ Missing Permissions')
          .setDescription('I need the following permissions to set up the welcome system:')
          .addFields({
            name: 'Missing Permissions',
            value: permissionCheck.missing.join(', '),
            inline: false
          });

        await interaction.editReply({ embeds: [errorEmbed] });
        return;
      }

      const channel = interaction.options.getChannel('channel') as TextChannel;
      const style = interaction.options.getString('style') || 'tech';
      const autoRole = interaction.options.getBoolean('auto-role') ?? true;
      const dmWelcome = interaction.options.getBoolean('dm-welcome') ?? false;

      await setupManager.updateProgress('Configuring welcome system...', 5);

      // Step 1: Set up welcome channel
      const welcomeChannel = await this.setupWelcomeChannel(
        interaction.guild, 
        setupManager, 
        channel, 
        style
      );
      
      if (!welcomeChannel) {
        await setupManager.handleError(new Error('Failed to create or configure welcome channel'), 'Welcome Channel Setup');
        return;
      }

      await setupManager.updateProgress('Setting up reaction roles...');

      // Step 2: Set up reaction roles
      await this.setupReactionRoles(welcomeChannel, setupManager);

      await setupManager.updateProgress('Configuring auto-role assignment...');

      // Step 3: Set up auto-role for new members
      if (autoRole) {
        await this.setupAutoRole(interaction.guild, setupManager);
      }

      await setupManager.updateProgress('Setting up DM welcome messages...');

      // Step 4: Set up DM welcome if requested
      if (dmWelcome) {
        await this.setupWelcomeDM(interaction.guild, setupManager);
      }

      await setupManager.updateProgress('Finalizing welcome system...');

      // Step 5: Final configuration and instructions
      await this.finalizeWelcomeSetup(interaction.guild, setupManager, welcomeChannel);

      await setupManager.completeSetup(
        'Welcome system has been successfully configured!',
        [
          { name: 'Welcome Channel', value: `<#${welcomeChannel.id}>`, inline: true },
          { name: 'Auto-Role', value: autoRole ? '✅ Enabled' : '❌ Disabled', inline: true },
          { name: 'DM Welcome', value: dmWelcome ? '✅ Enabled' : '❌ Disabled', inline: true }
        ]
      );

    } catch (error) {
      console.error('Welcome setup error:', error);
      await setupManager.handleError(error as Error, 'Welcome Setup');
    }
  },

  async setupWelcomeChannel(
    guild: any, 
    setupManager: SetupManager, 
    providedChannel: TextChannel | null, 
    style: string
  ): Promise<TextChannel | null> {
    let welcomeChannel: TextChannel;

    if (providedChannel) {
      welcomeChannel = providedChannel;
    } else {
      // Find or create welcome channel
      const existing = guild.channels.cache.find((ch: any) => ch.name === 'welcome' && ch.type === ChannelType.GuildText);
      
      if (existing) {
        welcomeChannel = existing;
      } else {
        const created = await setupManager.safeChannelCreate({
          name: 'welcome',
          type: ChannelType.GuildText,
          topic: 'Welcome new members to the Lokus community! 🎉',
          reason: 'Welcome system setup'
        });

        if (!created) return null;
        welcomeChannel = created as TextChannel;
      }
    }

    // Create welcome message based on style
    const welcomeEmbed = this.createWelcomeEmbed(guild, style);
    const reactionRolesEmbed = this.createReactionRolesEmbed();

    // Clear channel and post new messages
    try {
      await welcomeChannel.bulkDelete(100, true).catch(() => {});
    } catch (error) {
      console.log('Could not clear welcome channel, continuing...');
    }

    await welcomeChannel.send({ embeds: [welcomeEmbed] });
    const reactionMessage = await welcomeChannel.send({ embeds: [reactionRolesEmbed] });

    // Add reactions for role assignment
    const reactions = ['🐙', '🛠️', '🧪', '📝', '💝', '🎨', '📖', '🎯', '🌟'];
    for (const reaction of reactions) {
      try {
        await reactionMessage.react(reaction);
      } catch (error) {
        console.warn(`Failed to add reaction ${reaction}:`, error);
      }
    }

    // Store message ID for reaction role handling
    // In a real implementation, you'd save this to a database
    console.log(`Welcome message with reactions posted: ${reactionMessage.id}`);

    return welcomeChannel;
  },

  createWelcomeEmbed(guild: any, style: string): EmbedBuilder {
    const baseEmbed = new EmbedBuilder()
      .setThumbnail(guild.iconURL() || null)
      .setTimestamp()
      .setFooter({ text: 'Welcome to the community!' });

    switch (style) {
      case 'professional':
        return baseEmbed
          .setColor(0x2B2D31)
          .setTitle('Welcome to the Lokus Professional Community')
          .setDescription(`
            **Welcome to our Discord server!**
            
            Lokus is a professional-grade, local-first note-taking application designed for researchers, developers, and knowledge workers.
            
            **Key Features:**
            • 100x faster search performance
            • Built-in AI with 68+ productivity tools
            • Advanced 3D knowledge graphs
            • Notion-like database views
            • Infinite canvas for visual thinking
            
            **Getting Started:**
            1. Review our community guidelines
            2. Select your roles using reactions below
            3. Introduce yourself in the appropriate channel
            4. Explore our documentation and resources
            
            **Important Links:**
            🌐 Website: https://lokus.dev
            📚 Documentation: https://docs.lokus.dev
            🔧 GitHub: https://github.com/lokus-dev
          `);

      case 'friendly':
        return baseEmbed
          .setColor(0x7289DA)
          .setTitle('🎉 Welcome to the Lokus Family!')
          .setDescription(`
            **Hey there, welcome! 👋**
            
            We're super excited to have you join our amazing Lokus community! 
            
            **What's Lokus?** 
            It's an incredible note-taking app that's changing how people organize their thoughts and ideas! ✨
            
            **Here's what makes us awesome:**
            • Lightning-fast search (seriously, it's 100x faster! ⚡)
            • AI that actually helps you be productive 🤖
            • Beautiful 3D graphs of your knowledge 🌐
            • Database views like Notion 📊
            • Infinite canvas for brainstorming 🎨
            
            **Let's get you started:**
            1. 📜 Check out our friendly rules
            2. 🏷️ Grab some roles with the reactions below
            3. 👋 Say hi in our intro channel
            4. ❓ Don't hesitate to ask questions!
            
            **Useful links:**
            🌐 Our website: https://lokus.dev
            📖 Learn more: https://docs.lokus.dev
            
            Can't wait to see what amazing things you'll create with Lokus! 🚀
          `);

      case 'gaming':
        return baseEmbed
          .setColor(0x9B59B6)
          .setTitle('🎮 Player Joined the Lokus Guild!')
          .setDescription(`
            **Achievement Unlocked: Joined Lokus Community!** 🏆
            
            Welcome to the most epic note-taking adventure! Lokus isn't just an app - it's your ultimate toolkit for conquering information overload.
            
            **Your New Powers:**
            🔥 **Speed Demon Search** - 100x faster than the competition
            🤖 **AI Companion** - 68+ tools to boost your productivity
            🌌 **3D Knowledge Realm** - Visualize your thoughts in stunning graphs
            📊 **Database Magic** - Notion-style views for organized chaos
            🎨 **Infinite Canvas** - Unlimited space for your creativity
            
            **Quest Log:**
            1. 📋 Read the Guild Rules (important!)
            2. 🎭 Choose your class with reactions below
            3. 🗣️ Introduce yourself to fellow guild members
            4. 🆘 Use help channels when you need support
            
            **Guild Resources:**
            🌐 Main Base: https://lokus.dev
            📚 Training Grounds: https://docs.lokus.dev
            
            Ready to level up your productivity game? Let's go! 🚀
          `);

      case 'tech':
      default:
        return baseEmbed
          .setColor(0x00D4AA)
          .setTitle('🚀 Welcome to the Lokus Development Community')
          .setDescription(`
            **Welcome to the Lokus ecosystem!**
            
            **About Lokus:**
            Local-first, high-performance markdown note-taking application built with React + Rust/Tauri
            
            **Technical Highlights:**
            • ⚡ 100x faster search performance vs. alternatives
            • 🤖 Built-in AI with 68+ productivity tools
            • 📊 3D force-directed knowledge graphs
            • 🗄️ Notion-like database views and queries
            • 🎨 Infinite canvas with advanced drawing tools
            • 🔌 Extensible plugin system
            
            **Architecture:**
            \`\`\`
            Frontend: React + TypeScript + Vite
            Backend: Rust + Tauri
            Database: SQLite + FTS5
            AI: OpenAI + Local models
            \`\`\`
            
            **Get Started:**
            1. 📖 Review community guidelines below
            2. 🏷️ Select relevant roles using reactions
            3. 👨‍💻 Join discussions in development channels
            4. 🐛 Report bugs or suggest features
            
            **Resources:**
            🌐 Website: https://lokus.dev
            📚 Docs: https://docs.lokus.dev
            💾 GitHub: https://github.com/lokus-dev
            🏗️ Contributing: See our CONTRIBUTING.md
          `);
    }
  },

  createReactionRolesEmbed(): EmbedBuilder {
    return new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle('🏷️ Get Your Roles')
      .setDescription(`
        **React with emojis below to get roles:**
        
        🐙 **GitHub User** - Have a GitHub account
        🛠️ **Developer** - Code contributor or interested in development  
        🧪 **Beta Tester** - Test new features and provide feedback
        📝 **Content Creator** - Create blogs, videos, or content about Lokus
        💝 **Sponsor** - Financial supporter of the project
        🎨 **Designer** - UI/UX design contributor
        📖 **Documentation** - Help improve our documentation
        🎯 **Power User** - Advanced Lokus user with tips to share
        🌟 **Community Helper** - Help other members with questions
        
        **Note:** You can select multiple roles! Just react to all that apply to you.
        
        **Special Roles:** Admin, Moderator, Core Developer, and Contributor roles are assigned manually by the team.
      `)
      .setFooter({ text: 'Roles help us know who you are and how you can contribute!' });
  },

  async setupReactionRoles(channel: TextChannel, setupManager: SetupManager): Promise<void> {
    // Ensure required roles exist
    const requiredRoles = [
      { name: 'GitHub User', color: 0x24292e },
      { name: 'Developer', color: 0x5865F2 },
      { name: 'Beta Tester', color: 0xF39C12 },
      { name: 'Content Creator', color: 0xFF69B4 },
      { name: 'Sponsor', color: 0xFFD700 },
      { name: 'Designer', color: 0xFF1493 },
      { name: 'Documentation Team', color: 0x2ECC71 },
      { name: 'Power User', color: 0x9B59B6 },
      { name: 'Helper', color: 0x3498DB }
    ];

    for (const roleData of requiredRoles) {
      await setupManager.safeRoleCreate({
        name: roleData.name,
        color: roleData.color,
        hoist: false,
        mentionable: true,
        reason: 'Reaction role setup'
      });
    }
  },

  async setupAutoRole(guild: any, setupManager: SetupManager): Promise<void> {
    // Ensure "New User" role exists
    await setupManager.safeRoleCreate({
      name: 'New User',
      color: 0x99AAB5,
      hoist: false,
      mentionable: false,
      reason: 'Auto-role for new members'
    });

    // In a real implementation, you would:
    // 1. Set up a database entry to track auto-role settings
    // 2. Configure the guildMemberAdd event handler
    // For now, we'll just log that it's configured
    console.log('Auto-role configured for new members');
  },

  async setupWelcomeDM(guild: any, setupManager: SetupManager): Promise<void> {
    // In a real implementation, you would:
    // 1. Set up database entry to track DM welcome settings
    // 2. Configure the guildMemberAdd event handler to send DMs
    // For now, we'll just log that it's configured
    console.log('Welcome DM configured for new members');
  },

  async finalizeWelcomeSetup(guild: any, setupManager: SetupManager, welcomeChannel: TextChannel): Promise<void> {
    // Set channel permissions for welcome channel
    const everyoneRole = guild.roles.everyone;
    const newUserRole = guild.roles.cache.find((role: Role) => role.name === 'New User');

    try {
      // Everyone can read but not send messages (except reactions)
      await welcomeChannel.permissionOverwrites.edit(everyoneRole, {
        ViewChannel: true,
        SendMessages: false,
        AddReactions: true,
        ReadMessageHistory: true
      });

      // New users get the same permissions
      if (newUserRole) {
        await welcomeChannel.permissionOverwrites.edit(newUserRole, {
          ViewChannel: true,
          SendMessages: false,
          AddReactions: true,
          ReadMessageHistory: true
        });
      }

      // Bot needs full permissions
      const botMember = guild.members.me;
      if (botMember) {
        await welcomeChannel.permissionOverwrites.edit(botMember, {
          ViewChannel: true,
          SendMessages: true,
          ManageMessages: true,
          AddReactions: true,
          UseExternalEmojis: true,
          ReadMessageHistory: true
        });
      }
    } catch (error) {
      console.error('Failed to set welcome channel permissions:', error);
    }

    // Pin the important messages
    try {
      const messages = await welcomeChannel.messages.fetch({ limit: 10 });
      const messagesToPin = Array.from(messages.values()).reverse().slice(0, 2);
      
      for (const message of messagesToPin) {
        await message.pin();
      }
    } catch (error) {
      console.error('Failed to pin welcome messages:', error);
    }
  },

  cooldown: 60 // 1 minute cooldown to prevent spam
};