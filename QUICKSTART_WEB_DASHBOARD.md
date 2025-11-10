# Quick Start - LOKUSMD Web Dashboard

Get your web dashboard up and running in 5 minutes!

## Prerequisites Check

Before starting, ensure you have:
- ✅ Node.js v18+ installed
- ✅ PostgreSQL running
- ✅ Redis running
- ✅ Discord Bot configured

## Step 1: Install Dependencies (1 minute)

```bash
npm install
```

## Step 2: Configure Environment (2 minutes)

Edit your `.env` file and update these critical settings:

```env
# Generate secure secrets (run these commands):
# node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"

WEB_JWT_SECRET=paste_generated_secret_here
WEB_SESSION_SECRET=paste_another_secret_here

# Add your Discord ID (right-click your profile in Discord → Copy ID)
ADMIN_DISCORD_IDS=your_discord_id_here

# Database credentials (if different from defaults)
POSTGRES_PASSWORD=your_postgres_password

# Port (default is 3000)
WEB_PORT=3000
```

## Step 3: Build the Project (1 minute)

```bash
npm run build
```

## Step 4: Start the Dashboard (30 seconds)

```bash
node dist/web/standalone.js
```

Or with PM2:
```bash
pm2 start dist/web/standalone.js --name lokusmd-dashboard
```

## Step 5: Access the Dashboard (30 seconds)

Open your browser and go to:
```
http://localhost:3000
```

Login with your Discord ID (the one you added to ADMIN_DISCORD_IDS)

## That's It!

You should now see the dashboard with:
- 📊 Server statistics
- 📈 Interactive charts
- 🎫 Ticket management
- 👥 User management
- ⚙️ Configuration panel

---

## Troubleshooting

### Can't connect to dashboard
```bash
# Check if server is running
netstat -an | grep 3000

# Check logs
pm2 logs lokusmd-dashboard
```

### Can't login
1. Verify your Discord ID is in `.env` under `ADMIN_DISCORD_IDS`
2. Make sure JWT secrets are set
3. Check Redis is running: `redis-cli ping` (should return "PONG")

### Dashboard loads but no data
1. Check PostgreSQL is running: `psql -h localhost -U postgres -d lokusmd_bot`
2. Verify database tables exist
3. Run migrations if needed

### Port 3000 already in use
Change `WEB_PORT` in `.env` to another port (e.g., 8080)

---

## Next Steps

1. **Invite team members:** Add their Discord IDs to `.env`
2. **Configure permissions:** Set up moderator roles
3. **Explore features:** Check out all dashboard sections
4. **Read documentation:** See `docs/WEB_DASHBOARD_README.md`

---

## Quick Commands

```bash
# Start dashboard
npm start

# Start in development mode
npm run dev

# View logs (if using PM2)
pm2 logs lokusmd-dashboard

# Restart dashboard
pm2 restart lokusmd-dashboard

# Stop dashboard
pm2 stop lokusmd-dashboard
```

---

## Getting Help

- 📖 Full Documentation: `docs/WEB_DASHBOARD_README.md`
- 🔧 API Reference: `docs/API_REFERENCE.md`
- 📝 Completion Report: `AGENT_9_COMPLETION_REPORT.md`

---

**Enjoy your LOKUSMD Dashboard!** 🚀
