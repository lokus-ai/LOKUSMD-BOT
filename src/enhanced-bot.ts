import {
  Client,
  GatewayIntentBits,
  Events,
  EmbedBuilder,
  ChannelType,
  PermissionFlagsBits,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  TextChannel,
  VoiceState,
  Collection
} from 'discord.js';
import dotenv from 'dotenv';
import Database from 'better-sqlite3';
import axios from 'axios';
import * as fs from 'fs';
import * as path from 'path';
import { githubBioVerification } from './services/githubBioVerification';
import { GitHubRoleService } from './services/githubRoleService';
import { GitHubContributionService } from './services/githubContributionService';
import { GitHubSyncScheduler } from './schedules/githubSyncScheduler';
import { DeveloperShowcaseScheduler } from './schedules/developerShowcaseScheduler';
import { GitHubUpdatesScheduler } from './schedules/githubUpdatesScheduler';
import { database as analyticsDb } from './utils/database';

dotenv.config();

// ═══════════════════════════════════════════════════════════
// DATABASE SETUP
// ═══════════════════════════════════════════════════════════

const dbPath = path.join(__dirname, '../bot-data.db');
const db = new Database(dbPath);

// Initialize database schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    user_id TEXT PRIMARY KEY,
    username TEXT,
    xp INTEGER DEFAULT 0,
    level INTEGER DEFAULT 0,
    messages INTEGER DEFAULT 0,
    voice_time INTEGER DEFAULT 0,
    last_xp_gain INTEGER DEFAULT 0,
    joined_at INTEGER
  );

  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    channel_id TEXT UNIQUE,
    category TEXT,
    status TEXT DEFAULT 'open',
    created_at INTEGER,
    closed_at INTEGER
  );

  CREATE TABLE IF NOT EXISTS warnings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    moderator_id TEXT NOT NULL,
    reason TEXT,
    created_at INTEGER
  );

  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_id TEXT NOT NULL,
    reported_user_id TEXT NOT NULL,
    message_id TEXT,
    channel_id TEXT,
    reason TEXT,
    status TEXT DEFAULT 'pending',
    created_at INTEGER
  );

  CREATE TABLE IF NOT EXISTS voice_sessions (
    user_id TEXT,
    channel_id TEXT,
    joined_at INTEGER,
    PRIMARY KEY (user_id, channel_id)
  );

  CREATE TABLE IF NOT EXISTS github_users (
    discord_id TEXT PRIMARY KEY,
    github_username TEXT NOT NULL,
    verified INTEGER DEFAULT 0,
    linked_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS github_stats (
    discord_id TEXT PRIMARY KEY,
    total_commits INTEGER DEFAULT 0,
    total_prs INTEGER DEFAULT 0,
    total_issues INTEGER DEFAULT 0,
    total_reviews INTEGER DEFAULT 0,
    lines_added INTEGER DEFAULT 0,
    lines_deleted INTEGER DEFAULT 0,
    last_synced INTEGER,
    FOREIGN KEY (discord_id) REFERENCES github_users(discord_id)
  );

  CREATE TABLE IF NOT EXISTS github_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    discord_id TEXT NOT NULL,
    type TEXT NOT NULL,
    repo TEXT NOT NULL,
    title TEXT NOT NULL,
    url TEXT NOT NULL,
    additions INTEGER DEFAULT 0,
    deletions INTEGER DEFAULT 0,
    xp_awarded INTEGER DEFAULT 0,
    created_at INTEGER NOT NULL,
    contribution_id TEXT NOT NULL,
    FOREIGN KEY (discord_id) REFERENCES github_users(discord_id),
    UNIQUE(discord_id, contribution_id)
  );

  CREATE TABLE IF NOT EXISTS contribution_streaks (
    discord_id TEXT PRIMARY KEY,
    current_streak INTEGER DEFAULT 0,
    longest_streak INTEGER DEFAULT 0,
    last_contribution_date INTEGER,
    FOREIGN KEY (discord_id) REFERENCES github_users(discord_id)
  );

  CREATE INDEX IF NOT EXISTS idx_github_stats_discord_id ON github_stats(discord_id);
  CREATE INDEX IF NOT EXISTS idx_github_contributions_discord_id ON github_contributions(discord_id);
  CREATE INDEX IF NOT EXISTS idx_github_contributions_type ON github_contributions(type);
  CREATE INDEX IF NOT EXISTS idx_github_contributions_created_at ON github_contributions(created_at);
  CREATE INDEX IF NOT EXISTS idx_contribution_streaks_discord_id ON contribution_streaks(discord_id);
