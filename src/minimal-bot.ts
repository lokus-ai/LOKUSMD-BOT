import { Client, GatewayIntentBits, Events, REST, Routes, SlashCommandBuilder, ChatInputCommandInteraction, EmbedBuilder } from 'discord.js';
import dotenv from 'dotenv';

dotenv.config();

console.log('🚀 Starting Lokus Discord Bot...');

// Create client with minimal intents
const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

// Simple ping command
const pingCommand = {
  data: new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Check if bot is working'),
  
  async execute(interaction: ChatInputCommandInteraction) {
    await interaction.reply('🏓 Pong! Lokus bot is working!');
  }
};

// Simple setup command
const setupCommand = {
  data: new SlashCommandBuilder()
    .setName('setup')
    .setDescription('Quick setup guide for Lokus bot'),
  
  async execute(interaction: ChatInputCommandInteraction) {
    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('🎉 Lokus Bot Setup')
      .setDescription('Welcome to Lokus Discord Bot!')
      .addFields(
        { name: '✅ Bot Status', value: 'Online and ready!', inline: true },
        { name: '🔧 Next Steps', value: 'Enable Message Content Intent in Discord Developer Portal for full features', inline: false },
        { name: '📖 Documentation', value: '[Setup Guide](https://lokus.dev) • [GitHub](https://github.com/lokus-ai)', inline: false }
      )
      .setFooter({ text: 'Lokus - Local-first note-taking' })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  }
};

// Store commands
const commands = new Map();
commands.set('ping', pingCommand);
commands.set('setup', setupCommand);

// Bot ready event
client.once(Events.ClientReady, async () => {
  console.log(`✅ ${client.user?.tag} is online!`);
  
  // Set activity
  client.user?.setActivity('Lokus Community', { type: 3 });
  
  // Deploy commands
  const rest = new REST().setToken(process.env.DISCORD_TOKEN!);
  
  try {
    console.log('🔄 Deploying slash commands...');
    
    await rest.put(
      Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID!, process.env.GUILD_ID!),
      { body: [pingCommand.data.toJSON(), setupCommand.data.toJSON()] }
    );
    
    console.log('✅ Slash commands deployed!');
    console.log('');
    console.log('🎉 Bot is ready! Try these commands in Discord:');
    console.log('   /ping - Test if bot is working');
    console.log('   /setup - Quick setup guide');
    console.log('');
  } catch (error) {
    console.error('❌ Error deploying commands:', error);
  }
});

// Handle slash commands
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  
  const command = commands.get(interaction.commandName);
  if (!command) return;
  
  try {
    await command.execute(interaction);
    console.log(`✅ ${interaction.user.tag} used /${interaction.commandName}`);
  } catch (error) {
    console.error('❌ Command error:', error);
    
    const errorMsg = 'Something went wrong!';
    if (interaction.replied) {
      await interaction.followUp({ content: errorMsg, ephemeral: true });
    } else {
      await interaction.reply({ content: errorMsg, ephemeral: true });
    }
  }
});

// Validate environment
if (!process.env.DISCORD_TOKEN) {
  console.error('❌ DISCORD_TOKEN not found in .env file');
  process.exit(1);
}

if (!process.env.DISCORD_CLIENT_ID) {
  console.error('❌ DISCORD_CLIENT_ID not found in .env file');
  process.exit(1);
}

if (!process.env.GUILD_ID) {
  console.error('❌ GUILD_ID not found in .env file');
  process.exit(1);
}

// Login
client.login(process.env.DISCORD_TOKEN).catch((error) => {
  console.error('❌ Failed to login:', error);
  
  if (error.message.includes('Used disallowed intents')) {
    console.log('');
    console.log('🔧 FIX: Go to Discord Developer Portal:');
    console.log('   1. https://discord.com/developers/applications');
    console.log('   2. Select your application');
    console.log('   3. Go to Bot tab');
    console.log('   4. Enable "Server Members Intent"');
    console.log('   5. Enable "Message Content Intent"');
    console.log('   6. Save changes and restart bot');
    console.log('');
  }
  
  process.exit(1);
});

export default client;