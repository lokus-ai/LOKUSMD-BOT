const { Client, GatewayIntentBits, ChannelType, PermissionFlagsBits, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, EmbedBuilder } = require('discord.js');
require('dotenv').config();

const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('ready', async () => {
    console.log(`✅ Logged in as ${client.user.tag}\n`);

    const guild = client.guilds.cache.first();
    if (!guild) {
        console.error('❌ No guild found!');
        process.exit(1);
    }

    console.log(`🎯 Setting up onboarding for: ${guild.name}\n`);

    try {
        // Find or create the introductions channel
        let introChannel = guild.channels.cache.find(c => c.name.includes('introductions'));

        if (!introChannel) {
            console.log('⚠️  Introductions channel not found, creating one...');
            const communityCategory = guild.channels.cache.find(c => c.name.includes('COMMUNITY'));

            introChannel = await guild.channels.create({
                name: '👋┃introductions',
                type: ChannelType.GuildText,
                parent: communityCategory?.id,
                topic: '👋 Introduce yourself! Use the form below to get started'
            });
        }

        // Create welcome/onboarding embed
        const welcomeEmbed = new EmbedBuilder()
            .setColor(0x7289DA)
            .setTitle('👋 Welcome to Lokus Community!')
            .setDescription(`**Welcome to the home of local-first, AI-native note-taking!**\n\nWe're excited to have you here. Please take a moment to introduce yourself and select your roles.`)
            .addFields(
                {
                    name: '📝 How to Introduce Yourself',
                    value: '```\n🏷️ Name/Username:\n💼 What you do:\n🎯 Why you joined:\n🔧 Your PKM setup:\n💡 Interested in:\n```',
                    inline: false
                },
                {
                    name: '🎭 Select Your Roles',
                    value: 'Click the buttons below to get roles that match your interests!\n• Get access to specific channels\n• Connect with like-minded community members\n• Receive relevant notifications',
                    inline: false
                },
                {
                    name: '📚 What is Lokus?',
                    value: 'Lokus is a next-generation markdown note-taking app:\n• **Local-first** - Your data stays on your device\n• **100x faster** than Obsidian\n• **AI-native** with built-in MCP server\n• **Obsidian-compatible** - Use existing vaults\n• **Plugin system** - Extend functionality',
                    inline: false
                },
                {
                    name: '🔗 Important Links',
                    value: '[Website](https://lokus.dev) • [GitHub](https://github.com/lokus-ai/lokus) • [Documentation](https://docs.lokus.dev) • [Download](https://github.com/lokus-ai/lokus/releases)',
                    inline: false
                }
            )
            .setFooter({ text: 'Click the buttons below to get your roles!' })
            .setTimestamp();

        // Role selection menu - Interest-based roles
        const interestRoles = new ActionRowBuilder()
            .addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId('select_interest_roles')
                    .setPlaceholder('🎯 Select your interests (multiple)')
                    .setMinValues(1)
                    .setMaxValues(8)
                    .addOptions([
                        {
                            label: 'Plugin Development',
                            description: 'Build plugins and extensions for Lokus',
                            value: 'plugin-dev',
                            emoji: '🔌'
                        },
                        {
                            label: 'Theme Creation',
                            description: 'Design and share custom themes',
                            value: 'theme-creator',
                            emoji: '🎨'
                        },
                        {
                            label: 'AI & MCP Integration',
                            description: 'Work with AI assistants and MCP tools',
                            value: 'ai-enthusiast',
                            emoji: '🤖'
                        },
                        {
                            label: 'Core Contributor',
                            description: 'Contribute to Lokus core development',
                            value: 'contributor',
                            emoji: '🌟'
                        },
                        {
                            label: 'Content Creator',
                            description: 'Create videos, tutorials, or blog posts',
                            value: 'content-creator',
                            emoji: '📹'
                        },
                        {
                            label: 'Documentation',
                            description: 'Help improve documentation and guides',
                            value: 'docs-helper',
                            emoji: '📚'
                        },
                        {
                            label: 'Beta Testing',
                            description: 'Test new features and report bugs',
                            value: 'beta-tester',
                            emoji: '🧪'
                        },
                        {
                            label: 'Community Helper',
                            description: 'Help other members with questions',
                            value: 'helper',
                            emoji: '🤝'
                        }
                    ])
            );

        // PKM System selection
        const pkmRoles = new ActionRowBuilder()
            .addComponents(
                new StringSelectMenuBuilder()
                    .setCustomId('select_pkm_system')
                    .setPlaceholder('📝 What PKM system do you use?')
                    .setMinValues(0)
                    .setMaxValues(5)
                    .addOptions([
                        {
                            label: 'Obsidian User',
                            description: 'Currently using Obsidian',
                            value: 'obsidian',
                            emoji: '💎'
                        },
                        {
                            label: 'Notion User',
                            description: 'Currently using Notion',
                            value: 'notion',
                            emoji: '📊'
                        },
                        {
                            label: 'Roam Research',
                            description: 'Currently using Roam',
                            value: 'roam',
                            emoji: '🔗'
                        },
                        {
                            label: 'Logseq User',
                            description: 'Currently using Logseq',
                            value: 'logseq',
                            emoji: '📑'
                        },
                        {
                            label: 'Other PKM Tool',
                            description: 'Using a different note-taking app',
                            value: 'other-pkm',
                            emoji: '📝'
                        }
                    ])
            );

        // Notification preferences
        const notificationButtons = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId('role_announcements')
                    .setLabel('📢 Announcements')
                    .setStyle(ButtonStyle.Primary),
                new ButtonBuilder()
                    .setCustomId('role_releases')
                    .setLabel('🚀 Release Updates')
                    .setStyle(ButtonStyle.Primary),
                new ButtonBuilder()
                    .setCustomId('role_events')
                    .setLabel('🎮 Community Events')
                    .setStyle(ButtonStyle.Primary),
                new ButtonBuilder()
                    .setCustomId('role_sponsor')
                    .setLabel('💎 I\'m a Sponsor')
                    .setStyle(ButtonStyle.Success)
            );

        // Send the onboarding message
        const message = await introChannel.send({
            embeds: [welcomeEmbed],
            components: [interestRoles, pkmRoles, notificationButtons]
        });

        // Pin the message
        await message.pin();

        console.log(`✅ Onboarding message posted in #${introChannel.name}`);
        console.log(`📌 Message pinned for easy access`);
        console.log(`🔗 Message ID: ${message.id}\n`);

        // Create rules channel embed if it doesn't exist
        let rulesChannel = guild.channels.cache.find(c => c.name.includes('rules'));

        if (rulesChannel) {
            console.log('📋 Setting up rules channel...\n');

            const rulesEmbed = new EmbedBuilder()
                .setColor(0xFF6B35)
                .setTitle('📋 Server Rules - Lokus Community')
                .setDescription('**Please read and follow these rules to keep our community welcoming and productive.**')
                .addFields(
                    {
                        name: '1️⃣ Be Respectful',
                        value: '• Treat everyone with respect and kindness\n• No harassment, hate speech, or discrimination\n• Disagree respectfully - attack ideas, not people',
                        inline: false
                    },
                    {
                        name: '2️⃣ Stay On Topic',
                        value: '• Keep discussions relevant to the channel topic\n• Use <#general> for casual chat\n• Use <#off-topic> for non-Lokus discussions',
                        inline: false
                    },
                    {
                        name: '3️⃣ No Spam or Self-Promotion',
                        value: '• Don\'t spam messages, mentions, or reactions\n• Ask before sharing links to external projects\n• No unsolicited DM advertising',
                        inline: false
                    },
                    {
                        name: '4️⃣ Search Before Asking',
                        value: '• Check <#knowledge-base> forum first\n• Search existing threads before posting\n• Use `/docs` command to search documentation',
                        inline: false
                    },
                    {
                        name: '5️⃣ Use Appropriate Channels',
                        value: '• <#help-and-support> - Get help\n• <#bug-reports> - Report bugs (use forum)\n• <#feature-requests> - Suggest features (use forum)\n• `/ticket create` - Private support',
                        inline: false
                    },
                    {
                        name: '6️⃣ Respect Privacy & Security',
                        value: '• Don\'t share personal information\n• Don\'t share API keys, tokens, or credentials\n• Report security issues privately to moderators',
                        inline: false
                    },
                    {
                        name: '7️⃣ Follow Discord ToS',
                        value: '• You must be 13+ years old\n• Follow [Discord Terms of Service](https://discord.com/terms)\n• Follow [Discord Community Guidelines](https://discord.com/guidelines)',
                        inline: false
                    },
                    {
                        name: '⚠️ Consequences',
                        value: '• **Warning** - First offense\n• **Temporary mute** - Repeated offenses\n• **Kick** - Serious violations\n• **Ban** - Severe or repeated violations',
                        inline: false
                    },
                    {
                        name: '🛡️ Moderation',
                        value: '• Moderators have final say\n• Appeals: DM a moderator\n• Report issues: `/report` command or DM mods',
                        inline: false
                    }
                )
                .setFooter({ text: 'Thank you for helping keep Lokus Community safe and welcoming!' })
                .setTimestamp();

            const acceptButton = new ActionRowBuilder()
                .addComponents(
                    new ButtonBuilder()
                        .setCustomId('accept_rules')
                        .setLabel('✅ I have read and accept the rules')
                        .setStyle(ButtonStyle.Success)
                );

            await rulesChannel.send({
                embeds: [rulesEmbed],
                components: [acceptButton]
            });

            console.log(`✅ Rules posted in #${rulesChannel.name}\n`);
        }

        // Create getting-started guide
        let gettingStartedChannel = guild.channels.cache.find(c => c.name.includes('getting-started'));

        if (gettingStartedChannel) {
            console.log('🎯 Setting up getting-started guide...\n');

            const guideEmbed = new EmbedBuilder()
                .setColor(0x4ECDC4)
                .setTitle('🎯 Getting Started with Lokus')
                .setDescription('**Welcome to Lokus! Here\'s how to get started and make the most of our community.**')
                .addFields(
                    {
                        name: '📥 Step 1: Download Lokus',
                        value: '• Visit [GitHub Releases](https://github.com/lokus-ai/lokus/releases)\n• Download the latest version for your OS\n• Install and launch Lokus\n• Follow the setup wizard',
                        inline: false
                    },
                    {
                        name: '📚 Step 2: Learn the Basics',
                        value: '• Read [Documentation](https://docs.lokus.dev)\n• Watch tutorial videos in <#tutorials-and-guides>\n• Try example templates\n• Explore the knowledge graph',
                        inline: false
                    },
                    {
                        name: '🤖 Step 3: Set Up AI Integration',
                        value: '• Connect Claude or GPT to Lokus\n• Configure MCP server\n• Explore 68+ AI tools\n• Check <#ai-and-mcp> forum for help',
                        inline: false
                    },
                    {
                        name: '🔌 Step 4: Explore Plugins',
                        value: '• Browse the plugin marketplace\n• Install community plugins\n• Create your own plugins\n• Share in <#plugin-development>',
                        inline: false
                    },
                    {
                        name: '🎨 Step 5: Customize Your Setup',
                        value: '• Try custom themes from <#themes-showcase>\n• Use templates from <#templates-showcase>\n• Configure shortcuts and settings\n• Share your setup in <#showcase>',
                        inline: false
                    },
                    {
                        name: '🤝 Step 6: Get Involved',
                        value: '• Ask questions in <#help-and-support>\n• Contribute to GitHub\n• Create content about Lokus\n• Help other members\n• Join community events',
                        inline: false
                    },
                    {
                        name: '🎯 Level Up & Unlock Channels',
                        value: '• Chat and participate to earn XP\n• Level 5: Beta testing access\n• Level 10: Technical deep-dive channels\n• Level 20: Advanced workshops\n• Level 50: Hall of fame',
                        inline: false
                    },
                    {
                        name: '💬 Useful Commands',
                        value: '• `/help` - Show all bot commands\n• `/level` - Check your progress\n• `/ticket create` - Get private support\n• `/docs <topic>` - Search documentation\n• `/github release` - Latest version info',
                        inline: false
                    }
                )
                .setFooter({ text: 'Need help? Ask in #help-and-support or use /ticket create' })
                .setTimestamp();

            await gettingStartedChannel.send({ embeds: [guideEmbed] });

            console.log(`✅ Getting-started guide posted in #${gettingStartedChannel.name}\n`);
        }

        console.log('\n╔════════════════════════════════════════════════════════════╗');
        console.log('║  ✅ ONBOARDING SETUP COMPLETE!                            ║');
        console.log('╚════════════════════════════════════════════════════════════╝\n');

        console.log('📋 What was set up:');
        console.log('  ✅ Role selection menu in #introductions');
        console.log('  ✅ Interest-based roles (8 options)');
        console.log('  ✅ PKM system roles (5 options)');
        console.log('  ✅ Notification preferences');
        console.log('  ✅ Server rules with accept button');
        console.log('  ✅ Getting-started guide\n');

        console.log('🎭 Available Roles for Selection:');
        console.log('  Interests:');
        console.log('    • 🔌 Plugin Developer');
        console.log('    • 🎨 Theme Creator');
        console.log('    • 🤖 AI Enthusiast');
        console.log('    • 🌟 Contributor');
        console.log('    • 📹 Content Creator');
        console.log('    • 📚 Docs Helper');
        console.log('    • 🧪 Beta Tester');
        console.log('    • 🤝 Community Helper');
        console.log('  PKM Systems:');
        console.log('    • 💎 Obsidian User');
        console.log('    • 📊 Notion User');
        console.log('    • 🔗 Roam Research');
        console.log('    • 📑 Logseq User');
        console.log('    • 📝 Other PKM Tool');
        console.log('  Notifications:');
        console.log('    • 📢 Announcements');
        console.log('    • 🚀 Release Updates');
        console.log('    • 🎮 Community Events');
        console.log('    • 💎 Sponsor\n');

        console.log('⚠️  IMPORTANT: You need to update the bot to handle these interactions!');
        console.log('   The enhanced bot needs interaction handlers for:');
        console.log('   • select_interest_roles');
        console.log('   • select_pkm_system');
        console.log('   • role_* buttons');
        console.log('   • accept_rules\n');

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
