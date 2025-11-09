# Lokus Discord Bot - Website Monitoring System

A comprehensive website monitoring and status system for the Lokus Discord bot with real-time alerts, uptime tracking, and performance analytics.

## Features

### 🔍 Real-time Monitoring
- **Automated Checks**: Configurable intervals (1-60 minutes)
- **Multi-protocol Support**: HTTP/HTTPS with SSL certificate validation
- **Response Time Tracking**: Detailed performance metrics with percentiles
- **Status Detection**: Intelligent up/down/degraded status determination
- **Concurrent Monitoring**: Monitor multiple websites simultaneously

### 📊 Comprehensive Analytics
- **Uptime Statistics**: Track uptime percentages across multiple time periods
- **Performance Metrics**: Response time analysis with P95/P99 percentiles
- **Incident Tracking**: Automatic incident detection and duration tracking
- **Historical Data**: Retain monitoring data for trend analysis
- **SSL Certificate Monitoring**: Track certificate expiry dates

### 🚨 Advanced Alerting
- **Real-time Alerts**: Instant notifications for downtime and recovery
- **Severity Levels**: Low, medium, high, and critical alert classifications
- **Channel Targeting**: Send alerts to specific Discord channels
- **Alert Deduplication**: Prevent spam with intelligent alert management
- **Escalation Support**: Automatic escalation for prolonged incidents

### 📋 Professional Dashboards
- **Status Dashboard**: Overview of all monitored services
- **Uptime Reports**: Detailed uptime analysis with trend data
- **Service Comparison**: Compare performance across multiple services
- **Visual Indicators**: Color-coded status with emoji representations

## Commands

### `/status` - Service Status Commands

#### `/status check [url] [timeout]`
Check the status of a specific website or view all monitored services.

**Options:**
- `url` (optional): URL to check. If omitted, shows all monitored services
- `timeout` (optional): Timeout in seconds (5-120, default: 30)

**Examples:**
```
/status check url:https://lokus.sh
/status check url:https://api.example.com timeout:60
/status check
```

#### `/status dashboard`
Display comprehensive status dashboard for all monitored services.

**Features:**
- Overall service health summary
- Individual service status with uptime percentages
- Performance metrics and incident counts
- Active alerts and monitoring service status

### `/uptime` - Uptime Analytics Commands

#### `/uptime service <service> [period]`
Show detailed uptime statistics for a specific service.

**Options:**
- `service` (required): Service name, ID, or URL fragment
- `period` (optional): Time period - 1h, 24h, 7d, 30d, 90d, all (default: 24h)

**Features:**
- Uptime percentage and downtime duration
- Response time statistics (average, P95, P99)
- Incident count and success rate
- Trend analysis and recent incidents

#### `/uptime summary [period]`
Show uptime summary for all monitored services.

**Features:**
- Overall statistics across all services
- Performance categories (excellent, good, poor, critical)
- Service rankings by uptime and response time

#### `/uptime compare [period]`
Compare uptime statistics between multiple services.

**Features:**
- Top performers ranking
- Response time comparison
- Incident analysis
- Summary statistics

### `/monitor` - Monitor Management Commands

#### `/monitor add <url> [options]`
Add a new website to monitor.

**Options:**
- `url` (required): URL to monitor
- `name` (optional): Friendly name for the service
- `interval` (optional): Check interval in minutes (1-60, default: 5)
- `timeout` (optional): Timeout in seconds (5-120, default: 30)
- `alert_channel` (optional): Discord channel for alerts

**Example:**
```
/monitor add url:https://lokus.sh name:"Lokus Website" interval:5 timeout:30 alert_channel:#alerts
```

#### `/monitor remove <service>`
Remove a website from monitoring.

**Options:**
- `service` (required): Service name, ID, or URL fragment

#### `/monitor list [detailed]`
List all monitored websites.

**Options:**
- `detailed` (optional): Show detailed information including configuration

#### `/monitor edit <service> [options]`
Edit monitoring configuration for an existing service.

**Options:**
- `service` (required): Service to edit
- `name` (optional): New service name
- `interval` (optional): New check interval
- `timeout` (optional): New timeout
- `enabled` (optional): Enable/disable monitoring

#### `/monitor test <service>`
Test a monitoring configuration immediately.

## Installation & Setup

### 1. Dependencies
The monitoring system requires the following packages (already included in package.json):
```json
{
  "axios": "^1.6.2",
  "node-cron": "^3.0.3",
  "uuid": "^9.0.1"
}
```

### 2. Database Schema
The system automatically creates the following database tables:
- `monitoring_configs` - Service configurations
- `monitoring_results` - Check results and metrics
- `monitoring_alerts` - Alert history
- `monitoring_incidents` - Incident tracking
- `performance_metrics` - Detailed performance data

### 3. Configuration
Add monitoring-specific channels to your bot configuration:
```typescript
export const config = {
  // ... other config
  channels: {
    status: 'CHANNEL_ID_FOR_STATUS_UPDATES',
    alerts: 'CHANNEL_ID_FOR_ALERTS'
  }
};
```

### 4. Permissions
The monitoring commands require the `Manage Channels` permission by default.

## Architecture

### Core Components

#### `MonitoringService`
- Primary service handling website checks
- SSL certificate validation
- Incident management
- Performance tracking

