# Lokus Discord Bot Deployment Guide

## 🖥️ Local PC Deployment (24/7 Hosting)

Perfect for using your spare PC as a dedicated bot server!

### Prerequisites
- Windows 10/11 PC with stable internet
- Static IP or Dynamic DNS service
- Router access for port forwarding
- Node.js 18+ installed

### Step 1: Setup Bot on PC

1. **Clone the repository:**
```bash
git clone https://github.com/lokus-ai/Lokus-Web.git
cd Lokus-Web/lokus-discord-bot
npm install
```

2. **Configure environment:**
```bash
copy .env.example .env
# Edit .env file with your tokens
```

3. **Build the project:**
```bash
npm run build
```

### Step 2: Discord Bot Setup

1. **Create Discord Application:**
   - Go to https://discord.com/developers/applications
   - Click "New Application" → Name: "Lokus Bot"
   - Go to "Bot" tab → "Add Bot"
   - Copy the token to your .env file

2. **Set Bot Permissions:**
   - In Bot tab, enable these intents:
     - ✅ Server Members Intent
     - ✅ Message Content Intent
   - Go to OAuth2 → URL Generator
   - Scopes: `bot`, `applications.commands`
   - Permissions: `Administrator` (for setup)

3. **Invite Bot to Server:**
   - Use generated URL to invite bot
   - Make sure bot role is high in hierarchy

### Step 3: GitHub Integration

1. **Create GitHub Personal Access Token:**
   - Go to GitHub Settings → Developer settings → Personal access tokens
   - Generate new token (classic)
   - Scopes: `repo`, `read:org`, `read:user`
   - Add to .env as `GITHUB_TOKEN`

2. **Repository Configuration:**
   ```env
   GITHUB_REPO_OWNER=lokus-ai
   GITHUB_REPO_NAME=Lokus-Web
   ```

### Step 4: Network Configuration

#### Option A: Static IP + Domain
1. **Get static IP from ISP or use Dynamic DNS**
2. **Setup subdomain:**
   ```
   bot.lokus.dev    A    YOUR_STATIC_IP
   ```

3. **Port forwarding:**
   - Forward port 3000 → PC internal IP
   - Forward port 443 (if using HTTPS)

#### Option B: Tunnel Service (Easier)
Use ngrok or similar:
```bash
npm install -g ngrok
ngrok http 3000
# Use the generated URL as your webhook endpoint
```

### Step 5: Start the Bot

#### Development Mode:
```bash
npm run dev
```

#### Production Mode:
```bash
npm run build
npm start
```

#### Auto-restart with Batch File:
Double-click `start-bot.bat` for automatic restart on crashes.

#### PM2 Process Manager:
```bash
npm install -g pm2
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

### Step 6: Windows Service (Optional)

Install bot as Windows service for auto-start:

1. **Install PM2 Windows Service:**
```bash
npm install -g pm2-windows-service
pm2-service-install
pm2 start ecosystem.config.js --name lokus-bot
pm2 save
```

2. **Service will auto-start on Windows boot**

## 🌐 Web Dashboard Setup

The bot includes a web dashboard for monitoring:

### Features:
- Bot status and uptime
- Server statistics
- GitHub integration status
- Website monitoring
- Command usage analytics

### Access:
- Local: `http://localhost:3000`
- Public: `https://bot.lokus.dev`

## 🔧 Configuration Files

### Environment Variables (.env)
```env
# Required
DISCORD_TOKEN=your_bot_token
DISCORD_CLIENT_ID=your_client_id
GUILD_ID=your_server_id

# GitHub Integration
GITHUB_TOKEN=your_github_token
GITHUB_REPO_OWNER=lokus-ai
GITHUB_REPO_NAME=Lokus-Web

# AI Features (Optional)
OPENAI_API_KEY=your_openai_key

# URLs
WEBSITE_URL=https://lokus.dev
DOCS_URL=https://docs.lokus.dev

# Database
DATABASE_PATH=./data/bot.db

# Channels (Configure after setup)
LOGS_CHANNEL_ID=
ANNOUNCEMENTS_CHANNEL_ID=
GITHUB_CHANNEL_ID=
STATUS_CHANNEL_ID=

# Bot Config
BOT_PREFIX=!
LOG_LEVEL=info
NODE_ENV=production
```

