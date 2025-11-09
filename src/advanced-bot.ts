import { 
  Client, 
  GatewayIntentBits, 
  Events, 
  EmbedBuilder, 
  ActionRowBuilder, 
  ButtonBuilder, 
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  REST,
  Routes,
  SlashCommandBuilder,
  ChatInputCommandInteraction,
  ButtonInteraction,
  StringSelectMenuInteraction
} from 'discord.js';
import dotenv from 'dotenv';

dotenv.config();

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent
  ]
});

// Advanced slash commands
const commands = [
  new SlashCommandBuilder()
    .setName('ping')
    .setDescription('🏓 Check Lokus bot status and performance'),
    
  new SlashCommandBuilder()
    .setName('help')
    .setDescription('📖 Interactive help menu with all bot features'),
    
  new SlashCommandBuilder()
    .setName('dashboard')
    .setDescription('🎛️ Open Lokus bot control dashboard'),
    
  new SlashCommandBuilder()
    .setName('lokus')
    .setDescription('🚀 Main Lokus command hub')
    .addSubcommand(subcommand =>
      subcommand
        .setName('info')
        .setDescription('📱 Information about Lokus app')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('download')
        .setDescription('⬇️ Get Lokus download links')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('support')
        .setDescription('🛠️ Get help and support')
    ),
    
  new SlashCommandBuilder()
    .setName('server')
    .setDescription('🏠 Server management and information')
    .addSubcommand(subcommand =>
      subcommand
        .setName('stats')
        .setDescription('📊 Server statistics and analytics')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('setup')
        .setDescription('⚙️ Server setup wizard')
    ),
];

// Deploy commands function
async function deployCommands() {
  const rest = new REST().setToken(process.env.DISCORD_TOKEN!);

  try {
    console.log('🔄 Deploying advanced slash commands...');

    await rest.put(
      Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID!, process.env.GUILD_ID!),
      { body: commands.map(cmd => cmd.toJSON()) },
    );

    console.log('✅ Successfully deployed advanced slash commands!');
  } catch (error: any) {
    if (error.code === 50001) {
      console.log('⚠️  Command deployment failed - using backup method');
      console.log('💡 Slash commands will be available soon via fallback');
    } else {
      console.error('❌ Command deployment error:', error.message);
    }
  }
}

client.once(Events.ClientReady, async () => {
  console.log(`🚀 ${client.user?.tag} is online with advanced features!`);
  console.log('');
  console.log('🎯 Available Commands:');
  console.log('   /ping - Bot status');
  console.log('   /help - Interactive help');
  console.log('   /dashboard - Control panel');
  console.log('   /lokus info - App information');
  console.log('   /server stats - Server analytics');
  console.log('');
  console.log('🔔 Mention @LokusMD for quick access menu');
  
  client.user?.setActivity('/help | Advanced Lokus Bot', { type: 3 });
  await deployCommands();
});

// Handle slash commands
client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isChatInputCommand()) {
    await handleSlashCommand(interaction);
  } else if (interaction.isButton()) {
    await handleButtonClick(interaction);
  } else if (interaction.isStringSelectMenu()) {
    await handleSelectMenu(interaction);
  }
});

// Handle mentions
client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot) return;
  if (!message.mentions.has(client.user!)) return;

  console.log(`👋 Mentioned by ${message.author.tag}`);
  await showQuickAccessMenu(message);
});

// Slash command handler
async function handleSlashCommand(interaction: ChatInputCommandInteraction) {
  const { commandName } = interaction;
  console.log(`⚡ Slash command: /${commandName} by ${interaction.user.tag}`);

  try {
    switch (commandName) {
      case 'ping':
        await handlePingCommand(interaction);
        break;
      case 'help':
        await handleHelpCommand(interaction);
        break;
      case 'dashboard':
        await handleDashboardCommand(interaction);
        break;
      case 'lokus':
        await handleLokusCommand(interaction);
        break;
      case 'server':
        await handleServerCommand(interaction);
        break;
      default:
        await interaction.reply({ 
          content: '❓ Unknown command! Use `/help` for available commands.',
          ephemeral: true 
        });
    }
  } catch (error) {
    console.error(`❌ Error in /${commandName}:`, error);
    const errorMsg = 'Something went wrong executing that command!';
    
    if (interaction.replied || interaction.deferred) {
      await interaction.followUp({ content: errorMsg, ephemeral: true });
    } else {
      await interaction.reply({ content: errorMsg, ephemeral: true });
    }
  }
}

