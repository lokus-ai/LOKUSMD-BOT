import axios, { AxiosResponse } from 'axios';
import * as tls from 'tls';
import { URL } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { 
  MonitoringConfig, 
  MonitoringResult, 
  MonitoringAlert, 
  MonitoringIncident,
  PerformanceMetrics,
  UptimeStats,
  StatusPageEntry
} from '../types';
import database from '../utils/database';
import { MonitoringUtils } from '../utils/monitoringUtils';
import logger from '../utils/logger';

/**
 * Enhanced monitoring service with comprehensive tracking and alerting
 */
export class MonitoringService {
  private monitoringIntervals: Map<string, NodeJS.Timeout> = new Map();
  private client: any;
  private activeIncidents: Map<string, MonitoringIncident> = new Map();

  constructor() {
    this.loadActiveIncidents();
  }

  setClient(client: any): void {
    this.client = client;
  }

  /**
   * Load active incidents from database on startup
   */
  private async loadActiveIncidents(): Promise<void> {
    try {
      const incidents = await database.getActiveIncidents();
      for (const incident of incidents) {
        this.activeIncidents.set(incident.config_id, {
          id: incident.id,
          configId: incident.config_id,
          startTime: new Date(incident.start_time),
          endTime: incident.end_time ? new Date(incident.end_time) : undefined,
          duration: incident.duration_minutes,
          status: incident.status,
          severity: incident.severity,
          affectedChecks: incident.affected_checks,
          errorMessages: JSON.parse(incident.error_messages || '[]'),
          recoveryMessage: incident.recovery_message,
          notificationsSent: incident.notifications_sent
        });
      }
      logger.info(`Loaded ${incidents.length} active incidents`);
    } catch (error) {
      logger.error('Failed to load active incidents:', error);
    }
  }