`);

console.log('📦 Database initialized');

// ═══════════════════════════════════════════════════════════
// CLIENT SETUP
// ═══════════════════════════════════════════════════════════

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildPresences
  ]
});

console.log('🚀 Starting Lokus Advanced Discord Bot...\n');

// ═══════════════════════════════════════════════════════════
// HELPER FUNCTIONS
// ═══════════════════════════════════════════════════════════

const LEVEL_ROLES = {
  5: 'Level 5',
  10: 'Level 10',
  20: 'Level 20',
  30: 'Level 30',
  50: 'Level 50'
};

function xpForLevel(level: number): number {
  return level * 100 + Math.pow(level, 2) * 50;
}

function levelFromXP(xp: number): number {
  let level = 0;
  let requiredXP = 0;
  while (requiredXP <= xp) {
    level++;
    requiredXP += xpForLevel(level);
  }
  return level - 1;
}

function getOrCreateUser(userId: string, username: string) {
  let user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId) as any;

  if (!user) {
    db.prepare('INSERT INTO users (user_id, username, joined_at) VALUES (?, ?, ?)').run(
      userId,
      username,
      Date.now()
    );
    user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId);
  }

  return user;
}

async function assignLevelRoles(guild: any, member: any, level: number) {
  const rolesToAssign: string[] = [];

  for (const [lvl, roleName] of Object.entries(LEVEL_ROLES)) {
    const levelThreshold = parseInt(lvl);
    const role = guild.roles.cache.find((r: any) => r.name === roleName);

    if (role) {
      if (level >= levelThreshold && !member.roles.cache.has(role.id)) {
        rolesToAssign.push(role.id);
      } else if (level < levelThreshold && member.roles.cache.has(role.id)) {
        await member.roles.remove(role.id).catch(() => {});
      }
    }
  }

  if (rolesToAssign.length > 0) {
    await member.roles.add(rolesToAssign).catch(() => {});
  }
}

// ═══════════════════════════════════════════════════════════
// EVENT: BOT READY
// ═══════════════════════════════════════════════════════════

client.once(Events.ClientReady, () => {
  console.log(`✅ ${client.user?.tag} is online and ready!`);
  console.log('');
  console.log('🎯 Features Enabled:');
  console.log('   ✓ Level/XP System with auto-role assignment');
  console.log('   ✓ Voice time tracking');
  console.log('   ✓ Ticket system with categories');
  console.log('   ✓ GitHub integration commands');
  console.log('   ✓ GitHub XP rewards & auto-roles');
  console.log('   ✓ Moderation & reporting system');
  console.log('   ✓ Documentation bot');
  console.log('   ✓ Welcome DM automation');
  console.log('');

  // Initialize GitHub Role Service with client
  GitHubRoleService.setClient(client);
  console.log('✅ GitHub Role Service initialized');

  // Initialize schedulers
  const githubToken = process.env.GITHUB_TOKEN;
  const adminChannelId = process.env.ADMIN_CHANNEL_ID;
  const showcaseChannelId = process.env.SHOWCASE_CHANNEL_ID;

  // GitHub Sync Scheduler (daily at 2 AM)
  const githubSyncScheduler = new GitHubSyncScheduler(db, client, githubToken, adminChannelId);
  githubSyncScheduler.start();
  console.log('✅ GitHub Sync Scheduler started (runs daily at 2 AM)');

  // Developer Showcase Scheduler (Monday at 10 AM)
  const showcaseScheduler = new DeveloperShowcaseScheduler(db, client, showcaseChannelId);
  showcaseScheduler.start();
  console.log('✅ Developer Showcase Scheduler started (runs Monday at 10 AM)');

  // GitHub Updates Scheduler (every 2 hours)
  const githubUpdatesScheduler = new GitHubUpdatesScheduler(client);
  githubUpdatesScheduler.start();
  console.log('✅ GitHub Updates Scheduler started (runs every 2 hours)');

  client.user?.setActivity('Lokus Community | /help', { type: 3 });
});

// ═══════════════════════════════════════════════════════════
// EVENT: NEW MEMBER (Welcome DM)
// ═══════════════════════════════════════════════════════════

client.on(Events.GuildMemberAdd, async (member) => {
  console.log(`👋 New member: ${member.user.tag}`);

  // Create user in database
  getOrCreateUser(member.id, member.user.username);

  // Log member join for analytics
  try {
    await analyticsDb.logMemberChange(member.id, member.guild.id, 'join', member.user.username);
  } catch (error) {
    console.error('Analytics logging error:', error);
  }

  // Send welcome DM
  try {
    const embed = new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle('👋 Welcome to Lokus Community!')
      .setDescription(`Hi ${member.user.username}! Welcome to the **Lokus Discord Server** - the community for local-first, AI-native note-taking.`)
      .addFields(
        { name: '📚 Getting Started', value: 'Check out <#1> for announcements and <#2> for general chat', inline: false },
        { name: '❓ Need Help?', value: 'Visit <#3> or use `/help` command', inline: false },
        { name: '🎯 Earn XP & Level Up', value: 'Chat, help others, and participate to level up and unlock exclusive channels!', inline: false },
        { name: '🔌 Contribute', value: 'Build plugins, create themes, or contribute to Lokus core - we love contributors!', inline: false }
      )
      .setFooter({ text: 'Lokus - Local-first note-taking revolution' })
      .setTimestamp();

    await member.send({ embeds: [embed] });
  } catch (error) {
    console.log(`⚠️  Could not DM ${member.user.tag}`);
  }
});

// ═══════════════════════════════════════════════════════════
// EVENT: MEMBER LEAVE
// ═══════════════════════════════════════════════════════════

client.on(Events.GuildMemberRemove, async (member) => {
  console.log(`👋 Member left: ${member.user.tag}`);

  // Log member leave for analytics
  try {
    await analyticsDb.logMemberChange(member.id, member.guild.id, 'leave', member.user.username);
  } catch (error) {
    console.error('Analytics logging error:', error);
  }
});

// ═══════════════════════════════════════════════════════════
// EVENT: MESSAGE (XP System)
// ═══════════════════════════════════════════════════════════

client.on(Events.MessageCreate, async (message) => {
  if (message.author.bot || !message.guild) return;

  // Log message for analytics
  try {
    await analyticsDb.logMessage(
      message.author.id,
      message.channelId,
      message.guild.id,
      message.content.length,
      message.attachments.size > 0,
      message.mentions.users.size > 0
    );
  } catch (error) {
    console.error('Analytics logging error:', error);
  }

  const user = getOrCreateUser(message.author.id, message.author.username);
  const now = Date.now();

  // XP cooldown (60 seconds)
  if (now - user.last_xp_gain < 60000) return;

  // Random XP gain (15-25 XP per message)
  const xpGain = Math.floor(Math.random() * 11) + 15;
  const newXP = user.xp + xpGain;
  const oldLevel = user.level;
  const newLevel = levelFromXP(newXP);

  // Update database
  db.prepare('UPDATE users SET xp = ?, level = ?, messages = messages + 1, last_xp_gain = ? WHERE user_id = ?').run(
    newXP,
    newLevel,
    now,
    message.author.id
  );

  // Level up notification
  if (newLevel > oldLevel) {
    const embed = new EmbedBuilder()
      .setColor(0xFFD700)
      .setTitle('🎉 Level Up!')
      .setDescription(`**${message.author.username}** leveled up to **Level ${newLevel}**!`)
      .addFields({ name: '📊 Total XP', value: newXP.toString(), inline: true })
      .setTimestamp();

    await message.channel.send({ embeds: [embed] });

    // Assign level roles
    const member = await message.guild.members.fetch(message.author.id);
    await assignLevelRoles(message.guild, member, newLevel);

    // Check for milestone unlocks
    if (LEVEL_ROLES[newLevel as keyof typeof LEVEL_ROLES]) {
      const unlockedChannels: string[] = [];

      if (newLevel >= 10) unlockedChannels.push('<#technical-channels>');
      if (newLevel >= 20) unlockedChannels.push('<#advanced-workshops>');
      if (newLevel >= 30) unlockedChannels.push('<#exclusive-access>');

      if (unlockedChannels.length > 0) {
        const unlockEmbed = new EmbedBuilder()
          .setColor(0xFF69B4)
          .setTitle('🔓 New Channels Unlocked!')
          .setDescription(`You now have access to: ${unlockedChannels.join(', ')}`)
          .setTimestamp();

        await message.channel.send({ embeds: [unlockEmbed] });
      }
    }
  }

  // Prefix commands
  if (message.content === '!help') {
    const helpEmbed = new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle('🤖 Lokus Bot Commands')
      .setDescription('**Slash Commands** (type `/` to see all)')
      .addFields(
        { name: '📊 Level System', value: '`/level` - Check your level\n`/leaderboard` - View top users\n`/rank @user` - Check someone\'s rank', inline: false },
        { name: '🎫 Tickets', value: '`/ticket create` - Create support ticket\n`/ticket close` - Close your ticket', inline: false },
        { name: '🔗 GitHub', value: '`/github issues` - Search issues\n`/github pr <number>` - Check PR status\n`/github release` - Latest release', inline: false },
        { name: '📚 Documentation', value: '`/docs <topic>` - Search docs\n`/api <function>` - API reference\n`/plugin <name>` - Plugin docs', inline: false },
        { name: '🛡️ Moderation', value: '`/warn @user <reason>` - Warn user\n`/report @user <reason>` - Report user\n`/warnings @user` - View warnings', inline: false }
      )
      .setFooter({ text: 'Lokus Bot - Enterprise Discord Bot' })
      .setTimestamp();

    await message.reply({ embeds: [helpEmbed] });
  }
});

// ═══════════════════════════════════════════════════════════
// EVENT: VOICE STATE UPDATE (Voice Time Tracking)
// ═══════════════════════════════════════════════════════════

client.on(Events.VoiceStateUpdate, async (oldState: VoiceState, newState: VoiceState) => {
  const userId = newState.member?.id;
  if (!userId || !newState.guild) return;

  // User joined a voice channel
  if (!oldState.channelId && newState.channelId) {
    db.prepare('INSERT OR REPLACE INTO voice_sessions (user_id, channel_id, joined_at) VALUES (?, ?, ?)').run(
      userId,
      newState.channelId,
      Date.now()
    );

    // Log voice join for analytics
    try {
      await analyticsDb.logVoiceJoin(userId, newState.channelId, newState.guild.id);
    } catch (error) {
      console.error('Analytics logging error:', error);
    }
  }

  // User left a voice channel
  if (oldState.channelId && !newState.channelId) {
    // Log voice leave for analytics
    try {
      await analyticsDb.logVoiceLeave(userId, oldState.channelId, oldState.guild?.id || '');
    } catch (error) {
      console.error('Analytics logging error:', error);
    }

    const session = db.prepare('SELECT * FROM voice_sessions WHERE user_id = ? AND channel_id = ?').get(
      userId,
      oldState.channelId
    ) as any;

    if (session) {
      const duration = Math.floor((Date.now() - session.joined_at) / 1000 / 60); // minutes

      // Update voice time and give XP
      db.prepare('UPDATE users SET voice_time = voice_time + ? WHERE user_id = ?').run(duration, userId);

      // Give XP for voice time (1 XP per minute)
      const user = db.prepare('SELECT * FROM users WHERE user_id = ?').get(userId) as any;
      const newXP = user.xp + duration;
      const newLevel = levelFromXP(newXP);

      db.prepare('UPDATE users SET xp = ?, level = ? WHERE user_id = ?').run(newXP, newLevel, userId);

      // Delete session
      db.prepare('DELETE FROM voice_sessions WHERE user_id = ? AND channel_id = ?').run(userId, oldState.channelId);

      // Level up check
      if (newLevel > user.level && newState.guild) {
        const member = await newState.guild.members.fetch(userId);
        await assignLevelRoles(newState.guild, member, newLevel);
      }
    }
  }
});

// ═══════════════════════════════════════════════════════════
// COMMAND: /level
// ═══════════════════════════════════════════════════════════

async function handleLevelCommand(interaction: any) {
  const targetUser = interaction.options.getUser('user') || interaction.user;
  const user = getOrCreateUser(targetUser.id, targetUser.username);

  const nextLevelXP = xpForLevel(user.level + 1);
  const currentLevelXP = user.level > 0 ? xpForLevel(user.level) : 0;
  const progressXP = user.xp - currentLevelXP;
  const requiredXP = nextLevelXP - currentLevelXP;
  const percentage = Math.floor((progressXP / requiredXP) * 100);

  const embed = new EmbedBuilder()
    .setColor(0x7289DA)
    .setTitle(`📊 Level Stats - ${targetUser.username}`)
    .setThumbnail(targetUser.displayAvatarURL())
    .addFields(
      { name: '🎯 Level', value: user.level.toString(), inline: true },
      { name: '✨ Total XP', value: user.xp.toString(), inline: true },
      { name: '📝 Messages', value: user.messages.toString(), inline: true },
      { name: '🎙️ Voice Time', value: `${user.voice_time} min`, inline: true },
      { name: '📈 Progress to Next Level', value: `${progressXP}/${requiredXP} XP (${percentage}%)`, inline: false }
    )
    .setFooter({ text: 'Keep chatting and helping others to level up!' })
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /leaderboard
// ═══════════════════════════════════════════════════════════

async function handleLeaderboardCommand(interaction: any) {
  const topUsers = db.prepare('SELECT * FROM users ORDER BY xp DESC LIMIT 10').all() as any[];

  let leaderboardText = '';
  for (let i = 0; i < topUsers.length; i++) {
    const user = topUsers[i];
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`;
    leaderboardText += `${medal} **${user.username}** - Level ${user.level} (${user.xp} XP)\n`;
  }

  const embed = new EmbedBuilder()
    .setColor(0xFFD700)
    .setTitle('🏆 Leaderboard - Top 10')
    .setDescription(leaderboardText || 'No users yet!')
    .setFooter({ text: 'Keep grinding to reach the top!' })
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /ticket create
// ═══════════════════════════════════════════════════════════

