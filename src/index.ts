import { Client, Collection, GatewayIntentBits } from 'discord.js';
import { ExtendedClient } from './types';
import { config, validateConfig } from './utils/config';
import { CommandHandler } from './handlers/commandHandler';
import { EventHandler } from './handlers/eventHandler';
import logger from './utils/logger';

// Services
import { GitHubService } from './services/githubService';
import { WebsiteMonitor } from './services/websiteMonitor';
import { MonitoringService } from './services/monitoringService';
import { MonitoringScheduler } from './schedules/monitoringScheduler';
import { AIService } from './services/aiService';
import { AnalyticsService } from './services/analyticsService';
import { CommunityService } from './services/communityService';
import { ConfigService } from './services/configService';
import { TicketService } from './services/ticketService';
import { ModerationService } from './services/moderationService';

class LokusBot {
  private client: ExtendedClient;
  private commandHandler: CommandHandler;
  private eventHandler: EventHandler;
  private githubService?: GitHubService;
  private websiteMonitor?: WebsiteMonitor;
  private monitoringService: MonitoringService;
  private monitoringScheduler: MonitoringScheduler;
  private aiService?: AIService;
  private analyticsService: AnalyticsService;
  private communityService: CommunityService;
  private configService: ConfigService;
  private ticketService: TicketService;
  private moderationService: ModerationService;

  constructor() {
    // Initialize Discord client
    this.client = new Client({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildModeration,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildPresences,
      ],
    }) as ExtendedClient;

    // Initialize collections
    this.client.commands = new Collection();
    this.client.cooldowns = new Collection();

    // Initialize handlers
    this.commandHandler = new CommandHandler(this.client);
    this.eventHandler = new EventHandler(this.client);

    // Initialize services
    if (config.githubToken) {
      this.githubService = new GitHubService();
    }
    
    this.websiteMonitor = new WebsiteMonitor();
    this.monitoringService = new MonitoringService();
    this.monitoringScheduler = new MonitoringScheduler(this.monitoringService);
    
    if (config.openaiApiKey) {
      this.aiService = new AIService();
    }
    
    // Initialize new services
    this.analyticsService = new AnalyticsService();
    this.communityService = new CommunityService();
    this.configService = new ConfigService();
    this.ticketService = new TicketService();
    this.moderationService = new ModerationService();
  }

  async start(): Promise<void> {
    try {
      // Validate configuration
      if (!validateConfig()) {
        process.exit(1);
      }

      logger.info('Starting Lokus Discord Bot...');

      // Load commands and events
      await this.commandHandler.loadCommands();
      this.eventHandler.loadEvents();

      // Deploy commands to Discord (skip for now due to permissions)
      // await this.commandHandler.deployCommands();

      // Login to Discord
      await this.client.login(config.token);

      // Start services after bot is ready
      this.client.once('ready', () => {
        this.startServices();
      });

    } catch (error) {
      logger.error('Failed to start bot:', error);
      process.exit(1);
    }
  }

  private startServices(): void {
    // Set client for services
    this.websiteMonitor?.setClient(this.client);
    this.monitoringService.setClient(this.client);
    this.analyticsService.setClient(this.client);
    this.communityService.setClient(this.client);
    this.ticketService.setClient(this.client);
    this.moderationService.setClient(this.client);

    // Start GitHub monitoring
    if (this.githubService) {
      logger.info('Starting GitHub monitoring service...');
      // GitHub service will be started via webhooks or polling
    }

    // Start legacy website monitoring (for backward compatibility)
    if (this.websiteMonitor) {
      logger.info('Starting legacy website monitoring service...');
      this.websiteMonitor.startMonitoring();
    }

    // Start enhanced monitoring service
    logger.info('Starting enhanced monitoring service...');
    this.monitoringScheduler.start();

    logger.info('All services started successfully');
  }

  async shutdown(): Promise<void> {
    logger.info('Shutting down Lokus Bot...');
    
    // Stop monitoring services
    if (this.websiteMonitor) {
      this.websiteMonitor.stopMonitoring();
    }
    
    this.monitoringScheduler.stop();

    this.client.destroy();
    process.exit(0);
  }
}

// Create and start bot instance
const bot = new LokusBot();

// Graceful shutdown handlers
process.on('SIGINT', () => bot.shutdown());
process.on('SIGTERM', () => bot.shutdown());
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Start the bot
bot.start().catch((error) => {
  logger.error('Failed to start bot:', error);
  process.exit(1);
});

export default bot;