#!/bin/bash

# Navigate to bot directory
cd "/Users/pratham/Programming/Lokud Dir/LOKUSMD-BOT"

# Register slash commands
echo "🔄 Registering slash commands..."
node register-commands.js

# Start the bot
echo ""
echo "🚀 Starting bot..."
npx tsx src/enhanced-bot.ts
