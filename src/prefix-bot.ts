import { Client, GatewayIntentBits, Events, EmbedBuilder } from 'discord.js';
import dotenv from 'dotenv';

dotenv.config();

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
});

client.once(Events.ClientReady, () => {
  console.log(`✅ ${client.user?.tag} is ready!`);
  console.log('');
  console.log('🎯 Test these commands in Discord:');
  console.log('   .lokus ping');
  console.log('   .lokus help');
  console.log('   .lokus setup');
  console.log('');
  
  client.user?.setActivity('.lokus help | Lokus Bot', { type: 3 });
});

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot) return;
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
          { name: '🚀 Latency', value: `${client.ws.ping}ms`, inline: true }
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
          { name: '.lokus status', value: 'Bot and server status', inline: false }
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
          { name: '🔧 Available Features', value: '• Prefix commands (.lokus)\n• Basic bot functionality\n• Ready for expansion', inline: false },
          { name: '📋 Next Steps', value: '1. Fix slash commands (re-invite bot)\n2. Add GitHub integration\n3. Enable AI features', inline: false }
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

client.login(process.env.DISCORD_TOKEN);

export default client;