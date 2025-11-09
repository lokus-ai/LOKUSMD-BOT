const { REST, Routes, SlashCommandBuilder } = require('discord.js');
require('dotenv').config();

const commands = [
  new SlashCommandBuilder()
    .setName('lokus-ping')
    .setDescription('Test Lokus bot connection'),
  
  new SlashCommandBuilder()
    .setName('lokus-setup')
    .setDescription('Lokus bot setup guide'),
    
  new SlashCommandBuilder()
    .setName('lokus-help')
    .setDescription('Lokus bot help and commands'),
];

const rest = new REST().setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log('🔄 Deploying Lokus slash commands...');

    await rest.put(
      Routes.applicationGuildCommands(process.env.DISCORD_CLIENT_ID, process.env.GUILD_ID),
      { body: commands },
    );

    console.log('✅ Successfully deployed Lokus slash commands!');
    console.log('');
    console.log('🎯 Try these commands in Discord:');
    console.log('   /lokus-ping');
    console.log('   /lokus-setup');  
    console.log('   /lokus-help');
  } catch (error) {
    console.error('❌ Error deploying commands:', error);
    
    if (error.code === 50001) {
      console.log('');
      console.log('🔧 PERMISSION FIX NEEDED:');
      console.log('1. Go to Discord Developer Portal');
      console.log('2. OAuth2 → URL Generator');
      console.log('3. Scopes: bot + applications.commands');
      console.log('4. Permissions: Administrator'); 
      console.log('5. Re-invite bot with new URL');
    }
  }
})();