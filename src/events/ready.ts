import { Events, ActivityType } from 'discord.js';
import { ExtendedClient } from '../types';
import logger from '../utils/logger';
import database from '../utils/database';

export default {
  name: Events.ClientReady,
  once: true,
  async execute(client: ExtendedClient) {
    logger.info(`${client.user?.tag} is online and ready!`);
    
    // Set bot activity
    client.user?.setActivity({
      name: 'Lokus Community | /help',
      type: ActivityType.Watching,
    });

    // Log guild information
    const guild = client.guilds.cache.first();
    if (guild) {
      logger.info(`Connected to guild: ${guild.name} (${guild.id})`);
      logger.info(`Guild has ${guild.memberCount} members`);
    }

    // Update server stats in database
    try {
      if (guild) {
        const memberCount = guild.memberCount;
        const onlineCount = guild.members.cache.filter(member => 
          member.presence?.status === 'online'
        ).size;
        const channelCount = guild.channels.cache.size;
        const roleCount = guild.roles.cache.size;

        await database.updateServerStats({
          memberCount,
          onlineCount,
          channelCount,
          roleCount,
        });

        logger.info('Server stats updated in database');
      }
    } catch (error) {
      logger.error('Failed to update server stats:', error);
    }
  },
};