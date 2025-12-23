const { Client, GatewayIntentBits } = require('discord.js');
require('dotenv').config();

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('ready', async () => {
    console.log(`✅ Logged in as ${client.user.tag}\n`);

    const guild = client.guilds.cache.first();
    if (!guild) {
        console.error('❌ No guild found!');
        process.exit(1);
    }

    console.log(`🧹 Cleaning up old messages in introductions...\n`);

    try {
        const introChannel = guild.channels.cache.find(c => c.name === 'introductions');

        if (!introChannel) {
            console.log('⚠️  Introductions channel not found!');
            process.exit(1);
        }

        // Fetch pinned messages
        const pinnedMessages = await introChannel.messages.fetchPinned();
        console.log(`Found ${pinnedMessages.size} pinned message(s)`);

        // Delete all pinned messages (they're the old onboarding messages)
        for (const [id, message] of pinnedMessages) {
            if (message.author.id === client.user.id) {
                await message.delete();
                console.log(`✅ Deleted old onboarding message (ID: ${id})`);
            }
        }

        console.log(`\n✅ Cleanup complete!`);
        console.log(`\nNow run: node setup-clean-onboarding.js`);
        console.log(`This will post the updated onboarding without sponsor button\n`);

    } catch (error) {
        console.error('❌ Error:', error.message);
    }

    process.exit(0);
});

console.log('🔐 Logging in...');
client.login(process.env.DISCORD_TOKEN);
