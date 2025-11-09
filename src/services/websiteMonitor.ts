import axios from 'axios';
import cron from 'node-cron';
import { TextChannel, EmbedBuilder } from 'discord.js';
import { config } from '../utils/config';
import { WebsiteStatus } from '../types';
import database from '../utils/database';
import logger from '../utils/logger';

export class WebsiteMonitor {
  private monitoringJobs: Map<string, any> = new Map();
  private client: any;
  private websites: string[] = [config.websiteUrl, config.docsUrl];
  private isMonitoring: boolean = false;

  constructor() {
    // Will be set when bot is ready
  }

  setClient(client: any) {
    this.client = client;
  }

  async checkWebsiteStatus(url: string): Promise<WebsiteStatus> {
    const startTime = Date.now();
    
    try {
      const response = await axios.get(url, {
        timeout: 10000, // 10 seconds timeout
        headers: {
          'User-Agent': 'Lokus-Discord-Bot/1.0.0',
        },
      });

      const responseTime = Date.now() - startTime;
      const status: WebsiteStatus['status'] = response.status >= 200 && response.status < 400 
        ? 'online' 
        : response.status >= 400 && response.status < 500 
          ? 'degraded' 
          : 'offline';

      // Calculate uptime (simplified - could be more sophisticated)
      const previousStatus = await database.getLatestWebsiteStatus(url);
      let uptime = previousStatus?.uptime || 100;
      
      if (status === 'offline' && previousStatus?.status === 'online') {
        uptime = Math.max(0, uptime - 1);
      } else if (status === 'online' && previousStatus?.status !== 'online') {
        uptime = Math.min(100, uptime + 0.1);
      }

      const websiteStatus: WebsiteStatus = {
        url,
        status,
        responseTime,
        lastChecked: new Date(),
        uptime,
      };

      // Save to database
      await database.updateWebsiteStatus(url, status, responseTime, uptime);

      return websiteStatus;
    } catch (error: any) {
      const responseTime = Date.now() - startTime;
      
      const websiteStatus: WebsiteStatus = {
        url,
        status: 'offline',
        responseTime,
        lastChecked: new Date(),
        uptime: 0,
      };

      await database.updateWebsiteStatus(url, 'offline', responseTime, 0);
      logger.error(`Website ${url} is offline:`, error.message);

      return websiteStatus;
    }
  }

  async sendStatusAlert(websiteStatus: WebsiteStatus, previousStatus?: any): Promise<void> {
    if (!this.client || !config.channels.status) return;

    const statusChannel = this.client.channels.cache.get(config.channels.status) as TextChannel;
    if (!statusChannel) return;

    const isStatusChange = previousStatus && previousStatus.status !== websiteStatus.status;
    
    if (!isStatusChange && websiteStatus.status === 'online') return; // Don't spam for online status

    let color: number;
    let emoji: string;
    let title: string;

    switch (websiteStatus.status) {
      case 'online':
        color = 0x28a745; // Green
        emoji = '✅';
        title = 'Website Back Online';
        break;
      case 'degraded':
        color = 0xffc107; // Yellow
        emoji = '⚠️';
        title = 'Website Degraded Performance';
        break;
      case 'offline':
        color = 0xdc3545; // Red
        emoji = '🚨';
        title = 'Website Offline';
        break;
    }

    const embed = new EmbedBuilder()
      .setColor(color)
      .setTitle(`${emoji} ${title}`)
      .addFields(
        { name: '🌐 Website', value: websiteStatus.url, inline: true },
        { name: '📊 Status', value: websiteStatus.status.toUpperCase(), inline: true },
        { name: '⚡ Response Time', value: `${websiteStatus.responseTime}ms`, inline: true },
        { name: '📈 Uptime', value: `${websiteStatus.uptime.toFixed(2)}%`, inline: true },
        { name: '🕐 Last Checked', value: `<t:${Math.floor(websiteStatus.lastChecked.getTime() / 1000)}:R>`, inline: true }
      )
      .setTimestamp();

    if (isStatusChange) {
      embed.setDescription(`Status changed from **${previousStatus.status}** to **${websiteStatus.status}**`);
    }

    try {
      await statusChannel.send({ embeds: [embed] });
    } catch (error) {
      logger.error('Failed to send status alert:', error);
    }
  }

  startMonitoring(): void {
    if (this.isMonitoring) return;

    logger.info('Starting website monitoring...');
    this.isMonitoring = true;

    // Check every 5 minutes
    const job = cron.schedule('*/5 * * * *', async () => {
      for (const url of this.websites) {
        try {
          const previousStatus = await database.getLatestWebsiteStatus(url);
          const currentStatus = await this.checkWebsiteStatus(url);
          
          await this.sendStatusAlert(currentStatus, previousStatus);
          
          logger.info(`Checked ${url}: ${currentStatus.status} (${currentStatus.responseTime}ms)`);
        } catch (error) {
          logger.error(`Error monitoring ${url}:`, error);
        }
      }
    });

    this.monitoringJobs.set('main', job);
    
    // Initial check
    setTimeout(() => {
      this.websites.forEach(url => this.checkWebsiteStatus(url));
    }, 5000);

    logger.info(`Monitoring ${this.websites.length} websites`);
  }

  stopMonitoring(): void {
    if (!this.isMonitoring) return;

    logger.info('Stopping website monitoring...');
    this.monitoringJobs.forEach((job, key) => {
      job.destroy();
      this.monitoringJobs.delete(key);
    });

    this.isMonitoring = false;
  }

  async addWebsite(url: string): Promise<void> {
    if (!this.websites.includes(url)) {
      this.websites.push(url);
      logger.info(`Added website to monitoring: ${url}`);
    }
  }

  async removeWebsite(url: string): Promise<void> {
    const index = this.websites.indexOf(url);
    if (index > -1) {
      this.websites.splice(index, 1);
      logger.info(`Removed website from monitoring: ${url}`);
    }
  }

  async getAllWebsiteStatuses(): Promise<WebsiteStatus[]> {
    const statuses: WebsiteStatus[] = [];
    
    for (const url of this.websites) {
      const status = await this.checkWebsiteStatus(url);
      statuses.push(status);
    }

    return statuses;
  }

  getMonitoredWebsites(): string[] {
    return [...this.websites];
  }

  isServiceRunning(): boolean {
    return this.isMonitoring;
  }
}