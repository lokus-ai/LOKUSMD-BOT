const { Client, GatewayIntentBits } = require('discord.js');
require('dotenv').config();

const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages
    ]
});

const delay = ms => new Promise(r => setTimeout(r, ms));

client.once('ready', async () => {
    console.log(`\n✅ Logged in as ${client.user.tag}\n`);
    await delay(2000);

    const guild = client.guilds.cache.first();
    if (!guild) {
        console.error('❌ No guild found!');
        process.exit(1);
    }

    console.log(`🔥 NUKING SERVER: ${guild.name}`);
    console.log(`⚠️  Deleting EVERYTHING!\n`);

    let stats = {
        channels: { deleted: 0, failed: 0 },
        roles: { deleted: 0, failed: 0 }
    };

    try {
        // PHASE 1: DELETE CHANNELS
        console.log('📍 PHASE 1: Deleting channels...\n');

        const channels = Array.from(guild.channels.cache.values());
        console.log(`Found ${channels.length} channels to process\n`);

        for (const channel of channels) {
            try {
                if (channel.deletable) {
                    await channel.delete();
                    console.log(`  ✅ Deleted channel: ${channel.name}`);
                    stats.channels.deleted++;
                } else {
                    console.log(`  ⏭️  Cannot delete: ${channel.name} (not deletable)`);
                    stats.channels.failed++;
                }
                await delay(1500); // Rate limit safety
            } catch (e) {
                console.log(`  ❌ Failed: ${channel.name} - ${e.message}`);
                stats.channels.failed++;
                await delay(1000);
            }
        }

        console.log(`\n✅ Channels phase complete!\n`);
        await delay(3000);

        // PHASE 2: DELETE ROLES
        console.log('📍 PHASE 2: Deleting roles...\n');

        const roles = Array.from(guild.roles.cache.values()).filter(r =>
            r.id !== guild.id && // Not @everyone
            !r.managed // Not bot-managed roles
        );

        console.log(`Found ${roles.length} roles to process\n`);

        for (const role of roles) {
            try {
                if (role.editable) {
                    await role.delete();
                    console.log(`  ✅ Deleted role: ${role.name}`);
                    stats.roles.deleted++;
                } else {
                    console.log(`  ⏭️  Cannot delete: ${role.name} (not editable)`);
                    stats.roles.failed++;
                }
                await delay(1500); // Rate limit safety
            } catch (e) {
                console.log(`  ❌ Failed: ${role.name} - ${e.message}`);
                stats.roles.failed++;
                await delay(1000);
            }
        }

        console.log(`\n✅ Roles phase complete!\n`);

        // SUMMARY
        console.log(`\n═══════════════════════════════════════`);
        console.log(`🔥 NUKE COMPLETE!`);
        console.log(`═══════════════════════════════════════`);
        console.log(`\n📊 STATISTICS:`);
        console.log(`\nChannels:`);
        console.log(`  ✅ Deleted: ${stats.channels.deleted}`);
        console.log(`  ❌ Failed: ${stats.channels.failed}`);
        console.log(`\nRoles:`);
        console.log(`  ✅ Deleted: ${stats.roles.deleted}`);
        console.log(`  ❌ Failed: ${stats.roles.failed}`);
        console.log(`\n✨ Server has been nuked!\n`);

    } catch(e) {
        console.error(`\n❌ Critical error: ${e.message}`);
        console.error(e.stack);
    }

    process.exit(0);
});

client.on('error', (error) => {
    console.error('❌ Discord error:', error.message);
});

console.log('🔐 Logging in to Discord...');
client.login(process.env.DISCORD_TOKEN).catch(err => {
    console.error('❌ Login failed:', err.message);
    process.exit(1);
});
