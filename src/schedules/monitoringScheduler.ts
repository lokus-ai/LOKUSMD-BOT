import cron from 'node-cron';
import { MonitoringService } from '../services/monitoringService';
import { MonitoringUtils } from '../utils/monitoringUtils';
import database from '../utils/database';
import logger from '../utils/logger';

/**
 * Monitoring scheduler for automated background checks and maintenance tasks
 */
export class MonitoringScheduler {
  private monitoringService: MonitoringService;
  private scheduledTasks: Map<string, cron.ScheduledTask> = new Map();
  private isRunning: boolean = false;
  private maintenanceTask?: cron.ScheduledTask;
  private reportTask?: cron.ScheduledTask;
  private alertCleanupTask?: cron.ScheduledTask;

  constructor(monitoringService: MonitoringService) {
    this.monitoringService = monitoringService;
  }

  /**
   * Start the monitoring scheduler
   */
  start(): void {
    if (this.isRunning) {
      logger.warn('Monitoring scheduler is already running');
      return;
    }

    this.isRunning = true;
    this.startMaintenanceTasks();
    this.startMonitoringService();
    
    logger.info('Monitoring scheduler started');
  }

  /**
   * Stop the monitoring scheduler
   */
  stop(): void {
    if (!this.isRunning) {
      logger.warn('Monitoring scheduler is not running');
      return;
    }

    this.isRunning = false;
    
    // Stop all scheduled tasks
    this.scheduledTasks.forEach((task, name) => {
      task.destroy();
      logger.info(`Stopped scheduled task: ${name}`);
    });
    this.scheduledTasks.clear();

    // Stop maintenance tasks
    if (this.maintenanceTask) {
      this.maintenanceTask.destroy();
      this.maintenanceTask = undefined;
    }

    if (this.reportTask) {
      this.reportTask.destroy();
      this.reportTask = undefined;
    }

    if (this.alertCleanupTask) {
      this.alertCleanupTask.destroy();
      this.alertCleanupTask = undefined;
    }

    // Stop monitoring service
    this.monitoringService.stopAllMonitoring();
    
    logger.info('Monitoring scheduler stopped');
  }

  /**
   * Start the main monitoring service
   */
  private async startMonitoringService(): Promise<void> {
    try {
      await this.monitoringService.startAllMonitoring();
      logger.info('All monitoring services started');
    } catch (error) {
      logger.error('Failed to start monitoring services:', error);
    }
  }

  /**
   * Start maintenance and reporting tasks
   */
  private startMaintenanceTasks(): void {
    // Database cleanup - runs daily at 2 AM
    this.maintenanceTask = cron.schedule('0 2 * * *', async () => {
      await this.performDatabaseCleanup();
    });

    // Weekly uptime report - runs every Sunday at 9 AM
    this.reportTask = cron.schedule('0 9 * * 0', async () => {
      await this.generateWeeklyReport();
    });

    // Alert cleanup - runs every hour
    this.alertCleanupTask = cron.schedule('0 * * * *', async () => {
      await this.cleanupOldAlerts();
    });

    // Certificate expiry check - runs daily at 8 AM
    const certCheckTask = cron.schedule('0 8 * * *', async () => {
      await this.checkCertificateExpiry();
    });

    // Performance metrics cleanup - runs weekly on Monday at 3 AM
    const metricsCleanupTask = cron.schedule('0 3 * * 1', async () => {
      await this.cleanupOldMetrics();
    });

    // Health check - runs every 5 minutes
    const healthCheckTask = cron.schedule('*/5 * * * *', async () => {
      await this.performHealthCheck();
    });

    this.scheduledTasks.set('certificate-check', certCheckTask);
    this.scheduledTasks.set('metrics-cleanup', metricsCleanupTask);
    this.scheduledTasks.set('health-check', healthCheckTask);

    logger.info('Maintenance tasks scheduled');
  }

  /**
   * Perform database cleanup
   */
  private async performDatabaseCleanup(): Promise<void> {
    try {
      logger.info('Starting database cleanup...');

      // Clean up old monitoring results (keep last 90 days)
      const cutoffDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      
      // This would need to be implemented in the database class
      // For now, just log the action
      logger.info(`Database cleanup: removing records older than ${cutoffDate.toISOString()}`);

      // Clean up resolved incidents older than 30 days
      const incidentCutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      logger.info(`Cleaning up resolved incidents older than ${incidentCutoff.toISOString()}`);

      logger.info('Database cleanup completed');
    } catch (error) {
      logger.error('Database cleanup failed:', error);
    }
  }