async function handleTicketCreate(interaction: any) {
  const category = interaction.options.getString('category') || 'general';
  const userId = interaction.user.id;

  // Check if user already has an open ticket
  const existingTicket = db.prepare('SELECT * FROM tickets WHERE user_id = ? AND status = ?').get(userId, 'open') as any;
  if (existingTicket) {
    await interaction.reply({ content: '❌ You already have an open ticket! Please close it first.', ephemeral: true });
    return;
  }

  // Create private ticket channel
  const guild = interaction.guild;
  const ticketName = `ticket-${interaction.user.username}-${Date.now().toString().slice(-4)}`;

  try {
    const ticketChannel = await guild.channels.create({
      name: ticketName,
      type: ChannelType.GuildText,
      parent: guild.channels.cache.find((c: any) => c.name.includes('SUPPORT'))?.id,
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel]
        },
        {
          id: userId,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]
        },
        {
          id: guild.roles.cache.find((r: any) => r.name.includes('Moderator'))?.id || guild.roles.everyone.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]
        }
      ]
    });

    // Save to database
    db.prepare('INSERT INTO tickets (user_id, channel_id, category, created_at) VALUES (?, ?, ?, ?)').run(
      userId,
      ticketChannel.id,
      category,
      Date.now()
    );

    // Send ticket welcome message
    const ticketEmbed = new EmbedBuilder()
      .setColor(0x00FF00)
      .setTitle(`🎫 Ticket Created - ${category.toUpperCase()}`)
      .setDescription(`Welcome <@${userId}>! A staff member will assist you shortly.`)
      .addFields(
        { name: '📝 Category', value: category, inline: true },
        { name: '🕐 Created', value: new Date().toLocaleString(), inline: true },
        { name: '❓ Need help?', value: 'Describe your issue in detail and wait for a response.', inline: false }
      )
      .setFooter({ text: 'Use /ticket close when your issue is resolved' })
      .setTimestamp();

    const closeButton = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId('close_ticket')
        .setLabel('Close Ticket')
        .setStyle(ButtonStyle.Danger)
        .setEmoji('🔒')
    );

    await ticketChannel.send({ embeds: [ticketEmbed], components: [closeButton] });

    await interaction.reply({ content: `✅ Ticket created! <#${ticketChannel.id}>`, ephemeral: true });
  } catch (error) {
    console.error('Error creating ticket:', error);
    await interaction.reply({ content: '❌ Failed to create ticket. Please contact an administrator.', ephemeral: true });
  }
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /github
// ═══════════════════════════════════════════════════════════

