const { REST, Routes, SlashCommandBuilder } = require('discord.js');
require('dotenv').config();

const commands = [
  new SlashCommandBuilder()
    .setName('lokus')
    .setDescription('Lokus bot commands')
    .addSubcommand(subcommand =>
      subcommand
        .setName('ping')
        .setDescription('Test Lokus bot connection')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('help')
        .setDescription('Show Lokus bot help')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('setup')
        .setDescription('Lokus bot setup guide')
    ),
];

const rest = new REST().setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log('🔄 Deploying GLOBAL Lokus commands (may take up to 1 hour)...');

    // Deploy globally instead of guild-specific
    await rest.put(
      Routes.applicationCommands(process.env.DISCORD_CLIENT_ID),
      { body: commands },
    );

    console.log('✅ Successfully deployed GLOBAL Lokus commands!');
    console.log('');
    console.log('⏳ Commands may take up to 1 hour to appear globally');
    console.log('🎯 Try: /lokus ping');
  } catch (error) {
    console.error('❌ Error:', error);
  }
})();