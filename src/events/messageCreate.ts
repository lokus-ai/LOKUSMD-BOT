import { Events, Message, ChannelType, PermissionFlagsBits } from 'discord.js';
import { ExtendedClient } from '../types';
import moderationService from '../services/moderationService';
import logger from '../utils/logger';
import { config } from '../utils/config';

export default {
  name: Events.MessageCreate,
  async execute(message: Message) {
    // Debug logging
    logger.info(`Message received: "${message.content}" from ${message.author.tag} in ${message.guild?.name}`);
    
    // Ignore bot messages and system messages
    if (message.author.bot || !message.guild) return;

    const client = message.client as ExtendedClient;
    const PREFIX = config.prefix;

    // Handle prefix commands
    if (message.content.startsWith(PREFIX)) {
      logger.info(`Processing prefix command: ${message.content}`);
      const args = message.content.slice(PREFIX.length).trim().split(/ +/);
      const commandName = args.shift()?.toLowerCase();
      logger.info(`Command name: ${commandName}, args: ${args.join(', ')}`);

      if (!commandName) return;

      // Find command (check both name and aliases)
      const command = client.commands?.get(commandName) || 
                    client.commands?.find(cmd => cmd.aliases && cmd.aliases.includes(commandName));

      if (!command) {
        // Suggest available commands for unknown commands
        if (['help', 'commands'].includes(commandName)) {
          await message.reply(`📚 Use \`/help\` for all commands or try: \`${PREFIX}ping\`, \`${PREFIX}ask\`, \`${PREFIX}download\`, \`${PREFIX}docs\``);
        }
        return;
      }

      try {
        // Convert to slash command format for compatibility
        const options = new Map();
        if (commandName === 'ask' && args.length > 0) {
          options.set('question', args.join(' '));
        } else if (commandName === 'analyze' && args.length > 0) {
          options.set('content', args.join(' '));
        }

        // Create mock interaction for prefix commands
        const mockInteraction = {
          user: message.author,
          guild: message.guild,
          channel: message.channel,
          member: message.member,
          client: message.client,
          options: {
            get: (name: string) => ({ value: options.get(name) }),
            getString: (name: string) => options.get(name) || null,
            getUser: (name: string) => null,
            getChannel: (name: string) => null,
            getRole: (name: string) => null,
            getBoolean: (name: string) => null,
            getInteger: (name: string) => null
          },
          reply: async (content: any) => {
            if (typeof content === 'string') {
              return await message.reply(content);
            }
            return await message.reply(content);
          },
          editReply: async (content: any) => {
            return await message.reply(content);
          },
          deferReply: async () => {
            await message.channel.sendTyping();
          },
          followUp: async (content: any) => {
            return await message.reply(content);
          },
          update: async (content: any) => {
            return await message.reply(content);
          }
        };

        // Execute command based on type
        if (commandName === 'ping') {
          logger.info('Executing ping command');
          await message.reply('🏓 Pong! Bot is responsive to prefix commands.');
        } else if (commandName === 'help') {
          await message.reply(`📚 **Lokus Bot Commands:**\n\n**Prefix Commands:**\n\`${PREFIX}ping\` - Test bot\n\`${PREFIX}ask <question>\` - Ask AI\n\`${PREFIX}setup\` - Server setup (Admin only)\n\`${PREFIX}finish\` - Complete setup (Admin only)\n\`${PREFIX}download\` - Get Lokus\n\`${PREFIX}docs\` - Documentation\n\n**Slash Commands:**\n\`/help\` - Full command list\n\`/analytics\` - Server stats (Admin only)`);
        } else if (commandName === 'ask') {
          if (args.length === 0) {
            await message.reply(`❓ Please provide a question! Example: \`${PREFIX}ask What is Lokus?\``);
            return;
          }
          
          // Use AI service for ask command
          const { AIService } = await import('../services/aiService');
          const aiService = new AIService();
          
          if (!aiService.isServiceEnabled()) {
            await message.reply('🤖 AI service is not available right now.');
            return;
          }

          await message.channel.sendTyping();
          try {
            const question = args.join(' ');
            const response = await aiService.askQuestion(question);
            await message.reply(`🤖 **AI Response:**\n${response}\n\n*Asked: ${question}*`);
          } catch (error) {
            logger.error('Error in ask command:', error);
            await message.reply('❌ Sorry, I encountered an error processing your question. The AI service might be temporarily unavailable.');
          }
        } else if (commandName === 'setup') {
          // Simple prefix-based setup command
          if (message.author.id !== '1049719035132133509') {
            await message.reply('❌ Only the server owner can run setup commands!');
            return;
          }
          
          if (!message.guild) {
            await message.reply('❌ This command can only be used in a server!');
            return;
          }

          await message.reply('🛠️ **Starting Lokus Server Setup...**\n\nThis will create:\n- Roles (Admin, Moderator, Member)\n- Categories and channels\n- Proper permissions\n\n*Setting up your server now...*');
          
          try {
            const { runSimpleSetup } = await import('../utils/simple-setup');
            await runSimpleSetup(message);
          } catch (error) {
            logger.error('Error in setup command:', error);
            await message.reply('❌ Setup failed. Make sure the bot has Administrator permissions and try again.');
          }
        } else if (commandName === 'finish') {
          // Quick finish setup command for remaining steps
          logger.info(`Finish command received from ${message.author.tag} (ID: ${message.author.id})`);
          
          if (message.author.id !== '1049719035132133509') {
            await message.reply('❌ Only the server owner can run setup commands!');
            return;
          }
          
          logger.info('User authorized for finish command, proceeding...');
          await message.reply('🎯 **Completing Lokus Server Setup...**\n\nFinishing the remaining setup steps...');
          
          try {
            logger.info('Importing finishSetup function...');
            const { finishSetup } = await import('../utils/simple-setup');
            logger.info('Executing finishSetup...');
            await finishSetup(message);
            logger.info('finishSetup completed successfully');
          } catch (error) {
            logger.error('Error in finish command:', error);
            await message.reply('❌ Finish command failed. Your server is mostly complete though!');
          }
        } else if (command.execute) {
          await command.execute(mockInteraction);
        }

        logger.info(`Prefix command executed: ${commandName} by ${message.author.tag}`);
      } catch (error) {
        logger.error(`Error executing prefix command ${commandName}:`, error);
        await message.reply('❌ There was an error executing that command.');
      }
      return;
    }

    // Handle @mentions
    if (message.mentions.has(client.user!)) {
      const content = message.content.replace(`<@${client.user!.id}>`, '').trim();
      if (content.length > 0) {
        try {
          const { AIService } = await import('../services/aiService');
          const aiService = new AIService();
          
          if (aiService.isServiceEnabled()) {
            await message.channel.sendTyping();
            const response = await aiService.askQuestion(content);
            await message.reply(`👋 ${response}`);
          } else {
            await message.reply(`👋 Hi! I'm the Lokus bot. Try \`${PREFIX}help\` for commands or \`/help\` for the full command list!`);
          }
        } catch (error) {
          await message.reply(`👋 Hi! I'm having trouble right now, but try \`${PREFIX}help\` for available commands!`);
        }
        return;
      }
    }

    try {
      // Check message against auto-moderation rules
      const violated = await moderationService.checkMessage(message);
      
      if (violated) {
        logger.debug('Auto-moderation violation detected', {
          userId: message.author.id,
          channelId: message.channel.id,
          guildId: message.guild.id,
          messageId: message.id,
          content: message.content.substring(0, 100)
        });
      }

    } catch (error) {
      logger.error('Error in message auto-moderation check', {
        error: error instanceof Error ? error.message : 'Unknown error',
        messageId: message.id,
        userId: message.author.id,
        guildId: message.guild?.id
      });
    }
  },
};