async function handleGitHubCommand(interaction: any) {
  const subcommand = interaction.options.getSubcommand();

  try {
    if (subcommand === 'issues') {
      const query = interaction.options.getString('query') || '';
      const response = await axios.get(`https://api.github.com/search/issues?q=repo:lokus-ai/lokus+${query}+type:issue`);
      const issues = response.data.items.slice(0, 5);

      let issuesText = '';
      for (const issue of issues) {
        issuesText += `**#${issue.number}** - ${issue.title}\n${issue.html_url}\n\n`;
      }

      const embed = new EmbedBuilder()
        .setColor(0x238636)
        .setTitle('🔍 GitHub Issues')
        .setDescription(issuesText || 'No issues found!')
        .setFooter({ text: 'lokus-ai/lokus' })
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    }

    else if (subcommand === 'pr') {
      const prNumber = interaction.options.getInteger('number');
      const response = await axios.get(`https://api.github.com/repos/lokus-ai/lokus/pulls/${prNumber}`);
      const pr = response.data;

      const embed = new EmbedBuilder()
        .setColor(pr.state === 'open' ? 0x238636 : pr.merged ? 0x8957E5 : 0xDA3633)
        .setTitle(`PR #${pr.number} - ${pr.title}`)
        .setURL(pr.html_url)
        .setDescription(pr.body?.substring(0, 200) || 'No description')
        .addFields(
          { name: '👤 Author', value: pr.user.login, inline: true },
          { name: '📊 Status', value: pr.state, inline: true },
          { name: '🔀 Mergeable', value: pr.mergeable ? 'Yes' : 'No', inline: true }
        )
        .setFooter({ text: 'lokus-ai/lokus' })
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    }

    else if (subcommand === 'release') {
      const response = await axios.get('https://api.github.com/repos/lokus-ai/lokus/releases/latest');
      const release = response.data;

      const embed = new EmbedBuilder()
        .setColor(0x238636)
        .setTitle(`🚀 Latest Release - ${release.name}`)
        .setURL(release.html_url)
        .setDescription(release.body?.substring(0, 500) || 'No description')
        .addFields(
          { name: '📦 Version', value: release.tag_name, inline: true },
          { name: '📅 Published', value: new Date(release.published_at).toLocaleDateString(), inline: true },
          { name: '⬇️ Downloads', value: release.assets.reduce((sum: number, a: any) => sum + a.download_count, 0).toString(), inline: true }
        )
        .setFooter({ text: 'lokus-ai/lokus' })
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    }

    else if (subcommand === 'verify-bio') {
      await handleGithubVerifyBioCommand(interaction);
    }

    else if (subcommand === 'verify-bio-confirm') {
      await handleGithubVerifyBioConfirmCommand(interaction);
    }

    else if (subcommand === 'stats') {
      await handleGithubStatsCommand(interaction);
    }

    else if (subcommand === 'leaderboard') {
      await handleGithubLeaderboardCommand(interaction);
    }

    else if (subcommand === 'sync') {
      await handleGithubSyncCommand(interaction);
    }
  } catch (error) {
    console.error('GitHub API error:', error);
    await interaction.reply({ content: '❌ Failed to fetch GitHub data. Please try again later.', ephemeral: true });
  }
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /github verify-bio
// ═══════════════════════════════════════════════════════════

async function handleGithubVerifyBioCommand(interaction: any) {
  const githubUsername = interaction.options.getString('username');
  const discordId = interaction.user.id;

  try {
    // Check if user is already verified
    if (githubBioVerification.isUserVerified(discordId)) {
      const verified = githubBioVerification.getVerifiedUser(discordId);
      const embed = new EmbedBuilder()
        .setColor(0xFFA500)
        .setTitle('⚠️ Already Verified')
        .setDescription(`You are already verified as **@${verified?.githubUsername}**`)
        .addFields({ name: '📅 Verified At', value: verified?.verifiedAt.toLocaleString() || 'Unknown', inline: true })
        .setFooter({ text: 'Contact an admin if you need to change your linked account' })
        .setTimestamp();

      await interaction.reply({ embeds: [embed], ephemeral: true });
      return;
    }

    // Validate GitHub username format
    if (!githubBioVerification.isValidGitHubUsername(githubUsername)) {
      const embed = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle('❌ Invalid Username')
        .setDescription('Please provide a valid GitHub username.')
        .addFields({ name: '📝 Requirements', value: '• Only alphanumeric characters and hyphens\n• Cannot start or end with hyphen\n• Maximum 39 characters', inline: false })
        .setTimestamp();

      await interaction.reply({ embeds: [embed], ephemeral: true });
      return;
    }

    // Check if GitHub user exists
    const userExists = await githubBioVerification.doesGitHubUserExist(githubUsername);
    if (!userExists) {
      const embed = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle('❌ User Not Found')
        .setDescription(`GitHub user **@${githubUsername}** does not exist.`)
        .addFields({ name: '💡 Tip', value: 'Make sure you typed the username correctly (case-sensitive)', inline: false })
        .setTimestamp();

      await interaction.reply({ embeds: [embed], ephemeral: true });
      return;
    }

    // Generate verification code
    const code = githubBioVerification.generateVerificationCode(discordId);
    githubBioVerification.setPendingUsername(discordId, githubUsername);

    // Send instructions
    const embed = new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle('🔐 GitHub Bio Verification')
      .setDescription(`To verify your GitHub account **@${githubUsername}**, follow these steps:`)
      .addFields(
        {
          name: '📋 Step 1: Copy Your Verification Code',
          value: `\`\`\`\n${code}\n\`\`\``,
          inline: false
        },
        {
          name: '📝 Step 2: Add Code to Your GitHub Bio',
          value: `1. Go to [github.com/${githubUsername}](https://github.com/${githubUsername})\n2. Click "Edit profile"\n3. Add the code **${code}** anywhere in your bio\n4. Save your profile`,
          inline: false
        },
        {
          name: '✅ Step 3: Complete Verification',
          value: 'Once you\'ve added the code to your bio, run:\n`/github verify-bio-confirm`',
          inline: false
        },
        {
          name: '⏰ Time Limit',
          value: 'You have **10 minutes** to complete verification',
          inline: true
        },
        {
          name: '🔗 Quick Link',
          value: `[Edit Profile](https://github.com/settings/profile)`,
          inline: true
        }
      )
      .setFooter({ text: 'The code is case-sensitive' })
      .setTimestamp();

    await interaction.reply({ embeds: [embed], ephemeral: true });

    console.log(`✅ Generated verification code for ${interaction.user.tag} -> @${githubUsername}: ${code}`);
  } catch (error) {
    console.error('Error in verify-bio command:', error);
    await interaction.reply({ content: '❌ An error occurred while starting verification. Please try again later.', ephemeral: true });
  }
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /github verify-bio-confirm
// ═══════════════════════════════════════════════════════════

async function handleGithubVerifyBioConfirmCommand(interaction: any) {
  const discordId = interaction.user.id;

  try {
    // Defer reply as this might take a moment
    await interaction.deferReply({ ephemeral: true });

    // Check if user already verified
    if (githubBioVerification.isUserVerified(discordId)) {
      const verified = githubBioVerification.getVerifiedUser(discordId);
      const embed = new EmbedBuilder()
        .setColor(0xFFA500)
        .setTitle('⚠️ Already Verified')
        .setDescription(`You are already verified as **@${verified?.githubUsername}**`)
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    // Get pending verification
    const pending = githubBioVerification.getPendingVerification(discordId);
    if (!pending) {
      const embed = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle('❌ No Pending Verification')
        .setDescription('You need to start the verification process first.')
        .addFields({ name: '💡 How to Start', value: 'Use `/github verify-bio <username>` to begin verification', inline: false })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    // Check time remaining
    const timeRemaining = githubBioVerification.getTimeRemaining(discordId);
    if (timeRemaining === 0) {
      githubBioVerification.cancelPendingVerification(discordId);
      const embed = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle('⏰ Verification Expired')
        .setDescription('Your verification code has expired.')
        .addFields({ name: '🔄 Try Again', value: `Use \`/github verify-bio ${pending.githubUsername}\` to get a new code`, inline: false })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    // Attempt verification
    const result = await githubBioVerification.verifyUser(discordId, pending.githubUsername);

    if (result.success) {
      // Success
      const embed = new EmbedBuilder()
        .setColor(0x00B894)
        .setTitle('✅ Verification Successful!')
        .setDescription(`You have been successfully verified as **@${result.githubUsername}**`)
        .addFields(
          { name: '🎉 What\'s Next', value: 'You now have access to all GitHub integration features!', inline: false },
          { name: '📝 Note', value: 'You can now remove the verification code from your GitHub bio', inline: false }
        )
        .setFooter({ text: 'Thank you for verifying your account!' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      // Store in database
      db.prepare('INSERT OR REPLACE INTO github_users (discord_id, github_username, verified, linked_at) VALUES (?, ?, ?, ?)').run(
        discordId,
        result.githubUsername,
        1,
        Date.now()
      );

      console.log(`✅ Successfully verified ${interaction.user.tag} as @${result.githubUsername}`);
    } else {
      // Failed
      const embed = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle('❌ Verification Failed')
        .setDescription(result.message)
        .addFields(
          { name: '🔍 Troubleshooting', value: `1. Make sure you added **${pending.code}** to your bio\n2. The code is case-sensitive\n3. Wait a few seconds and try again\n4. Check that you're editing the correct account`, inline: false },
          { name: '⏰ Time Remaining', value: `${timeRemaining} minutes`, inline: true },
          { name: '🔗 Edit Profile', value: `[github.com/settings/profile](https://github.com/settings/profile)`, inline: true }
        )
        .setFooter({ text: 'Need help? Contact a server admin' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    }
  } catch (error) {
    console.error('Error in verify-bio-confirm command:', error);

    const errorEmbed = new EmbedBuilder()
      .setColor(0xFF0000)
      .setTitle('❌ Error')
      .setDescription('An error occurred while verifying your account. Please try again later.')
      .setTimestamp();

    if (interaction.deferred) {
      await interaction.editReply({ embeds: [errorEmbed] });
    } else {
      await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
    }
  }
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /docs
// ═══════════════════════════════════════════════════════════

async function handleDocsCommand(interaction: any) {
  const topic = interaction.options.getString('topic');

  const docs: any = {
    'getting-started': 'https://docs.lokus.dev/getting-started',
    'installation': 'https://docs.lokus.dev/installation',
    'plugin-dev': 'https://docs.lokus.dev/plugin-development',
    'mcp': 'https://docs.lokus.dev/mcp-integration',
    'bases': 'https://docs.lokus.dev/bases',
    'graph': 'https://docs.lokus.dev/knowledge-graph',
    'canvas': 'https://docs.lokus.dev/canvas',
    'search': 'https://docs.lokus.dev/quantum-search'
  };

  const url = docs[topic] || 'https://docs.lokus.dev';

  const embed = new EmbedBuilder()
    .setColor(0x7289DA)
    .setTitle(`📚 Documentation - ${topic}`)
    .setDescription(`View the documentation for **${topic}**`)
    .addFields({ name: '🔗 Link', value: url })
    .setFooter({ text: 'Lokus Documentation' })
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /warn
// ═══════════════════════════════════════════════════════════

async function handleWarnCommand(interaction: any) {
  if (!interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
    await interaction.reply({ content: '❌ You need Moderate Members permission to use this command!', ephemeral: true });
    return;
  }

  const targetUser = interaction.options.getUser('user');
  const reason = interaction.options.getString('reason');

  // Save warning
  db.prepare('INSERT INTO warnings (user_id, moderator_id, reason, created_at) VALUES (?, ?, ?, ?)').run(
    targetUser.id,
    interaction.user.id,
    reason,
    Date.now()
  );

  // Count total warnings
  const warnings = db.prepare('SELECT COUNT(*) as count FROM warnings WHERE user_id = ?').get(targetUser.id) as any;

  const embed = new EmbedBuilder()
    .setColor(0xFFA500)
    .setTitle('⚠️ User Warned')
    .addFields(
      { name: '👤 User', value: `<@${targetUser.id}>`, inline: true },
      { name: '🛡️ Moderator', value: `<@${interaction.user.id}>`, inline: true },
      { name: '📊 Total Warnings', value: warnings.count.toString(), inline: true },
      { name: '📝 Reason', value: reason, inline: false }
    )
    .setFooter({ text: 'Warnings are permanent' })
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });

  // DM user
  try {
    await targetUser.send(`⚠️ You have been warned in Lokus server.\n**Reason:** ${reason}\n**Total warnings:** ${warnings.count}`);
  } catch (e) {}
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /help
// ═══════════════════════════════════════════════════════════

async function handleHelpCommand(interaction: any) {
  const isAdmin = interaction.member.permissions.has(PermissionFlagsBits.Administrator);
  const isModerator = interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers);

  const embed = new EmbedBuilder()
    .setColor(0x7289DA)
    .setTitle('Lokus Bot - Command Guide')
    .setDescription('**Complete list of all bot commands and features**')
    .addFields(
      {
        name: 'Level & XP System',
        value: '`/level [@user]` - Check level and XP\n`/leaderboard` - Top 10 members\n\n*Earn XP by chatting and being in voice channels. Level up to unlock exclusive channels!*',
        inline: false
      },
      {
        name: 'Support & Tickets',
        value: '`/ticket create <category>` - Create private support ticket\n`/ticket close` - Close your ticket\n\n*Categories: Technical, Bug Report, Enterprise, Partnership, Plugin Review, General*',
        inline: false
      },
      {
        name: 'GitHub Integration',
        value: '`/github issues [query]` - Search repository issues\n`/github pr <number>` - Check PR status\n`/github release` - View latest release info',
        inline: false
      },
      {
        name: 'Documentation',
        value: '`/docs <topic>` - Search Lokus documentation\n\n*Topics: getting-started, installation, plugin-dev, mcp, bases, graph, canvas, search*',
        inline: false
      },
      {
        name: 'Moderation' + (isModerator ? ' (You have access)' : ' (Mods only)'),
        value: '`/warn @user <reason>` - Issue warning\n`/warnings @user` - View user warnings\n`/report @user <reason>` - Report user or behavior',
        inline: false
      }
    );

  if (isAdmin) {
    embed.addFields({
      name: 'Admin Commands (You have access)',
      value: '`/sponsor add @user` - Assign sponsor role\n`/sponsor remove @user` - Remove sponsor role\n\n*Only administrators can manage sponsor roles*',
      inline: false
    });
  } else {
    embed.addFields({
      name: 'Admin Commands (Admins only)',
      value: '`/sponsor add/remove @user` - Manage sponsor roles\n\n*You need Administrator permission to use these commands*',
      inline: false
    });
  }

  embed.addFields(
    {
      name: 'Auto-Features (No commands needed)',
      value: '• **XP Gain** - 15-25 XP per message (60s cooldown)\n• **Voice XP** - 1 XP per minute in voice\n• **Auto-Roles** - Level 5, 10, 20, 30, 50 assigned automatically\n• **Welcome DM** - Sent to all new members\n• **Level-Up** - Announced when you level up',
      inline: false
    },
    {
      name: 'Role Selection',
      value: 'Visit #introductions to select your roles:\n• **Interests** - Plugin Dev, Theme Creator, AI Enthusiast, etc.\n• **PKM Tools** - Obsidian, Notion, Roam, Logseq, etc.\n• **Notifications** - Announcements, Releases, Events',
      inline: false
    },
    {
      name: 'Level Unlocks',
      value: '**Level 5** - Beta testing access\n**Level 10** - Technical deep-dive channels\n**Level 20** - Advanced workshops\n**Level 30** - Advanced privileges\n**Level 50** - Hall of fame',
      inline: false
    }
  );

  embed.setFooter({ text: 'Lokus Bot - Enterprise Discord Bot for Lokus Community' });
  embed.setTimestamp();

  await interaction.reply({ embeds: [embed], ephemeral: true });
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /github stats
// ═══════════════════════════════════════════════════════════

async function handleGithubStatsCommand(interaction: any) {
  const targetUser = interaction.options.getUser('user') || interaction.user;

  // Check if user has verified GitHub account
  const githubUser = db.prepare('SELECT * FROM github_users WHERE discord_id = ? AND verified = 1').get(targetUser.id) as any;

  if (!githubUser) {
    const embed = new EmbedBuilder()
      .setColor(0xFF6B6B)
      .setTitle('GitHub Not Linked')
      .setDescription(targetUser.id === interaction.user.id
        ? 'You haven\'t verified your GitHub account yet!'
        : `${targetUser.username} hasn't verified their GitHub account yet.`)
      .addFields({
        name: 'How to Verify',
        value: 'Use `/github verify-bio <username>` to link your GitHub account',
        inline: false
      })
      .setTimestamp();

    await interaction.reply({ embeds: [embed], ephemeral: true });
    return;
  }

  // Get GitHub stats
  const stats = db.prepare('SELECT * FROM github_stats WHERE discord_id = ?').get(targetUser.id) as any;
  const streak = db.prepare('SELECT * FROM contribution_streaks WHERE discord_id = ?').get(targetUser.id) as any;

  // Calculate total contributions
  const totalContributions = (stats?.total_commits || 0) + (stats?.total_prs || 0) + (stats?.total_issues || 0) + (stats?.total_reviews || 0);

  // Calculate XP from GitHub contributions
  const githubXP = db.prepare('SELECT SUM(xp_awarded) as total FROM github_contributions WHERE discord_id = ?').get(targetUser.id) as any;

  // Get rank among all contributors
  const rank = db.prepare(`
    SELECT COUNT(*) + 1 as rank FROM (
      SELECT discord_id, SUM(xp_awarded) as total_xp
      FROM github_contributions
      GROUP BY discord_id
    ) WHERE total_xp > ?
  `).get(githubXP?.total || 0) as any;

  const embed = new EmbedBuilder()
    .setColor(0x238636)
    .setTitle(`GitHub Stats - ${targetUser.username}`)
    .setThumbnail(targetUser.displayAvatarURL())
    .setDescription(`**[@${githubUser.github_username}](https://github.com/${githubUser.github_username})**`)
    .addFields(
      {
        name: 'Total Contributions',
        value: totalContributions.toString(),
        inline: true
      },
      {
        name: 'XP Earned',
        value: (githubXP?.total || 0).toString(),
        inline: true
      },
      {
        name: 'Contributor Rank',
        value: `#${rank?.rank || 'N/A'}`,
        inline: true
      },
      {
        name: 'Commits',
        value: (stats?.total_commits || 0).toString(),
        inline: true
      },
      {
        name: 'Pull Requests',
        value: (stats?.total_prs || 0).toString(),
        inline: true
      },
      {
        name: 'Issues',
        value: (stats?.total_issues || 0).toString(),
        inline: true
      },
      {
        name: 'Code Reviews',
        value: (stats?.total_reviews || 0).toString(),
        inline: true
      },
      {
        name: 'Lines Changed',
        value: `+${stats?.lines_added || 0} / -${stats?.lines_deleted || 0}`,
        inline: true
      },
      {
        name: 'Current Streak',
        value: `${streak?.current_streak || 0} days`,
        inline: true
      }
    )
    .setFooter({
      text: stats?.last_synced
        ? `Last synced: ${new Date(stats.last_synced).toLocaleString()}`
        : 'Stats will be synced soon'
    })
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });
}


// ═══════════════════════════════════════════════════════════
// COMMAND: /github leaderboard
// ═══════════════════════════════════════════════════════════

async function handleGithubLeaderboardCommand(interaction: any) {
  const timeframe = interaction.options.getString('timeframe') || 'all';

  let whereClause = '';
  let timeframeName = 'All Time';

  if (timeframe === 'weekly') {
    const oneWeekAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
    whereClause = `WHERE gc.created_at >= ${oneWeekAgo}`;
    timeframeName = 'This Week';
  } else if (timeframe === 'monthly') {
    const oneMonthAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
    whereClause = `WHERE gc.created_at >= ${oneMonthAgo}`;
    timeframeName = 'This Month';
  }

  // Get top 10 contributors
  const topContributors = db.prepare(`
    SELECT
      gu.discord_id,
      gu.github_username,
      COUNT(gc.id) as total_contributions,
      SUM(CASE WHEN gc.type = 'commit' THEN 1 ELSE 0 END) as commits,
      SUM(CASE WHEN gc.type = 'pr' THEN 1 ELSE 0 END) as prs,
      SUM(CASE WHEN gc.type = 'review' THEN 1 ELSE 0 END) as reviews,
      SUM(gc.xp_awarded) as total_xp
    FROM github_users gu
    LEFT JOIN github_contributions gc ON gu.discord_id = gc.discord_id
    ${whereClause}
    GROUP BY gu.discord_id
    ORDER BY total_xp DESC
    LIMIT 10
  `).all() as any[];

  if (topContributors.length === 0) {
    const embed = new EmbedBuilder()
      .setColor(0xFF6B6B)
      .setTitle(`GitHub Leaderboard - ${timeframeName}`)
      .setDescription('No contributors found for this timeframe.')
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
    return;
  }

  let leaderboardText = '';

  for (let i = 0; i < topContributors.length; i++) {
    const contributor = topContributors[i];
    const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}.`;

    // Fetch Discord user to get username
    try {
      const user = await interaction.client.users.fetch(contributor.discord_id);
      leaderboardText += `${medal} **${user.username}** (@${contributor.github_username})\n`;
      leaderboardText += `   ${contributor.total_contributions} contributions • ${contributor.commits} commits • ${contributor.prs} PRs • ${contributor.reviews} reviews\n`;
      leaderboardText += `   **${contributor.total_xp} XP**\n\n`;
    } catch (error) {
      leaderboardText += `${medal} **@${contributor.github_username}**\n`;
      leaderboardText += `   ${contributor.total_contributions} contributions • ${contributor.total_xp} XP\n\n`;
    }
  }

  // Check if current user is in top 10
  const currentUserInTop10 = topContributors.find(c => c.discord_id === interaction.user.id);

  if (!currentUserInTop10) {
    // Get current user's position
    const userRank = db.prepare(`
      SELECT COUNT(*) + 1 as rank FROM (
        SELECT discord_id, SUM(xp_awarded) as total_xp
        FROM github_contributions
        ${whereClause}
        GROUP BY discord_id
      ) WHERE total_xp > (
        SELECT COALESCE(SUM(xp_awarded), 0)
        FROM github_contributions
        WHERE discord_id = ?
        ${whereClause ? 'AND ' + whereClause.substring(6) : ''}
      )
    `).get(interaction.user.id) as any;

    const userStats = db.prepare(`
      SELECT
        SUM(xp_awarded) as total_xp,
        COUNT(*) as total_contributions
      FROM github_contributions
      WHERE discord_id = ?
      ${whereClause ? 'AND ' + whereClause.substring(6) : ''}
    `).get(interaction.user.id) as any;

    if (userStats?.total_contributions > 0) {
      leaderboardText += `\n**Your Position:** #${userRank?.rank || 'N/A'} (${userStats.total_xp || 0} XP)`;
    }
  }

  const embed = new EmbedBuilder()
    .setColor(0xFFD700)
    .setTitle(`🏆 GitHub Leaderboard - ${timeframeName}`)
    .setDescription(leaderboardText)
    .setFooter({ text: 'Keep contributing to climb the leaderboard!' })
    .setTimestamp();

  await interaction.reply({ embeds: [embed] });
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /github sync
// ═══════════════════════════════════════════════════════════

async function handleGithubSyncCommand(interaction: any) {
  await interaction.deferReply({ ephemeral: true });

  const discordId = interaction.user.id;

  // Check if user has verified GitHub account
  const githubUser = db.prepare('SELECT * FROM github_users WHERE discord_id = ? AND verified = 1').get(discordId) as any;

  if (!githubUser) {
    const embed = new EmbedBuilder()
      .setColor(0xFF6B6B)
      .setTitle('GitHub Not Linked')
      .setDescription('You haven\'t verified your GitHub account yet!')
      .addFields({
        name: 'How to Verify',
        value: 'Use `/github verify-bio <username>` to link your GitHub account',
        inline: false
      })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
    return;
  }

  try {
    // Initialize the contribution service (it uses the same database file)
    const contributionService = new GitHubContributionService();

    // Sync contributions
    const result = await contributionService.syncUserContributions(discordId);

    // Update roles based on new stats
    await GitHubRoleService.checkAndAssignRoles(interaction.guildId, discordId);

    const embed = new EmbedBuilder()
      .setColor(0x57F287)
      .setTitle('✅ GitHub Sync Complete')
      .setDescription(`Successfully synced **${result.contributions_added}** new contributions!`)
      .addFields(
        { name: 'Commit XP', value: `${result.xp_earned.commits} XP`, inline: true },
        { name: 'PR XP', value: `${result.xp_earned.prs} XP`, inline: true },
        { name: 'Issue XP', value: `${result.xp_earned.issues} XP`, inline: true },
        { name: 'Review XP', value: `${result.xp_earned.reviews} XP`, inline: true },
        { name: 'Total XP', value: `**${result.xp_earned.total} XP**`, inline: true },
        { name: 'Next Auto-Sync', value: 'Daily at 2:00 AM', inline: true }
      )
      .setFooter({ text: 'Use /github stats to view your full statistics' })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });

  } catch (error) {
    console.error('GitHub sync error:', error);

    const embed = new EmbedBuilder()
      .setColor(0xFF6B6B)
      .setTitle('❌ Sync Failed')
      .setDescription('Failed to sync your GitHub contributions. Please try again later.')
      .addFields({
        name: 'Error',
        value: error instanceof Error ? error.message : 'Unknown error',
        inline: false
      })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  }
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /profile
// ═══════════════════════════════════════════════════════════

async function handleProfileCommand(interaction: any) {
  const targetUser = interaction.options.getUser('user') || interaction.user;
  const member = await interaction.guild.members.fetch(targetUser.id);

  // Get Discord stats
  const discordUser = getOrCreateUser(targetUser.id, targetUser.username);

  // Get GitHub info
  const githubUser = db.prepare('SELECT * FROM github_users WHERE discord_id = ? AND verified = 1').get(targetUser.id) as any;
  const githubStats = db.prepare('SELECT * FROM github_stats WHERE discord_id = ?').get(targetUser.id) as any;
  const streak = db.prepare('SELECT * FROM contribution_streaks WHERE discord_id = ?').get(targetUser.id) as any;

  // Calculate GitHub XP and rank
  let githubXP = 0;
  let githubRank = 'N/A';
  let totalContributions = 0;

  if (githubUser) {
    const xpData = db.prepare('SELECT SUM(xp_awarded) as total FROM github_contributions WHERE discord_id = ?').get(targetUser.id) as any;
    githubXP = xpData?.total || 0;

    const rankData = db.prepare(`
      SELECT COUNT(*) + 1 as rank FROM (
        SELECT discord_id, SUM(xp_awarded) as total_xp
        FROM github_contributions
        GROUP BY discord_id
      ) WHERE total_xp > ?
    `).get(githubXP) as any;
    githubRank = `#${rankData?.rank || 'N/A'}`;

    totalContributions = (githubStats?.total_commits || 0) + (githubStats?.total_prs || 0) +
                        (githubStats?.total_issues || 0) + (githubStats?.total_reviews || 0);
  }

  // Get recent contributions
  const recentContributions = db.prepare(`
    SELECT type, title, url, xp_awarded, created_at
    FROM github_contributions
    WHERE discord_id = ?
    ORDER BY created_at DESC
    LIMIT 5
  `).all(targetUser.id) as any[];

  // Get user roles (excluding @everyone)
  const userRoles = member.roles.cache
    .filter((role: any) => role.name !== '@everyone')
    .sort((a: any, b: any) => b.position - a.position)
    .map((role: any) => `<@&${role.id}>`)
    .slice(0, 10);

  // Build embed
  const embed = new EmbedBuilder()
    .setColor(0x7289DA)
    .setTitle(`Profile - ${targetUser.username}`)
    .setThumbnail(targetUser.displayAvatarURL({ size: 256 }))
    .setDescription(`<@${targetUser.id}>`)
    .addFields(
      {
        name: '📅 Joined Server',
        value: member.joinedAt ? new Date(member.joinedAt).toLocaleDateString() : 'Unknown',
        inline: true
      },
      {
        name: '📅 Account Created',
        value: new Date(targetUser.createdAt).toLocaleDateString(),
        inline: true
      },
      {
        name: '\u200b',
        value: '\u200b',
        inline: true
      }
    );

  // Discord Stats Section
  const nextLevelXP = xpForLevel(discordUser.level + 1);
  const currentLevelXP = discordUser.level > 0 ? xpForLevel(discordUser.level) : 0;
  const progressXP = discordUser.xp - currentLevelXP;
  const requiredXP = nextLevelXP - currentLevelXP;

  embed.addFields(
    {
      name: '💬 Discord Stats',
      value: `**Level:** ${discordUser.level}\n**XP:** ${discordUser.xp} (${progressXP}/${requiredXP} to next level)\n**Messages:** ${discordUser.messages}\n**Voice Time:** ${discordUser.voice_time} minutes`,
      inline: true
    }
  );

  // GitHub Stats Section
  if (githubUser) {
    embed.addFields(
      {
        name: '💻 GitHub Stats',
        value: `**Username:** [@${githubUser.github_username}](https://github.com/${githubUser.github_username})\n**Contributions:** ${totalContributions}\n**Commits:** ${githubStats?.total_commits || 0} | **PRs:** ${githubStats?.total_prs || 0}\n**Issues:** ${githubStats?.total_issues || 0} | **Reviews:** ${githubStats?.total_reviews || 0}\n**Lines:** +${githubStats?.lines_added || 0} / -${githubStats?.lines_deleted || 0}\n**Streak:** ${streak?.current_streak || 0} days\n**Rank:** ${githubRank}\n**GitHub XP:** ${githubXP}`,
        inline: true
      }
    );
  } else {
    embed.addFields(
      {
        name: '💻 GitHub Stats',
        value: '*Not verified*\nUse `/github verify-bio` to link your GitHub account',
        inline: true
      }
    );
  }

  embed.addFields({ name: '\u200b', value: '\u200b', inline: true });

  // Roles Section
  if (userRoles.length > 0) {
    embed.addFields({
      name: `🎭 Roles (${member.roles.cache.size - 1})`,
      value: userRoles.join(' ') || 'No roles',
      inline: false
    });
  }

  // Recent Activity Section
  if (recentContributions.length > 0) {
    const activityText = recentContributions.map((contrib: any) => {
      const emoji = contrib.type === 'commit' ? '📝' : contrib.type === 'pr' ? '🔀' : contrib.type === 'issue' ? '🐛' : '👁️';
      const date = new Date(contrib.created_at).toLocaleDateString();
      return `${emoji} [${contrib.title.substring(0, 40)}...](${contrib.url}) (+${contrib.xp_awarded} XP) - ${date}`;
    }).join('\n');

    embed.addFields({
      name: '🔥 Recent Contributions',
      value: activityText,
      inline: false
    });
  }

  // Achievements Section
  const achievements = [];
  if (discordUser.level >= 10) achievements.push('🌟 Level 10+');
  if (discordUser.level >= 20) achievements.push('⭐ Level 20+');
  if (discordUser.level >= 30) achievements.push('💎 Level 30+');
  if (githubUser && totalContributions >= 10) achievements.push('🏅 10+ Contributions');
  if (githubUser && totalContributions >= 50) achievements.push('🏆 50+ Contributions');
  if (githubUser && totalContributions >= 100) achievements.push('👑 100+ Contributions');
  if (streak && streak.current_streak >= 7) achievements.push('🔥 7-day Streak');
  if (streak && streak.current_streak >= 30) achievements.push('🚀 30-day Streak');

  if (achievements.length > 0) {
    embed.addFields({
      name: '🏆 Achievements',
      value: achievements.join('  '),
      inline: false
    });
  }

  embed.setFooter({ text: 'Lokus Community Profile' }).setTimestamp();

  await interaction.reply({ embeds: [embed] });
}


// ═══════════════════════════════════════════════════════════
// COMMAND: /sponsor (Admin only)
// ═══════════════════════════════════════════════════════════

async function handleSponsorCommand(interaction: any) {
  if (!interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: '❌ You need Administrator permission to use this command!', ephemeral: true });
    return;
  }

  const targetUser = interaction.options.getUser('user');
  const action = interaction.options.getString('action');
  const member = await interaction.guild.members.fetch(targetUser.id);

  // Find or create sponsor role
  let sponsorRole = interaction.guild.roles.cache.find((r: any) => r.name === 'Sponsor');
  if (!sponsorRole) {
    sponsorRole = await interaction.guild.roles.create({
      name: 'Sponsor',
      color: 0xFFD700,
      hoist: true,
      mentionable: true
    });
  }

  if (action === 'add') {
    if (member.roles.cache.has(sponsorRole.id)) {
      await interaction.reply({ content: `❌ ${targetUser.username} already has the Sponsor role!`, ephemeral: true });
      return;
    }

    await member.roles.add(sponsorRole);

    const embed = new EmbedBuilder()
      .setColor(0xFFD700)
      .setTitle('💎 Sponsor Role Assigned')
      .setDescription(`Thank you for sponsoring Lokus!`)
      .addFields(
        { name: '👤 User', value: `<@${targetUser.id}>`, inline: true },
        { name: '🛡️ Assigned by', value: `<@${interaction.user.id}>`, inline: true }
      )
      .setFooter({ text: 'Sponsors get access to exclusive channels' })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });

    // DM user
    try {
      await targetUser.send(`💎 You have been assigned the Sponsor role in Lokus server!\n\nThank you for supporting Lokus! You now have access to:\n• Sponsor-only lounge\n• Early access to features\n• Direct communication with the dev team\n• Priority support`);
    } catch (e) {}

  } else if (action === 'remove') {
    if (!member.roles.cache.has(sponsorRole.id)) {
      await interaction.reply({ content: `❌ ${targetUser.username} doesn't have the Sponsor role!`, ephemeral: true });
      return;
    }

    await member.roles.remove(sponsorRole);
    await interaction.reply({ content: `✅ Removed Sponsor role from ${targetUser.username}`, ephemeral: true });
  }
}

// ═══════════════════════════════════════════════════════════
// COMMAND: /analytics
// ═══════════════════════════════════════════════════════════

async function handleAnalyticsCommand(interaction: any) {
  const subcommand = interaction.options.getSubcommand();

  // Admin-only subcommands
  if ((subcommand === 'detailed' || subcommand === 'commands') && !interaction.member?.permissions.has(PermissionFlagsBits.Administrator)) {
    await interaction.reply({ content: '❌ This command is only available to administrators!', ephemeral: true });
    return;
  }

  await interaction.deferReply({ ephemeral: subcommand === 'detailed' || subcommand === 'commands' });

  try {
    switch (subcommand) {
      case 'server':
        await handleAnalyticsServer(interaction);
        break;
      case 'growth':
        await handleAnalyticsGrowth(interaction);
        break;
      case 'activity':
        await handleAnalyticsActivity(interaction);
        break;
      case 'users':
        await handleAnalyticsUsers(interaction);
        break;
      case 'detailed':
        await handleAnalyticsDetailed(interaction);
        break;
      case 'commands':
        await handleAnalyticsCommands(interaction);
        break;
    }
  } catch (error) {
    console.error('Analytics command error:', error);
    await interaction.editReply({ content: '❌ Failed to fetch analytics data. Please try again later.' });
  }
}

async function handleAnalyticsServer(interaction: any) {
  const timeframe = interaction.options.getString('timeframe') || '24h';
  const hours = timeframe === '24h' ? 24 : timeframe === '7d' ? 168 : 720;

  const messageStats = await analyticsDb.getMessageStats(interaction.guildId, hours);
  const voiceStats = await analyticsDb.getVoiceStats(interaction.guildId, hours);

  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle('📊 Server Analytics')
    .setDescription(`Statistics for the last **${timeframe === '24h' ? '24 hours' : timeframe === '7d' ? '7 days' : '30 days'}**`)
    .addFields(
      { name: '💬 Total Messages', value: messageStats.totalMessages.toString(), inline: true },
      { name: '🎙️ Voice Sessions', value: voiceStats.totalSessions.toString(), inline: true },
      { name: '⏱️ Voice Time', value: `${Math.round(voiceStats.totalMinutes / 60)} hours`, inline: true }
    )
    .setFooter({ text: 'Use /analytics for more detailed insights' })
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });
}

