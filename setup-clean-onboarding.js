const { Client, GatewayIntentBits, ChannelType, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
require('dotenv').config();

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('ready', async () => {
    console.log(`✅ Logged in as ${client.user.tag}\n`);

    const guild = client.guilds.cache.first();
    if (!guild) {
        console.error('❌ No guild found!');
        process.exit(1);
    }

    console.log(`🎯 Setting up clean onboarding for: ${guild.name}\n`);

    try {
        // Find introductions channel
        let introChannel = guild.channels.cache.find(c => c.name === 'introductions');

        if (!introChannel) {
            console.log('⚠️  Introductions channel not found!');
            process.exit(1);
        }

        // Create welcome embed
        const welcomeEmbed = new EmbedBuilder()
            .setColor(0x7289DA)
            .setTitle('Welcome to Lokus Community!')
            .setDescription(`**Welcome to the home of local-first, AI-native note-taking!**\n\nWe're excited to have you here. Please select your roles below to customize your experience.`)
            .addFields(
                {
                    name: 'How to Introduce Yourself',
                    value: '```\nName/Username:\nWhat you do:\nWhy you joined:\nYour PKM setup:\nInterested in:\n```',
                    inline: false
                },
                {
                    name: 'Select Your Roles',
                    value: 'Use the dropdown menus below to select roles that match your interests. This will give you access to specific channels and connect you with like-minded community members.',
                    inline: false
                },
                {
                    name: 'About Lokus',
                    value: 'Lokus is a next-generation markdown note-taking app:\n• Local-first - Your data stays on your device\n• 100x faster than Obsidian\n• AI-native with built-in MCP server\n• Obsidian-compatible\n• Extensible plugin system',
                    inline: false
                },
                {
                    name: 'Links',
                    value: '[Website](https://lokus.dev) | [GitHub](https://github.com/lokus-ai/lokus) | [Docs](https://docs.lokus.dev) | [Download](https://github.com/lokus-ai/lokus/releases)',
                    inline: false
                }
            )
            .setFooter({ text: 'Select your roles below to get started!' })
            .setTimestamp();

        // Interest roles dropdown
        const interestRoles = new ActionRowBuilder()
            .addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId('select_interest_roles')
                    .setPlaceholder('Select your interests (multiple)')
                    .setMinValues(1)
                    .setMaxValues(8)
                    .addOptions([
                        {
                            label: 'Plugin Developer',
                            description: 'Build plugins and extensions',
                            value: 'plugin-dev'
                        },
                        {
                            label: 'Theme Creator',
                            description: 'Design custom themes',
                            value: 'theme-creator'
                        },
                        {
                            label: 'AI Enthusiast',
                            description: 'Work with AI and MCP',
                            value: 'ai-enthusiast'
                        },
                        {
                            label: 'Contributor',
                            description: 'Contribute to Lokus core',
                            value: 'contributor'
                        },
                        {
                            label: 'Content Creator',
                            description: 'Create videos and tutorials',
                            value: 'content-creator'
                        },
                        {
                            label: 'Docs Helper',
                            description: 'Improve documentation',
                            value: 'docs-helper'
                        },
                        {
                            label: 'Beta Tester',
                            description: 'Test new features',
                            value: 'beta-tester'
                        },
                        {
                            label: 'Helper',
                            description: 'Help other members',
                            value: 'helper'
                        }
                    ])
            );

        // PKM system dropdown
        const pkmRoles = new ActionRowBuilder()
            .addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId('select_pkm_system')
                    .setPlaceholder('What PKM tools do you use?')
                    .setMinValues(0)
                    .setMaxValues(5)
                    .addOptions([
                        {
                            label: 'Obsidian User',
                            description: 'Currently using Obsidian',
                            value: 'obsidian'
                        },
                        {
                            label: 'Notion User',
                            description: 'Currently using Notion',
                            value: 'notion'
                        },
                        {
                            label: 'Roam Research',
                            description: 'Currently using Roam',
                            value: 'roam'
                        },
                        {
                            label: 'Logseq User',
                            description: 'Currently using Logseq',
                            value: 'logseq'
                        },
                        {
                            label: 'Other PKM Tool',
                            description: 'Using a different tool',
                            value: 'other-pkm'
                        }
                    ])
            );

        // Platform developer roles dropdown
        const platformRoles = new ActionRowBuilder()
            .addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId('select_platform_roles')
                    .setPlaceholder('What platform do you develop on?')
                    .setMinValues(0)
                    .setMaxValues(3)
                    .addOptions([
                        {
                            label: 'Mac Developer',
                            description: 'Develop on macOS',
                            value: 'mac-dev'
                        },
                        {
                            label: 'Windows Developer',
                            description: 'Develop on Windows',
                            value: 'windows-dev'
                        },
                        {
                            label: 'Linux Developer',
                            description: 'Develop on Linux',
                            value: 'linux-dev'
                        }
                    ])
            );

        // Notification preferences
        const notificationButtons = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId('role_announcements')
                    .setLabel('Announcements')
                    .setStyle(ButtonStyle.Primary),
                new ButtonBuilder()
                    .setCustomId('role_releases')
                    .setLabel('Releases')
                    .setStyle(ButtonStyle.Primary),
                new ButtonBuilder()
                    .setCustomId('role_events')
                    .setLabel('Events')
                    .setStyle(ButtonStyle.Primary)
            );

        // Send onboarding message
        const message = await introChannel.send({
            embeds: [welcomeEmbed],
            components: [interestRoles, pkmRoles, platformRoles, notificationButtons]
        });

        await message.pin();

        console.log(`✅ Clean onboarding message posted in #${introChannel.name}`);
        console.log(`📌 Message pinned`);
        console.log(`🔗 Message ID: ${message.id}\n`);

        // Setup rules channel
        let rulesChannel = guild.channels.cache.find(c => c.name === 'rules');

        if (rulesChannel) {
            console.log('📋 Setting up rules channel...\n');

            const rulesEmbed = new EmbedBuilder()
                .setColor(0xFF6B35)
                .setTitle('Server Rules - Lokus Community')
                .setDescription('**Please read and follow these rules to keep our community welcoming and productive.**')
                .addFields(
                    {
                        name: '1. Be Respectful',
                        value: 'Treat everyone with respect and kindness. No harassment, hate speech, or discrimination.',
                        inline: false
                    },
                    {
                        name: '2. Stay On Topic',
                        value: 'Keep discussions relevant to the channel topic. Use #general for casual chat and #off-topic for non-Lokus discussions.',
                        inline: false
                    },
                    {
                        name: '3. No Spam or Self-Promotion',
                        value: 'Don\'t spam messages, mentions, or reactions. Ask before sharing external links.',
                        inline: false
                    },
                    {
                        name: '4. Search Before Asking',
                        value: 'Check the knowledge-base forum and search existing threads before posting new questions.',
                        inline: false
                    },
                    {
                        name: '5. Use Appropriate Channels',
                        value: '• #help - Get help\n• #bug-reports - Report bugs (forum)\n• #feature-requests - Suggest features (forum)\n• /ticket create - Private support',
                        inline: false
                    },
                    {
                        name: '6. Respect Privacy & Security',
                        value: 'Don\'t share personal information, API keys, tokens, or credentials. Report security issues privately to moderators.',
                        inline: false
                    },
                    {
                        name: '7. Follow Discord ToS',
                        value: 'You must be 13+ and follow Discord Terms of Service and Community Guidelines.',
                        inline: false
                    },
                    {
                        name: 'Consequences',
                        value: 'Warning → Temporary mute → Kick → Ban\nDepending on severity of violation.',
                        inline: false
                    },
                    {
                        name: 'Moderation',
                        value: 'Moderators have final say. To appeal, DM a moderator. Report issues with /report command.',
                        inline: false
                    }
                )
                .setFooter({ text: 'Thank you for helping keep Lokus Community safe and welcoming!' })
                .setTimestamp();

            const acceptButton = new ActionRowBuilder()
                .addComponents(
                    new ButtonBuilder()
                        .setCustomId('accept_rules')
                        .setLabel('I accept the rules')
                        .setStyle(ButtonStyle.Success)
                );

            await rulesChannel.send({
                embeds: [rulesEmbed],
                components: [acceptButton]
            });

            console.log(`✅ Rules posted in #${rulesChannel.name}\n`);
        }

        // Setup getting-started guide
        let gettingStartedChannel = guild.channels.cache.find(c => c.name === 'getting-started');

        if (gettingStartedChannel) {
            console.log('🎯 Setting up getting-started guide...\n');

            const guideEmbed = new EmbedBuilder()
                .setColor(0x4ECDC4)
                .setTitle('Getting Started with Lokus')
                .setDescription('**Welcome to Lokus! Here\'s how to get started and make the most of our community.**')
                .addFields(
                    {
                        name: 'Step 1: Download Lokus',
                        value: 'Visit [GitHub Releases](https://github.com/lokus-ai/lokus/releases) and download the latest version for your operating system.',
                        inline: false
                    },
                    {
                        name: 'Step 2: Learn the Basics',
                        value: 'Read the [Documentation](https://docs.lokus.dev), watch tutorials in #tutorials-and-guides, and explore example templates.',
                        inline: false
                    },
                    {
                        name: 'Step 3: Set Up AI Integration',
                        value: 'Connect Claude or GPT to Lokus, configure the MCP server, and explore 68+ AI tools. Check the #ai-mcp forum for help.',
                        inline: false
                    },
                    {
                        name: 'Step 4: Explore Plugins',
                        value: 'Browse the plugin marketplace, install community plugins, and create your own. Share in #plugin-development forum.',
                        inline: false
                    },
                    {
                        name: 'Step 5: Customize',
                        value: 'Try custom themes from #themes forum, use templates from #templates forum, and share your setup in #showcase.',
                        inline: false
                    },
                    {
                        name: 'Step 6: Get Involved',
                        value: 'Ask questions in #help, contribute to GitHub, create content, help other members, and join community events.',
                        inline: false
                    },
                    {
                        name: 'Level Up & Unlock Channels',
                        value: 'Chat and participate to earn XP:\n• Level 5: Beta testing\n• Level 10: Technical channels\n• Level 20: Advanced workshops\n• Level 50: Hall of fame',
                        inline: false
                    },
                    {
                        name: 'Useful Commands',
                        value: '• /help - All bot commands\n• /level - Check progress\n• /ticket create - Private support\n• /docs <topic> - Search docs\n• /github release - Latest version',
                        inline: false
                    }
                )
                .setFooter({ text: 'Need help? Ask in #help or use /ticket create' })
                .setTimestamp();

            await gettingStartedChannel.send({ embeds: [guideEmbed] });

            console.log(`✅ Getting-started guide posted in #${gettingStartedChannel.name}\n`);
        }

        console.log('\n╔════════════════════════════════════════════════════════════╗');
        console.log('║  ✅ CLEAN ONBOARDING SETUP COMPLETE!                      ║');
        console.log('╚════════════════════════════════════════════════════════════╝\n');

        console.log('📋 What was set up:');
        console.log('  ✅ Role selection in #introductions (NO EMOJIS)');
        console.log('  ✅ Interest-based roles (8 options)');
        console.log('  ✅ PKM system roles (5 options)');
        console.log('  ✅ Notification preferences (3 buttons)');
        console.log('  ✅ Server rules with accept button');
        console.log('  ✅ Getting-started guide');
        console.log('  ⚠️  Sponsor role removed - use /sponsor command (admin only)\n');

        console.log('🤖 Bot is ready to handle:');
        console.log('  • Role selection (select_interest_roles)');
        console.log('  • PKM roles (select_pkm_system)');
        console.log('  • Notification toggles (role_*)');
        console.log('  • Rules acceptance (accept_rules)\n');

    } catch (error) {
        console.error('❌ Error setting up onboarding:', error);
    }

    process.exit(0);
});

console.log('🔐 Logging in to Discord...');
client.login(process.env.DISCORD_TOKEN).catch(err => {
    console.error('❌ Login failed:', err.message);
    process.exit(1);
});
