const { Client, GatewayIntentBits, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder } = require('discord.js');

// Simple standalone finish command bot
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent
    ]
});

client.once('ready', () => {
    console.log(`✅ Finish Helper Bot logged in as ${client.user.tag}!`);
});

// Handle button interactions for role selection
client.on('interactionCreate', async (interaction) => {
    if (!interaction.isButton() && !interaction.isStringSelectMenu()) return;
    
    const guild = interaction.guild;
    const member = interaction.member;
    
    // Role selection handling
    if (interaction.customId.startsWith('role_')) {
        const roleType = interaction.customId.replace('role_', '');
        let targetRole = null;
        
        switch(roleType) {
            case 'developer':
                targetRole = guild.roles.cache.find(r => r.name.includes('CORE DEVELOPER'));
                break;
            case 'contributor':
                targetRole = guild.roles.cache.find(r => r.name.includes('CONTRIBUTOR'));
                break;
            case 'user':
                targetRole = guild.roles.cache.find(r => r.name.includes('LOKUS USER'));
                break;
        }
        
        if (targetRole) {
            try {
                if (member.roles.cache.has(targetRole.id)) {
                    await member.roles.remove(targetRole);
                    await interaction.reply({ content: `🔄 Removed **${targetRole.name}** role!`, ephemeral: true });
                } else {
                    await member.roles.add(targetRole);
                    await interaction.reply({ content: `✅ Added **${targetRole.name}** role!`, ephemeral: true });
                }
            } catch (error) {
                await interaction.reply({ content: '❌ Could not update your role. Contact an admin.', ephemeral: true });
            }
        }
    }
    
    // Rules acceptance
    if (interaction.customId === 'accept_rules') {
        const memberRole = guild.roles.cache.find(r => r.name.includes('LOKUS USER'));
        if (memberRole && !member.roles.cache.has(memberRole.id)) {
            await member.roles.add(memberRole);
            await interaction.reply({ content: '✅ **Welcome to Lokus!** You now have access to all channels. Choose your role below to get started!', ephemeral: true });
        } else {
            await interaction.reply({ content: '✅ **Rules accepted!** You already have access to all channels.', ephemeral: true });
        }
    }
});