async function handleAnalyticsGrowth(interaction: any) {
  const days = interaction.options.getInteger('days') || 7;

  const growth = await analyticsDb.getMemberGrowth(interaction.guildId, days);
  const growthRate = growth.netGrowth >= 0 ? '📈' : '📉';

  const embed = new EmbedBuilder()
    .setColor(growth.netGrowth >= 0 ? 0x57F287 : 0xFF6B6B)
    .setTitle('📈 Member Growth')
    .setDescription(`Growth statistics for the last **${days} days**`)
    .addFields(
      { name: '👋 New Members', value: growth.joins.toString(), inline: true },
      { name: '👋 Members Left', value: growth.leaves.toString(), inline: true },
      { name: `${growthRate} Net Growth`, value: growth.netGrowth.toString(), inline: true }
    )
    .setFooter({ text: `${growth.netGrowth >= 0 ? 'Growing' : 'Declining'} community` })
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });
}

async function handleAnalyticsActivity(interaction: any) {
  const days = interaction.options.getInteger('days') || 7;

  const heatmap = await analyticsDb.getActivityHeatmap(interaction.guildId, days);

  // Find peak hour
  const peakHour = heatmap.reduce((max, curr) => curr.count > max.count ? curr : max, { hour: 0, count: 0 });

  // Format heatmap for display
  const heatmapDisplay = heatmap.length > 0
    ? heatmap.map(h => `${h.hour.toString().padStart(2, '0')}:00 - ${'▓'.repeat(Math.min(Math.ceil(h.count / 10), 20))}`).join('\n')
    : 'Not enough data yet';

  const embed = new EmbedBuilder()
    .setColor(0xFEE75C)
    .setTitle('🔥 Activity Heatmap')
    .setDescription(`Message activity by hour (last ${days} days)`)
    .addFields(
      { name: '📊 Peak Hour', value: `${peakHour.hour}:00 with ${peakHour.count} messages`, inline: false },
      { name: '📈 Activity Chart', value: heatmapDisplay.substring(0, 1000) || 'No activity yet', inline: false }
    )
    .setFooter({ text: 'Each ▓ represents ~10 messages' })
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });
}

