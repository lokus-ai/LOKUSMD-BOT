import { Client, GatewayIntentBits, Events, EmbedBuilder } from 'discord.js';
import dotenv from 'dotenv';

dotenv.config();

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
});

client.once(Events.ClientReady, () => {
  console.log(`✅ ${client.user?.tag} is ready!`);
  console.log('');
  console.log('🎯 Test these in Discord:');
  console.log('   .lokus ping');
  console.log('   @LokusMD (mention the bot)');
  console.log('   .lokus help');
  console.log('');
  
  client.user?.setActivity('.lokus help | Mention me!', { type: 3 });
});

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot) return;

  // Check if bot is mentioned
  if (message.mentions.has(client.user!)) {
    console.log(`👋 Mentioned by ${message.author.tag}`);
    
    const responses = [
      "Hi there! 👋 I'm the Lokus Discord bot!",
      "Hello! 🤖 Ready to help with your Lokus needs!",
      "Hey! 🎉 Try `.lokus help` to see what I can do!",
      "Greetings! ✨ Lokus bot at your service!",
      "Hi! 🚀 I'm here to help with your note-taking journey!"
    ];
    
    const randomResponse = responses[Math.floor(Math.random() * responses.length)];
    
    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('👋 Hello!')
      .setDescription(randomResponse)
      .addFields(
        { name: '💡 Quick Start', value: 'Try `.lokus help` for commands', inline: true },
        { name: '🔧 Test', value: 'Use `.lokus ping` to test', inline: true },
        { name: '📖 About', value: 'I help manage Lokus community!', inline: true }
      )
      .setFooter({ text: 'Lokus - Local-first note-taking' })
      .setTimestamp();
      
    await message.reply({ embeds: [embed] });
    return;
  }

  // Regular command handling
  if (!message.content.startsWith('.lokus ')) return;

  const args = message.content.slice(7).trim().split(/ +/);
  const command = args.shift()?.toLowerCase();

  console.log(`📞 Command: .lokus ${command} from ${message.author.tag}`);

  try {
    if (command === 'ping') {
      const embed = new EmbedBuilder()
        .setColor(0x00ff00)
        .setTitle('🏓 Lokus Pong!')
        .setDescription('Lokus Discord Bot is working perfectly!')
        .addFields(
          { name: '✅ Status', value: 'Online', inline: true },
          { name: '🤖 Bot', value: client.user?.tag || 'Unknown', inline: true },
          { name: '⚡ Latency', value: `${client.ws.ping}ms`, inline: true }
        )
        .setFooter({ text: 'Lokus Bot - Built for the community' })
        .setTimestamp();
        
      await message.reply({ embeds: [embed] });
    }

    else if (command === 'help') {
      const embed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle('🤖 Lokus Bot Commands')
        .setDescription('Available commands for Lokus Discord Bot:')
        .addFields(
          { name: '.lokus ping', value: 'Test bot connection', inline: false },
          { name: '.lokus help', value: 'Show this help message', inline: false },
          { name: '.lokus setup', value: 'Bot setup guide', inline: false },
          { name: '.lokus status', value: 'Bot and server status', inline: false },
          { name: '@LokusMD', value: 'Mention me for a friendly greeting!', inline: false }
        )
        .setFooter({ text: 'Use .lokus [command] to interact with the bot' })
        .setTimestamp();
        
      await message.reply({ embeds: [embed] });
    }

    else if (command === 'setup') {
      const embed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle('⚙️ Lokus Bot Setup')
        .setDescription('Welcome to Lokus Discord Bot setup!')
        .addFields(
          { name: '✅ Current Status', value: 'Bot is online and responding to commands', inline: false },
          { name: '🔧 Available Features', value: '• Prefix commands (.lokus)\n• Mention responses\n• Basic bot functionality\n• Ready for expansion', inline: false },
          { name: '📋 Next Steps', value: '1. Add GitHub integration\n2. Enable AI features\n3. Set up advanced commands', inline: false }
        )
        .setFooter({ text: 'Lokus - Local-first note-taking' })
        .setTimestamp();
        
      await message.reply({ embeds: [embed] });
    }

    else if (command === 'status') {
      const guild = message.guild;
      const embed = new EmbedBuilder()
        .setColor(0x00ff00)
        .setTitle('📊 Lokus Bot Status')
        .addFields(
          { name: '🤖 Bot', value: `${client.user?.tag}`, inline: true },
          { name: '📡 Ping', value: `${client.ws.ping}ms`, inline: true },
          { name: '🟢 Uptime', value: `${Math.floor(client.uptime! / 1000)}s`, inline: true },
          { name: '🏠 Server', value: `${guild?.name}`, inline: true },
          { name: '👥 Members', value: `${guild?.memberCount}`, inline: true },
          { name: '📅 Started', value: `<t:${Math.floor((Date.now() - client.uptime!) / 1000)}:R>`, inline: true }
        )
        .setTimestamp();
        
      await message.reply({ embeds: [embed] });
    }

    else {
      await message.reply(`❓ Unknown command: \`${command}\`\nTry \`.lokus help\` for available commands.`);
    }

  } catch (error) {
    console.error('❌ Command error:', error);
    await message.reply('❌ Something went wrong executing that command!');
  }
});

// Error handling
client.on(Events.Error, (error) => {
  console.error('❌ Discord client error:', error);
});

client.login(process.env.DISCORD_TOKEN);

export default client;