  /**
   * Add a new monitoring configuration
   */
  async addMonitor(config: Partial<MonitoringConfig>): Promise<string> {
    const id = uuidv4();
    const fullConfig: MonitoringConfig = {
      id,
      url: config.url!,
      name: config.name || this.extractServiceName(config.url!),
      interval: config.interval || 5,
      timeout: config.timeout || 30,
      enabled: config.enabled !== false,
      expectedStatus: config.expectedStatus || 200,
      keywords: config.keywords || [],
      headers: config.headers || {},
      alertChannels: config.alertChannels || [],
      notifyOnRecovery: config.notifyOnRecovery !== false,
      notifyOnDegradation: config.notifyOnDegradation !== false,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    await database.createMonitoringConfig(fullConfig);
    
    if (fullConfig.enabled) {
      await this.startMonitoring(id);
    }

    logger.info(`Added monitoring for ${fullConfig.name} (${fullConfig.url})`);
    return id;
  }

  /**
   * Remove monitoring configuration
   */
  async removeMonitor(id: string): Promise<void> {
    await this.stopMonitoring(id);
    await database.deleteMonitoringConfig(id);
    this.activeIncidents.delete(id);
    logger.info(`Removed monitoring configuration ${id}`);
  }

  /**
   * Update monitoring configuration
   */
  async updateMonitor(id: string, updates: Partial<MonitoringConfig>): Promise<void> {
    await database.updateMonitoringConfig(id, updates);
    
    // Restart monitoring if interval changed or if enabling/disabling
    if (updates.interval || updates.enabled !== undefined) {
      await this.stopMonitoring(id);
      if (updates.enabled !== false) {
        await this.startMonitoring(id);
      }
    }

    logger.info(`Updated monitoring configuration ${id}`);
  }

  /**
   * Start monitoring for a specific configuration
   */
  async startMonitoring(configId: string): Promise<void> {
    const config = await database.getMonitoringConfig(configId);
    if (!config || !config.enabled) return;

    // Stop existing monitoring if any
    this.stopMonitoring(configId);

    // Initial check
    await this.performCheck(config);

    // Schedule regular checks
    const interval = setInterval(async () => {
      try {
        await this.performCheck(config);
      } catch (error) {
        logger.error(`Error in scheduled check for ${config.name}:`, error);
      }
    }, config.interval_minutes * 60 * 1000);

    this.monitoringIntervals.set(configId, interval);
    logger.info(`Started monitoring ${config.name} with ${config.interval_minutes}min interval`);
  }

  /**
   * Stop monitoring for a specific configuration
   */
  stopMonitoring(configId: string): void {
    const interval = this.monitoringIntervals.get(configId);
    if (interval) {
      clearInterval(interval);
      this.monitoringIntervals.delete(configId);
      logger.info(`Stopped monitoring ${configId}`);
    }
  }

  /**
   * Start all enabled monitors
   */
  async startAllMonitoring(): Promise<void> {
    const configs = await database.getAllMonitoringConfigs();
    const enabledConfigs = configs.filter(c => c.enabled);
    
    for (const config of enabledConfigs) {
      await this.startMonitoring(config.id);
    }

    logger.info(`Started monitoring for ${enabledConfigs.length} services`);
  }

  /**
   * Stop all monitoring
   */
  stopAllMonitoring(): void {
    for (const [configId] of this.monitoringIntervals) {
      this.stopMonitoring(configId);
    }
    logger.info('Stopped all monitoring');
  }

  /**
   * Perform a single check for a monitoring configuration
   */
  async performCheck(config: MonitoringConfig): Promise<MonitoringResult> {
    const startTime = Date.now();
    const resultId = uuidv4();

    try {
      const response = await this.makeRequest(config);
      const responseTime = Date.now() - startTime;

      // Check SSL certificate if HTTPS
      let certificateExpiry: Date | undefined;
      let certificateValid = true;
      
      if (config.url.startsWith('https://')) {
        try {
          const certInfo = await this.checkSSLCertificate(config.url);
          certificateExpiry = certInfo.expiry;
          certificateValid = certInfo.valid;
        } catch (certError) {
          logger.warn(`SSL check failed for ${config.url}:`, certError);
        }
      }

      // Determine status
      let status: 'up' | 'down' | 'degraded' = 'up';
      
      if (response.status >= 400) {
        status = 'down';
      } else if (responseTime > 5000 || (config.expectedStatus && response.status !== config.expectedStatus)) {
        status = 'degraded';
      }

      // Check for keywords if specified
      if (config.keywords && config.keywords.length > 0 && status === 'up') {
        const hasKeywords = config.keywords.some(keyword => 
          response.data && response.data.toString().includes(keyword)
        );
        if (!hasKeywords) {
          status = 'degraded';
        }
      }

      const result: MonitoringResult = {
        id: resultId,
        configId: config.id,
        status,
        responseTime,
        statusCode: response.status,
        certificateExpiry,
        certificateValid,
        redirectCount: this.getRedirectCount(response),
        timestamp: new Date()
      };

      // Save result to database
      await database.saveMonitoringResult(result);

      // Save performance metrics
      await this.savePerformanceMetrics(config.id, responseTime, startTime);

      // Handle alerting and incident management
      await this.handleAlerts(config, result);

      return result;

    } catch (error: any) {
      const responseTime = Date.now() - startTime;
      
      const result: MonitoringResult = {
        id: resultId,
        configId: config.id,
        status: 'down',
        responseTime,
        errorMessage: error.message,
        timestamp: new Date()
      };

      await database.saveMonitoringResult(result);
      await this.handleAlerts(config, result);

      return result;
    }
  }

  /**
   * Make HTTP request with proper error handling
   */
  private async makeRequest(config: MonitoringConfig): Promise<AxiosResponse> {
    const headers = {
      'User-Agent': 'Lokus-Discord-Bot-Monitor/2.0.0',
      ...config.headers
    };

    return await axios.get(config.url, {
      timeout: config.timeout * 1000,
      headers,
      maxRedirects: 5,
      validateStatus: () => true, // Don't throw on 4xx/5xx
      responseType: 'text'
    });
  }

  /**
   * Check SSL certificate information
   */
  private async checkSSLCertificate(url: string): Promise<{ expiry: Date; valid: boolean }> {
    return new Promise((resolve, reject) => {
      const urlObj = new URL(url);
      const options = {
        host: urlObj.hostname,
        port: urlObj.port || 443,
        servername: urlObj.hostname
      };

      const socket = tls.connect(options, () => {
        const cert = socket.getPeerCertificate();
        const expiry = new Date(cert.valid_to);
        const now = new Date();
        const valid = expiry > now && new Date(cert.valid_from) <= now;
        
        socket.end();
        resolve({ expiry, valid });
      });

      socket.on('error', reject);
      socket.setTimeout(10000, () => {
        socket.destroy();
        reject(new Error('SSL check timeout'));
      });
    });
  }

  /**
   * Get redirect count from response
   */
  private getRedirectCount(response: AxiosResponse): number {
    return response.request?.res?.responseUrl !== response.config?.url ? 1 : 0;
  }

  /**
   * Save performance metrics
   */
  private async savePerformanceMetrics(configId: string, responseTime: number, startTime: number): Promise<void> {
    const metrics: PerformanceMetrics = {
      configId,
      responseTime,
      timestamp: new Date(),
      totalTime: responseTime
    };

    await database.savePerformanceMetrics(metrics);
  }

  /**
   * Handle alerts and incident management
   */
  private async handleAlerts(config: MonitoringConfig, result: MonitoringResult): Promise<void> {
    const previousResults = await database.getRecentMonitoringResults(config.id, 15);
    const activeIncident = this.activeIncidents.get(config.id);

    // Check for state changes
    const wasDown = previousResults.length > 0 && previousResults[0].status === 'down';
    const wasUp = previousResults.length > 0 && previousResults[0].status === 'up';
    const isDegraded = result.status === 'degraded';
    const isDown = result.status === 'down';
    const isUp = result.status === 'up';

    // Handle recovery
    if (isUp && (wasDown || activeIncident)) {
      await this.handleRecovery(config, result, activeIncident);
    }
    // Handle new downtime
    else if (isDown && !activeIncident) {
      await this.handleNewIncident(config, result, 'down');
    }
    // Handle degradation
    else if (isDegraded && !wasDown && config.notifyOnDegradation) {
      await this.handleDegradationAlert(config, result);
    }
    // Handle ongoing incident
    else if (activeIncident && (isDown || isDegraded)) {
      await this.updateIncident(activeIncident, result);
    }
  }

  /**
   * Handle service recovery
   */
  private async handleRecovery(config: MonitoringConfig, result: MonitoringResult, incident?: MonitoringIncident): Promise<void> {
    if (incident) {
      // Close incident
      const duration = Math.round((Date.now() - incident.startTime.getTime()) / 60000);
      await database.updateMonitoringIncident(incident.id, {
        end_time: new Date().toISOString(),
        duration_minutes: duration,
        status: 'resolved',
        recovery_message: `Service recovered with ${result.responseTime}ms response time`
      });

      this.activeIncidents.delete(config.id);
    }

    if (config.notifyOnRecovery && config.alertChannels.length > 0) {
      const alert: MonitoringAlert = {
        id: uuidv4(),
        configId: config.id,
        type: 'up',
        message: `${config.name} has recovered and is back online.`,
        severity: 'low',
        timestamp: new Date(),
        resolved: true,
        notificationsSent: 0,
        escalated: false
      };

      await database.saveMonitoringAlert(alert);
      await MonitoringUtils.sendAlert(this.client, alert, config, result);
    }

    logger.info(`${config.name} recovered after incident`);
  }

  /**
   * Handle new incident
   */
  private async handleNewIncident(config: MonitoringConfig, result: MonitoringResult, type: 'down' | 'degraded'): Promise<void> {
    const incidentId = uuidv4();
    const severity = this.determineSeverity(result, type);

    const incident: MonitoringIncident = {
      id: incidentId,
      configId: config.id,
      startTime: new Date(),
      status: 'ongoing',
      severity,
      affectedChecks: 1,
      errorMessages: result.errorMessage ? [result.errorMessage] : [],
      notificationsSent: 0
    };

    await database.saveMonitoringIncident(incident);
    this.activeIncidents.set(config.id, incident);

    // Send alert
    if (config.alertChannels.length > 0) {
      const alert: MonitoringAlert = {
        id: uuidv4(),
        configId: config.id,
        type,
        message: `${config.name} is ${type === 'down' ? 'down' : 'experiencing issues'}.`,
        severity,
        timestamp: new Date(),
        resolved: false,
        notificationsSent: 0,
        escalated: false
      };

      await database.saveMonitoringAlert(alert);
      await MonitoringUtils.sendAlert(this.client, alert, config, result);
    }

    logger.warn(`New ${type} incident for ${config.name}`);
  }

  /**
   * Handle degradation alert
   */
  private async handleDegradationAlert(config: MonitoringConfig, result: MonitoringResult): Promise<void> {
    if (config.alertChannels.length > 0) {
      const alert: MonitoringAlert = {
        id: uuidv4(),
        configId: config.id,
        type: 'degraded',
        message: `${config.name} is experiencing degraded performance (${result.responseTime}ms response time).`,
        severity: 'medium',
        timestamp: new Date(),
        resolved: false,
        notificationsSent: 0,
        escalated: false
      };

      await database.saveMonitoringAlert(alert);
      await MonitoringUtils.sendAlert(this.client, alert, config, result);
    }
  }

  /**
   * Update ongoing incident
   */
  private async updateIncident(incident: MonitoringIncident, result: MonitoringResult): Promise<void> {
    incident.affectedChecks++;
    
    if (result.errorMessage && !incident.errorMessages.includes(result.errorMessage)) {
      incident.errorMessages.push(result.errorMessage);
    }

    await database.updateMonitoringIncident(incident.id, {
      affected_checks: incident.affectedChecks,
      error_messages: JSON.stringify(incident.errorMessages)
    });
  }

  /**
   * Determine incident severity
   */
  private determineSeverity(result: MonitoringResult, type: 'down' | 'degraded'): 'low' | 'medium' | 'high' | 'critical' {
    if (type === 'down') {
      return result.statusCode && result.statusCode >= 500 ? 'critical' : 'high';
    }
    
    if (result.responseTime > 10000) return 'high';
    if (result.responseTime > 5000) return 'medium';
    return 'low';
  }

  /**
   * Extract service name from URL
   */
  private extractServiceName(url: string): string {
    try {
      const urlObj = new URL(url);
      return urlObj.hostname;
    } catch {
      return url;
    }
  }

  /**
   * Get all monitoring configurations
   */
  async getAllConfigs(): Promise<MonitoringConfig[]> {
    return await database.getAllMonitoringConfigs();
  }

  /**
   * Get monitoring configuration by ID
   */
  async getConfig(id: string): Promise<MonitoringConfig | null> {
    return await database.getMonitoringConfig(id);
  }

  /**
   * Get uptime statistics
   */
  async getUptimeStats(configId: string, period: '1h' | '24h' | '7d' | '30d' | '90d' | 'all'): Promise<UptimeStats> {
    return await database.calculateUptimeStats(configId, period);
  }

  /**
   * Get status page data
   */
  async getStatusPageData(): Promise<StatusPageEntry[]> {
    const configs = await this.getAllConfigs();
    const statusEntries: StatusPageEntry[] = [];

    for (const config of configs.filter(c => c.enabled)) {
      const recentResults = await database.getRecentMonitoringResults(config.id, 60);
      const stats = await this.getUptimeStats(config.id, '24h');
      
      const status = MonitoringUtils.determineServiceStatus(recentResults);
      const lastResult = recentResults[0];

      statusEntries.push({
        service: config.name,
        status,
        uptime: stats.uptime,
        responseTime: stats.averageResponseTime,
        lastUpdated: lastResult ? new Date(lastResult.timestamp) : new Date(),
        incidents: stats.incidents,
        description: this.getStatusDescription(status, lastResult)
      });
    }

    return statusEntries;
  }

  /**
   * Get status description
   */
  private getStatusDescription(status: string, lastResult?: any): string {
    switch (status) {
      case 'operational':
        return 'All systems operational';
      case 'degraded':
        return `Slower than usual response times (${lastResult?.response_time}ms)`;
      case 'partial-outage':
        return 'Some requests are failing';
      case 'major-outage':
        return 'Service is currently unavailable';
      default:
        return '';
    }
  }

  /**
   * Get active alerts
   */
  async getActiveAlerts(configId?: string): Promise<MonitoringAlert[]> {
    return await database.getActiveAlerts(configId);
  }

  /**
   * Check single URL immediately
   */
  async checkUrl(url: string, timeout: number = 30): Promise<MonitoringResult> {
    const tempConfig: MonitoringConfig = {
      id: 'temp',
      url,
      name: url,
      interval: 5,
      timeout,
      enabled: true,
      alertChannels: [],
      notifyOnRecovery: false,
      notifyOnDegradation: false,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    return await this.performCheck(tempConfig);
  }

  /**
   * Get monitoring service status
   */
  getServiceStatus(): {
    running: boolean;
    activeMonitors: number;
    activeIncidents: number;
    totalChecks: number;
  } {
    return {
      running: this.monitoringIntervals.size > 0,
      activeMonitors: this.monitoringIntervals.size,
      activeIncidents: this.activeIncidents.size,
      totalChecks: 0 // Could be implemented with a counter
    };
  }
}