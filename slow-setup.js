const { Client, GatewayIntentBits, PermissionFlagsBits, ChannelType } = require('discord.js');
require('dotenv').config();

const client = new Client({
    intents: [GatewayIntentBits.Guilds]
});

// Helper function to add delay
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

client.once('ready', async () => {
    console.log(`✅ Logged in as ${client.user.tag}`);

    const guildId = process.env.GUILD_ID;
    const guild = client.guilds.cache.get(guildId);

    if (!guild) {
        console.error('❌ Guild not found!');
        process.exit(1);
    }

    console.log(`🛠️ Setting up: ${guild.name}`);
    console.log('⏱️  Using delays to avoid rate limits...\n');

    try {
        // Step 1: Create roles (with delays)
        console.log('⚙️  Step 1/5: Creating roles...');

        const adminRole = await guild.roles.create({
            name: '👑 LOKUS ADMIN',
            color: 0x6C5CE7,
            permissions: [PermissionFlagsBits.Administrator],
            hoist: true,
            mentionable: true
        });
        console.log('  ✅ Admin role created');
        await delay(2000); // 2 second delay

        const modRole = await guild.roles.create({
            name: '🛡️ MODERATOR',
            color: 0x00B894,
            permissions: [
                PermissionFlagsBits.ManageMessages,
                PermissionFlagsBits.KickMembers,
                PermissionFlagsBits.ModerateMembers
            ],
            hoist: true,
            mentionable: true
        });
        console.log('  ✅ Moderator role created');
        await delay(2000);

        const devRole = await guild.roles.create({
            name: '🚀 DEVELOPER',
            color: 0x00D2D3,
            permissions: [PermissionFlagsBits.ManageMessages],
            hoist: true,
            mentionable: true
        });
        console.log('  ✅ Developer role created');
        await delay(2000);

        const memberRole = await guild.roles.create({
            name: '✨ MEMBER',
            color: 0x74B9FF,
            permissions: [],
            hoist: false,
            mentionable: false
        });
        console.log('  ✅ Member role created\n');
        await delay(2000);

        // Step 2: Create categories (with delays)
        console.log('⚙️  Step 2/5: Creating categories...');

        const infoCategory = await guild.channels.create({
            name: '📌 INFORMATION',
            type: ChannelType.GuildCategory
        });
        console.log('  ✅ Information category created');
        await delay(3000);

        const communityCategory = await guild.channels.create({
            name: '💬 COMMUNITY',
            type: ChannelType.GuildCategory
        });
        console.log('  ✅ Community category created');
        await delay(3000);

        const devCategory = await guild.channels.create({
            name: '👨‍💻 DEVELOPMENT',
            type: ChannelType.GuildCategory
        });
        console.log('  ✅ Development category created');
        await delay(3000);

        const supportCategory = await guild.channels.create({
            name: '🎫 SUPPORT',
            type: ChannelType.GuildCategory
        });
        console.log('  ✅ Support category created\n');
        await delay(3000);

        // Step 3: Create info channels (with delays)
        console.log('⚙️  Step 3/5: Creating info channels...');

        await guild.channels.create({
            name: '📢-announcements',
            type: ChannelType.GuildText,
            parent: infoCategory.id,
            permissionOverwrites: [
                {
                    id: guild.roles.everyone.id,
                    deny: [PermissionFlagsBits.SendMessages]
                }
            ]
        });
        console.log('  ✅ Announcements channel created');
        await delay(3000);

        await guild.channels.create({
            name: '📜-rules',
            type: ChannelType.GuildText,
            parent: infoCategory.id,
            permissionOverwrites: [
                {
                    id: guild.roles.everyone.id,
                    deny: [PermissionFlagsBits.SendMessages]
                }
            ]
        });
        console.log('  ✅ Rules channel created');
        await delay(3000);

        await guild.channels.create({
            name: '🔗-links',
            type: ChannelType.GuildText,
            parent: infoCategory.id
        });
        console.log('  ✅ Links channel created\n');
        await delay(3000);

        // Step 4: Create community channels (with delays)
        console.log('⚙️  Step 4/5: Creating community channels...');

        await guild.channels.create({
            name: '💬-general',
            type: ChannelType.GuildText,
            parent: communityCategory.id
        });
        console.log('  ✅ General channel created');
        await delay(3000);

        await guild.channels.create({
            name: '🎮-off-topic',
            type: ChannelType.GuildText,
            parent: communityCategory.id
        });
        console.log('  ✅ Off-topic channel created');
        await delay(3000);

        await guild.channels.create({
            name: '🎨-showcase',
            type: ChannelType.GuildText,
            parent: communityCategory.id
        });
        console.log('  ✅ Showcase channel created\n');
        await delay(3000);

        // Step 5: Create development channels (with delays) - THIS IS WHERE IT WAS FAILING!
        console.log('⚙️  Step 5/5: Creating development channels...');

        await guild.channels.create({
            name: '💻-dev-general',
            type: ChannelType.GuildText,
            parent: devCategory.id
        });
        console.log('  ✅ Dev general channel created');
        await delay(3000); // KEY: Adding delay here!

        await guild.channels.create({
            name: '🐛-bug-reports',
            type: ChannelType.GuildText,
            parent: devCategory.id
        });
        console.log('  ✅ Bug reports channel created');
        await delay(3000);

        await guild.channels.create({
            name: '💡-feature-requests',
            type: ChannelType.GuildText,
            parent: devCategory.id
        });
        console.log('  ✅ Feature requests channel created');
        await delay(3000);

        await guild.channels.create({
            name: '📊-analytics',
            type: ChannelType.GuildText,
            parent: devCategory.id,
            permissionOverwrites: [
                {
                    id: guild.roles.everyone.id,
                    deny: [PermissionFlagsBits.ViewChannel]
                },
                {
                    id: adminRole.id,
                    allow: [PermissionFlagsBits.ViewChannel]
                }
            ]
        });
        console.log('  ✅ Analytics channel created\n');
        await delay(3000);

        // Success!
        console.log('🎉 SETUP COMPLETE!');
        console.log('✅ All roles and channels created successfully!');
        console.log('\n📊 Summary:');
        console.log(`  • ${guild.roles.cache.size} roles`);
        console.log(`  • ${guild.channels.cache.size} channels`);
        console.log('\n✨ Your server is ready!');

        process.exit(0);

    } catch (error) {
        console.error('\n❌ Setup failed:', error.message);
        console.error('Stack:', error.stack);
        process.exit(1);
    }
});

client.login(process.env.DISCORD_TOKEN);