async function handleAnalyticsUsers(interaction: any) {
  const timeframe = interaction.options.getString('timeframe') || '7d';
  const hours = timeframe === '24h' ? 24 : timeframe === '7d' ? 168 : 720;

  const messageStats = await analyticsDb.getMessageStats(interaction.guildId, hours);
  const voiceStats = await analyticsDb.getVoiceStats(interaction.guildId, hours);

  const topMessagers = messageStats.topUsers.slice(0, 5).map((u: any, i: number) =>
    `${i + 1}. <@${u.user_id}> - ${u.count} messages`
  ).join('\n') || 'No data yet';

  const topVoice = voiceStats.topUsers.slice(0, 5).map((u: any, i: number) =>
    `${i + 1}. <@${u.user_id}> - ${Math.round(u.total_minutes / 60)}h`
  ).join('\n') || 'No data yet';

  const embed = new EmbedBuilder()
    .setColor(0xEB459E)
    .setTitle('👥 Top Contributors')
    .setDescription(`Most active users (last ${timeframe === '24h' ? '24 hours' : timeframe === '7d' ? '7 days' : '30 days'})`)
    .addFields(
      { name: '💬 Most Messages', value: topMessagers, inline: true },
      { name: '🎙️ Most Voice Time', value: topVoice, inline: true }
    )
    .setFooter({ text: 'Thank you for being active!' })
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });
}