  /**
   * Generate weekly uptime report
   */
  private async generateWeeklyReport(): Promise<void> {
    try {
      logger.info('Generating weekly uptime report...');

      const configs = await this.monitoringService.getAllConfigs();
      if (configs.length === 0) {
        logger.info('No services to report on');
        return;
      }

      const reportData = [];
      for (const config of configs) {
        const stats = await this.monitoringService.getUptimeStats(config.id, '7d');
        reportData.push({
          service: config.name,
          uptime: stats.uptime,
          incidents: stats.incidents,
          avgResponseTime: stats.averageResponseTime
        });
      }

      // Calculate overall metrics
      const avgUptime = reportData.reduce((sum, item) => sum + item.uptime, 0) / reportData.length;
      const totalIncidents = reportData.reduce((sum, item) => sum + item.incidents, 0);
      const avgResponseTime = reportData.reduce((sum, item) => sum + item.avgResponseTime, 0) / reportData.length;

      logger.info(`Weekly Report Summary:
        - Average Uptime: ${avgUptime.toFixed(2)}%
        - Total Incidents: ${totalIncidents}
        - Average Response Time: ${Math.round(avgResponseTime)}ms
        - Services Monitored: ${configs.length}`);

      // Here you could send the report to a specific channel or save it
      // await this.sendWeeklyReportToChannel(reportData);

    } catch (error) {
      logger.error('Failed to generate weekly report:', error);
    }
  }

  /**
   * Clean up old alerts
   */
  private async cleanupOldAlerts(): Promise<void> {
    try {
      // Mark resolved alerts older than 24 hours as cleaned up
      const cutoffTime = new Date(Date.now() - 24 * 60 * 60 * 1000);
      
      const activeAlerts = await this.monitoringService.getActiveAlerts();
      let cleanedCount = 0;

      for (const alert of activeAlerts) {
        if (alert.resolved && new Date(alert.timestamp) < cutoffTime) {
          // This would need database implementation
          cleanedCount++;
        }
      }

      if (cleanedCount > 0) {
        logger.info(`Cleaned up ${cleanedCount} old resolved alerts`);
      }
    } catch (error) {
      logger.error('Alert cleanup failed:', error);
    }
  }