#### `MonitoringScheduler`
- Automated background checking
- Database maintenance
- Certificate expiry alerts
- Health monitoring

#### `MonitoringUtils`
- Utility functions for status calculation
- Embed generation
- Alert formatting
- Data analysis

### Database Design

#### Monitoring Configs
```sql
CREATE TABLE monitoring_configs (
  id TEXT PRIMARY KEY,
  url TEXT NOT NULL,
  name TEXT NOT NULL,
  interval_minutes INTEGER DEFAULT 5,
  timeout_seconds INTEGER DEFAULT 30,
  enabled BOOLEAN DEFAULT 1,
  expected_status INTEGER DEFAULT 200,
  keywords TEXT DEFAULT '[]',
  headers TEXT DEFAULT '{}',
  alert_channels TEXT DEFAULT '[]',
  notify_on_recovery BOOLEAN DEFAULT 1,
  notify_on_degradation BOOLEAN DEFAULT 1,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

#### Monitoring Results
```sql
CREATE TABLE monitoring_results (
  id TEXT PRIMARY KEY,
  config_id TEXT NOT NULL,
  status TEXT NOT NULL,
  response_time INTEGER NOT NULL,
  status_code INTEGER,
  error_message TEXT,
  certificate_expiry DATETIME,
  certificate_valid BOOLEAN,
  redirect_count INTEGER DEFAULT 0,
  timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

### Status Determination Logic

1. **UP**: HTTP 2xx/3xx status, response time normal, keywords found (if specified)
2. **DEGRADED**: Slow response time (>5s), unexpected status code, missing keywords
3. **DOWN**: HTTP 4xx/5xx status, connection timeout, DNS failure

### Alert Severity Levels

- **LOW**: Service recovery, minor performance issues
- **MEDIUM**: Performance degradation, elevated response times
- **HIGH**: Service downtime, major performance issues
- **CRITICAL**: Complete service failure, SSL certificate expired

## Scheduled Tasks

### Automatic Maintenance
- **Database Cleanup**: Daily at 2 AM - removes old monitoring data
- **Certificate Check**: Daily at 8 AM - checks SSL certificate expiry
- **Alert Cleanup**: Hourly - cleans up resolved alerts
- **Health Check**: Every 5 minutes - monitors system health
- **Weekly Reports**: Sundays at 9 AM - generates performance reports

### Performance Optimization
- **Metrics Cleanup**: Weekly - aggregates old performance data
- **Incident Resolution**: Automatic resolution of stale incidents
- **Database Optimization**: Regular maintenance for optimal performance

## API Integration

### Adding Custom Monitors
```typescript
import { MonitoringService } from './services/monitoringService';

const monitoringService = new MonitoringService();

// Add a new monitor
const configId = await monitoringService.addMonitor({
  url: 'https://api.example.com',
  name: 'Example API',
  interval: 5,
  timeout: 30,
  alertChannels: ['CHANNEL_ID'],
  expectedStatus: 200,
  keywords: ['success', 'healthy']
});
```

### Getting Uptime Statistics
```typescript
// Get 24-hour uptime stats
const stats = await monitoringService.getUptimeStats(configId, '24h');

console.log(`Uptime: ${stats.uptime}%`);
console.log(`Average Response Time: ${stats.averageResponseTime}ms`);
console.log(`Incidents: ${stats.incidents}`);
```

## Troubleshooting

### Common Issues

#### High Memory Usage
- Adjust data retention periods in scheduler configuration
- Implement more aggressive cleanup policies
- Monitor database size growth

#### False Positive Alerts
- Adjust timeout values for slow services
- Configure expected status codes
- Set appropriate keywords for content validation

#### Missing Alerts
- Verify channel permissions
- Check alert channel configuration
- Review Discord API rate limits

### Debug Commands
```typescript
// Test a specific monitor
await monitoringService.performCheck(config);

// Force maintenance tasks
await monitoringScheduler.runMaintenanceNow();

// Get service status
const status = monitoringService.getServiceStatus();
```

## Performance Considerations

### Monitoring Intervals
- **High Frequency (1-2 min)**: Critical services requiring immediate detection
- **Standard (5 min)**: Most production services
- **Low Frequency (15-30 min)**: Development or non-critical services

### Concurrent Limits
- Default: 10 concurrent checks
- Configurable per monitoring interval
- Automatic queuing for excess requests

### Database Optimization
- Automatic indexing on frequently queried columns
- Configurable data retention policies
- Background cleanup for optimal performance

## Security

### Input Validation
- URL format validation
- Timeout and interval bounds checking
- SQL injection prevention

### Access Control
- Permission-based command access
- Channel-specific alert delivery
- Configuration change auditing

### Data Privacy
- No sensitive data storage in monitoring results
- Configurable data retention periods
- Secure SSL certificate validation

## Contributing

### Adding New Features
1. Extend the `MonitoringConfig` interface for new options
2. Update the database schema as needed
3. Implement feature in `MonitoringService`
4. Add corresponding commands
5. Update documentation

### Custom Alert Types
1. Define new alert type in interfaces
2. Implement detection logic in `handleAlerts`
3. Add alert formatting in `MonitoringUtils`
4. Configure severity and escalation rules

## License

This monitoring system is part of the Lokus Discord Bot project and follows the same MIT license terms.