async function handleAnalyticsDetailed(interaction: any) {
  const messageStats = await analyticsDb.getMessageStats(interaction.guildId, 720); // 30 days
  const voiceStats = await analyticsDb.getVoiceStats(interaction.guildId, 720);
  const commandStats = await analyticsDb.getCommandStats(interaction.guildId, 720);
  const growth = await analyticsDb.getMemberGrowth(interaction.guildId, 30);

  const topChannels = messageStats.messagesByChannel.slice(0, 5).map((c: any, i: number) =>
    `${i + 1}. <#${c.channel_id}> - ${c.count} messages`
  ).join('\n') || 'No data yet';

  const embed = new EmbedBuilder()
    .setColor(0x3498DB)
    .setTitle('🔍 Detailed Server Insights')
    .setDescription('Comprehensive statistics for the last 30 days')
    .addFields(
      { name: '💬 Messages', value: `${messageStats.totalMessages} total`, inline: true },
      { name: '🎙️ Voice', value: `${Math.round(voiceStats.totalMinutes / 60)}h total`, inline: true },
      { name: '⚙️ Commands', value: `${commandStats.totalCommands} used`, inline: true },
      { name: '📈 Growth', value: `+${growth.joins} / -${growth.leaves} (${growth.netGrowth >= 0 ? '+' : ''}${growth.netGrowth})`, inline: true },
      { name: '✅ Cmd Success', value: `${Math.round((commandStats.successfulCommands / commandStats.totalCommands) * 100)}%`, inline: true },
      { name: '📅 Period', value: '30 days', inline: true },
      { name: '🔥 Top Channels', value: topChannels, inline: false }
    )
    .setFooter({ text: 'Admin-only detailed analytics' })
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });
}

async function handleAnalyticsCommands(interaction: any) {
  const timeframe = interaction.options.getString('timeframe') || '7d';
  const hours = timeframe === '24h' ? 24 : timeframe === '7d' ? 168 : 720;

  const commandStats = await analyticsDb.getCommandStats(interaction.guildId, hours);

  const topCommands = commandStats.topCommands.slice(0, 10).map((c: any, i: number) =>
    `${i + 1}. \`/${c.command_name}\` - ${c.count} uses`
  ).join('\n') || 'No commands used yet';

  const successRate = commandStats.totalCommands > 0
    ? Math.round((commandStats.successfulCommands / commandStats.totalCommands) * 100)
    : 0;

  const embed = new EmbedBuilder()
    .setColor(0x9B59B6)
    .setTitle('⚙️ Command Usage Statistics')
    .setDescription(`Command analytics (last ${timeframe === '24h' ? '24 hours' : timeframe === '7d' ? '7 days' : '30 days'})`)
    .addFields(
      { name: '📊 Total Commands', value: commandStats.totalCommands.toString(), inline: true },
      { name: '✅ Successful', value: commandStats.successfulCommands.toString(), inline: true },
      { name: '❌ Failed', value: commandStats.failedCommands.toString(), inline: true },
      { name: '📈 Success Rate', value: `${successRate}%`, inline: true },
      { name: '🔥 Most Used Commands', value: topCommands, inline: false }
    )
    .setFooter({ text: 'Admin-only command analytics' })
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });
}

// ═══════════════════════════════════════════════════════════
// INTERACTION HANDLER
// ═══════════════════════════════════════════════════════════

