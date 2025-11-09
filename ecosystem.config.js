module.exports = {
  apps: [
    {
      name: 'lokus-discord-bot',
      script: 'dist/index.js',
      instances: 1,
      exec_mode: 'fork',
      watch: false,
      env: {
        NODE_ENV: 'development'
      },
      env_production: {
        NODE_ENV: 'production'
      },
      error_file: 'data/pm2-error.log',
      out_file: 'data/pm2-out.log',
      log_file: 'data/pm2-combined.log',
      time: true,
      restart_delay: 5000,
      max_restarts: 10,
      min_uptime: '10s',
      kill_timeout: 5000,
      listen_timeout: 8000,
      cron_restart: '0 4 * * *', // Restart daily at 4 AM
      exp_backoff_restart_delay: 100,
      merge_logs: true,
      autorestart: true,
      max_memory_restart: '500M'
    }
  ]
};