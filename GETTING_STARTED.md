# 🚀 Getting Started with Lokus Discord Bot

## ✅ What You've Got

A **professional-grade Discord bot** with these amazing features:

### 🤖 **Core Features**
- ✅ **AI Integration** - ChatGPT-powered responses for Lokus questions
- ✅ **GitHub Integration** - Real-time repo monitoring, issues, PRs, releases
- ✅ **Website Monitoring** - 24/7 uptime monitoring with alerts
- ✅ **Auto-Moderation** - Spam protection, content filtering, automatic warnings
- ✅ **Ticketing System** - Professional support ticket management
- ✅ **Server Setup** - Complete automation of Discord server creation

### 🛠️ **Admin Features**
- 🎛️ **Complete Server Setup** - Run `/setup server` to create 20+ channels and 25+ roles automatically
- 👑 **Role Management** - Hierarchical role system with proper permissions
- 📊 **Advanced Analytics** - Server stats, member tracking, activity monitoring
- 🛡️ **Security System** - Anti-raid, content moderation, user management

## 🏃‍♂️ Quick Start (5 Minutes)

### Step 1: Install Dependencies
```bash
cd lokus-discord-bot
npm install
```

### Step 2: Configure Bot
```bash
# Copy example environment file
copy .env.example .env

# Edit .env with your tokens (get these from Discord Developer Portal)
notepad .env
```

### Step 3: Build & Start
```bash
# Build TypeScript
npm run build

# Start bot
npm start

# OR for development with auto-restart
npm run dev
```

### Step 4: Invite Bot to Server
1. Go to Discord Developer Portal
2. Create application → Add bot
3. Copy token to `.env`
4. Generate invite URL with Administrator permissions
5. Invite to your server

### Step 5: Complete Server Setup
Run this ONE command in Discord:
```
/setup server
```

**BOOM!** Your entire Lokus community server is now set up with:
- 📁 20+ organized channels
- 👑 25+ roles with proper hierarchy  
- 🎉 Welcome system with reaction roles
- 📜 Community guidelines
- 🎫 Ticket system
- 🤖 AI assistant ready to help users

## 🔑 Required Tokens

### Discord Bot Token (Required)
1. Go to https://discord.com/developers/applications
2. Create New Application → "Lokus Bot"
3. Bot tab → Add Bot → Copy Token
4. Add to `.env` as `DISCORD_TOKEN`

### GitHub Token (Recommended)
1. GitHub Settings → Developer settings → Personal access tokens
2. Generate new token with `repo` scope
3. Add to `.env` as `GITHUB_TOKEN`

### OpenAI API Key (Optional)
1. Get API key from https://platform.openai.com/api-keys
2. Add to `.env` as `OPENAI_API_KEY`

## 🖥️ 24/7 PC Hosting Setup

Since you have spare PCs, here's how to run it 24/7:

### Method 1: Simple Auto-Restart
Double-click `start-bot.bat` - it will:
- ✅ Auto-install dependencies
- ✅ Auto-build the project  
- ✅ Start the bot
- ✅ Auto-restart on crashes
- ✅ Show colorful status messages

### Method 2: Professional Setup (Recommended)
```bash
# Install PM2 (process manager)
npm install -g pm2

# Start bot with PM2
pm2 start ecosystem.config.js

# Save PM2 configuration
pm2 save

# Setup auto-start on Windows boot
pm2 startup
```

**Your bot will now run 24/7 and auto-restart if anything crashes!**

## 🌐 Domain Setup (bot.lokus.dev)

If you want a web dashboard at `bot.lokus.dev`:

1. **DNS Setup:** Point `bot.lokus.dev` to your PC's IP
2. **Port Forward:** Forward port 3000 to your PC
3. **Access Dashboard:** Visit `https://bot.lokus.dev` for:
   - Bot status and uptime
   - Server statistics  
   - GitHub integration status
   - Website monitoring dashboard

## 🎯 Essential Commands

### For Users:
```bash
/help                    # Show all commands
/ping                    # Check bot latency
/download               # Get Lokus download links
/ask <question>         # Ask AI about Lokus
/github issues          # View GitHub issues
/status                 # Website status check
/ticket create          # Create support ticket
```

### For Admins:
```bash
/setup server           # Complete server setup (AMAZING!)
/setup channels         # Create all channels
/setup roles           # Create all roles  
/setup welcome         # Setup welcome system
/mod warn <user>       # Warn a user
/mod timeout <user>    # Timeout user
/ticket setup          # Setup ticket system
```

## 🛡️ What Happens After Setup

Your server will have:

### 📁 **Organized Channels:**
- 🏠 Welcome & Info (welcome, announcements, rules)
- 💬 General Discussion (general, introductions, off-topic)
- 🛠️ Development & Support (bug-reports, tech-support)
- 👨‍💻 Contributors (dev chat, pull-requests)
- 🎨 Showcase (user-creations, templates)
- 🎙️ Voice Channels (study together, dev standup)

### 👑 **Role Hierarchy:**
- 🔴 **Admin Team** (Owner, Admin, Moderator)
- 🔵 **Developers** (Core Dev, Rust Dev, Frontend Dev)
- 🟢 **Community** (Beta Tester, Helper, Contributor)
- 🟡 **Users** (Pro User, Active User, New User)
- 🟣 **Special** (Sponsor, Content Creator)

### 🤖 **Smart Features:**
- ✅ Welcome messages with reaction roles
- ✅ AI-powered help responses
- ✅ GitHub repo monitoring
- ✅ Website uptime alerts
- ✅ Auto-moderation (spam, toxicity)
- ✅ Ticket system for support
- ✅ Analytics and stats

## 🆘 Troubleshooting

**Bot not starting?**
- Check `.env` file has correct tokens
- Make sure Node.js 18+ is installed
- Run `npm install` to install dependencies

**Commands not showing?**
- Bot needs "Administrator" permission
- Make sure bot role is high in server hierarchy
- Try `/help` to see available commands

**GitHub integration not working?**
- Add GitHub token to `.env`
- Make sure token has `repo` scope
- Set correct repo owner/name in `.env`

## 🎉 You're Ready!

Your Lokus Discord bot is now a **powerhouse** that can:
- 🤖 Answer questions with AI
- 🛠️ Manage your entire community
- 📊 Monitor your websites and GitHub
- 🎫 Handle support tickets professionally
- 🛡️ Keep your server safe with auto-moderation

**Just run `/setup server` and watch the magic happen!** ✨

Need help? The bot is designed to be self-explanatory, but feel free to check the detailed documentation in `README.md` and `deploy.md`.

---

**Welcome to the future of Discord community management!** 🚀