import { Client, GatewayIntentBits, Events, EmbedBuilder } from 'discord.js';
import dotenv from 'dotenv';

dotenv.config();

console.log('🚀 Starting Lokus Discord Bot...');
console.log('');

// Create client
const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages]
});

// Bot ready event
client.once(Events.ClientReady, () => {
  console.log(`✅ ${client.user?.tag} is online and ready!`);
  console.log('');
  console.log('🎯 Manual Command Setup Required:');
  console.log('   1. Go to your Discord server');
  console.log('   2. Type "/" to see available commands');
  console.log('   3. If no commands appear, check bot permissions');
  console.log('');
  console.log('🔧 If commands don\'t work:');
  console.log('   1. Make sure bot has "Administrator" permission');
  console.log('   2. Bot role should be high in server hierarchy');
  console.log('   3. Bot needs "applications.commands" scope');
  console.log('');
  
  // Set activity
  client.user?.setActivity('Lokus Community | Ready!', { type: 3 });
});

// Handle any interactions (if commands exist)
client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  
  console.log(`📞 Command received: /${interaction.commandName} from ${interaction.user.tag}`);
  
  try {
    if (interaction.commandName === 'ping') {
      const embed = new EmbedBuilder()
        .setColor(0x00ff00)
        .setTitle('🏓 Pong!')
        .setDescription('Lokus Discord Bot is working perfectly!')
        .addFields(
          { name: '✅ Status', value: 'Online', inline: true },
          { name: '🤖 Bot', value: client.user?.tag || 'Unknown', inline: true },
          { name: '🚀 Ready', value: 'Yes', inline: true }
        )
        .setFooter({ text: 'Lokus Bot - Built for the community' })
        .setTimestamp();
        
      await interaction.reply({ embeds: [embed] });
    }
    
    else if (interaction.commandName === 'setup') {
      const embed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle('🎉 Lokus Discord Bot Setup')
        .setDescription('Welcome to the Lokus community Discord bot!')
        .addFields(
          { name: '✅ Connection Status', value: 'Bot is online and working!', inline: false },
          { name: '🔧 Current Features', value: '• Basic bot functionality\n• Ready for expansion', inline: false },
          { name: '📋 Next Steps', value: '1. Enable intents in Developer Portal\n2. Add GitHub token for repo integration\n3. Add OpenAI key for AI features', inline: false },
          { name: '🌐 Links', value: '[Lokus Website](https://lokus.dev)\n[GitHub](https://github.com/lokus-ai)', inline: false }
        )
        .setThumbnail(client.user?.displayAvatarURL() || '')
        .setFooter({ text: 'Lokus - Local-first note-taking revolution' })
        .setTimestamp();
        
      await interaction.reply({ embeds: [embed] });
    }
    
    else {
      await interaction.reply({
        content: `❓ Unknown command: \`/${interaction.commandName}\`\nTry \`/ping\` or \`/setup\``,
        ephemeral: true
      });
    }
    
  } catch (error) {
    console.error('❌ Command error:', error);
    
    const errorMsg = 'Something went wrong executing that command!';
    if (interaction.replied) {
      await interaction.followUp({ content: errorMsg, ephemeral: true });
    } else {
      await interaction.reply({ content: errorMsg, ephemeral: true });
    }
  }
});

// Handle message events (for basic functionality)
client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot) return;

  // Simple prefix commands as backup
  if (message.content === '!ping') {
    message.reply('🏓 Pong! Bot is working! Try `/ping` for a better response.');
  }

  if (message.content === '!help') {
    message.reply('🤖 Lokus Bot is online! Try these commands:\n• `/ping` - Test bot\n• `/setup` - Setup guide\n• `!purge` - Delete all roles and channels');
  }

  // PURGE COMMAND - Deletes everything
  if (message.content === '!purge') {
    if (!message.member?.permissions.has('Administrator')) {
      return message.reply('❌ You need Administrator permission to use this command!');
    }

    const guild = message.guild;
    if (!guild) return;

    await message.reply('🔥 **PURGING ALL ROLES AND CHANNELS...**\nThis will take a minute...');

    let deletedChannels = 0;
    let deletedRoles = 0;

    try {
      // Delete all channels
      const channels = guild.channels.cache.filter(c => c.deletable && c.id !== message.channel.id);
      for (const [id, channel] of channels) {
        try {
          await channel.delete();
          deletedChannels++;
          await new Promise(r => setTimeout(r, 1000));
        } catch (e) {}
      }

      // Delete all roles
      const roles = guild.roles.cache.filter(r => r.id !== guild.id && !r.managed && r.editable);
      for (const [id, role] of roles) {
        try {
          await role.delete();
          deletedRoles++;
          await new Promise(r => setTimeout(r, 1000));
        } catch (e) {}
      }

      await message.channel.send(`✅ **PURGE COMPLETE!**\n🗑️ Deleted ${deletedChannels} channels\n🗑️ Deleted ${deletedRoles} roles`);

    } catch (error) {
      await message.channel.send(`❌ Error during purge: ${error.message}`);
    }
  }
});

// Error handling
client.on(Events.Error, (error) => {
  console.error('❌ Discord client error:', error);
});

// Validate environment
if (!process.env.DISCORD_TOKEN) {
  console.error('❌ DISCORD_TOKEN not found in .env file');
  process.exit(1);
}

console.log('🔑 Token found, attempting login...');

// Login
client.login(process.env.DISCORD_TOKEN).then(() => {
  console.log('🔐 Login successful!');
}).catch((error) => {
  console.error('❌ Failed to login:', error);
  
  if (error.message.includes('Used disallowed intents')) {
    console.log('');
    console.log('🔧 INTENT ERROR - Fix in Discord Developer Portal:');
    console.log('   1. https://discord.com/developers/applications');
    console.log('   2. Select your application');
    console.log('   3. Go to Bot tab');
    console.log('   4. Enable "Server Members Intent"');
    console.log('   5. Enable "Message Content Intent"');
    console.log('   6. Save and restart bot');
  }
  
  if (error.message.includes('An invalid token was provided')) {
    console.log('');
    console.log('🔧 TOKEN ERROR - Check your .env file:');
    console.log('   1. Make sure DISCORD_TOKEN is correct');
    console.log('   2. Get token from Bot tab in Developer Portal');
    console.log('   3. Token should start with "MT" or similar');
  }
  
  process.exit(1);
});

export default client;