### PM2 Configuration (ecosystem.config.js)
```javascript
module.exports = {
  apps: [{
    name: 'lokus-discord-bot',
    script: 'dist/index.js',
    instances: 1,
    autorestart: true,
    watch: false,
    max_memory_restart: '500M',
    cron_restart: '0 4 * * *', // Daily restart at 4 AM
    env: {
      NODE_ENV: 'production'
    }
  }]
};
```

## 📋 First-Time Setup Checklist

After bot is running:

1. **✅ Initial Server Setup:**
```bash
/setup server
```

2. **✅ Configure Channels:**
   - Update .env with created channel IDs
   - Restart bot to load new config

3. **✅ Test Features:**
```bash
/ping
/github stats
/ask What is Lokus?
```

4. **✅ Setup Ticket System:**
```bash
/ticket setup
```

5. **✅ Configure Monitoring:**
```bash
/status
```

## 🛡️ Security Considerations

### Network Security:
- Use strong firewall rules
- Only open necessary ports
- Consider VPN access for management
- Regular security updates

### Bot Security:
- Keep tokens secret
- Use environment variables
- Regular dependency updates
- Monitor bot logs

### Data Protection:
- Regular database backups
- Encrypt sensitive data
- GDPR compliance for user data
- Regular log rotation

## 📊 Monitoring & Maintenance

### Health Monitoring:
- Web dashboard: `http://localhost:3000/health`
- Log files in `data/` directory
- PM2 monitoring: `pm2 monit`

### Regular Maintenance:
```bash
# Update dependencies
npm update

# Clean logs
npm run clean-logs

# Backup database
cp data/bot.db backups/bot-$(date +%Y%m%d).db

# Update bot code
git pull origin main
npm install
npm run build
pm2 restart lokus-bot
```

### Log Management:
- Logs rotate automatically
- Error logs in `data/error.log`
- Combined logs in `data/combined.log`
- PM2 logs in `data/pm2-*.log`

## 🔄 Auto-Updates

Setup automatic updates from GitHub:

### Webhook Setup:
1. **Create webhook script** (`update-bot.sh`):
```bash
#!/bin/bash
cd /path/to/lokus-discord-bot
git pull origin main
npm install
npm run build
pm2 restart lokus-bot
```

2. **GitHub Webhook:**
   - Repository Settings → Webhooks
   - Payload URL: `https://bot.lokus.dev/webhook/update`
   - Events: `push` on `main` branch

## 🆘 Troubleshooting

### Common Issues:

**Bot not starting:**
- Check .env configuration
- Verify Node.js version (18+)
- Check file permissions

**Commands not working:**
- Verify bot permissions
- Check role hierarchy
- Redeploy slash commands

**GitHub integration failing:**
- Verify token permissions
- Check repository settings
- Confirm webhook configuration

**Database errors:**
- Check data/ directory permissions
- Verify SQLite installation
- Restart bot to recreate DB

### Get Help:
- Check logs: `pm2 logs lokus-bot`
- Bot status: `pm2 status`
- Discord: #bot-support channel
- GitHub Issues: Create detailed bug report

## 📈 Performance Optimization

### System Requirements:
- **Minimum:** 2GB RAM, dual-core CPU
- **Recommended:** 4GB RAM, quad-core CPU
- **Storage:** 1GB free space (for logs/database)

### Optimization Tips:
- Use SSD for faster database access
- Regular system maintenance
- Monitor resource usage
- Optimize log retention

### Scaling:
For larger communities (1000+ members):
- Consider dedicated server
- Implement database clustering
- Use Redis for caching
- Setup load balancer

---

**Ready to deploy? Run `start-bot.bat` and your Lokus Discord bot will be live 24/7!** 🚀