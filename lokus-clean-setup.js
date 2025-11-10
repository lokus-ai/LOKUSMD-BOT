const { Client, GatewayIntentBits, PermissionFlagsBits, ChannelType } = require('discord.js');
require('dotenv').config();

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const delay = ms => new Promise(r => setTimeout(r, ms));

client.once('ready', async () => {
    console.log(`✅ Logged in as ${client.user.tag}\n`);
    await delay(2000);

    const guild = client.guilds.cache.first();
    if (!guild) {
        console.error('❌ No guild found!');
        process.exit(1);
    }

    console.log(`🚀 LOKUS CLEAN SERVER SETUP\n`);
    console.log(`Server: ${guild.name}\n`);

    let count = 0;
    const safe = async (name, fn) => {
        try {
            const r = await fn();
            console.log(`  ✅ ${++count}. ${name}`);
            await delay(2000);
            return r;
        } catch(e) {
            console.log(`  ⏭️  ${++count}. ${name} (skipped)`);
            await delay(1000);
            return null;
        }
    };

    try {
        // ═══════════════════════════════════════════════════════════
        // PHASE 1: ROLES (NO EMOJIS)
        // ═══════════════════════════════════════════════════════════
        console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
        console.log(`PHASE 1: Creating Clean Role Hierarchy`);
        console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);

        // Team Roles
        const roleFounder = await safe('Founder', () => guild.roles.create({
            name: 'Founder',
            color: 0xFF0000,
            permissions: [PermissionFlagsBits.Administrator],
            hoist: true,
            mentionable: true
        }));

        const roleCoreTeam = await safe('Core Team', () => guild.roles.create({
            name: 'Core Team',
            color: 0xFF6B35,
            permissions: [
                PermissionFlagsBits.ManageChannels,
                PermissionFlagsBits.ManageRoles,
                PermissionFlagsBits.ManageMessages,
                PermissionFlagsBits.ModerateMembers
            ],
            hoist: true,
            mentionable: true
        }));

        const roleDeveloper = await safe('Developer', () => guild.roles.create({
            name: 'Developer',
            color: 0x4ECDC4,
            permissions: [
                PermissionFlagsBits.ManageMessages,
                PermissionFlagsBits.ManageThreads
            ],
            hoist: true,
            mentionable: true
        }));

        const roleDesigner = await safe('Designer', () => guild.roles.create({
            name: 'Designer',
            color: 0xF7B801,
            hoist: true,
            mentionable: true
        }));

        const roleDocsTeam = await safe('Docs Team', () => guild.roles.create({
            name: 'Docs Team',
            color: 0x95E1D3,
            hoist: true,
            mentionable: true
        }));

        const roleCommunityManager = await safe('Community Manager', () => guild.roles.create({
            name: 'Community Manager',
            color: 0xF38181,
            permissions: [
                PermissionFlagsBits.ManageMessages,
                PermissionFlagsBits.ModerateMembers
            ],
            hoist: true,
            mentionable: true
        }));

        const roleModerator = await safe('Moderator', () => guild.roles.create({
            name: 'Moderator',
            color: 0xAA96DA,
            permissions: [
                PermissionFlagsBits.ManageMessages,
                PermissionFlagsBits.ModerateMembers,
                PermissionFlagsBits.ManageThreads
            ],
            hoist: true,
            mentionable: true
        }));

        // Community Roles
        const roleSponsor = await safe('Sponsor', () => guild.roles.create({
            name: 'Sponsor',
            color: 0xFFD700,
            hoist: true,
            mentionable: true
        }));

        const roleBetaTester = await safe('Beta Tester', () => guild.roles.create({
            name: 'Beta Tester',
            color: 0xFF69B4,
            hoist: true
        }));

        const roleContributor = await safe('Contributor', () => guild.roles.create({
            name: 'Contributor',
            color: 0x7289DA,
            hoist: true,
            mentionable: true
        }));

        const rolePluginDev = await safe('Plugin Developer', () => guild.roles.create({
            name: 'Plugin Developer',
            color: 0x43B581,
            hoist: true
        }));

        const roleThemeCreator = await safe('Theme Creator', () => guild.roles.create({
            name: 'Theme Creator',
            color: 0xFAA61A,
            hoist: true
        }));

        const roleContentCreator = await safe('Content Creator', () => guild.roles.create({
            name: 'Content Creator',
            color: 0xF47FFF,
            hoist: true
        }));

        const roleHelper = await safe('Helper', () => guild.roles.create({
            name: 'Helper',
            color: 0x99AAB5
        }));

        const roleActiveMember = await safe('Active Member', () => guild.roles.create({
            name: 'Active Member',
            color: 0x71368A
        }));

        // Level-based roles
        const roleLevel5 = await safe('Level 5', () => guild.roles.create({
            name: 'Level 5',
            color: 0x95A5A6
        }));

        const roleLevel10 = await safe('Level 10', () => guild.roles.create({
            name: 'Level 10',
            color: 0x3498DB
        }));

        const roleLevel20 = await safe('Level 20', () => guild.roles.create({
            name: 'Level 20',
            color: 0x9B59B6
        }));

        const roleLevel30 = await safe('Level 30', () => guild.roles.create({
            name: 'Level 30',
            color: 0xE91E63
        }));

        const roleLevel50 = await safe('Level 50', () => guild.roles.create({
            name: 'Level 50',
            color: 0xFFD700
        }));

        // ═══════════════════════════════════════════════════════════
        // PHASE 2: CATEGORIES & CHANNELS (NO EMOJIS)
        // ═══════════════════════════════════════════════════════════
        console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
        console.log(`PHASE 2: Creating Clean Categories & Channels`);
        console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);

        // CATEGORY 1: INFORMATION
        const catInfo = await safe('Category: INFORMATION', () =>
            guild.channels.create({ name: 'INFORMATION', type: ChannelType.GuildCategory })
        );

        if (catInfo) {
            await safe('announcements', () => guild.channels.create({
                name: 'announcements',
                type: ChannelType.GuildText,
                parent: catInfo.id,
                topic: 'Official announcements and important updates',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.SendMessages] }
                ].filter(Boolean)
            }));

            await safe('rules', () => guild.channels.create({
                name: 'rules',
                type: ChannelType.GuildText,
                parent: catInfo.id,
                topic: 'Server rules and guidelines',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] }
                ]
            }));

            await safe('getting-started', () => guild.channels.create({
                name: 'getting-started',
                type: ChannelType.GuildText,
                parent: catInfo.id,
                topic: 'New to Lokus? Start here'
            }));

            await safe('resources', () => guild.channels.create({
                name: 'resources',
                type: ChannelType.GuildText,
                parent: catInfo.id,
                topic: 'Documentation, links, and helpful resources'
            }));

            await safe('roadmap', () => guild.channels.create({
                name: 'roadmap',
                type: ChannelType.GuildText,
                parent: catInfo.id,
                topic: 'Development roadmap and planned features',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.SendMessages] }
                ].filter(Boolean)
            }));
        }

        // CATEGORY 2: COMMUNITY
        const catCommunity = await safe('Category: COMMUNITY', () =>
            guild.channels.create({ name: 'COMMUNITY', type: ChannelType.GuildCategory })
        );

        if (catCommunity) {
            await safe('general', () => guild.channels.create({
                name: 'general',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: 'General discussions about Lokus and note-taking'
            }));

            await safe('introductions', () => guild.channels.create({
                name: 'introductions',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: 'Introduce yourself to the community'
            }));

            await safe('showcase', () => guild.channels.create({
                name: 'showcase',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: 'Share your Lokus setups, notes, and workflows'
            }));

            await safe('off-topic', () => guild.channels.create({
                name: 'off-topic',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: 'Casual chat and non-Lokus discussions'
            }));
        }

        // CATEGORY 3: SUPPORT
        const catSupport = await safe('Category: SUPPORT', () =>
            guild.channels.create({ name: 'SUPPORT', type: ChannelType.GuildCategory })
        );

        if (catSupport) {
            await safe('help', () => guild.channels.create({
                name: 'help',
                type: ChannelType.GuildText,
                parent: catSupport.id,
                topic: 'Get help with Lokus features and issues'
            }));

            await safe('knowledge-base', () => guild.channels.create({
                name: 'knowledge-base',
                type: ChannelType.GuildForum,
                parent: catSupport.id,
                topic: 'Searchable Q&A forum',
                availableTags: [
                    { name: 'Installation', moderated: false },
                    { name: 'Performance', moderated: false },
                    { name: 'Sync', moderated: false },
                    { name: 'Plugins', moderated: false },
                    { name: 'MCP', moderated: false },
                    { name: 'Solved', moderated: true }
                ]
            }));

            await safe('feature-requests', () => guild.channels.create({
                name: 'feature-requests',
                type: ChannelType.GuildForum,
                parent: catSupport.id,
                topic: 'Request features and vote on proposals',
                availableTags: [
                    { name: 'UI/UX', moderated: false },
                    { name: 'Performance', moderated: false },
                    { name: 'Plugin API', moderated: false },
                    { name: 'Editor', moderated: false },
                    { name: 'Under Review', moderated: true },
                    { name: 'Planned', moderated: true },
                    { name: 'Completed', moderated: true }
                ]
            }));

            await safe('bug-reports', () => guild.channels.create({
                name: 'bug-reports',
                type: ChannelType.GuildForum,
                parent: catSupport.id,
                topic: 'Report bugs with reproducible steps',
                availableTags: [
                    { name: 'Critical', moderated: true },
                    { name: 'High Priority', moderated: false },
                    { name: 'Medium', moderated: false },
                    { name: 'Low Priority', moderated: false },
                    { name: 'Fixed', moderated: true }
                ]
            }));
        }

        // CATEGORY 4: DEVELOPMENT
        const catDev = await safe('Category: DEVELOPMENT', () =>
            guild.channels.create({ name: 'DEVELOPMENT', type: ChannelType.GuildCategory })
        );

        if (catDev) {
            await safe('plugin-development', () => guild.channels.create({
                name: 'plugin-development',
                type: ChannelType.GuildForum,
                parent: catDev.id,
                topic: 'Plugin creation and API discussions',
                availableTags: [
                    { name: 'Getting Started', moderated: false },
                    { name: 'MCP', moderated: false },
                    { name: 'UI Plugins', moderated: false },
                    { name: 'API Help', moderated: false }
                ]
            }));

            await safe('ai-mcp', () => guild.channels.create({
                name: 'ai-mcp',
                type: ChannelType.GuildForum,
                parent: catDev.id,
                topic: 'AI integration and MCP protocol',
                availableTags: [
                    { name: 'Claude', moderated: false },
                    { name: 'GPT', moderated: false },
                    { name: 'Custom Tools', moderated: false }
                ]
            }));

            await safe('core-development', () => guild.channels.create({
                name: 'core-development',
                type: ChannelType.GuildText,
                parent: catDev.id,
                topic: 'Core Lokus development discussions',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleContributor && { id: roleContributor.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleDeveloper && { id: roleDeveloper.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('beta-testing', () => guild.channels.create({
                name: 'beta-testing',
                type: ChannelType.GuildText,
                parent: catDev.id,
                topic: 'Beta feature testing and feedback',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleBetaTester && { id: roleBetaTester.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));
        }

        // CATEGORY 5: GITHUB & STATUS
        const catGitHub = await safe('Category: GITHUB & STATUS', () =>
            guild.channels.create({ name: 'GITHUB & STATUS', type: ChannelType.GuildCategory })
        );

        if (catGitHub) {
            await safe('github-activity', () => guild.channels.create({
                name: 'github-activity',
                type: ChannelType.GuildText,
                parent: catGitHub.id,
                topic: 'GitHub webhook feed: issues, PRs, releases',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] }
                ]
            }));

            await safe('release-pipeline', () => guild.channels.create({
                name: 'release-pipeline',
                type: ChannelType.GuildText,
                parent: catGitHub.id,
                topic: 'CI/CD builds and deployments',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] }
                ]
            }));

            await safe('app-status', () => guild.channels.create({
                name: 'app-status',
                type: ChannelType.GuildText,
                parent: catGitHub.id,
                topic: 'Status monitoring and uptime',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] }
                ]
            }));
        }

        // CATEGORY 6: KNOWLEDGE SHARING
        const catKnowledge = await safe('Category: KNOWLEDGE SHARING', () =>
            guild.channels.create({ name: 'KNOWLEDGE SHARING', type: ChannelType.GuildCategory })
        );

        if (catKnowledge) {
            await safe('themes', () => guild.channels.create({
                name: 'themes',
                type: ChannelType.GuildForum,
                parent: catKnowledge.id,
                topic: 'Share and discover custom themes',
                availableTags: [
                    { name: 'Dark', moderated: false },
                    { name: 'Light', moderated: false },
                    { name: 'Minimal', moderated: false }
                ]
            }));

            await safe('templates', () => guild.channels.create({
                name: 'templates',
                type: ChannelType.GuildForum,
                parent: catKnowledge.id,
                topic: 'Share note templates and examples',
                availableTags: [
                    { name: 'Daily Notes', moderated: false },
                    { name: 'Meeting Notes', moderated: false },
                    { name: 'Project', moderated: false }
                ]
            }));

            await safe('workflows', () => guild.channels.create({
                name: 'workflows',
                type: ChannelType.GuildText,
                parent: catKnowledge.id,
                topic: 'PKM workflows and productivity systems'
            }));
        }

        // CATEGORY 7: PREMIUM
        const catPremium = await safe('Category: PREMIUM', () =>
            guild.channels.create({ name: 'PREMIUM', type: ChannelType.GuildCategory })
        );

        if (catPremium) {
            await safe('sponsors', () => guild.channels.create({
                name: 'sponsors',
                type: ChannelType.GuildText,
                parent: catPremium.id,
                topic: 'Sponsor-only lounge',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleSponsor && { id: roleSponsor.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('advanced-workshops', () => guild.channels.create({
                name: 'advanced-workshops',
                type: ChannelType.GuildText,
                parent: catPremium.id,
                topic: 'Advanced technical workshops',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleLevel20 && { id: roleLevel20.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleSponsor && { id: roleSponsor.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));
        }

        // CATEGORY 8: VOICE
        const catVoice = await safe('Category: VOICE', () =>
            guild.channels.create({ name: 'VOICE', type: ChannelType.GuildCategory })
        );

        if (catVoice) {
            await safe('General Voice', () => guild.channels.create({
                name: 'General Voice',
                type: ChannelType.GuildVoice,
                parent: catVoice.id
            }));

            await safe('Pair Programming', () => guild.channels.create({
                name: 'Pair Programming',
                type: ChannelType.GuildVoice,
                parent: catVoice.id,
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.Connect] },
                    roleContributor && { id: roleContributor.id, allow: [PermissionFlagsBits.Connect] },
                    roleLevel10 && { id: roleLevel10.id, allow: [PermissionFlagsBits.Connect] }
                ].filter(Boolean)
            }));
        }

        // CATEGORY 9: BOT
        const catBot = await safe('Category: BOT', () =>
            guild.channels.create({ name: 'BOT', type: ChannelType.GuildCategory })
        );

        if (catBot) {
            await safe('bot-commands', () => guild.channels.create({
                name: 'bot-commands',
                type: ChannelType.GuildText,
                parent: catBot.id,
                topic: 'Use bot commands here'
            }));

            await safe('stats', () => guild.channels.create({
                name: 'stats',
                type: ChannelType.GuildText,
                parent: catBot.id,
                topic: 'Community statistics and metrics',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] }
                ]
            }));
        }

        // CATEGORY 10: MODERATION
        const catMod = await safe('Category: MODERATION', () =>
            guild.channels.create({ name: 'MODERATION', type: ChannelType.GuildCategory })
        );

        if (catMod) {
            await safe('mod-chat', () => guild.channels.create({
                name: 'mod-chat',
                type: ChannelType.GuildText,
                parent: catMod.id,
                topic: 'Moderator discussions',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleModerator && { id: roleModerator.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('mod-logs', () => guild.channels.create({
                name: 'mod-logs',
                type: ChannelType.GuildText,
                parent: catMod.id,
                topic: 'Automated moderation logs',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
                    roleModerator && { id: roleModerator.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));
        }

        console.log(`\n╔════════════════════════════════════════════════════════════╗`);
        console.log(`║  ✅ CLEAN SERVER SETUP COMPLETE!                          ║`);
        console.log(`╚════════════════════════════════════════════════════════════╝\n`);

        console.log(`📊 STATISTICS:`);
        console.log(`  ✅ Total Items Created: ${count}`);
        console.log(`  🎭 Roles: ${guild.roles.cache.size}`);
        console.log(`  📁 Channels: ${guild.channels.cache.size}`);
        console.log(`  📂 Categories: 10`);
        console.log(`  📋 Forum Channels: 7`);
        console.log(`  🎙️ Voice Channels: 2\n`);

        console.log(`✨ CLEAN, PROFESSIONAL SERVER - NO EMOJI CLUTTER!`);
        console.log(`🎯 All channel and role names are clean and readable\n`);

    } catch(e) {
        console.error(`\n❌ Critical error: ${e.message}`);
        console.error(e.stack);
    }

    process.exit(0);
});

console.log('🔐 Logging in to Discord...');
client.login(process.env.DISCORD_TOKEN).catch(err => {
    console.error(`❌ Login failed: ${err.message}`);
    process.exit(1);
});
