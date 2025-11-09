import { Collection, Client, REST, Routes } from 'discord.js';
import { readdirSync } from 'fs';
import { join } from 'path';
import { Command, ExtendedClient } from '../types';
import { config } from '../utils/config';
import logger from '../utils/logger';

export class CommandHandler {
  private client: ExtendedClient;
  private commands: Collection<string, Command>;

  constructor(client: ExtendedClient) {
    this.client = client;
    this.commands = new Collection();
    this.client.commands = this.commands;
  }

  async loadCommands(): Promise<void> {
    const commandsPath = join(__dirname, '..', 'commands');
    const commandFolders = readdirSync(commandsPath);

    for (const folder of commandFolders) {
      const folderPath = join(commandsPath, folder);
      const commandFiles = readdirSync(folderPath).filter(file => 
        file.endsWith('.ts') || file.endsWith('.js')
      );

      for (const file of commandFiles) {
        const filePath = join(folderPath, file);
        try {
          const command = require(filePath).default || require(filePath);
          
          if ('data' in command && 'execute' in command) {
            this.commands.set(command.data.name, command);
            logger.info(`Loaded command: ${command.data.name}`);
          } else {
            logger.warn(`Command ${filePath} is missing required "data" or "execute" property`);
          }
        } catch (error) {
          logger.error(`Error loading command ${filePath}:`, error);
        }
      }
    }
  }

  async deployCommands(): Promise<void> {
    const commandData = this.commands.map(command => command.data.toJSON());
    
    const rest = new REST().setToken(config.token);

    try {
      logger.info('Started refreshing application (/) commands.');

      await rest.put(
        Routes.applicationGuildCommands(config.clientId, config.guildId),
        { body: commandData }
      );

      logger.info('Successfully reloaded application (/) commands.');
    } catch (error) {
      logger.error('Error deploying commands:', error);
    }
  }

  handleCooldowns(commandName: string, userId: string): boolean {
    if (!this.client.cooldowns) {
      this.client.cooldowns = new Collection();
    }

    const { cooldowns } = this.client;
    const command = this.commands.get(commandName);

    if (!command?.cooldown) return false;

    if (!cooldowns.has(commandName)) {
      cooldowns.set(commandName, new Collection());
    }

    const now = Date.now();
    const timestamps = cooldowns.get(commandName)!;
    const cooldownAmount = (command.cooldown || 3) * 1000;

    if (timestamps.has(userId)) {
      const expirationTime = timestamps.get(userId)! + cooldownAmount;

      if (now < expirationTime) {
        const timeLeft = (expirationTime - now) / 1000;
        return timeLeft > 0;
      }
    }

    timestamps.set(userId, now);
    setTimeout(() => timestamps.delete(userId), cooldownAmount);

    return false;
  }
}