client.on(Events.InteractionCreate, async (interaction) => {
  if (interaction.isChatInputCommand()) {
    console.log(`📞 Command: /${interaction.commandName} from ${interaction.user.tag}`);

    const startTime = Date.now();
    const subcommand = interaction.options.data.find(opt => opt.type === 1)?.name || null;

    try {
      switch (interaction.commandName) {
        case 'level':
          await handleLevelCommand(interaction);
          break;
        case 'leaderboard':
          await handleLeaderboardCommand(interaction);
          break;
        case 'ticket':
          if (interaction.options.getSubcommand() === 'create') {
            await handleTicketCreate(interaction);
          }
          break;
        case 'github':
          await handleGitHubCommand(interaction);
          break;
        case 'docs':
          await handleDocsCommand(interaction);
          break;
        case 'warn':
          await handleWarnCommand(interaction);
          break;
        case 'sponsor':
          await handleSponsorCommand(interaction);
          break;
        case 'analytics':
          await handleAnalyticsCommand(interaction);
          break;
        case 'profile':
          await handleProfileCommand(interaction);
          break;
        case 'help':
          await handleHelpCommand(interaction);
          break;
        default:
          await interaction.reply({ content: '❓ Unknown command. Try `/help` to see all commands.', ephemeral: true });
      }

      // Log successful command execution
      const executionTime = Date.now() - startTime;
      try {
        await analyticsDb.logCommand(
          interaction.user.id,
          interaction.guildId || '',
          interaction.commandName,
          subcommand,
          true,
          null,
          executionTime
        );
      } catch (error) {
        console.error('Analytics logging error:', error);
      }

    } catch (error) {
      console.error('Command error:', error);

      // Log failed command execution
      const executionTime = Date.now() - startTime;
      try {
        await analyticsDb.logCommand(
          interaction.user.id,
          interaction.guildId || '',
          interaction.commandName,
          subcommand,
          false,
          error instanceof Error ? error.message : String(error),
          executionTime
        );
      } catch (logError) {
        console.error('Analytics logging error:', logError);
      }

      const errorMsg = '❌ An error occurred while executing the command!';
      if (interaction.replied || interaction.deferred) {
        await interaction.followUp({ content: errorMsg, ephemeral: true });
      } else {
        await interaction.reply({ content: errorMsg, ephemeral: true });
      }
    }
  }

  // Button interactions
  else if (interaction.isButton()) {
    if (interaction.customId === 'close_ticket') {
      const channel = interaction.channel as TextChannel;

      // Update database
      db.prepare('UPDATE tickets SET status = ?, closed_at = ? WHERE channel_id = ?').run(
        'closed',
        Date.now(),
        channel.id
      );

      const embed = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle('🔒 Ticket Closed')
        .setDescription('This ticket has been closed. The channel will be deleted in 10 seconds.')
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });

      setTimeout(async () => {
        await channel.delete().catch(() => {});
      }, 10000);
    }

    // Role assignment buttons
    else if (interaction.customId.startsWith('role_')) {
      const roleMap: any = {
        'role_announcements': 'Announcements',
        'role_releases': 'Releases',
        'role_events': 'Events'
      };

      const roleName = roleMap[interaction.customId];
      if (!roleName) {
        await interaction.reply({ content: '❌ Invalid role!', ephemeral: true });
        return;
      }

      const role = interaction.guild?.roles.cache.find(r => r.name === roleName);

      if (!role) {
        // Create role if it doesn't exist
        const colors: any = {
          'role_announcements': 0xFF6B35,
          'role_releases': 0x4ECDC4,
          'role_events': 0xF7B801
        };

        const newRole = await interaction.guild?.roles.create({
          name: roleName,
          color: colors[interaction.customId],
          mentionable: true
        });

        if (newRole && interaction.member) {
          await (interaction.member as any).roles.add(newRole);
          await interaction.reply({ content: `✅ You now have the **${roleName}** role!`, ephemeral: true });
        }
      } else {
        const member = interaction.member as any;
        if (member.roles.cache.has(role.id)) {
          await member.roles.remove(role);
          await interaction.reply({ content: `❌ Removed the **${roleName}** role!`, ephemeral: true });
        } else {
          await member.roles.add(role);
          await interaction.reply({ content: `✅ You now have the **${roleName}** role!`, ephemeral: true });
        }
      }
    }

    // Accept rules button
    else if (interaction.customId === 'accept_rules') {
      const embed = new EmbedBuilder()
        .setColor(0x00FF00)
        .setTitle('✅ Rules Accepted')
        .setDescription('Thank you for accepting the rules! You can now participate in the community.')
        .setTimestamp();

      await interaction.reply({ embeds: [embed], ephemeral: true });
    }
  }

  // String select menu interactions
  else if (interaction.isStringSelectMenu()) {
    if (interaction.customId === 'select_interest_roles') {
      const selectedValues = interaction.values;
      const roleMap: any = {
        'plugin-dev': 'Plugin Developer',
        'theme-creator': 'Theme Creator',
        'ai-enthusiast': 'AI Enthusiast',
        'contributor': 'Contributor',
        'content-creator': 'Content Creator',
        'docs-helper': 'Docs Helper',
        'beta-tester': 'Beta Tester',
        'helper': 'Helper'
      };

      const member = interaction.member as any;
      const rolesToAdd = [];

      for (const value of selectedValues) {
        const roleName = roleMap[value];
        let role = interaction.guild?.roles.cache.find(r => r.name === roleName);

        // Create role if it doesn't exist
        if (!role) {
          const colors: any = {
            'plugin-dev': 0x43B581,
            'theme-creator': 0xFAA61A,
            'ai-enthusiast': 0x7289DA,
            'contributor': 0x7289DA,
            'content-creator': 0xF47FFF,
            'docs-helper': 0x95E1D3,
            'beta-tester': 0xFF69B4,
            'helper': 0x99AAB5
          };

          role = await interaction.guild?.roles.create({
            name: roleName,
            color: colors[value],
            hoist: value === 'plugin-dev' || value === 'theme-creator' || value === 'content-creator'
          });
        }

        if (role) rolesToAdd.push(role);
      }

      if (rolesToAdd.length > 0) {
        await member.roles.add(rolesToAdd);
        await interaction.reply({
          content: `✅ You now have ${rolesToAdd.length} interest role(s):\n${rolesToAdd.map((r: any) => `• ${r.name}`).join('\n')}`,
          ephemeral: true
        });
      }
    }

    else if (interaction.customId === 'select_pkm_system') {
      const selectedValues = interaction.values;
      const roleMap: any = {
        'obsidian': 'Obsidian User',
        'notion': 'Notion User',
        'roam': 'Roam User',
        'logseq': 'Logseq User',
        'other-pkm': 'Other PKM'
      };

      const member = interaction.member as any;
      const rolesToAdd = [];

      for (const value of selectedValues) {
        const roleName = roleMap[value];
        let role = interaction.guild?.roles.cache.find(r => r.name === roleName);

        // Create role if it doesn't exist
        if (!role) {
          role = await interaction.guild?.roles.create({
            name: roleName,
            color: 0x95A5A6
          });
        }

        if (role) rolesToAdd.push(role);
      }

      if (rolesToAdd.length > 0) {
        await member.roles.add(rolesToAdd);
        await interaction.reply({
          content: `✅ You now have ${rolesToAdd.length} PKM role(s):\n${rolesToAdd.map((r: any) => `• ${r.name}`).join('\n')}`,
          ephemeral: true
        });
      } else {
        await interaction.reply({ content: '✅ No PKM roles selected.', ephemeral: true });
      }
    }

    else if (interaction.customId === 'select_platform_roles') {
      const selectedValues = interaction.values;
      const roleMap: any = {
        'mac-dev': 'Mac Developer',
        'windows-dev': 'Windows Developer',
        'linux-dev': 'Linux Developer'
      };

      const member = interaction.member as any;
      const rolesToAdd = [];

      for (const value of selectedValues) {
        const roleName = roleMap[value];
        let role = interaction.guild?.roles.cache.find(r => r.name === roleName);

        // Create role if it doesn't exist
        if (!role) {
          role = await interaction.guild?.roles.create({
            name: roleName,
            color: 0x3498DB  // Blue color for platform roles
          });
        }

        if (role) rolesToAdd.push(role);
      }

      if (rolesToAdd.length > 0) {
        await member.roles.add(rolesToAdd);
        await interaction.reply({
          content: `✅ You now have ${rolesToAdd.length} platform role(s):\n${rolesToAdd.map((r: any) => `• ${r.name}`).join('\n')}`,
          ephemeral: true
        });
      } else {
        await interaction.reply({ content: '✅ No platform roles selected.', ephemeral: true });
      }
    }
  }
});

// ═══════════════════════════════════════════════════════════
// ERROR HANDLING
// ═══════════════════════════════════════════════════════════

client.on(Events.Error, (error) => {
  console.error('❌ Discord client error:', error);
});

process.on('SIGINT', () => {
  console.log('\n🛑 Shutting down...');
  db.close();
  process.exit(0);
});

// ═══════════════════════════════════════════════════════════
// LOGIN
// ═══════════════════════════════════════════════════════════

if (!process.env.DISCORD_TOKEN) {
  console.error('❌ DISCORD_TOKEN not found in .env file');
  process.exit(1);
}

console.log('🔑 Logging in...');

client.login(process.env.DISCORD_TOKEN).then(() => {
  console.log('🔐 Login successful!');
}).catch((error) => {
  console.error('❌ Login failed:', error.message);
  process.exit(1);
});

// ═══════════════════════════════════════════════════════════
// GITHUB XP REWARD SYSTEM
// ═══════════════════════════════════════════════════════════

/**
 * GitHub Contribution XP Amounts
 */
const GITHUB_XP_AMOUNTS = {
  commit: 20,
  pr_opened: 50,
  pr_merged: 150,
  issue_created: 50,
  pr_review: 75
};

/**
 * Award XP for GitHub contributions
 * @param discordId Discord user ID
 * @param contributionType Type of contribution (commit, pr_opened, pr_merged, issue_created, pr_review)
 * @param amount Optional custom XP amount (defaults to predefined amounts)
 * @param metadata Additional metadata about the contribution
 * @returns Object with leveledUp boolean and newLevel number
 */
async function awardGitHubXP(
  discordId: string,
  contributionType: 'commit' | 'pr_opened' | 'pr_merged' | 'issue_created' | 'pr_review',
  amount?: number,
  metadata?: {
    repo?: string;
    title?: string;
    url?: string;
    additions?: number;
    deletions?: number;
  }
): Promise<{ leveledUp: boolean; newLevel: number; oldLevel: number }> {
  try {
    // Get user from database
    const user = getOrCreateUser(discordId, 'Unknown');

    // Calculate XP amount
    const xpAmount = amount || GITHUB_XP_AMOUNTS[contributionType];
    const oldXP = user.xp;
    const oldLevel = user.level;
    const newXP = oldXP + xpAmount;
    const newLevel = levelFromXP(newXP);

    // Update user XP and level
    db.prepare('UPDATE users SET xp = ?, level = ? WHERE user_id = ?').run(
      newXP,
      newLevel,
      discordId
    );

    // Log contribution to database
    db.prepare(`
      INSERT INTO github_contributions (discord_id, type, repo, title, url, additions, deletions, xp_awarded, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      discordId,
      contributionType,
      metadata?.repo || 'unknown',
      metadata?.title || 'Contribution',
      metadata?.url || '',
      metadata?.additions || 0,
      metadata?.deletions || 0,
      xpAmount,
      Date.now()
    );

    // Check for level up
    const leveledUp = newLevel > oldLevel;

    if (leveledUp) {
      console.log(`🎉 User ${discordId} leveled up from ${oldLevel} to ${newLevel} via GitHub contribution`);
    }

    return {
      leveledUp,
      newLevel,
      oldLevel
    };
  } catch (error) {
    console.error('Error awarding GitHub XP:', error);
    return {
      leveledUp: false,
      newLevel: 0,
      oldLevel: 0
    };
  }
}

export default client;
export { awardGitHubXP, GITHUB_XP_AMOUNTS, GitHubRoleService };