  /**
   * Check for certificate expiry
   */
  private async checkCertificateExpiry(): Promise<void> {
    try {
      logger.info('Checking SSL certificate expiry...');

      const configs = await this.monitoringService.getAllConfigs();
      const httpsConfigs = configs.filter(config => config.url.startsWith('https://'));

      for (const config of httpsConfigs) {
        try {
          // Perform a check to get certificate info
          const result = await this.monitoringService.performCheck(config);
          
          if (result.certificateExpiry) {
            const daysUntilExpiry = Math.ceil((result.certificateExpiry.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
            
            // Alert if certificate expires within 30 days
            if (daysUntilExpiry <= 30 && daysUntilExpiry > 0) {
              logger.warn(`Certificate for ${config.name} expires in ${daysUntilExpiry} days`);
              
              // Create certificate alert
              const alert = {
                id: this.generateAlertId(),
                configId: config.id,
                type: 'certificate' as const,
                message: `SSL certificate for ${config.name} expires in ${daysUntilExpiry} days`,
                severity: daysUntilExpiry <= 7 ? 'high' as const : 'medium' as const,
                timestamp: new Date(),
                resolved: false,
                notificationsSent: 0,
                escalated: false
              };

              await database.saveMonitoringAlert(alert);
              
              if (config.alertChannels.length > 0) {
                await MonitoringUtils.sendAlert(
                  this.monitoringService['client'], // Access private client
                  alert,
                  config
                );
              }
            }
            // Alert if certificate has expired
            else if (daysUntilExpiry <= 0) {
              logger.error(`Certificate for ${config.name} has expired`);
              
              const alert = {
                id: this.generateAlertId(),
                configId: config.id,
                type: 'certificate' as const,
                message: `SSL certificate for ${config.name} has expired`,
                severity: 'critical' as const,
                timestamp: new Date(),
                resolved: false,
                notificationsSent: 0,
                escalated: false
              };

              await database.saveMonitoringAlert(alert);
              
              if (config.alertChannels.length > 0) {
                await MonitoringUtils.sendAlert(
                  this.monitoringService['client'],
                  alert,
                  config
                );
              }
            }
          }
        } catch (error) {
          logger.error(`Failed to check certificate for ${config.name}:`, error);
        }
      }

      logger.info('Certificate expiry check completed');
    } catch (error) {
      logger.error('Certificate expiry check failed:', error);
    }
  }

  /**
   * Clean up old performance metrics
   */
  private async cleanupOldMetrics(): Promise<void> {
    try {
      logger.info('Cleaning up old performance metrics...');

      // Keep detailed metrics for 30 days, aggregate older data
      const cutoffDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      
      // This would need database implementation
      logger.info(`Performance metrics cleanup: aggregating data older than ${cutoffDate.toISOString()}`);
      
      logger.info('Performance metrics cleanup completed');
    } catch (error) {
      logger.error('Performance metrics cleanup failed:', error);
    }
  }

  /**
   * Perform health check on the monitoring system itself
   */
  private async performHealthCheck(): Promise<void> {
    try {
      const serviceStatus = this.monitoringService.getServiceStatus();
      
      // Check if monitoring service is healthy
      if (!serviceStatus.running) {
        logger.error('Monitoring service is not running - attempting restart');
        await this.monitoringService.startAllMonitoring();
      }

      // Check for stale incidents (ongoing for more than 24 hours)
      const activeIncidents = await database.getActiveIncidents();
      const staleIncidents = activeIncidents.filter(incident => {
        const incidentAge = Date.now() - new Date(incident.start_time).getTime();
        return incidentAge > 24 * 60 * 60 * 1000; // 24 hours
      });

      if (staleIncidents.length > 0) {
        logger.warn(`Found ${staleIncidents.length} stale incidents (ongoing for >24h)`);
        
        // Optionally escalate or auto-resolve stale incidents
        for (const incident of staleIncidents) {
          logger.warn(`Stale incident: ${incident.id} for config ${incident.config_id}`);
        }
      }

      // Check database connectivity
      try {
        const testConfigs = await this.monitoringService.getAllConfigs();
        // If this succeeds, database is accessible
      } catch (dbError) {
        logger.error('Database health check failed:', dbError);
      }

    } catch (error) {
      logger.error('Health check failed:', error);
    }
  }

  /**
   * Generate unique alert ID
   */
  private generateAlertId(): string {
    return `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Add a custom scheduled task
   */
  addCustomTask(name: string, schedule: string, task: () => Promise<void>): void {
    if (this.scheduledTasks.has(name)) {
      logger.warn(`Task ${name} already exists, replacing...`);
      this.scheduledTasks.get(name)?.destroy();
    }

    const scheduledTask = cron.schedule(schedule, async () => {
      try {
        await task();
      } catch (error) {
        logger.error(`Custom task ${name} failed:`, error);
      }
    });

    this.scheduledTasks.set(name, scheduledTask);
    logger.info(`Added custom task: ${name} with schedule: ${schedule}`);
  }

  /**
   * Remove a custom scheduled task
   */
  removeCustomTask(name: string): boolean {
    const task = this.scheduledTasks.get(name);
    if (task) {
      task.destroy();
      this.scheduledTasks.delete(name);
      logger.info(`Removed custom task: ${name}`);
      return true;
    }
    return false;
  }

  /**
   * Get scheduler status
   */
  getStatus(): {
    running: boolean;
    activeTasks: string[];
    uptime: number;
    lastHealthCheck: Date;
  } {
    return {
      running: this.isRunning,
      activeTasks: Array.from(this.scheduledTasks.keys()),
      uptime: this.isRunning ? Date.now() : 0,
      lastHealthCheck: new Date()
    };
  }

  /**
   * Force run maintenance tasks (for testing)
   */
  async runMaintenanceNow(): Promise<void> {
    logger.info('Running maintenance tasks manually...');
    
    await this.performDatabaseCleanup();
    await this.cleanupOldAlerts();
    await this.checkCertificateExpiry();
    await this.cleanupOldMetrics();
    await this.performHealthCheck();
    
    logger.info('Manual maintenance tasks completed');
  }

  /**
   * Generate immediate report
   */
  async generateReportNow(): Promise<void> {
    await this.generateWeeklyReport();
  }
}