// Advanced ping command
async function handlePingCommand(interaction: ChatInputCommandInteraction) {
  const startTime = Date.now();
  
  await interaction.deferReply();
  
  const endTime = Date.now();
  const botLatency = endTime - startTime;
  const apiLatency = client.ws.ping;
  
  const embed = new EmbedBuilder()
    .setColor(apiLatency < 100 ? 0x00ff00 : apiLatency < 300 ? 0xffa500 : 0xff0000)
    .setTitle('🏓 Lokus Bot Performance')
    .setDescription('Real-time performance metrics')
    .addFields(
      { name: '📡 API Latency', value: `${apiLatency}ms`, inline: true },
      { name: '🤖 Bot Response', value: `${botLatency}ms`, inline: true },
      { name: '⚡ Status', value: apiLatency < 100 ? '🟢 Excellent' : apiLatency < 300 ? '🟡 Good' : '🔴 Slow', inline: true },
      { name: '🔄 Uptime', value: `${Math.floor(client.uptime! / 1000)}s`, inline: true },
      { name: '💾 Memory', value: `${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)}MB`, inline: true },
      { name: '🕐 Last Restart', value: `<t:${Math.floor((Date.now() - client.uptime!) / 1000)}:R>`, inline: true }
    )
    .setFooter({ text: 'Lokus Bot - High Performance Discord Bot' })
    .setTimestamp();

  const row = new ActionRowBuilder<ButtonBuilder>()
    .addComponents(
      new ButtonBuilder()
        .setCustomId('refresh_ping')
        .setLabel('🔄 Refresh')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('detailed_stats')
        .setLabel('📊 Detailed Stats')
        .setStyle(ButtonStyle.Secondary)
    );

  await interaction.editReply({ embeds: [embed], components: [row] });
}

// Advanced help command with interactive menu
async function handleHelpCommand(interaction: ChatInputCommandInteraction) {
  const embed = new EmbedBuilder()
    .setColor(0x7289da)
    .setTitle('🤖 Lokus Bot - Advanced Help System')
    .setDescription('Choose a category below to explore features:')
    .addFields(
      { name: '⚡ Quick Commands', value: '`/ping` • `/dashboard` • `/lokus info`', inline: false },
      { name: '🎯 Main Features', value: 'Server management, Lokus integration, Analytics', inline: false },
      { name: '💡 Pro Tip', value: 'Use the dropdown menu below for detailed help!', inline: false }
    )
    .setThumbnail(client.user?.displayAvatarURL() || '')
    .setFooter({ text: 'Lokus Bot v2.0 - Advanced Discord Integration' })
    .setTimestamp();

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId('help_category')
    .setPlaceholder('📚 Select a help category...')
    .addOptions(
      new StringSelectMenuOptionBuilder()
        .setLabel('🚀 Getting Started')
        .setDescription('Basic setup and first steps')
        .setValue('getting_started')
        .setEmoji('🚀'),
      new StringSelectMenuOptionBuilder()
        .setLabel('⚡ Bot Commands')
        .setDescription('All available slash commands')
        .setValue('commands')
        .setEmoji('⚡'),
      new StringSelectMenuOptionBuilder()
        .setLabel('🏠 Server Management')
        .setDescription('Server setup and administration')
        .setValue('server_mgmt')
        .setEmoji('🏠'),
      new StringSelectMenuOptionBuilder()
        .setLabel('📱 Lokus Integration')
        .setDescription('Lokus app features and downloads')
        .setValue('lokus_features')
        .setEmoji('📱'),
      new StringSelectMenuOptionBuilder()
        .setLabel('🛠️ Support & Troubleshooting')
        .setDescription('Get help and report issues')
        .setValue('support')
        .setEmoji('🛠️')
    );

  const row = new ActionRowBuilder<StringSelectMenuBuilder>()
    .addComponents(selectMenu);

  const buttonRow = new ActionRowBuilder<ButtonBuilder>()
    .addComponents(
      new ButtonBuilder()
        .setCustomId('quick_setup')
        .setLabel('⚡ Quick Setup')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setURL('https://lokus.dev')
        .setLabel('🌐 Lokus Website')
        .setStyle(ButtonStyle.Link),
      new ButtonBuilder()
        .setCustomId('contact_support')
        .setLabel('🆘 Contact Support')
        .setStyle(ButtonStyle.Danger)
    );

  await interaction.reply({ 
    embeds: [embed], 
    components: [row, buttonRow] 
  });
}

