import { Events, Interaction } from 'discord.js';
import { ExtendedClient } from '../types';
import logger from '../utils/logger';

export default {
  name: Events.InteractionCreate,
  async execute(interaction: Interaction) {
    if (!interaction.isChatInputCommand()) return;

    const client = interaction.client as ExtendedClient;
    const command = client.commands.get(interaction.commandName);

    if (!command) {
      logger.warn(`Unknown command: ${interaction.commandName}`);
      return;
    }

    // Handle cooldowns
    const commandHandler = require('../handlers/commandHandler');
    if (commandHandler && typeof commandHandler.handleCooldowns === 'function') {
      const timeLeft = commandHandler.handleCooldowns(interaction.commandName, interaction.user.id);
      if (timeLeft) {
        await interaction.reply({
          content: `Please wait ${timeLeft.toFixed(1)} more seconds before using this command again.`,
          ephemeral: true,
        });
        return;
      }
    }

    try {
      await command.execute(interaction);
      logger.info(`Executed command: ${interaction.commandName} by ${interaction.user.tag}`);
    } catch (error) {
      logger.error(`Error executing command ${interaction.commandName}:`, error);

      const errorMessage = 'There was an error while executing this command!';
      
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ content: errorMessage, ephemeral: true });
      } else {
        await interaction.reply({ content: errorMessage, ephemeral: true });
      }
    }
  },
};