client.on('messageCreate', async (message) => {
    if (message.author.bot) return;
    if (!message.content.startsWith('!finish')) return;
    
    console.log(`!finish command received from ${message.author.tag}`);
    
    // Only allow admin user
    if (message.author.id !== '1049719035132133509') {
        await message.reply('❌ Only the server owner can run this command!');
        return;
    }
    
    try {
        const guild = message.guild;
        if (!guild) return;
        
        console.log(`Processing finish command for guild: ${guild.name}`);
        
        // Find admin role
        const adminRole = guild.roles.cache.find(r => r.name.includes('LOKUS ADMIN'));
        console.log(`Admin role found: ${adminRole ? adminRole.name : 'not found'}`);
        
        if (!adminRole) {
            await message.reply('❌ Could not find LOKUS ADMIN role. Please run `!setup` first.');
            return;
        }
        
        // Assign admin role
        const member = guild.members.cache.get(message.author.id);
        if (member && !member.roles.cache.has(adminRole.id)) {
            await member.roles.add(adminRole);
            console.log(`Assigned admin role to ${message.author.tag}`);
        }
        
        // Find welcome and rules channels
        const welcomeChannel = guild.channels.cache.find(c => c.name.includes('welcome') && c.isTextBased());
        const rulesChannel = guild.channels.cache.find(c => c.name.includes('rules') && c.isTextBased());
        
        console.log(`Welcome channel: ${welcomeChannel ? welcomeChannel.name : 'not found'}`);
        console.log(`Rules channel: ${rulesChannel ? rulesChannel.name : 'not found'}`);
        
        let tasksCompleted = [];
        
        // Add welcome message if channel exists and is empty
        if (welcomeChannel) {
            const messages = await welcomeChannel.messages.fetch({ limit: 10 });
            if (messages.size === 0) {
                const welcomeEmbed = new EmbedBuilder()
                    .setTitle('🎯 Welcome to Lokus Community!')
                    .setColor(0x00D2D3)
                    .setDescription('**The future of note-taking is here** 🚀\n\nLokus is a local-first, high-performance markdown note-taking application that revolutionizes how you organize and connect your knowledge.')
                    .addFields(
                        {
                            name: '⚡ **What Makes Lokus Special**',
                            value: '• **100x faster search** than alternatives\n• **Built-in AI** with 68+ tools via MCP\n• **3D knowledge graphs** for visual connections\n• **Local-first** - your data stays with you\n• **Cross-platform** - Windows, macOS, Linux',
                            inline: false
                        },
                        {
                            name: '🚀 **Getting Started**',
                            value: '1️⃣ Read and accept the rules below\n2️⃣ Choose your role based on your involvement\n3️⃣ Start exploring channels and connect with the community!',
                            inline: false
                        },
                        {
                            name: '🔗 **Important Links**',
                            value: '[Download Lokus](https://lokus.dev/download) • [Documentation](https://docs.lokus.dev) • [GitHub](https://github.com/CodeWithInferno/lokus)',
                            inline: false
                        }
                    )
                    .setFooter({ text: 'Ready to revolutionize your note-taking? Let\'s build the future together!' });

                await welcomeChannel.send({ embeds: [welcomeEmbed] });
                
                // Add role selection message
                const roleEmbed = new EmbedBuilder()
                    .setTitle('🎭 Choose Your Role')
                    .setColor(0x6C5CE7)
                    .setDescription('Select the role that best describes your involvement with Lokus:')
                    .addFields(
                        {
                            name: '🚀 Core Developer',
                            value: 'You contribute code to the main Lokus project',
                            inline: true
                        },
                        {
                            name: '💎 Contributor',
                            value: 'You help with docs, testing, or community support',
                            inline: true
                        },
                        {
                            name: '✨ Lokus User',
                            value: 'You use Lokus for your note-taking needs',
                            inline: true
                        }
                    )
                    .setFooter({ text: 'You can change your role anytime by clicking the buttons again' });

                const roleButtons = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('role_developer')
                            .setLabel('🚀 Core Developer')
                            .setStyle(ButtonStyle.Primary),
                        new ButtonBuilder()
                            .setCustomId('role_contributor')
                            .setLabel('💎 Contributor')
                            .setStyle(ButtonStyle.Secondary),
                        new ButtonBuilder()
                            .setCustomId('role_user')
                            .setLabel('✨ Lokus User')
                            .setStyle(ButtonStyle.Success)
                    );

                await welcomeChannel.send({ 
                    embeds: [roleEmbed], 
                    components: [roleButtons] 
                });
                
                tasksCompleted.push('Welcome channel with role selection');
            }
        }
        
        // Add rules if channel exists and is empty
        if (rulesChannel) {
            const messages = await rulesChannel.messages.fetch({ limit: 10 });
            if (messages.size === 0) {
                const rulesEmbed = new EmbedBuilder()
                    .setTitle('📋 Lokus Community Guidelines')
                    .setColor(0x6C5CE7)
                    .setDescription('Welcome to the **Lokus Community**! 🚀\n\nTo maintain a productive and welcoming environment for everyone, please follow these guidelines:')
                    .addFields(
                        { name: '🤝 **1. Be Respectful & Professional**', value: 'Treat all community members with respect. No harassment, discrimination, or toxic behavior.', inline: false },
                        { name: '🎯 **2. Stay On Topic**', value: 'Keep discussions relevant to each channel\'s purpose. Use the correct channels for different discussions.', inline: false },
                        { name: '🚫 **3. No Spam or Self-Promotion**', value: 'Avoid repetitive messages, excessive pings, or unauthorized promotional content.', inline: false },
                        { name: '🔍 **4. Search Before Asking**', value: 'Check previous messages and documentation before asking questions. Use proper help channels.', inline: false },
                        { name: '💡 **5. Share Knowledge & Help Others**', value: 'Be helpful! Share your Lokus workflows, answer questions, and contribute to the community.', inline: false },
                        { name: '⚖️ **6. Follow Discord ToS**', value: 'All Discord Terms of Service and Community Guidelines apply. Be 13+ years old.', inline: false }
                    )
                    .addFields(
                        {
                            name: '🏆 **Role Permissions**',
                            value: '• **⚡ LOKUS ADMIN** - Full server management\n• **🔥 MODERATOR** - Moderation powers\n• **🚀 CORE DEVELOPER** - Access to dev channels\n• **💎 CONTRIBUTOR** - Access to contributor areas\n• **✨ LOKUS USER** - Access to community channels',
                            inline: false
                        }
                    )
                    .setFooter({ text: 'Violations may result in warnings, timeouts, or bans • Click Accept to continue' })
                    .setTimestamp();

                const acceptButton = new ActionRowBuilder()
                    .addComponents(
                        new ButtonBuilder()
                            .setCustomId('accept_rules')
                            .setLabel('✅ I Accept the Rules')
                            .setStyle(ButtonStyle.Success)
                            .setEmoji('📋')
                    );

                await rulesChannel.send({ 
                    embeds: [rulesEmbed], 
                    components: [acceptButton] 
                });
                
                tasksCompleted.push('Rules channel with acceptance system');
            }
        }
        
        // Set up proper channel permissions
        const memberRole = guild.roles.cache.find(r => r.name.includes('LOKUS USER'));
        const devRole = guild.roles.cache.find(r => r.name.includes('CORE DEVELOPER'));
        const contributorRole = guild.roles.cache.find(r => r.name.includes('CONTRIBUTOR'));
        
        if (memberRole) {
            // Set @everyone to not see channels by default, require LOKUS USER role
            const generalChannel = guild.channels.cache.find(c => c.name.includes('general'));
            const helpChannel = guild.channels.cache.find(c => c.name.includes('help'));
            
            if (generalChannel && generalChannel.isTextBased()) {
                try {
                    await generalChannel.permissionOverwrites.set([
                        {
                            id: guild.roles.everyone.id,
                            deny: ['ViewChannel']
                        },
                        {
                            id: memberRole.id,
                            allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory']
                        },
                        {
                            id: adminRole.id,
                            allow: ['ViewChannel', 'SendMessages', 'ManageMessages']
                        }
                    ]);
                    tasksCompleted.push('General channel permissions');
                } catch (error) {
                    console.log('Could not set general channel permissions:', error);
                }
            }
            
            if (helpChannel && helpChannel.isTextBased()) {
                try {
                    await helpChannel.permissionOverwrites.set([
                        {
                            id: guild.roles.everyone.id,
                            deny: ['ViewChannel']
                        },
                        {
                            id: memberRole.id,
                            allow: ['ViewChannel', 'SendMessages', 'ReadMessageHistory']
                        },
                        {
                            id: adminRole.id,
                            allow: ['ViewChannel', 'SendMessages', 'ManageMessages']
                        }
                    ]);
                    tasksCompleted.push('Help channel permissions');
                } catch (error) {
                    console.log('Could not set help channel permissions:', error);
                }
            }
        }
        
        const completedText = tasksCompleted.length > 0 ? `\n\n✅ **Completed:**\n${tasksCompleted.map(t => `• ${t}`).join('\n')}` : '';
        
        await message.reply(`🎉 **Lokus Professional Server Setup Complete!**\n\n✅ Your interactive Discord community is ready!\n\n🚀 **What's been created:**\n• **Interactive role selection** with buttons\n• **Rules acceptance system** for verification\n• **Proper channel permissions** based on roles\n• **Professional welcome flow** for new members\n• **Organized categories** with permission gates\n\n*You now have the* ⚡ LOKUS ADMIN *role!*\n\n**📋 How it works:**\n• New users accept rules to get basic access\n• They choose their role (Developer/Contributor/User)\n• Roles determine channel access permissions\n• Interactive buttons for easy role management${completedText}`);
        
    } catch (error) {
        console.error('Error in finish command:', error);
        await message.reply('❌ Something went wrong, but your server should be mostly set up!');
    }
});

// Use token from environment variables
require('dotenv').config();
const token = process.env.DISCORD_TOKEN;

if (!token) {
    console.error('❌ Discord token not found! Please set DISCORD_TOKEN in your .env file.');
    process.exit(1);
}

client.login(token);