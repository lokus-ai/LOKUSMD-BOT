import { Client, Collection, GatewayIntentBits, Events, REST, Routes } from 'discord.js';
import { readdirSync } from 'fs';
import { join } from 'path';
import dotenv from 'dotenv';

dotenv.config();

// Simple bot to get started quickly
class SimpleLokusBot {
  private client: Client;
  private commands: Collection<string, any>;

  constructor() {
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
      ],
    });

    this.commands = new Collection();
    this.loadCommands();
    this.setupEvents();
  }

  private loadCommands() {
    // Load simple commands
    try {
      const pingCommand = require('./commands/general/ping-simple').default;
      const helpCommand = require('./commands/general/help-simple').default;
      
      this.commands.set(pingCommand.data.name, pingCommand);
      this.commands.set(helpCommand.data.name, helpCommand);
      
      console.log('✅ Loaded commands: ping, help');
    } catch (error) {
      console.log('⚠️ Could not load some commands, but basic functionality will work');
    }
  }

  private setupEvents() {
    this.client.once(Events.ClientReady, async () => {
      console.log(`🤖 ${this.client.user?.tag} is online and ready!`);
      
      // Set bot activity
      this.client.user?.setActivity({
        name: 'Lokus Community | /help',
        type: 3, // ActivityType.Watching
      });

      // Deploy slash commands
      await this.deployCommands();
    });

    this.client.on(Events.InteractionCreate, async (interaction) => {
      if (!interaction.isChatInputCommand()) return;

      const command = this.commands.get(interaction.commandName);
      if (!command) return;

      try {
        await command.execute(interaction);
        console.log(`✅ Executed command: ${interaction.commandName}`);
      } catch (error) {
        console.error(`❌ Error executing command ${interaction.commandName}:`, error);
        
        const errorMessage = 'There was an error while executing this command!';
        if (interaction.replied || interaction.deferred) {
          await interaction.followUp({ content: errorMessage, ephemeral: true });
        } else {
          await interaction.reply({ content: errorMessage, ephemeral: true });
        }
      }
    });
  }

  private async deployCommands() {
    const commandData = Array.from(this.commands.values()).map(command => command.data.toJSON());
    
    const rest = new REST().setToken(process.env.DISCORD_TOKEN!);

    try {
      console.log('🔄 Deploying slash commands...');

      await rest.put(
        Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID!, process.env.GUILD_ID!),
        { body: commandData }
      );

      console.log('✅ Successfully deployed slash commands!');
    } catch (error) {
      console.error('❌ Error deploying commands:', error);
    }
  }

  async start() {
    try {
      console.log('🚀 Starting Lokus Discord Bot...');
      
      if (!process.env.DISCORD_TOKEN) {
        throw new Error('DISCORD_TOKEN not found in environment variables');
      }

      if (!process.env.DISCORD_CLIENT_ID) {
        throw new Error('DISCORD_CLIENT_ID not found in environment variables');
      }

      if (!process.env.GUILD_ID) {
        throw new Error('GUILD_ID not found in environment variables');
      }

      await this.client.login(process.env.DISCORD_TOKEN);
    } catch (error) {
      console.error('❌ Failed to start bot:', error);
      process.exit(1);
    }
  }
}

// Start the bot
const bot = new SimpleLokusBot();
bot.start().catch(console.error);

export default bot;