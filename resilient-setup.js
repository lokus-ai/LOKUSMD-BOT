const { Client, GatewayIntentBits, PermissionFlagsBits, ChannelType } = require('discord.js');
require('dotenv').config();

const client = new Client({
    intents: [GatewayIntentBits.Guilds]
});

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

let successCount = 0;
let skipCount = 0;
let createdRoles = {};

// Helper to safely create something
async function safeCreate(name, createFn) {
    try {
        const result = await createFn();
        console.log(`  ✅ ${name} created`);
        successCount++;
        await delay(2000);
        return result;
    } catch (error) {
        console.log(`  ⏭️  ${name} skipped: ${error.message}`);
        skipCount++;
        await delay(1000);
        return null;
    }
}

client.once('ready', async () => {
    console.log(`✅ Logged in as ${client.user.tag}`);

    // Wait a bit for guilds to cache
    await delay(2000);

    console.log(`\n🔍 Debug Info:`);
    console.log(`  Bot is in ${client.guilds.cache.size} guild(s)`);
    client.guilds.cache.forEach(g => console.log(`  - ${g.name} (${g.id})`));

    const guildId = process.env.GUILD_ID;
    console.log(`  Looking for guild ID: ${guildId}\n`);

    const guild = client.guilds.cache.get(guildId) || await client.guilds.fetch(guildId).catch(() => null);

    if (!guild) {
        console.error('❌ Guild not found! Make sure:');
        console.error('  1. Bot is added to your server');
        console.error('  2. GUILD_ID in .env is correct');
        console.error('  3. Bot has Guilds intent enabled');
        process.exit(1);
    }

    console.log(`🛠️ Setting up: ${guild.name}`);
    console.log('💡 Will skip operations that fail and continue...\n');

    try {
        // Step 1: Create roles
        console.log('⚙️  Step 1/5: Creating roles...');

        createdRoles.admin = await safeCreate('👑 Admin role', () =>
            guild.roles.create({
                name: '👑 LOKUS ADMIN',
                color: 0x6C5CE7,
                permissions: [PermissionFlagsBits.Administrator],
                hoist: true,
                mentionable: true
            })
        );

        createdRoles.mod = await safeCreate('🛡️ Moderator role', () =>
            guild.roles.create({
                name: '🛡️ MODERATOR',
                color: 0x00B894,
                permissions: [
                    PermissionFlagsBits.ManageMessages,
                    PermissionFlagsBits.KickMembers,
                    PermissionFlagsBits.ModerateMembers
                ],
                hoist: true,
                mentionable: true
            })
        );

        createdRoles.dev = await safeCreate('🚀 Developer role', () =>
            guild.roles.create({
                name: '🚀 DEVELOPER',
                color: 0x00D2D3,
                permissions: [PermissionFlagsBits.ManageMessages],
                hoist: true,
                mentionable: true
            })
        );

        createdRoles.member = await safeCreate('✨ Member role', () =>
            guild.roles.create({
                name: '✨ MEMBER',
                color: 0x74B9FF,
                permissions: [],
                hoist: false,
                mentionable: false
            })
        );

        console.log('');

        // Step 2: Create categories
        console.log('⚙️  Step 2/5: Creating categories...');

        const infoCategory = await safeCreate('📌 Information category', () =>
            guild.channels.create({
                name: '📌 INFORMATION',
                type: ChannelType.GuildCategory
            })
        );

        const communityCategory = await safeCreate('💬 Community category', () =>
            guild.channels.create({
                name: '💬 COMMUNITY',
                type: ChannelType.GuildCategory
            })
        );

        const devCategory = await safeCreate('👨‍💻 Development category', () =>
            guild.channels.create({
                name: '👨‍💻 DEVELOPMENT',
                type: ChannelType.GuildCategory
            })
        );

        const supportCategory = await safeCreate('🎫 Support category', () =>
            guild.channels.create({
                name: '🎫 SUPPORT',
                type: ChannelType.GuildCategory
            })
        );

        console.log('');

        // Step 3: Create info channels
        console.log('⚙️  Step 3/5: Creating info channels...');

        if (infoCategory) {
            await safeCreate('📢 Announcements channel', () =>
                guild.channels.create({
                    name: '📢-announcements',
                    type: ChannelType.GuildText,
                    parent: infoCategory.id,
                    permissionOverwrites: [
                        {
                            id: guild.roles.everyone.id,
                            deny: [PermissionFlagsBits.SendMessages]
                        }
                    ]
                })
            );

            await safeCreate('📜 Rules channel', () =>
                guild.channels.create({
                    name: '📜-rules',
                    type: ChannelType.GuildText,
                    parent: infoCategory.id,
                    permissionOverwrites: [
                        {
                            id: guild.roles.everyone.id,
                            deny: [PermissionFlagsBits.SendMessages]
                        }
                    ]
                })
            );

            await safeCreate('🔗 Links channel', () =>
                guild.channels.create({
                    name: '🔗-links',
                    type: ChannelType.GuildText,
                    parent: infoCategory.id
                })
            );
        } else {
            console.log('  ⏭️  Skipping info channels (no category)');
        }

        console.log('');

        // Step 4: Create community channels
        console.log('⚙️  Step 4/5: Creating community channels...');

        if (communityCategory) {
            await safeCreate('💬 General channel', () =>
                guild.channels.create({
                    name: '💬-general',
                    type: ChannelType.GuildText,
                    parent: communityCategory.id
                })
            );

            await safeCreate('🎮 Off-topic channel', () =>
                guild.channels.create({
                    name: '🎮-off-topic',
                    type: ChannelType.GuildText,
                    parent: communityCategory.id
                })
            );

            await safeCreate('🎨 Showcase channel', () =>
                guild.channels.create({
                    name: '🎨-showcase',
                    type: ChannelType.GuildText,
                    parent: communityCategory.id
                })
            );

            await safeCreate('👋 Introductions channel', () =>
                guild.channels.create({
                    name: '👋-introductions',
                    type: ChannelType.GuildText,
                    parent: communityCategory.id
                })
            );
        } else {
            console.log('  ⏭️  Skipping community channels (no category)');
        }

        console.log('');

        // Step 5: Create development channels - THE PROBLEMATIC STEP!
        console.log('⚙️  Step 5/5: Creating development channels...');

        if (devCategory) {
            await safeCreate('💻 Dev general channel', () =>
                guild.channels.create({
                    name: '💻-dev-general',
                    type: ChannelType.GuildText,
                    parent: devCategory.id
                })
            );

            await safeCreate('🐛 Bug reports channel', () =>
                guild.channels.create({
                    name: '🐛-bug-reports',
                    type: ChannelType.GuildText,
                    parent: devCategory.id
                })
            );

            await safeCreate('💡 Feature requests channel', () =>
                guild.channels.create({
                    name: '💡-feature-requests',
                    type: ChannelType.GuildText,
                    parent: devCategory.id
                })
            );

            await safeCreate('📝 Changelog channel', () =>
                guild.channels.create({
                    name: '📝-changelog',
                    type: ChannelType.GuildText,
                    parent: devCategory.id,
                    permissionOverwrites: [
                        {
                            id: guild.roles.everyone.id,
                            deny: [PermissionFlagsBits.SendMessages]
                        }
                    ]
                })
            );

            // Try analytics channel with special permissions (might fail)
            if (createdRoles.admin) {
                await safeCreate('📊 Analytics channel', () =>
                    guild.channels.create({
                        name: '📊-analytics',
                        type: ChannelType.GuildText,
                        parent: devCategory.id,
                        permissionOverwrites: [
                            {
                                id: guild.roles.everyone.id,
                                deny: [PermissionFlagsBits.ViewChannel]
                            },
                            {
                                id: createdRoles.admin.id,
                                allow: [PermissionFlagsBits.ViewChannel]
                            }
                        ]
                    })
                );
            } else {
                console.log('  ⏭️  Skipping analytics channel (no admin role)');
            }
        } else {
            console.log('  ⏭️  Skipping development channels (no category)');
        }

        console.log('');

        // Success!
        console.log('═══════════════════════════════════════');
        console.log('🎉 SETUP COMPLETE!');
        console.log('═══════════════════════════════════════');
        console.log(`\n📊 Summary:`);
        console.log(`  ✅ Successfully created: ${successCount} items`);
        console.log(`  ⏭️  Skipped: ${skipCount} items`);
        console.log(`  📁 Total roles: ${guild.roles.cache.size}`);
        console.log(`  📁 Total channels: ${guild.channels.cache.size}`);
        console.log('\n✨ Your server is ready!');
        console.log('💡 Tip: Some items were skipped due to permissions.');
        console.log('   The bot needs "Administrator" permission for full setup.\n');

        process.exit(0);

    } catch (error) {
        console.error('\n❌ Unexpected error:', error.message);
        console.error('Stack:', error.stack);
        process.exit(1);
    }
});

client.on('error', (error) => {
    console.error('❌ Discord error:', error.message);
});

console.log('🔐 Logging in...');
client.login(process.env.DISCORD_TOKEN).catch(error => {
    console.error('❌ Login failed:', error.message);
    process.exit(1);
});
