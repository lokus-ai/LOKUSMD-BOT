import { Client } from 'discord.js';
import { readdirSync } from 'fs';
import { join } from 'path';
import logger from '../utils/logger';

export class EventHandler {
  private client: Client;

  constructor(client: Client) {
    this.client = client;
  }

  loadEvents(): void {
    const eventsPath = join(__dirname, '..', 'events');
    const eventFiles = readdirSync(eventsPath).filter(file => 
      file.endsWith('.ts') || file.endsWith('.js')
    );

    for (const file of eventFiles) {
      const filePath = join(eventsPath, file);
      
      try {
        const event = require(filePath).default || require(filePath);
        
        if (event.once) {
          this.client.once(event.name, (...args) => event.execute(...args));
        } else {
          this.client.on(event.name, (...args) => event.execute(...args));
        }
        
        logger.info(`Loaded event: ${event.name}`);
      } catch (error) {
        logger.error(`Error loading event ${filePath}:`, error);
      }
    }
  }
}