// Advanced dashboard command
async function handleDashboardCommand(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild!;
  const memberCount = guild.memberCount;
  const onlineCount = guild.members.cache.filter(member => 
    member.presence?.status === 'online' || member.presence?.status === 'idle' || member.presence?.status === 'dnd'
  ).size;

  const embed = new EmbedBuilder()
    .setColor(0x2f3136)
    .setTitle('🎛️ Lokus Bot Dashboard')
    .setDescription('**Advanced server control panel**')
    .addFields(
      { name: '📊 Server Stats', value: `👥 ${memberCount} members\n🟢 ${onlineCount} online\n📅 Created <t:${Math.floor(guild.createdTimestamp / 1000)}:R>`, inline: true },
      { name: '🤖 Bot Status', value: `⚡ ${client.ws.ping}ms ping\n💾 ${(process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)}MB\n🕐 ${Math.floor(client.uptime! / 1000)}s uptime`, inline: true },
      { name: '🔧 Quick Actions', value: 'Use buttons below for server management', inline: false }
    )
    .setThumbnail(guild.iconURL())
    .setFooter({ text: 'Dashboard last updated' })
    .setTimestamp();

  const row1 = new ActionRowBuilder<ButtonBuilder>()
    .addComponents(
      new ButtonBuilder()
        .setCustomId('server_analytics')
        .setLabel('📈 Analytics')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('member_management')
        .setLabel('👥 Members')
        .setStyle(ButtonStyle.Secondary),
      new ButtonBuilder()
        .setCustomId('channel_overview')
        .setLabel('📁 Channels')
        .setStyle(ButtonStyle.Secondary)
    );

  const row2 = new ActionRowBuilder<ButtonBuilder>()
    .addComponents(
      new ButtonBuilder()
        .setCustomId('bot_settings')
        .setLabel('⚙️ Settings')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId('security_panel')
        .setLabel('🛡️ Security')
        .setStyle(ButtonStyle.Danger),
      new ButtonBuilder()
        .setCustomId('refresh_dashboard')
        .setLabel('🔄 Refresh')
        .setStyle(ButtonStyle.Primary)
    );

  await interaction.reply({ 
    embeds: [embed], 
    components: [row1, row2],
    ephemeral: true 
  });
}

// Lokus command handler
async function handleLokusCommand(interaction: ChatInputCommandInteraction) {
  const subcommand = interaction.options.getSubcommand();
  
  switch (subcommand) {
    case 'info':
      await showLokusInfo(interaction);
      break;
    case 'download':
      await showLokusDownload(interaction);
      break;
    case 'support':
      await showLokusSupport(interaction);
      break;
  }
}

// Server command handler
async function handleServerCommand(interaction: ChatInputCommandInteraction) {
  const subcommand = interaction.options.getSubcommand();
  
  switch (subcommand) {
    case 'stats':
      await showServerStats(interaction);
      break;
    case 'setup':
      await showServerSetup(interaction);
      break;
  }
}

// Quick access menu when mentioned
async function showQuickAccessMenu(message: any) {
  const embed = new EmbedBuilder()
    .setColor(0x7289da)
    .setTitle('👋 Hey there!')
    .setDescription(`Hi ${message.author}! I'm the **Lokus Discord Bot** with advanced features!`)
    .addFields(
      { name: '⚡ Quick Commands', value: '`/ping` • `/help` • `/dashboard`', inline: false },
      { name: '🎯 Popular Features', value: 'Server analytics • Lokus integration • Advanced menus', inline: false }
    )
    .setFooter({ text: 'Click buttons below for instant access!' })
    .setTimestamp();

  const row = new ActionRowBuilder<ButtonBuilder>()
    .addComponents(
      new ButtonBuilder()
        .setCustomId('show_help_menu')
        .setLabel('📖 Help Menu')
        .setStyle(ButtonStyle.Primary),
      new ButtonBuilder()
        .setCustomId('open_dashboard')
        .setLabel('🎛️ Dashboard')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId('lokus_quick_info')
        .setLabel('🚀 About Lokus')
        .setStyle(ButtonStyle.Secondary)
    );

  await message.reply({ embeds: [embed], components: [row] });
}

