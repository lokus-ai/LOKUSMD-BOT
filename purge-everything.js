const { Client, GatewayIntentBits } = require('discord.js');
require('dotenv').config();

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const delay = ms => new Promise(r => setTimeout(r, ms));

client.once('ready', async () => {
    console.log(`✅ ${client.user.tag} ready!`);
    await delay(2000);
    
    const guild = client.guilds.cache.first();
    if (!guild) { 
        console.error('❌ No guild found!'); 
        process.exit(1); 
    }
    
    console.log(`\n🔥 PURGING EVERYTHING FROM: ${guild.name}`);
    console.log(`⚠️  THIS WILL DELETE ALL ROLES AND CHANNELS!\n`);
    
    let deletedRoles = 0;
    let deletedChannels = 0;
    let skippedRoles = 0;
    let skippedChannels = 0;
    
    try {
        // DELETE ALL CHANNELS
        console.log('\n🗑️  Deleting all channels...');
        const channels = guild.channels.cache.filter(c => c.deletable);
        
        for (const [id, channel] of channels) {
            try {
                await channel.delete();
                console.log(`  ✅ Deleted: ${channel.name}`);
                deletedChannels++;
                await delay(1000); // Rate limit protection
            } catch (e) {
                console.log(`  ⏭️  Skipped: ${channel.name} (${e.message})`);
                skippedChannels++;
            }
        }
        
        // DELETE ALL ROLES
        console.log('\n🗑️  Deleting all roles...');
        const roles = guild.roles.cache.filter(r => 
            r.id !== guild.id && // Not @everyone
            !r.managed && // Not bot roles
            r.editable // Can delete
        );
        
        for (const [id, role] of roles) {
            try {
                await role.delete();
                console.log(`  ✅ Deleted: ${role.name}`);
                deletedRoles++;
                await delay(1000); // Rate limit protection
            } catch (e) {
                console.log(`  ⏭️  Skipped: ${role.name} (${e.message})`);
                skippedRoles++;
            }
        }
        
        console.log(`\n═══════════════════════════════`);
        console.log(`🔥 PURGE COMPLETE!`);
        console.log(`═══════════════════════════════`);
        console.log(`🗑️  Deleted Channels: ${deletedChannels}`);
        console.log(`⏭️  Skipped Channels: ${skippedChannels}`);
        console.log(`🗑️  Deleted Roles: ${deletedRoles}`);
        console.log(`⏭️  Skipped Roles: ${skippedRoles}`);
        console.log(`\n✨ Server wiped clean!\n`);
        
    } catch(e) {
        console.error('\n❌ Error during purge:', e.message);
    }
    
    process.exit(0);
});

console.log('🔐 Logging in...');
client.login(process.env.DISCORD_TOKEN);
