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

    console.log(`╔════════════════════════════════════════════════════════════╗`);
    console.log(`║  🚀 LOKUS ADVANCED DISCORD SERVER SETUP                   ║`);
    console.log(`║  AI-Native Note-Taking • Enterprise Features • Community  ║`);
    console.log(`╚════════════════════════════════════════════════════════════╝\n`);
    console.log(`📍 Server: ${guild.name}\n`);

    let count = 0;
    const safe = async (name, fn) => {
        try {
            const r = await fn();
            console.log(`  ✅ ${++count}. ${name}`);
            await delay(2000);
            return r;
        } catch(e) {
            console.log(`  ⏭️  ${++count}. ${name} (skipped: ${e.message.substring(0, 50)})`);
            await delay(1000);
            return null;
        }
    };

    try {
        // ═══════════════════════════════════════════════════════════
        // PHASE 1: ROLE HIERARCHY
        // ═══════════════════════════════════════════════════════════
        console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
        console.log(`⚡ PHASE 1: Creating Role Hierarchy`);
        console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);

        // Team Roles (Highest permissions)
        const roleFounder = await safe('👑 Founder', () => guild.roles.create({
            name: '👑 Founder',
            color: 0xFF0000,
            permissions: [PermissionFlagsBits.Administrator],
            hoist: true,
            mentionable: true
        }));

        const roleCoreTeam = await safe('⚡ Core Team', () => guild.roles.create({
            name: '⚡ Core Team',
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

        const roleDeveloper = await safe('💻 Developer', () => guild.roles.create({
            name: '💻 Developer',
            color: 0x4ECDC4,
            permissions: [
                PermissionFlagsBits.ManageMessages,
                PermissionFlagsBits.ManageThreads
            ],
            hoist: true,
            mentionable: true
        }));

        const roleDesigner = await safe('🎨 Designer', () => guild.roles.create({
            name: '🎨 Designer',
            color: 0xF7B801,
            hoist: true,
            mentionable: true
        }));

        const roleDocsTeam = await safe('📚 Docs Team', () => guild.roles.create({
            name: '📚 Docs Team',
            color: 0x95E1D3,
            hoist: true,
            mentionable: true
        }));

        const roleCommunityManager = await safe('🎤 Community Manager', () => guild.roles.create({
            name: '🎤 Community Manager',
            color: 0xF38181,
            permissions: [
                PermissionFlagsBits.ManageMessages,
                PermissionFlagsBits.ModerateMembers
            ],
            hoist: true,
            mentionable: true
        }));

        const roleModerator = await safe('🛡️ Moderator', () => guild.roles.create({
            name: '🛡️ Moderator',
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
        const roleSponsor = await safe('💎 Sponsor', () => guild.roles.create({
            name: '💎 Sponsor',
            color: 0xFFD700,
            hoist: true,
            mentionable: true
        }));

        const roleBetaTester = await safe('🧪 Beta Tester', () => guild.roles.create({
            name: '🧪 Beta Tester',
            color: 0xFF69B4,
            hoist: true
        }));

        const roleContributor = await safe('🌟 Contributor', () => guild.roles.create({
            name: '🌟 Contributor',
            color: 0x7289DA,
            hoist: true,
            mentionable: true
        }));

        const rolePluginDev = await safe('🔌 Plugin Developer', () => guild.roles.create({
            name: '🔌 Plugin Developer',
            color: 0x43B581,
            hoist: true
        }));

        const roleThemeCreator = await safe('✨ Theme Creator', () => guild.roles.create({
            name: '✨ Theme Creator',
            color: 0xFAA61A,
            hoist: true
        }));

        const roleContentCreator = await safe('📹 Content Creator', () => guild.roles.create({
            name: '📹 Content Creator',
            color: 0xF47FFF,
            hoist: true
        }));

        const roleHelper = await safe('🤝 Helper', () => guild.roles.create({
            name: '🤝 Helper',
            color: 0x99AAB5
        }));

        const roleActiveMember = await safe('⭐ Active Member', () => guild.roles.create({
            name: '⭐ Active Member',
            color: 0x71368A
        }));

        // Level-based roles (auto-assigned by bot)
        const roleLevel5 = await safe('Level 5+', () => guild.roles.create({
            name: '📊 Level 5+',
            color: 0x95A5A6
        }));

        const roleLevel10 = await safe('Level 10+', () => guild.roles.create({
            name: '📊 Level 10+',
            color: 0x3498DB
        }));

        const roleLevel20 = await safe('Level 20+', () => guild.roles.create({
            name: '📊 Level 20+',
            color: 0x9B59B6
        }));

        const roleLevel30 = await safe('Level 30+', () => guild.roles.create({
            name: '📊 Level 30+',
            color: 0xE91E63
        }));

        const roleLevel50 = await safe('Level 50+', () => guild.roles.create({
            name: '📊 Level 50+',
            color: 0xFFD700
        }));

        // ═══════════════════════════════════════════════════════════
        // PHASE 2: CATEGORIES & CHANNELS
        // ═══════════════════════════════════════════════════════════
        console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
        console.log(`📁 PHASE 2: Creating Categories & Channels`);
        console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`);

        // ────────────────────────────────────────────────────────────
        // CATEGORY 1: COMMUNITY HUB
        // ────────────────────────────────────────────────────────────
        console.log(`📂 Category 1: COMMUNITY HUB\n`);
        const catCommunity = await safe('Category: COMMUNITY HUB', () =>
            guild.channels.create({ name: '📢 COMMUNITY HUB', type: ChannelType.GuildCategory })
        );

        if (catCommunity) {
            await safe('📢 announcements', () => guild.channels.create({
                name: '📢┃announcements',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: '📢 Official announcements, releases, and important updates from the Lokus team',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.SendMessages] }
                ].filter(Boolean)
            }));

            await safe('💬 general', () => guild.channels.create({
                name: '💬┃general',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: '💬 General discussions about Lokus, note-taking, PKM, and productivity'
            }));

            await safe('📰 lokus-news', () => guild.channels.create({
                name: '📰┃lokus-news',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: '📰 Development updates, blog posts, roadmap changes, and behind-the-scenes',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.SendMessages] }
                ].filter(Boolean)
            }));

            await safe('👋 introductions', () => guild.channels.create({
                name: '👋┃introductions',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: '👋 Introduce yourself! Tell us your name, PKM workflow, and what brought you to Lokus'
            }));

            await safe('🎨 showcase', () => guild.channels.create({
                name: '🎨┃showcase',
                type: ChannelType.GuildText,
                parent: catCommunity.id,
                topic: '🎨 Share your Lokus setups, knowledge graphs, beautiful notes, and workspaces'
            }));
        }

        // ────────────────────────────────────────────────────────────
        // CATEGORY 2: SUPPORT & LEARNING
        // ────────────────────────────────────────────────────────────
        console.log(`\n📂 Category 2: SUPPORT & LEARNING\n`);
        const catSupport = await safe('Category: SUPPORT & LEARNING', () =>
            guild.channels.create({ name: '🆘 SUPPORT & LEARNING', type: ChannelType.GuildCategory })
        );

        if (catSupport) {
            await safe('❓ help-and-support', () => guild.channels.create({
                name: '❓┃help-and-support',
                type: ChannelType.GuildText,
                parent: catSupport.id,
                topic: '❓ Get help with Lokus installation, features, troubleshooting, and general questions'
            }));

            await safe('📚 knowledge-base', () => guild.channels.create({
                name: '📚┃knowledge-base',
                type: ChannelType.GuildForum,
                parent: catSupport.id,
                topic: '📚 Searchable Q&A forum - Best practices, workflows, tips, and solutions (Tags: installation, performance, sync, plugins, mcp, ai, themes)',
                availableTags: [
                    { name: '🔧 Installation', moderated: false },
                    { name: '⚡ Performance', moderated: false },
                    { name: '🔄 Sync', moderated: false },
                    { name: '🔌 Plugins', moderated: false },
                    { name: '🤖 MCP', moderated: false },
                    { name: '🎨 Themes', moderated: false },
                    { name: '✅ Solved', moderated: true }
                ]
            }));

            await safe('🎓 tutorials-and-guides', () => guild.channels.create({
                name: '🎓┃tutorials-and-guides',
                type: ChannelType.GuildText,
                parent: catSupport.id,
                topic: '🎓 Video guides, written tutorials, template examples, and learning resources'
            }));

            await safe('💡 feature-requests', () => guild.channels.create({
                name: '💡┃feature-requests',
                type: ChannelType.GuildForum,
                parent: catSupport.id,
                topic: '💡 Request features, vote on proposals, and discuss improvements (Tags: ui, performance, plugin-api, editor, bases, search)',
                availableTags: [
                    { name: '🎨 UI/UX', moderated: false },
                    { name: '⚡ Performance', moderated: false },
                    { name: '🔌 Plugin API', moderated: false },
                    { name: '✏️ Editor', moderated: false },
                    { name: '📊 Bases', moderated: false },
                    { name: '🔍 Search', moderated: false },
                    { name: '📋 Under Review', moderated: true },
                    { name: '✨ Planned', moderated: true },
                    { name: '🚧 In Progress', moderated: true },
                    { name: '✅ Completed', moderated: true },
                    { name: '❌ Declined', moderated: true }
                ]
            }));
        }

        // ────────────────────────────────────────────────────────────
        // CATEGORY 3: DEVELOPMENT & TECHNICAL
        // ────────────────────────────────────────────────────────────
        console.log(`\n📂 Category 3: DEVELOPMENT & TECHNICAL\n`);
        const catDev = await safe('Category: DEVELOPMENT', () =>
            guild.channels.create({ name: '🛠️ DEVELOPMENT', type: ChannelType.GuildCategory })
        );

        if (catDev) {
            await safe('🔌 plugin-development', () => guild.channels.create({
                name: '🔌┃plugin-development',
                type: ChannelType.GuildForum,
                parent: catDev.id,
                topic: '🔌 Plugin creation help, API discussions, code reviews (Tags: getting-started, mcp, ui-plugins, security, api-help)',
                availableTags: [
                    { name: '🚀 Getting Started', moderated: false },
                    { name: '🤖 MCP Integration', moderated: false },
                    { name: '🎨 UI Plugins', moderated: false },
                    { name: '🔒 Security', moderated: false },
                    { name: '📖 API Help', moderated: false },
                    { name: '✅ Solved', moderated: true }
                ],
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, allow: [PermissionFlagsBits.ViewChannel] },
                    rolePluginDev && { id: rolePluginDev.id, allow: [PermissionFlagsBits.ManageThreads] }
                ].filter(Boolean)
            }));

            await safe('🤖 ai-and-mcp-integration', () => guild.channels.create({
                name: '🤖┃ai-and-mcp',
                type: ChannelType.GuildForum,
                parent: catDev.id,
                topic: '🤖 MCP server setup, AI assistant integrations, Claude/GPT workflows, custom tool development',
                availableTags: [
                    { name: '🎯 Claude', moderated: false },
                    { name: '💬 GPT', moderated: false },
                    { name: '🔧 Custom Tools', moderated: false },
                    { name: '💡 Prompts', moderated: false },
                    { name: '🐛 Issues', moderated: false }
                ]
            }));

            await safe('💻 core-development', () => guild.channels.create({
                name: '💻┃core-development',
                type: ChannelType.GuildText,
                parent: catDev.id,
                topic: '💻 Core Lokus development discussions, contribution coordination, architecture planning',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleContributor && { id: roleContributor.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleDeveloper && { id: roleDeveloper.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('🐛 bug-reports', () => guild.channels.create({
                name: '🐛┃bug-reports',
                type: ChannelType.GuildForum,
                parent: catDev.id,
                topic: '🐛 Report bugs with reproducible steps - Auto-creates GitHub issues (Template required)',
                availableTags: [
                    { name: '🔴 Critical', moderated: true },
                    { name: '🟠 High Priority', moderated: false },
                    { name: '🟡 Medium', moderated: false },
                    { name: '🟢 Low Priority', moderated: false },
                    { name: '🔍 Investigating', moderated: true },
                    { name: '✅ Fixed', moderated: true },
                    { name: '❓ Need Info', moderated: true }
                ]
            }));

            await safe('🧪 beta-testing', () => guild.channels.create({
                name: '🧪┃beta-testing',
                type: ChannelType.GuildText,
                parent: catDev.id,
                topic: '🧪 Early feature testing, performance reports, and beta feedback (Beta Tester role required)',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleBetaTester && { id: roleBetaTester.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));
        }

        // ────────────────────────────────────────────────────────────
        // CATEGORY 4: GITHUB & PROJECT STATUS
        // ────────────────────────────────────────────────────────────
        console.log(`\n📂 Category 4: GITHUB & PROJECT STATUS\n`);
        const catGitHub = await safe('Category: GITHUB & STATUS', () =>
            guild.channels.create({ name: '🔗 GITHUB & STATUS', type: ChannelType.GuildCategory })
        );

        if (catGitHub) {
            await safe('🔗 github-activity', () => guild.channels.create({
                name: '🔗┃github-activity',
                type: ChannelType.GuildText,
                parent: catGitHub.id,
                topic: '🔗 Live feed: New issues, PRs, releases, commits (Webhook integrated)',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] }
                ]
            }));

            await safe('📊 project-tracking', () => guild.channels.create({
                name: '📊┃project-tracking',
                type: ChannelType.GuildText,
                parent: catGitHub.id,
                topic: '📊 Sprint planning, feature status updates, milestone discussions',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleContributor && { id: roleContributor.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('🚀 release-pipeline', () => guild.channels.create({
                name: '🚀┃release-pipeline',
                type: ChannelType.GuildText,
                parent: catGitHub.id,
                topic: '🚀 CI/CD: Build status, test results, deployment updates (Webhook integrated)',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] }
                ]
            }));

            await safe('📡 app-status', () => guild.channels.create({
                name: '📡┃app-status',
                type: ChannelType.GuildText,
                parent: catGitHub.id,
                topic: '📡 Real-time app status, uptime monitoring, incident reports (Auto-updated)',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] }
                ]
            }));
        }

        // ────────────────────────────────────────────────────────────
        // CATEGORY 5: KNOWLEDGE SHARING
        // ────────────────────────────────────────────────────────────
        console.log(`\n📂 Category 5: KNOWLEDGE SHARING\n`);
        const catKnowledge = await safe('Category: KNOWLEDGE SHARING', () =>
            guild.channels.create({ name: '📖 KNOWLEDGE SHARING', type: ChannelType.GuildCategory })
        );

        if (catKnowledge) {
            await safe('🎨 themes-showcase', () => guild.channels.create({
                name: '🎨┃themes-showcase',
                type: ChannelType.GuildForum,
                parent: catKnowledge.id,
                topic: '🎨 Share custom themes, CSS snippets, UI customizations (Tags: dark, light, minimal, colorful)',
                availableTags: [
                    { name: '🌙 Dark Theme', moderated: false },
                    { name: '☀️ Light Theme', moderated: false },
                    { name: '⚪ Minimal', moderated: false },
                    { name: '🌈 Colorful', moderated: false },
                    { name: '✨ Featured', moderated: true }
                ]
            }));

            await safe('📝 templates-showcase', () => guild.channels.create({
                name: '📝┃templates-showcase',
                type: ChannelType.GuildForum,
                parent: catKnowledge.id,
                topic: '📝 Share templates, template requests, variable techniques (Tags: daily-notes, meeting-notes, project, research)',
                availableTags: [
                    { name: '📅 Daily Notes', moderated: false },
                    { name: '📝 Meeting Notes', moderated: false },
                    { name: '📊 Project', moderated: false },
                    { name: '🔬 Research', moderated: false },
                    { name: '✨ Featured', moderated: true }
                ]
            }));

            await safe('💎 workflows-and-setups', () => guild.channels.create({
                name: '💎┃workflows-and-setups',
                type: ChannelType.GuildText,
                parent: catKnowledge.id,
                topic: '💎 PKM workflows, productivity systems, integration setups, Zettelkasten methods'
            }));

            await safe('🧠 pkm-discussion', () => guild.channels.create({
                name: '🧠┃pkm-discussion',
                type: ChannelType.GuildText,
                parent: catKnowledge.id,
                topic: '🧠 Deep discussions about Personal Knowledge Management, note-taking philosophy, and learning systems'
            }));
        }

        // ────────────────────────────────────────────────────────────
        // CATEGORY 6: PREMIUM & SPONSORS (LOCKED)
        // ────────────────────────────────────────────────────────────
        console.log(`\n📂 Category 6: PREMIUM & SPONSORS\n`);
        const catPremium = await safe('Category: PREMIUM', () =>
            guild.channels.create({ name: '💎 PREMIUM & SPONSORS', type: ChannelType.GuildCategory })
        );

        if (catPremium) {
            await safe('⭐ sponsors-lounge', () => guild.channels.create({
                name: '⭐┃sponsors-lounge',
                type: ChannelType.GuildText,
                parent: catPremium.id,
                topic: '⭐ Exclusive lounge for sponsors - Early access discussions, direct dev communication, priority voting (Sponsor role required)',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleSponsor && { id: roleSponsor.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('🎓 advanced-workshops', () => guild.channels.create({
                name: '🎓┃advanced-workshops',
                type: ChannelType.GuildText,
                parent: catPremium.id,
                topic: '🎓 Live coding sessions, advanced plugin dev, performance optimization, architecture deep-dives (Level 15+ required)',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleLevel20 && { id: roleLevel20.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleSponsor && { id: roleSponsor.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('💼 enterprise-support', () => guild.channels.create({
                name: '💼┃enterprise-support',
                type: ChannelType.GuildText,
                parent: catPremium.id,
                topic: '💼 Private enterprise support, custom integrations, SLA discussions (Enterprise users only)',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ]
            }));
        }

        // ────────────────────────────────────────────────────────────
        // CATEGORY 7: COMMUNITY PROGRAMS
        // ────────────────────────────────────────────────────────────
        console.log(`\n📂 Category 7: COMMUNITY PROGRAMS\n`);
        const catPrograms = await safe('Category: COMMUNITY PROGRAMS', () =>
            guild.channels.create({ name: '🏆 COMMUNITY PROGRAMS', type: ChannelType.GuildCategory })
        );

        if (catPrograms) {
            await safe('🌟 contributors', () => guild.channels.create({
                name: '🌟┃contributors',
                type: ChannelType.GuildText,
                parent: catPrograms.id,
                topic: '🌟 Recognize contributors, coordinate development, discuss bounty programs (GitHub contributors)',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleContributor && { id: roleContributor.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('🎮 community-events', () => guild.channels.create({
                name: '🎮┃community-events',
                type: ChannelType.GuildText,
                parent: catPrograms.id,
                topic: '🎮 Hackathons, plugin competitions, knowledge base challenges, and community contests'
            }));

            await safe('📹 content-creators', () => guild.channels.create({
                name: '📹┃content-creators',
                type: ChannelType.GuildText,
                parent: catPrograms.id,
                topic: '📹 YouTube creators, blog writers, tutorial makers - coordinate content, get early access (Content Creator role)',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleContentCreator && { id: roleContentCreator.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('💰 bounties', () => guild.channels.create({
                name: '💰┃bounties',
                type: ChannelType.GuildText,
                parent: catPrograms.id,
                topic: '💰 Feature bounties, plugin requests, documentation bounties, bug fix rewards'
            }));
        }

        // ────────────────────────────────────────────────────────────
        // CATEGORY 8: TECHNICAL DEEP DIVES
        // ────────────────────────────────────────────────────────────
        console.log(`\n📂 Category 8: TECHNICAL DEEP DIVES\n`);
        const catTechnical = await safe('Category: TECHNICAL DEEP DIVES', () =>
            guild.channels.create({ name: '🔬 TECHNICAL DEEP DIVES', type: ChannelType.GuildCategory })
        );

        if (catTechnical) {
            await safe('⚡ quantum-search', () => guild.channels.create({
                name: '⚡┃quantum-search',
                type: ChannelType.GuildText,
                parent: catTechnical.id,
                topic: '⚡ Quantum Search Architecture - Performance optimization, search algorithms, indexing strategies',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleLevel10 && { id: roleLevel10.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleContributor && { id: roleContributor.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('🤖 mcp-protocol', () => guild.channels.create({
                name: '🤖┃mcp-protocol',
                type: ChannelType.GuildText,
                parent: catTechnical.id,
                topic: '🤖 MCP Protocol deep dives - AI integration patterns, tool development, context management',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleLevel10 && { id: roleLevel10.id, allow: [PermissionFlagsBits.ViewChannel] },
                    rolePluginDev && { id: rolePluginDev.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('🔒 plugin-security', () => guild.channels.create({
                name: '🔒┃plugin-security',
                type: ChannelType.GuildText,
                parent: catTechnical.id,
                topic: '🔒 Plugin security model - Sandbox architecture, permission systems, security audits',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    rolePluginDev && { id: rolePluginDev.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleDeveloper && { id: roleDeveloper.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('📊 bases-and-queries', () => guild.channels.create({
                name: '📊┃bases-and-queries',
                type: ChannelType.GuildText,
                parent: catTechnical.id,
                topic: '📊 Bases query language - Database view optimization, YAML frontmatter, query performance',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleLevel10 && { id: roleLevel10.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('🔗 graph-algorithms', () => guild.channels.create({
                name: '🔗┃graph-algorithms',
                type: ChannelType.GuildText,
                parent: catTechnical.id,
                topic: '🔗 Knowledge graph techniques - Force-directed layouts, clustering, relationship analysis',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleLevel10 && { id: roleLevel10.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('🦀 rust-backend', () => guild.channels.create({
                name: '🦀┃rust-backend',
                type: ChannelType.GuildText,
                parent: catTechnical.id,
                topic: '🦀 Rust backend development - Tauri integration, performance optimization, native operations',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleDeveloper && { id: roleDeveloper.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleContributor && { id: roleContributor.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));
        }

        // ────────────────────────────────────────────────────────────
        // CATEGORY 9: VOICE CHANNELS
        // ────────────────────────────────────────────────────────────
        console.log(`\n📂 Category 9: VOICE CHANNELS\n`);
        const catVoice = await safe('Category: VOICE CHANNELS', () =>
            guild.channels.create({ name: '🎙️ VOICE CHANNELS', type: ChannelType.GuildCategory })
        );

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
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.Connect] },
                    roleContributor && { id: roleContributor.id, allow: [PermissionFlagsBits.Connect] },
                    rolePluginDev && { id: rolePluginDev.id, allow: [PermissionFlagsBits.Connect] },
                    roleLevel10 && { id: roleLevel10.id, allow: [PermissionFlagsBits.Connect] }
                ].filter(Boolean)
            }));

            await safe('📺 Live Streams', () => guild.channels.create({
                name: '📺 Live Streams',
                type: ChannelType.GuildVoice,
                parent: catVoice.id,
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.Stream, PermissionFlagsBits.Speak] },
                    roleContentCreator && { id: roleContentCreator.id, allow: [PermissionFlagsBits.Stream, PermissionFlagsBits.Speak] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.Stream, PermissionFlagsBits.Speak] }
                ].filter(Boolean)
            }));

            await safe('🎓 Office Hours', () => guild.channels.create({
                name: '🎓 Office Hours',
                type: ChannelType.GuildVoice,
                parent: catVoice.id,
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, allow: [PermissionFlagsBits.Connect], deny: [PermissionFlagsBits.Speak] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.Speak] }
                ].filter(Boolean)
            }));
        }

        // ────────────────────────────────────────────────────────────
        // CATEGORY 10: BOT COMMANDS
        // ────────────────────────────────────────────────────────────
        console.log(`\n📂 Category 10: BOT COMMANDS\n`);
        const catBot = await safe('Category: BOT COMMANDS', () =>
            guild.channels.create({ name: '🤖 BOT COMMANDS', type: ChannelType.GuildCategory })
        );

        if (catBot) {
            await safe('🤖 bot-usage', () => guild.channels.create({
                name: '🤖┃bot-usage',
                type: ChannelType.GuildText,
                parent: catBot.id,
                topic: '🤖 Use bot commands here: /level, /ticket, /docs, /search-issues, /leaderboard, /report'
            }));

            await safe('📈 stats-and-metrics', () => guild.channels.create({
                name: '📈┃stats-and-metrics',
                type: ChannelType.GuildText,
                parent: catBot.id,
                topic: '📈 Real-time community stats, GitHub metrics, download numbers, plugin marketplace stats (Auto-updated)',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] }
                ]
            }));
        }

        // ────────────────────────────────────────────────────────────
        // CATEGORY 11: MODERATION (STAFF ONLY)
        // ────────────────────────────────────────────────────────────
        console.log(`\n📂 Category 11: MODERATION\n`);
        const catMod = await safe('Category: MODERATION', () =>
            guild.channels.create({ name: '🛡️ MODERATION', type: ChannelType.GuildCategory })
        );

        if (catMod) {
            await safe('🛡️ mod-chat', () => guild.channels.create({
                name: '🛡️┃mod-chat',
                type: ChannelType.GuildText,
                parent: catMod.id,
                topic: '🛡️ Private moderator discussions and coordination',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel] },
                    roleModerator && { id: roleModerator.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('📋 mod-logs', () => guild.channels.create({
                name: '📋┃mod-logs',
                type: ChannelType.GuildText,
                parent: catMod.id,
                topic: '📋 Automated moderation action logs (Auto-updated)',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
                    roleModerator && { id: roleModerator.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));

            await safe('🚨 reports-queue', () => guild.channels.create({
                name: '🚨┃reports-queue',
                type: ChannelType.GuildText,
                parent: catMod.id,
                topic: '🚨 User reports and flagged content queue (Auto-updated by bot)',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages] },
                    roleModerator && { id: roleModerator.id, allow: [PermissionFlagsBits.ViewChannel] },
                    roleCoreTeam && { id: roleCoreTeam.id, allow: [PermissionFlagsBits.ViewChannel] }
                ].filter(Boolean)
            }));
        }

        // ────────────────────────────────────────────────────────────
        // CATEGORY 12: ARCHIVE
        // ────────────────────────────────────────────────────────────
        console.log(`\n📂 Category 12: ARCHIVE\n`);
        const catArchive = await safe('Category: ARCHIVE', () =>
            guild.channels.create({ name: '📦 ARCHIVE', type: ChannelType.GuildCategory })
        );

        if (catArchive) {
            await safe('📦 old-discussions', () => guild.channels.create({
                name: '📦┃old-discussions',
                type: ChannelType.GuildText,
                parent: catArchive.id,
                topic: '📦 Archived discussions and threads',
                permissionOverwrites: [
                    { id: guild.roles.everyone.id, deny: [PermissionFlagsBits.SendMessages] }
                ]
            }));
        }

        // ═══════════════════════════════════════════════════════════
        // SUMMARY
        // ═══════════════════════════════════════════════════════════
        console.log(`\n╔════════════════════════════════════════════════════════════╗`);
        console.log(`║  ✅ LOKUS ADVANCED SERVER SETUP COMPLETE!                 ║`);
        console.log(`╚════════════════════════════════════════════════════════════╝\n`);

        console.log(`📊 STATISTICS:`);
        console.log(`  ✅ Total Items Created: ${count}`);
        console.log(`  🎭 Roles: ${guild.roles.cache.size}`);
        console.log(`  📁 Channels: ${guild.channels.cache.size}`);
        console.log(`  📂 Categories: 12`);
        console.log(`  📋 Forum Channels: 7`);
        console.log(`  🎙️ Voice Channels: 4\n`);

        console.log(`🎭 ROLE STRUCTURE:`);
        console.log(`  Team Roles: 👑 Founder, ⚡ Core Team, 💻 Developer, 🎨 Designer, 📚 Docs Team, 🎤 Community Manager, 🛡️ Moderator`);
        console.log(`  Community Roles: 💎 Sponsor, 🧪 Beta Tester, 🌟 Contributor, 🔌 Plugin Dev, ✨ Theme Creator, 📹 Content Creator, 🤝 Helper, ⭐ Active`);
        console.log(`  Level Roles: 📊 Level 5+, 10+, 20+, 30+, 50+ (Auto-assigned by bot)\n`);

        console.log(`📂 CATEGORIES:`);
        console.log(`  1. 📢 COMMUNITY HUB - Announcements, general, news, intros, showcase`);
        console.log(`  2. 🆘 SUPPORT & LEARNING - Help, knowledge base (forum), tutorials, feature requests (forum)`);
        console.log(`  3. 🛠️ DEVELOPMENT - Plugin dev (forum), AI/MCP (forum), core dev, bug reports (forum), beta testing`);
        console.log(`  4. 🔗 GITHUB & STATUS - GitHub activity, project tracking, CI/CD pipeline, app status`);
        console.log(`  5. 📖 KNOWLEDGE SHARING - Themes (forum), templates (forum), workflows, PKM discussion`);
        console.log(`  6. 💎 PREMIUM & SPONSORS - Sponsors lounge (locked), advanced workshops (Level 20+), enterprise`);
        console.log(`  7. 🏆 COMMUNITY PROGRAMS - Contributors, events, content creators, bounties`);
        console.log(`  8. 🔬 TECHNICAL DEEP DIVES - Quantum search, MCP, security, bases, graphs, Rust (Level 10+)`);
        console.log(`  9. 🎙️ VOICE CHANNELS - General, pair programming (Contributor+), live streams, office hours`);
        console.log(`  10. 🤖 BOT COMMANDS - Bot usage, stats & metrics`);
        console.log(`  11. 🛡️ MODERATION - Mod chat, logs, reports queue (Staff only)`);
        console.log(`  12. 📦 ARCHIVE - Old discussions\n`);

        console.log(`🔒 LOCKED CHANNELS (Role/Level Required):`);
        console.log(`  • 📢 announcements - Staff write only`);
        console.log(`  • 📰 lokus-news - Staff write only`);
        console.log(`  • 💻 core-development - Contributors+ only`);
        console.log(`  • 🧪 beta-testing - Beta Testers only`);
        console.log(`  • 📊 project-tracking - Contributors+ only`);
        console.log(`  • ⭐ sponsors-lounge - Sponsors only`);
        console.log(`  • 🎓 advanced-workshops - Level 20+ or Sponsors`);
        console.log(`  • 💼 enterprise-support - Enterprise users`);
        console.log(`  • 🌟 contributors - GitHub contributors`);
        console.log(`  • 📹 content-creators - Content creators`);
        console.log(`  • ⚡ quantum-search - Level 10+ or Contributors`);
        console.log(`  • 🤖 mcp-protocol - Level 10+ or Plugin Devs`);
        console.log(`  • 🔒 plugin-security - Plugin Devs or Developers`);
        console.log(`  • 📊 bases-and-queries - Level 10+`);
        console.log(`  • 🔗 graph-algorithms - Level 10+`);
        console.log(`  • 🦀 rust-backend - Developers or Contributors`);
        console.log(`  • 💻 Pair Programming Voice - Contributors+ or Level 10+`);
        console.log(`  • 📺 Live Streams Voice - Content Creators or Staff`);
        console.log(`  • 🛡️ All moderation channels - Staff only\n`);

        console.log(`📋 FORUM CHANNELS (with tags):`);
        console.log(`  • 📚 knowledge-base - installation, performance, sync, plugins, mcp, ai, themes`);
        console.log(`  • 💡 feature-requests - ui/ux, performance, plugin-api, editor, bases, search + status tracking`);
        console.log(`  • 🔌 plugin-development - getting-started, mcp, ui-plugins, security, api-help`);
        console.log(`  • 🤖 ai-and-mcp - claude, gpt, custom-tools, prompts, issues`);
        console.log(`  • 🐛 bug-reports - priority levels + status tracking`);
        console.log(`  • 🎨 themes-showcase - dark, light, minimal, colorful, featured`);
        console.log(`  • 📝 templates-showcase - daily-notes, meeting-notes, project, research, featured\n`);

        console.log(`🔗 WEBHOOK INTEGRATION READY:`);
        console.log(`  • 🔗 #github-activity - Ready for GitHub webhook (issues, PRs, releases, commits)`);
        console.log(`  • 🚀 #release-pipeline - Ready for CI/CD webhook (builds, tests, deployments)`);
        console.log(`  • 📡 #app-status - Ready for status monitoring webhook`);
        console.log(`  • 📈 #stats-and-metrics - Ready for auto-updates\n`);

        console.log(`🤖 BOT FEATURES TO IMPLEMENT:`);
        console.log(`  ✓ Server structure complete - Ready for bot features`);
        console.log(`  ⏳ Level/XP system with auto-role assignment`);
        console.log(`  ⏳ Ticket system with private channel creation`);
        console.log(`  ⏳ GitHub integration commands (/search-issues, /pr-status, /latest-release)`);
        console.log(`  ⏳ Documentation search (/docs, /api, /plugin, /example)`);
        console.log(`  ⏳ Moderation & reporting system (/report, /warn, /mute)`);
        console.log(`  ⏳ Auto-contributor role from GitHub commits`);
        console.log(`  ⏳ Welcome DM automation\n`);

        console.log(`🎉 NEXT STEPS:`);
        console.log(`  1. Implement bot features in working-bot.ts`);
        console.log(`  2. Set up GitHub webhook at: https://github.com/lokus-ai/lokus/settings/hooks`);
        console.log(`  3. Configure CI/CD webhook for releases`);
        console.log(`  4. Set up OpenCollective webhook for sponsors`);
        console.log(`  5. Configure forum channel post templates`);
        console.log(`  6. Add welcome message and server rules`);
        console.log(`  7. Test all permission levels and role access`);
        console.log(`  8. Invite initial moderators and assign roles\n`);

        console.log(`✨ Professional Lokus Discord server is ready for the community!`);
        console.log(`🚀 Built for: AI-native note-taking, enterprise features, and developer community\n`);

    } catch(e) {
        console.error(`\n❌ Critical error: ${e.message}`);
        console.error(e.stack);
    }

    process.exit(0);
});

console.log(`🔐 Logging in to Discord...`);
client.login(process.env.DISCORD_TOKEN).catch(err => {
    console.error(`❌ Login failed: ${err.message}`);
    process.exit(1);
});
