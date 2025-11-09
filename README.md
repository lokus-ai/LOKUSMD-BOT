# 🚀 LOKUSMD Enterprise Discord Bot

An **enterprise-grade Discord bot** designed to handle thousands of concurrent operations with professional community management features rivaling MEE6, Carl-bot, and Dyno combined.

## ✨ Enterprise Features

### 🛠️ **Core Setup System**
- **`!setup`** - Complete server rebuild without confirmations (2-3 minutes)
- **Real-time progress tracking** with visual progress bars
- **Intelligent cleanup** - removes existing setup before creating new
- **Sequential execution** - prevents race conditions and duplications

### 🎫 **Enterprise Ticket System**
- **Private ticket categories** with staff-only access
- **Custom templates** for different request types (Support, Bugs, Business)
- **Auto-assignment system** with workload balancing
- **Thread-based tickets** with proper permissions
- **Rate limiting** to prevent spam
- **GitHub integration** for automatic issue creation

### 🤖 **AI-Powered Auto-Moderation**
- **Context-aware content filtering** using OpenAI
- **Raid protection** with automatic lockdown
- **Ban evasion detection** using fingerprinting
- **Progressive punishment system** with appeals

### 📊 **Real-time Analytics**
- **Live server metrics** with auto-updating dashboards
- **Member engagement scoring** and activity heatmaps
- **Growth tracking** with retention analysis
- **Performance optimization** suggestions

### Admin Features
- 🎛️ **Channel Management** - Create channels with AI-generated descriptions
- 👑 **Role Management** - Automated role creation and permission setup
- 🛡️ **Security Features** - Content moderation, spam protection
- 📊 **Analytics** - Server statistics and member tracking

### Community Features
- 🎉 **Welcome System** - Automated welcome messages and role assignment
- 🎫 **Ticketing** - Multi-category support tickets
- 📝 **Documentation** - Integrated help and FAQ system
- 🌐 **Status Dashboard** - Real-time service status monitoring

## 📋 Prerequisites

- Node.js 18+ 
- Discord Bot Token
- GitHub Token (optional, for GitHub features)
- OpenAI API Key (optional, for AI features)

## 🔧 Local PC Setup (24/7 Hosting)

### Step 1: Install Dependencies
```bash
cd lokus-discord-bot
npm install
```

### Step 2: Environment Configuration
Copy `.env.example` to `.env` and configure:

```env
# Required
DISCORD_TOKEN=your_bot_token_here
DISCORD_CLIENT_ID=your_client_id_here  
GUILD_ID=your_guild_id_here

# Optional but recommended
GITHUB_TOKEN=your_github_token_here
GITHUB_REPO_OWNER=lokus-ai
GITHUB_REPO_NAME=Lokus-Web
OPENAI_API_KEY=your_openai_key_here

# URLs
WEBSITE_URL=https://lokus.dev
DOCS_URL=https://docs.lokus.dev

# Bot Configuration
BOT_PREFIX=!
LOG_LEVEL=info
NODE_ENV=production
```

### Step 3: Build and Run
```bash
# Development
npm run dev

# Production
npm run build
npm start
```

### Step 4: Auto-Restart Setup (Windows)
Create `start-bot.bat`:
```batch
@echo off
cd /d "C:\path\to\lokus-discord-bot"
:loop
node dist/index.js
echo Bot crashed, restarting in 5 seconds...
timeout /t 5
goto loop
```

### Step 5: Windows Service (Optional)
Install as Windows Service using PM2:
```bash
npm install -g pm2
npm install -g pm2-windows-service
pm2-service-install
pm2 start ecosystem.config.js
pm2 save
```

## 🌐 Domain Setup (bot.lokus.dev)

### Step 1: Subdomain Configuration
Add to your DNS settings:
```
bot.lokus.dev    A    your.pc.ip.address
```

### Step 2: Port Forwarding
Forward port 3000 on your router to the PC running the bot.

### Step 3: Express Web Dashboard (Optional)
The bot includes a web dashboard accessible at:
```
http://localhost:3000
https://bot.lokus.dev
```

## 🤖 Bot Commands

### General Commands
- `/ping` - Check bot latency
- `/help` - Show all commands
- `/download` - Get Lokus download links
- `/info` - Bot and server information

