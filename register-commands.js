const { REST, Routes, ApplicationCommandOptionType } = require('discord.js');
require('dotenv').config();

const commands = [
  {
    name: 'level',
    description: 'Check your level and XP',
    options: [
      {
        name: 'user',
        description: 'User to check (optional)',
        type: ApplicationCommandOptionType.User,
        required: false
      }
    ]
  },
  {
    name: 'leaderboard',
    description: 'View the XP leaderboard'
  },
  {
    name: 'ticket',
    description: 'Ticket system commands',
    options: [
      {
        name: 'create',
        description: 'Create a support ticket',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: 'category',
            description: 'Ticket category',
            type: ApplicationCommandOptionType.String,
            required: true,
            choices: [
              { name: '🔧 Technical Support', value: 'technical' },
              { name: '🐛 Bug Report', value: 'bug' },
              { name: '💼 Enterprise Inquiry', value: 'enterprise' },
              { name: '🤝 Partnership', value: 'partnership' },
              { name: '🔌 Plugin Review', value: 'plugin' },
              { name: '❓ General Help', value: 'general' }
            ]
          }
        ]
      },
      {
        name: 'close',
        description: 'Close your ticket',
        type: ApplicationCommandOptionType.Subcommand
      }
    ]
  },
  {
    name: 'github',
    description: 'GitHub integration commands',
    options: [
      {
        name: 'issues',
        description: 'Search GitHub issues',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: 'query',
            description: 'Search query',
            type: ApplicationCommandOptionType.String,
            required: false
          }
        ]
      },
      {
        name: 'pr',
        description: 'Get PR status',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: 'number',
            description: 'PR number',
            type: ApplicationCommandOptionType.Integer,
            required: true
          }
        ]
      },
      {
        name: 'release',
        description: 'Get latest release info',
        type: ApplicationCommandOptionType.Subcommand
      },
      {
        name: 'verify-bio',
        description: 'Verify your GitHub account via bio',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: 'username',
            description: 'Your GitHub username',
            type: ApplicationCommandOptionType.String,
            required: true
          }
        ]
      },
      {
        name: 'verify-bio-confirm',
        description: 'Complete bio verification after adding code to your GitHub bio',
        type: ApplicationCommandOptionType.Subcommand
      },
      {
        name: 'stats',
        description: 'View GitHub contribution stats',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: 'user',
            description: 'User to check (optional)',
            type: ApplicationCommandOptionType.User,
            required: false
          }
        ]
      },
      {
        name: 'leaderboard',
        description: 'View GitHub contributors leaderboard',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: 'timeframe',
            description: 'Leaderboard timeframe',
            type: ApplicationCommandOptionType.String,
            required: false,
            choices: [
              { name: 'All Time', value: 'all' },
              { name: 'This Week', value: 'weekly' },
              { name: 'This Month', value: 'monthly' }
            ]
          }
        ]
      },
      {
        name: 'sync',
        description: 'Manually sync your GitHub contributions',
        type: ApplicationCommandOptionType.Subcommand
      }
    ]
  },
  {
    name: 'profile',
    description: 'View user profile with Discord and GitHub stats',
    options: [
      {
        name: 'user',
        description: 'User to check (optional)',
        type: ApplicationCommandOptionType.User,
        required: false
      }
    ]
  },
  {
    name: 'docs',
    description: 'Search Lokus documentation',
    options: [
      {
        name: 'topic',
        description: 'Documentation topic',
        type: ApplicationCommandOptionType.String,
        required: true,
        choices: [
          { name: '🚀 Getting Started', value: 'getting-started' },
          { name: '📦 Installation', value: 'installation' },
          { name: '🔌 Plugin Development', value: 'plugin-dev' },
          { name: '🤖 MCP Integration', value: 'mcp' },
          { name: '📊 Bases (Database Views)', value: 'bases' },
          { name: '🔗 Knowledge Graph', value: 'graph' },
          { name: '🎨 Canvas', value: 'canvas' },
          { name: '⚡ Quantum Search', value: 'search' }
        ]
      }
    ]
  },
  {
    name: 'warn',
    description: 'Warn a user (Moderators only)',
    options: [
      {
        name: 'user',
        description: 'User to warn',
        type: ApplicationCommandOptionType.User,
        required: true
      },
      {
        name: 'reason',
        description: 'Reason for warning',
        type: ApplicationCommandOptionType.String,
        required: true
      }
    ]
  },
  {
    name: 'warnings',
    description: 'View warnings for a user',
    options: [
      {
        name: 'user',
        description: 'User to check',
        type: ApplicationCommandOptionType.User,
        required: true
      }
    ]
  },
  {
    name: 'report',
    description: 'Report a user or message',
    options: [
      {
        name: 'user',
        description: 'User to report',
        type: ApplicationCommandOptionType.User,
        required: true
      },
      {
        name: 'reason',
        description: 'Reason for report',
        type: ApplicationCommandOptionType.String,
        required: true
      }
    ]
  },
  {
    name: 'help',
    description: 'Show all bot commands and features'
  },
  {
    name: 'sponsor',
    description: 'Manage sponsor role (Admins only)',
    options: [
      {
        name: 'action',
        description: 'Add or remove sponsor role',
        type: ApplicationCommandOptionType.String,
        required: true,
        choices: [
          { name: 'Add Sponsor', value: 'add' },
          { name: 'Remove Sponsor', value: 'remove' }
        ]
      },
      {
        name: 'user',
        description: 'User to assign/remove sponsor role',
        type: ApplicationCommandOptionType.User,
        required: true
      }
    ]
  },
  {
    name: 'analytics',
    description: 'View server analytics and insights',
    options: [
      {
        name: 'server',
        description: 'View general server statistics',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: 'timeframe',
            description: 'Time period to analyze',
            type: ApplicationCommandOptionType.String,
            required: false,
            choices: [
              { name: 'Last 24 hours', value: '24h' },
              { name: 'Last 7 days', value: '7d' },
              { name: 'Last 30 days', value: '30d' }
            ]
          }
        ]
      },
      {
        name: 'growth',
        description: 'View member growth trends',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: 'days',
            description: 'Number of days to analyze',
            type: ApplicationCommandOptionType.Integer,
            required: false,
            choices: [
              { name: '7 days', value: 7 },
              { name: '30 days', value: 30 },
              { name: '90 days', value: 90 }
            ]
          }
        ]
      },
      {
        name: 'activity',
        description: 'View activity heatmap and peak times',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: 'days',
            description: 'Number of days to analyze',
            type: ApplicationCommandOptionType.Integer,
            required: false,
            choices: [
              { name: '7 days', value: 7 },
              { name: '30 days', value: 30 }
            ]
          }
        ]
      },
      {
        name: 'users',
        description: 'View top contributors',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: 'timeframe',
            description: 'Time period to analyze',
            type: ApplicationCommandOptionType.String,
            required: false,
            choices: [
              { name: 'Last 24 hours', value: '24h' },
              { name: 'Last 7 days', value: '7d' },
              { name: 'Last 30 days', value: '30d' }
            ]
          }
        ]
      },
      {
        name: 'detailed',
        description: 'View detailed server insights (Admins only)',
        type: ApplicationCommandOptionType.Subcommand
      },
      {
        name: 'commands',
        description: 'View command usage statistics (Admins only)',
        type: ApplicationCommandOptionType.Subcommand,
        options: [
          {
            name: 'timeframe',
            description: 'Time period to analyze',
            type: ApplicationCommandOptionType.String,
            required: false,
            choices: [
              { name: 'Last 24 hours', value: '24h' },
              { name: 'Last 7 days', value: '7d' },
              { name: 'Last 30 days', value: '30d' }
            ]
          }
        ]
      }
    ]
  }
];

const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log('🔄 Registering slash commands...\n');

    const data = await rest.put(
      Routes.applicationGuildCommands(
        process.env.DISCORD_CLIENT_ID,
        process.env.GUILD_ID
      ),
      { body: commands }
    );

    console.log(`✅ Successfully registered ${commands.length} slash commands!\n`);
    console.log('📋 Registered commands:');
    commands.forEach(cmd => {
      console.log(`   /${cmd.name} - ${cmd.description}`);
    });
    console.log('\n🎉 Commands are now available in your Discord server!');
    console.log('   Type "/" in Discord to see all commands\n');

  } catch (error) {
    console.error('❌ Error registering commands:', error);
  }
})();