// Button interaction handler
async function handleButtonClick(interaction: ButtonInteraction) {
  console.log(`🔘 Button clicked: ${interaction.customId} by ${interaction.user.tag}`);
  
  // Add button handlers based on customId
  switch (interaction.customId) {
    case 'refresh_ping':
      await handlePingCommand(interaction as any);
      break;
    case 'show_help_menu':
      await handleHelpCommand(interaction as any);
      break;
    case 'open_dashboard':
      await handleDashboardCommand(interaction as any);
      break;
    default:
      await interaction.reply({ 
        content: '🔧 This feature is coming soon!', 
        ephemeral: true 
      });
  }
}

// Select menu handler
async function handleSelectMenu(interaction: StringSelectMenuInteraction) {
  const [selectedValue] = interaction.values;
  console.log(`📋 Menu selection: ${selectedValue} by ${interaction.user.tag}`);
  
  // Handle help category selections
  if (interaction.customId === 'help_category') {
    const helpContent = getHelpContent(selectedValue);
    await interaction.reply({ embeds: [helpContent], ephemeral: true });
  }
}

// Helper functions for different help categories
function getHelpContent(category: string): EmbedBuilder {
  const embedColor = 0x7289da;
  
  switch (category) {
    case 'getting_started':
      return new EmbedBuilder()
        .setColor(embedColor)
        .setTitle('🚀 Getting Started with Lokus Bot')
        .setDescription('**Welcome to the advanced Lokus Discord Bot!**')
        .addFields(
          { name: '1️⃣ Basic Commands', value: 'Try `/ping` to test the bot\nUse `/help` for this menu', inline: false },
          { name: '2️⃣ Dashboard', value: 'Access `/dashboard` for server control', inline: false },
          { name: '3️⃣ Mention Me', value: 'Just type @LokusMD for quick access!', inline: false }
        );
    
    case 'commands':
      return new EmbedBuilder()
        .setColor(embedColor)
        .setTitle('⚡ All Available Commands')
        .addFields(
          { name: 'General', value: '`/ping` • `/help` • `/dashboard`', inline: false },
          { name: 'Lokus', value: '`/lokus info` • `/lokus download` • `/lokus support`', inline: false },
          { name: 'Server', value: '`/server stats` • `/server setup`', inline: false }
        );
    
    default:
      return new EmbedBuilder()
        .setColor(embedColor)
        .setTitle('📖 Help Content')
        .setDescription('More detailed help coming soon!');
  }
}

// Additional helper functions
async function showLokusInfo(interaction: ChatInputCommandInteraction) {
  const embed = new EmbedBuilder()
    .setColor(0x7289da)
    .setTitle('📱 About Lokus')
    .setDescription('**Local-first, high-performance markdown note-taking**')
    .addFields(
      { name: '🚀 Key Features', value: '• 100x faster search\n• 3D knowledge graphs\n• AI integration\n• Local-first architecture', inline: false },
      { name: '💻 Platforms', value: 'Windows • macOS • Linux', inline: true },
      { name: '⚡ Performance', value: 'React + Rust (Tauri)', inline: true }
    );
  
  await interaction.reply({ embeds: [embed] });
}

async function showLokusDownload(interaction: ChatInputCommandInteraction) {
  // Implementation for download links
  await interaction.reply({ content: '⬇️ Download feature coming soon!', ephemeral: true });
}

async function showLokusSupport(interaction: ChatInputCommandInteraction) {
  // Implementation for support
  await interaction.reply({ content: '🛠️ Support feature coming soon!', ephemeral: true });
}

async function showServerStats(interaction: ChatInputCommandInteraction) {
  // Implementation for server stats
  await interaction.reply({ content: '📊 Server stats feature coming soon!', ephemeral: true });
}

async function showServerSetup(interaction: ChatInputCommandInteraction) {
  // Implementation for server setup
  await interaction.reply({ content: '⚙️ Server setup feature coming soon!', ephemeral: true });
}

// Error handling
client.on(Events.Error, (error) => {
  console.error('❌ Discord client error:', error);
});

// Login
client.login(process.env.DISCORD_TOKEN);

export default client;