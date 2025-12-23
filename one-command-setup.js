const { Client, GatewayIntentBits, PermissionFlagsBits, ChannelType } = require('discord.js');
require('dotenv').config();

const client = new Client({ intents: [GatewayIntentBits.Guilds] });
const delay = ms => new Promise(r => setTimeout(r, ms));

client.once('ready', async () => {
    console.log(`✅ ${client.user.tag} ready!`);
    await delay(2000);
    
    const guild = client.guilds.cache.first();
    if (!guild) { console.error('No guild found!'); process.exit(1); }
    
    console.log(`\n🚀 ONE-COMMAND SETUP FOR: ${guild.name}\n`);
    
    let count = 0;
    const safe = async (name, fn) => {
        try { 
            const r = await fn(); 
            console.log(`✅ ${++count}. ${name}`); 
            await delay(2000); 
            return r; 
        } catch(e) { 
            console.log(`⏭️  ${++count}. ${name} (skipped)`); 
            await delay(1000); 
            return null; 
        }
    };
    
    try {
        // ROLES
        const roles = {
            admin: await safe('Admin role', () => guild.roles.create({ name: '👑 ADMIN', color: 0x6C5CE7, permissions: [PermissionFlagsBits.Administrator], hoist: true })),
            mod: await safe('Mod role', () => guild.roles.create({ name: '🛡️ MOD', color: 0x00B894, hoist: true })),
            member: await safe('Member role', () => guild.roles.create({ name: '✨ MEMBER', color: 0x74B9FF }))
        };
        
        // CATEGORIES
        const cat = {
            info: await safe('Info category', () => guild.channels.create({ name: '📌 INFO', type: ChannelType.GuildCategory })),
            community: await safe('Community category', () => guild.channels.create({ name: '💬 COMMUNITY', type: ChannelType.GuildCategory })),
            support: await safe('Support category', () => guild.channels.create({ name: '🎫 SUPPORT', type: ChannelType.GuildCategory }))
        };
        
        // INFO CHANNELS
        if (cat.info) {
            await safe('Announcements', () => guild.channels.create({ name: '📢-announcements', type: ChannelType.GuildText, parent: cat.info.id }));
            await safe('Rules', () => guild.channels.create({ name: '📜-rules', type: ChannelType.GuildText, parent: cat.info.id }));
            await safe('Links', () => guild.channels.create({ name: '🔗-links', type: ChannelType.GuildText, parent: cat.info.id }));
        }
        
        // COMMUNITY CHANNELS
        if (cat.community) {
            await safe('General', () => guild.channels.create({ name: '💬-general', type: ChannelType.GuildText, parent: cat.community.id }));
            await safe('Off-topic', () => guild.channels.create({ name: '🎮-off-topic', type: ChannelType.GuildText, parent: cat.community.id }));
            await safe('Showcase', () => guild.channels.create({ name: '🎨-showcase', type: ChannelType.GuildText, parent: cat.community.id }));
        }
        
        // SUPPORT CHANNELS
        if (cat.support) {
            await safe('Help', () => guild.channels.create({ name: '❓-help', type: ChannelType.GuildText, parent: cat.support.id }));
            await safe('Tickets', () => guild.channels.create({ name: '🎫-tickets', type: ChannelType.GuildText, parent: cat.support.id }));
        }
        
        console.log(`\n═══════════════════════════════`);
        console.log(`🎉 SETUP COMPLETE!`);
        console.log(`═══════════════════════════════`);
        console.log(`Created ${count} items`);
        console.log(`Roles: ${guild.roles.cache.size}`);
        console.log(`Channels: ${guild.channels.cache.size}`);
        console.log(`\n✨ Server ready!\n`);
        
    } catch(e) {
        console.error('❌ Error:', e.message);
    }
    
    process.exit(0);
});

console.log('🔐 Logging in...');
client.login(process.env.DISCORD_TOKEN);