### GitHub Commands
- `/github issues` - View repository issues
- `/github prs` - View pull requests  
- `/github stats` - Repository statistics
- `/github releases` - Latest release info
- `/github search <query>` - Search issues

### AI Commands
- `/ask <question>` - Ask AI about Lokus
- `/analyze <code>` - Analyze code with AI
- `/summarize <text>` - Summarize content

### Admin Commands (Requires Administrator)
- `/setup server` - Complete server setup
- `/setup channels` - Create all channels
- `/setup roles` - Create all roles
- `/setup welcome` - Setup welcome system
- `/setup permissions` - Configure permissions

### Moderation Commands
- `/ticket create` - Create support ticket
- `/ticket close` - Close current ticket
- `/warn <user> <reason>` - Warn a user
- `/timeout <user> <duration>` - Timeout user
- `/ban <user> <reason>` - Ban user

### Status Commands
- `/status` - Website status check
- `/uptime` - Bot uptime information
- `/stats` - Server statistics

## 📊 Monitoring & Logs

### Log Files
- `data/error.log` - Error logs
- `data/combined.log` - All logs
- `data/bot.db` - SQLite database

### Health Checks
The bot exposes health endpoints:
- `GET /health` - Bot health status
- `GET /stats` - Server statistics API

### Monitoring Dashboard
Access the web dashboard at `http://localhost:3000` for:
- Bot status and uptime
- Server statistics
- Recent activity logs
- GitHub integration status
- Website monitoring dashboard

## 🛡️ Security Features

### Auto-Moderation
- Spam detection and prevention
- Toxic content filtering (with AI)
- Rate limiting and cooldowns
- Automatic warnings and timeouts

### Permission Management
- Role-based access control
- Channel-specific permissions
- Staff hierarchy enforcement
- Audit logging

### Content Filtering
- AI-powered content moderation
- Link scanning and validation
- File upload restrictions
- Anti-raid protection

## 🔄 Auto-Updates

### GitHub Webhook Integration
Configure webhooks to auto-update bot code:
```bash
# Create update script
cat > update-bot.sh << EOF
#!/bin/bash
cd /path/to/lokus-discord-bot
git pull origin main
npm install
npm run build
pm2 restart lokus-bot
EOF

chmod +x update-bot.sh
```

### Webhook URL
Setup GitHub webhook pointing to:
```
https://bot.lokus.dev/webhook/github
```

## 🐛 Troubleshooting

### Common Issues

**Bot not responding:**
1. Check token is correct
2. Verify bot has required permissions
3. Check logs in `data/error.log`

**Commands not appearing:**
1. Ensure bot has Application Commands permission
2. Re-deploy commands: `npm run deploy-commands`

**Database errors:**
1. Ensure `data/` directory exists
2. Check file permissions
3. Restart bot to recreate database

**Permission errors:**
1. Bot needs Administrator permission for setup commands
2. Check role hierarchy (bot role should be high)

### Support
- Create issue on GitHub
- Check `#bot-support` channel
- Contact administrators

## 📈 Performance

### Resource Usage
- **RAM**: ~50-100MB
- **CPU**: <5% on modern hardware
- **Disk**: <100MB (excluding logs)
- **Network**: Minimal (webhooks only)

### Scaling
For larger communities:
1. Enable database clustering
2. Use Redis for session management
3. Implement bot sharding
4. Setup load balancer

## 🔮 Future Features

### Planned Additions
- [ ] Voice channel auto-management
- [ ] Advanced analytics dashboard
- [ ] Plugin system for custom commands
- [ ] Integration with Lokus app APIs
- [ ] Advanced notification system
- [ ] Community events automation

### Plugin Development
The bot supports custom plugins in `/plugins` directory:
```javascript
// Example plugin
module.exports = {
  name: 'example',
  description: 'Example plugin',
  commands: [...],
  events: [...],
  init: (client) => { /* initialization */ }
};
```

## 📝 License

MIT License - see LICENSE file for details.

## 🤝 Contributing

1. Fork the repository
2. Create feature branch
3. Make changes
4. Test thoroughly
5. Submit pull request

---

**Lokus Bot v1.0.0** - Built with ❤️ for the Lokus community