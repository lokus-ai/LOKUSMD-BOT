const { Client, GatewayIntentBits, PermissionFlagsBits, ChannelType } = require('discord.js');
require('dotenv').config();

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const delay = ms => new Promise(r => setTimeout(r, ms));

client.once('ready', async () => {
    console.log(`\n✅ Logged in as ${client.user.tag}\n`);
    await delay(2000);

    const guild = client.guilds.cache.first();
    if (!guild) {
        console.error('❌ No guild found!');
        process.exit(1);
    }

    console.log(`🏗️  SETTING UP OPEN SOURCE PROJECT SERVER: ${guild.name}\n`);

    let count = 0;
    const safe = async (name, fn) => {
        try {
            const r = await fn();
            console.log(`✅ ${++count}. ${name}`);
            await delay(2000);
            return r;
        } catch (e) {
            console.log(`❌ ${++count}. ${name} - ${e.message}`);
            await delay(1000);
            return null;
        }
    };

    try {
        // ═══════════════════════════════════════
        // PHASE 1: CREATE ROLE HIERARCHY
        // ═══════════════════════════════════════
        console.log('\n🎭 PHASE 1: Creating Role Hierarchy\n');

        const roles = {
            // Leadership
            projectLead: await safe('Project Lead', () => guild.roles.create({
                name: '👑 Project Lead',
                color: 0xFF0000,
                permissions: [PermissionFlagsBits.Administrator],
                hoist: true,
                mentionable: true
            })),

            coreTeam: await safe('Core Team', () => guild.roles.create({
                name: '⚡ Core Team',
                color: 0xFF6B6B,
                permissions: [
                    PermissionFlagsBits.ManageChannels,
                    PermissionFlagsBits.ManageRoles,
                    PermissionFlagsBits.ManageMessages,
                    PermissionFlagsBits.ManageThreads,
                    PermissionFlagsBits.ModerateMembers,
                    PermissionFlagsBits.KickMembers,
                    PermissionFlagsBits.BanMembers
                ],
                hoist: true,
                mentionable: true
            })),

            // Maintainers & Contributors
            maintainer: await safe('Maintainer', () => guild.roles.create({
                name: '🔧 Maintainer',
                color: 0x4ECDC4,
                permissions: [
                    PermissionFlagsBits.ManageMessages,
                    PermissionFlagsBits.ManageThreads,
                    PermissionFlagsBits.ModerateMembers
                ],
                hoist: true,
                mentionable: true
            })),

            contributor: await safe('Contributor', () => guild.roles.create({
                name: '💎 Contributor',
                color: 0x95E1D3,
                permissions: [],
                hoist: true,
                mentionable: true
            })),

            // Specialized Roles
            reviewer: await safe('Code Reviewer', () => guild.roles.create({
                name: '👀 Code Reviewer',
                color: 0xF38181,
                permissions: [],
                hoist: true,
                mentionable: true
            })),

            documentation: await safe('Documentation Team', () => guild.roles.create({
                name: '📚 Documentation',
                color: 0xAA96DA,
                permissions: [],
                hoist: true,
                mentionable: true
            })),

            designer: await safe('Designer', () => guild.roles.create({
                name: '🎨 Designer',
                color: 0xFCAA67,
                permissions: [],
                hoist: true,
                mentionable: true
            })),

            // Community Roles
            moderator: await safe('Community Moderator', () => guild.roles.create({
                name: '🛡️ Moderator',
                color: 0x5F9EA0,
                permissions: [
                    PermissionFlagsBits.ManageMessages,
                    PermissionFlagsBits.ModerateMembers,
                    PermissionFlagsBits.KickMembers
                ],
                hoist: true,
                mentionable: true
            })),

            communityHelper: await safe('Community Helper', () => guild.roles.create({
                name: '🤝 Community Helper',
                color: 0x98D8C8,
                permissions: [],
                hoist: true,
                mentionable: true
            })),

            // User Tiers
            activeMember: await safe('Active Member', () => guild.roles.create({
                name: '⭐ Active Member',
                color: 0xFFD93D,
                permissions: [],
                hoist: false,
                mentionable: false
            })),

            member: await safe('Member', () => guild.roles.create({
                name: '✨ Member',
                color: 0xC0C0C0,
                permissions: [],
                hoist: false,
                mentionable: false
            }))
        };

        // ═══════════════════════════════════════
        // PHASE 2: CREATE CATEGORIES & CHANNELS
        // ═══════════════════════════════════════
        console.log('\n📁 PHASE 2: Creating Categories & Channels\n');

        // INFORMATION CATEGORY
        const catInfo = await safe('📌 INFO Category', () => guild.channels.create({
            name: '📌 INFORMATION',
            type: ChannelType.GuildCategory
        }));

        if (catInfo) {
            await safe('📢 Announcements', () => guild.channels.create({
                name: '📢・announcements',
                type: ChannelType.GuildText,
                parent: catInfo.id,
                topic: 'Official project announcements and updates',
                permissionOverwrites: [
                    {
                        id: guild.roles.everyone.id,
                        deny: [PermissionFlagsBits.SendMessages]
                    },
                    roles.coreTeam && {
                        id: roles.coreTeam.id,
                        allow: [PermissionFlagsBits.SendMessages]
                    }
                ].filter(Boolean)
            }));

            await safe('📋 Rules', () => guild.channels.create({
                name: '📋・rules',
                type: ChannelType.GuildText,
                parent: catInfo.id,
                topic: 'Server rules and community guidelines',
                permissionOverwrites: [
                    {
                        id: guild.roles.everyone.id,
                        deny: [PermissionFlagsBits.SendMessages]
                    }
                ]
            }));

            await safe('🎯 Getting Started', () => guild.channels.create({
                name: '🎯・getting-started',
                type: ChannelType.GuildText,
                parent: catInfo.id,
                topic: 'New here? Start your journey with the project'
            }));

            await safe('📚 Resources', () => guild.channels.create({
                name: '📚・resources',
                type: ChannelType.GuildText,
                parent: catInfo.id,
                topic: 'Documentation, guides, and useful links'
            }));

            await safe('🔗 Important Links', () => guild.channels.create({
                name: '🔗・links',
                type: ChannelType.GuildText,
                parent: catInfo.id,
                topic: 'GitHub, website, docs, and social media links',
                permissionOverwrites: [
                    {
                        id: guild.roles.everyone.id,
                        deny: [PermissionFlagsBits.SendMessages]
                    }
                ]
            }));
        }

        // DEVELOPMENT CATEGORY
        const catDev = await safe('👨‍💻 DEVELOPMENT Category', () => guild.channels.create({
            name: '👨‍💻 DEVELOPMENT',
            type: ChannelType.GuildCategory
        }));

        if (catDev) {
            await safe('💻 General Dev', () => guild.channels.create({
                name: '💻・general-dev',
                type: ChannelType.GuildText,
                parent: catDev.id,
                topic: 'General development discussions',
                permissionOverwrites: [
                    {
                        id: guild.roles.everyone.id,
                        deny: [PermissionFlagsBits.ViewChannel]
                    },
                    roles.contributor && {
                        id: roles.contributor.id,
                        allow: [PermissionFlagsBits.ViewChannel]
                    },
                    roles.maintainer && {
                        id: roles.maintainer.id,
                        allow: [PermissionFlagsBits.ViewChannel]
                    },
                    roles.coreTeam && {
                        id: roles.coreTeam.id,
                        allow: [PermissionFlagsBits.ViewChannel]
                    }
                ].filter(Boolean)
            }));

            await safe('📝 Code Reviews', () => guild.channels.create({
                name: '📝・code-reviews',
                type: ChannelType.GuildText,
                parent: catDev.id,
                topic: 'PR reviews and code discussions',
                permissionOverwrites: [
                    {
                        id: guild.roles.everyone.id,
                        deny: [PermissionFlagsBits.ViewChannel]
                    },
                    roles.reviewer && {
                        id: roles.reviewer.id,
                        allow: [PermissionFlagsBits.ViewChannel]
                    },
                    roles.maintainer && {
                        id: roles.maintainer.id,
                        allow: [PermissionFlagsBits.ViewChannel]
                    },
                    roles.coreTeam && {
                        id: roles.coreTeam.id,
                        allow: [PermissionFlagsBits.ViewChannel]
                    }
                ].filter(Boolean)
            }));

            await safe('🏗️ Architecture', () => guild.channels.create({
                name: '🏗️・architecture',
                type: ChannelType.GuildText,
                parent: catDev.id,
                topic: 'System design and architectural decisions',
                permissionOverwrites: [
                    {
                        id: guild.roles.everyone.id,
                        deny: [PermissionFlagsBits.ViewChannel]
                    },
                    roles.maintainer && {
                        id: roles.maintainer.id,
                        allow: [PermissionFlagsBits.ViewChannel]
                    },
                    roles.coreTeam && {
                        id: roles.coreTeam.id,
                        allow: [PermissionFlagsBits.ViewChannel]
                    }
                ].filter(Boolean)
            }));

            await safe('🐛 Bug Tracking', () => guild.channels.create({
                name: '🐛・bug-tracking',
                type: ChannelType.GuildText,
                parent: catDev.id,
                topic: 'Bug reports and tracking (synced with GitHub Issues)'
            }));

            await safe('🚀 Releases', () => guild.channels.create({
                name: '🚀・releases',
                type: ChannelType.GuildText,
                parent: catDev.id,
                topic: 'Release planning and changelogs',
                permissionOverwrites: [
                    {
                        id: guild.roles.everyone.id,
                        deny: [PermissionFlagsBits.SendMessages],
                        allow: [PermissionFlagsBits.ViewChannel]
                    }
                ]
            }));

            await safe('🔬 Testing', () => guild.channels.create({
                name: '🔬・testing',
                type: ChannelType.GuildText,
                parent: catDev.id,
                topic: 'Testing coordination and QA discussions'
            }));
        }

        // COMMUNITY CATEGORY
        const catCommunity = await safe('💬 COMMUNITY Category', () => guild.channels.create({
            name: '💬 COMMUNITY',
            type: ChannelType.GuildCategory
        }));

        if (catCommunity) {
            await safe('💬 General Chat', () => guild.channels.create({
                name: '💬・general',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: 'General community discussions'
            }));

            await safe('👋 Introductions', () => guild.channels.create({
                name: '👋・introductions',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: 'Introduce yourself to the community!'
            }));

            await safe('🎨 Showcase', () => guild.channels.create({
                name: '🎨・showcase',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: 'Show off your projects and creations using our tools'
            }));

            await safe('💡 Ideas & Suggestions', () => guild.channels.create({
                name: '💡・ideas',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: 'Share your feature ideas and suggestions'
            }));

            await safe('🎮 Off-Topic', () => guild.channels.create({
                name: '🎮・off-topic',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: 'Anything goes! General conversation'
            }));
        }

        // SUPPORT CATEGORY
        const catSupport = await safe('🆘 SUPPORT Category', () => guild.channels.create({
            name: '🆘 SUPPORT',
            type: ChannelType.GuildCategory
        }));

        if (catSupport) {
            await safe('❓ Help & Support', () => guild.channels.create({
                name: '❓・help',
                type: ChannelType.GuildText,
                parent: catSupport.id,
                topic: 'Get help with using the project'
            }));

            await safe('🔧 Troubleshooting', () => guild.channels.create({
                name: '🔧・troubleshooting',
                type: ChannelType.GuildText,
                parent: catSupport.id,
                topic: 'Technical issues and solutions'
            }));

            await safe('📖 FAQ', () => guild.channels.create({
                name: '📖・faq',
                type: ChannelType.GuildText,
                parent: catSupport.id,
                topic: 'Frequently asked questions',
                permissionOverwrites: [
                    {
                        id: guild.roles.everyone.id,
                        deny: [PermissionFlagsBits.SendMessages]
                    },
                    roles.communityHelper && {
                        id: roles.communityHelper.id,
                        allow: [PermissionFlagsBits.SendMessages]
                    },
                    roles.moderator && {
                        id: roles.moderator.id,
                        allow: [PermissionFlagsBits.SendMessages]
                    }
                ].filter(Boolean)
            }));
        }

        // CONTRIBUTORS CATEGORY
        const catContrib = await safe('🤝 CONTRIBUTORS Category', () => guild.channels.create({
            name: '🤝 CONTRIBUTORS',
            type: ChannelType.GuildCategory
        }));

        if (catContrib) {
            await safe('🌟 Getting Involved', () => guild.channels.create({
                name: '🌟・getting-involved',
                type: ChannelType.GuildText,
                parent: catContrib.id,
                topic: 'How to start contributing to the project'
            }));

            await safe('💻 Good First Issues', () => guild.channels.create({
                name: '💻・good-first-issues',
                type: ChannelType.GuildText,
                parent: catContrib.id,
                topic: 'Beginner-friendly issues to get started'
            }));

            await safe('📝 Documentation Help', () => guild.channels.create({
                name: '📝・docs-help',
                type: ChannelType.GuildText,
                parent: catContrib.id,
                topic: 'Help improve our documentation'
            }));

            await safe('🎨 Design Contributions', () => guild.channels.create({
                name: '🎨・design',
                type: ChannelType.GuildText,
                parent: catContrib.id,
                topic: 'UI/UX design discussions and contributions'
            }));
        }

        // VOICE CHANNELS CATEGORY
        const catVoice = await safe('🎙️ VOICE Category', () => guild.channels.create({
            name: '🎙️ VOICE CHANNELS',
            type: ChannelType.GuildCategory
        }));

        if (catVoice) {
            await safe('🎙️ General Voice', () => guild.channels.create({
                name: '🎙️ General Voice',
                type: ChannelType.GuildVoice,
                parent: catVoice.id
            }));

            await safe('💻 Pair Programming', () => guild.channels.create({
                name: '💻 Pair Programming',
                type: ChannelType.GuildVoice,
                parent: catVoice.id,
                permissionOverwrites: [
                    {
                        id: guild.roles.everyone.id,
                        deny: [PermissionFlagsBits.Connect]
                    },
                    roles.contributor && {
                        id: roles.contributor.id,
                        allow: [PermissionFlagsBits.Connect]
                    },
                    roles.maintainer && {
                        id: roles.maintainer.id,
                        allow: [PermissionFlagsBits.Connect]
                    },
                    roles.coreTeam && {
                        id: roles.coreTeam.id,
                        allow: [PermissionFlagsBits.Connect]
                    }
                ].filter(Boolean)
            }));

            await safe('📞 Team Meeting', () => guild.channels.create({
                name: '📞 Team Meeting',
                type: ChannelType.GuildVoice,
                parent: catVoice.id,
                permissionOverwrites: [
                    {
                        id: guild.roles.everyone.id,
                        deny: [PermissionFlagsBits.Connect]
                    },
                    roles.maintainer && {
                        id: roles.maintainer.id,
                        allow: [PermissionFlagsBits.Connect]
                    },
                    roles.coreTeam && {
                        id: roles.coreTeam.id,
                        allow: [PermissionFlagsBits.Connect]
                    }
                ].filter(Boolean)
            }));
        }

        // MODERATOR CATEGORY
        const catMod = await safe('🛡️ MODERATION Category', () => guild.channels.create({
            name: '🛡️ MODERATION',
            type: ChannelType.GuildCategory,
            permissionOverwrites: [
                {
                    id: guild.roles.everyone.id,
                    deny: [PermissionFlagsBits.ViewChannel]
                },
                roles.moderator && {
                    id: roles.moderator.id,
                    allow: [PermissionFlagsBits.ViewChannel]
                },
                roles.coreTeam && {
                    id: roles.coreTeam.id,
                    allow: [PermissionFlagsBits.ViewChannel]
                }
            ].filter(Boolean)
        }));

        if (catMod) {
            await safe('🛡️ Mod Chat', () => guild.channels.create({
                name: '🛡️・mod-chat',
                type: ChannelType.GuildText,
                parent: catMod.id,
                topic: 'Moderator discussions'
            }));

            await safe('📋 Mod Logs', () => guild.channels.create({
                name: '📋・mod-logs',
                type: ChannelType.GuildText,
                parent: catMod.id,
                topic: 'Moderation action logs'
            }));
        }

        console.log(`\n═══════════════════════════════════════`);
        console.log(`✅ OPEN SOURCE SERVER SETUP COMPLETE!`);
        console.log(`═══════════════════════════════════════`);
        console.log(`\n📊 Summary:`);
        console.log(`  ✅ Created ${count} items`);
        console.log(`  🎭 Roles: ${guild.roles.cache.size}`);
        console.log(`  📁 Channels: ${guild.channels.cache.size}`);
        console.log(`\n🎉 Professional open-source server is ready!`);
        console.log(`\n📋 Role Hierarchy:`);
        console.log(`  1. 👑 Project Lead (Admin)`);
        console.log(`  2. ⚡ Core Team (Senior permissions)`);
        console.log(`  3. 🔧 Maintainer (Manage content)`);
        console.log(`  4. 💎 Contributor (Trusted member)`);
        console.log(`  5. 👀 Code Reviewer (Review PRs)`);
        console.log(`  6. 📚 Documentation (Write docs)`);
        console.log(`  7. 🎨 Designer (UI/UX work)`);
        console.log(`  8. 🛡️ Moderator (Community mod)`);
        console.log(`  9. 🤝 Community Helper (Help users)`);
        console.log(`  10. ⭐ Active Member (Engaged user)`);
        console.log(`  11. ✨ Member (Default role)\n`);

    } catch (e) {
        console.error(`\n❌ Error: ${e.message}`);
        console.error(e.stack);
    }

    process.exit(0);
});

console.log('🔐 Logging in...');
client.login(process.env.DISCORD_TOKEN).catch(err => {
    console.error('❌ Login failed:', err.message);
    process.exit(1);
});
