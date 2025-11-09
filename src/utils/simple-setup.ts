import { Message, ChannelType, PermissionFlagsBits, EmbedBuilder } from 'discord.js';
import logger from './logger';

export async function runSimpleSetup(message: Message) {
  const guild = message.guild!;
  const botMember = guild.members.cache.get(message.client.user!.id);

  // Check bot permissions
  if (!botMember?.permissions.has(PermissionFlagsBits.Administrator)) {
    await message.reply('❌ I need Administrator permissions to set up the server!');
    return;
  }

  // First, clean up existing Lokus setup if any
  if (message.channel.isTextBased()) {
    await message.channel.send('🧹 **Cleaning up existing setup...**');
  }
  
  try {
    // Delete existing roles (avoid @everyone and bot roles)
    const rolesToDelete = guild.roles.cache.filter(role => 
      role.name.includes('LOKUS') || 
      role.name.includes('ADMIN') || 
      role.name.includes('MODERATOR') || 
      role.name.includes('DEVELOPER') || 
      role.name.includes('CONTRIBUTOR') ||
      role.name.includes('AI ASSISTANT')
    );
    
    for (const role of rolesToDelete.values()) {
      if (role.name !== '@everyone' && !role.managed) {
        try {
          await role.delete();
          logger.info(`Deleted role: ${role.name}`);
        } catch (error) {
          logger.warn(`Could not delete role ${role.name}:`, error);
        }
      }
    }

    // Delete existing categories and channels (keep original channels)
    const categoriesToDelete = guild.channels.cache.filter(channel => 
      channel.type === ChannelType.GuildCategory && 
      (channel.name.includes('・') || 
       channel.name.includes('LOKUS') || 
       channel.name.includes('COMMUNITY') || 
       channel.name.includes('DEVELOPMENT') || 
       channel.name.includes('VOICE') || 
       channel.name.includes('STAFF'))
    );

    for (const category of categoriesToDelete.values()) {
      try {
        // Delete all channels in this category first
        const channelsInCategory = guild.channels.cache.filter(ch => ch.parentId === category.id);
        for (const channel of channelsInCategory.values()) {
          await channel.delete();
        }
        await category.delete();
        logger.info(`Deleted category: ${category.name}`);
      } catch (error) {
        logger.warn(`Could not delete category ${category.name}:`, error);
      }
    }

    if (message.channel.isTextBased()) {
      await message.channel.send('✅ **Cleanup complete! Starting fresh setup...**');
    }
  } catch (error) {
    logger.error('Error during cleanup:', error);
  }

  let progress = 0;
  const total = 8;

  // Step 1: Create roles
  progress++;
  if (message.channel.isTextBased()) {
    await message.channel.send(`⚙️ **Step ${progress}/${total}:** Creating roles...`);
  }

  let roles: any = {};
  
  try {
    roles = {
    admin: await guild.roles.create({
      name: '⚡ LOKUS ADMIN',
      color: 0x6C5CE7, // Purple
      permissions: [PermissionFlagsBits.Administrator],
      hoist: true,
      mentionable: false
    }),
    moderator: await guild.roles.create({
      name: '🔥 MODERATOR', 
      color: 0xE84393, // Hot Pink
      permissions: [
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.ManageNicknames,
        PermissionFlagsBits.KickMembers,
        PermissionFlagsBits.ModerateMembers
      ],
      hoist: true,
      mentionable: true
    }),
    developer: await guild.roles.create({
      name: '🚀 CORE DEVELOPER',
      color: 0x00D2D3, // Cyan
      permissions: [PermissionFlagsBits.ManageMessages],
      hoist: true,
      mentionable: true
    }),
    contributor: await guild.roles.create({
      name: '💎 CONTRIBUTOR',
      color: 0xFDCB6E, // Gold
      permissions: [],
      hoist: true,
      mentionable: true
    }),
    member: await guild.roles.create({
      name: '✨ LOKUS USER',
      color: 0x74B9FF, // Light Blue
      permissions: [],
      hoist: false,
      mentionable: false
    }),
    bot: await guild.roles.create({
      name: '🤖 AI ASSISTANT',
      color: 0xA29BFE, // Light Purple
      permissions: [],
      hoist: true,
      mentionable: false
    })
    };
    
    if (message.channel.isTextBased()) {
      await message.channel.send(`✅ **Successfully created ${Object.keys(roles).length} roles!**`);
    }
  } catch (error) {
    logger.error('Error creating roles:', error);
    throw new Error(`Failed to create roles: ${error}`);
  }

  // Step 2: Create categories
  progress++;
  if (message.channel.isTextBased()) {
    await message.channel.send(`⚙️ **Step ${progress}/${total}:** Creating categories...`);
  }

  let categories: any = {};
  
  try {
    categories = {
    info: await guild.channels.create({
      name: '📍 ・ LOKUS INFO',
      type: ChannelType.GuildCategory,
      position: 0
    }),
    community: await guild.channels.create({
      name: '🌟 ・ COMMUNITY SPACE', 
      type: ChannelType.GuildCategory,
      position: 1
    }),
    development: await guild.channels.create({
      name: '⚡ ・ DEVELOPMENT HUB',
      type: ChannelType.GuildCategory,
      position: 2
    }),
    voice: await guild.channels.create({
      name: '🎧 ・ VOICE CHANNELS',
      type: ChannelType.GuildCategory,
      position: 3
    }),
    moderation: await guild.channels.create({
      name: '🛡️ ・ STAFF ONLY',
      type: ChannelType.GuildCategory,
      position: 4,
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel]
        },
        {
          id: roles.admin.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]
        },
        {
          id: roles.moderator.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]
        }
      ]
    })
    };
    
    if (message.channel.isTextBased()) {
      await message.channel.send(`✅ **Successfully created ${Object.keys(categories).length} categories!**`);
    }
  } catch (error) {
    logger.error('Error creating categories:', error);
    throw new Error(`Failed to create categories: ${error}`);
  }

  // Step 3: Create info channels
  progress++;
  if (message.channel.isTextBased()) {
    await message.channel.send(`⚙️ **Step ${progress}/${total}:** Creating info channels...`);
  }

  try {
    await guild.channels.create({
    name: '🎯・welcome',
    type: ChannelType.GuildText,
    parent: categories.info,
    topic: 'Welcome to Lokus! Your local-first note-taking revolution starts here.',
    permissionOverwrites: [
      {
        id: guild.roles.everyone.id,
        deny: [PermissionFlagsBits.SendMessages],
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory]
      },
      {
        id: roles.admin.id,
        allow: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageMessages]
      }
    ]
  });

  await guild.channels.create({
    name: '📋・rules',
    type: ChannelType.GuildText,
    parent: categories.info,
    topic: 'Community guidelines and server rules',
    permissionOverwrites: [
      {
        id: guild.roles.everyone.id,
        deny: [PermissionFlagsBits.SendMessages],
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory]
      },
      {
        id: roles.admin.id,
        allow: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageMessages]
      }
    ]
  });

  await guild.channels.create({
    name: '📢・announcements',
    type: ChannelType.GuildText, // Change from GuildAnnouncement to GuildText to avoid issues
    parent: categories.info,
    topic: 'Official Lokus updates and announcements',
    permissionOverwrites: [
      {
        id: guild.roles.everyone.id,
        deny: [PermissionFlagsBits.SendMessages],
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory]
      },
      {
        id: roles.admin.id,
        allow: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageMessages]
      }
    ]
  });

    if (message.channel.isTextBased()) {
      await message.channel.send(`✅ **Successfully created info channels!**`);
    }
  } catch (error) {
    logger.error('Error creating info channels:', error);
    throw new Error(`Failed to create info channels: ${error}`);
  }

  // Step 4: Create community channels  
  progress++;
  if (message.channel.isTextBased()) {
    await message.channel.send(`⚙️ **Step ${progress}/${total}:** Creating community channels...`);
  }

  await guild.channels.create({
    name: '💬・general',
    type: ChannelType.GuildText,
    parent: categories.community,
    topic: 'General discussion about Lokus and note-taking'
  });

  await guild.channels.create({
    name: '🤝・help-support',
    type: ChannelType.GuildText,
    parent: categories.community,
    topic: 'Get help with Lokus features and troubleshooting'
  });

  await guild.channels.create({
    name: '💡・feature-ideas',
    type: ChannelType.GuildText, // Change from Forum to Text for compatibility
    parent: categories.community,
    topic: 'Suggest new features and improvements for Lokus'
  });

  await guild.channels.create({
    name: '🎨・showcase',
    type: ChannelType.GuildText,
    parent: categories.community,
    topic: 'Show off your Lokus setups, workflows, and knowledge graphs'
  });

  await guild.channels.create({
    name: '🎯・off-topic',
    type: ChannelType.GuildText,
    parent: categories.community,
    topic: 'Casual conversations and non-Lokus discussions'
  });

  // Step 5: Create development channels
  progress++;
  if (message.channel.isTextBased()) {
    await message.channel.send(`⚙️ **Step ${progress}/${total}:** Creating development channels...`);
  }

  await guild.channels.create({
    name: '⚡・dev-discussion',
    type: ChannelType.GuildText,
    parent: categories.development,
    topic: 'Core development discussions and technical decisions',
    permissionOverwrites: [
      {
        id: guild.roles.everyone.id,
        deny: [PermissionFlagsBits.SendMessages]
      },
      {
        id: roles.developer.id,
        allow: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.ViewChannel]
      },
      {
        id: roles.contributor.id,
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages]
      },
      {
        id: roles.admin.id,
        allow: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.ViewChannel]
      }
    ]
  });

  await guild.channels.create({
    name: '🚀・releases',
    type: ChannelType.GuildAnnouncement,
    parent: categories.development,
    topic: 'Official Lokus releases, changelogs, and version updates',
    permissionOverwrites: [
      {
        id: guild.roles.everyone.id,
        deny: [PermissionFlagsBits.SendMessages],
        allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory]
      },
      {
        id: roles.admin.id,
        allow: [PermissionFlagsBits.SendMessages]
      }
    ]
  });

  await guild.channels.create({
    name: '🐛・bug-reports',
    type: ChannelType.GuildForum,
    parent: categories.development,
    topic: 'Report bugs and track issues with Lokus'
  });

  await guild.channels.create({
    name: '📚・documentation',
    type: ChannelType.GuildText,
    parent: categories.development,
    topic: 'Documentation updates, guides, and API references'
  });

  // Step 6: Create voice channels
  progress++;
  if (message.channel.isTextBased()) {
    await message.channel.send(`⚙️ **Step ${progress}/${total}:** Creating voice channels...`);
  }

  await guild.channels.create({
    name: '🎙️・General Hangout',
    type: ChannelType.GuildVoice,
    parent: categories.voice,
    userLimit: 12,
    bitrate: 128000
  });

  await guild.channels.create({
    name: '🎮・Gaming Lounge',
    type: ChannelType.GuildVoice,
    parent: categories.voice,
    userLimit: 8,
    bitrate: 128000
  });

  await guild.channels.create({
    name: '⚡・Dev Sessions',
    type: ChannelType.GuildVoice,
    parent: categories.voice,
    userLimit: 6,
    bitrate: 128000,
    permissionOverwrites: [
      {
        id: guild.roles.everyone.id,
        deny: [PermissionFlagsBits.Connect]
      },
      {
        id: roles.developer.id,
        allow: [PermissionFlagsBits.Connect, PermissionFlagsBits.Speak]
      },
      {
        id: roles.contributor.id,
        allow: [PermissionFlagsBits.Connect, PermissionFlagsBits.Speak]
      },
      {
        id: roles.admin.id,
        allow: [PermissionFlagsBits.Connect, PermissionFlagsBits.Speak]
      }
    ]
  });

  await guild.channels.create({
    name: '🎯・Focus Room',
    type: ChannelType.GuildVoice,
    parent: categories.voice,
    userLimit: 4,
    bitrate: 128000
  });

  // Step 7: Create moderation channels
  progress++;
  if (message.channel.isTextBased()) {
    await message.channel.send(`⚙️ **Step ${progress}/${total}:** Creating staff channels...`);
  }

  await guild.channels.create({
    name: '🛡️・mod-logs',
    type: ChannelType.GuildText,
    parent: categories.moderation,
    topic: 'Moderation actions and automated logs'
  });

  await guild.channels.create({
    name: '⚠️・reports',
    type: ChannelType.GuildText,
    parent: categories.moderation,
    topic: 'User reports and incident tracking'
  });

  await guild.channels.create({
    name: '💼・staff-chat',
    type: ChannelType.GuildText,
    parent: categories.moderation,
    topic: 'Private staff discussions and coordination'
  });

  // Step 8: Assign admin role to user
  progress++;
  if (message.channel.isTextBased()) {
    await message.channel.send(`⚙️ **Step ${progress}/${total}:** Assigning admin role...`);
  }

  try {
    const member = guild.members.cache.get(message.author.id);
    if (member) {
      await member.roles.add(roles.admin);
    }
  } catch (error) {
    logger.error('Failed to assign admin role:', error);
  }

  // Step 8: Create rules and welcome content
  progress++;
  if (message.channel.isTextBased()) {
    await message.channel.send(`⚙️ **Step ${progress}/${total}:** Setting up community content...`);
  }

  // Create rules embed
  const rulesChannel = guild.channels.cache.find(c => c.name === '📋・rules');
  if (rulesChannel?.isTextBased()) {
    const rulesEmbed = new EmbedBuilder()
      .setTitle('📋 Lokus Community Guidelines')
      .setColor(0x6C5CE7)
      .setDescription('Welcome to the **Lokus Community**! 🚀\n\nTo maintain a productive and welcoming environment for everyone, please follow these guidelines:')
      .addFields(
        { 
          name: '🤝 **1. Be Respectful & Professional**', 
          value: 'Treat all community members with respect. No harassment, discrimination, or toxic behavior.', 
          inline: false 
        },
        { 
          name: '🎯 **2. Stay On Topic**', 
          value: 'Keep discussions relevant to each channel\'s purpose. Use <#general> for general Lokus talk.', 
          inline: false 
        },
        { 
          name: '🚫 **3. No Spam or Self-Promotion**', 
          value: 'Avoid repetitive messages, excessive pings, or unauthorized promotional content.', 
          inline: false 
        },
        { 
          name: '🔍 **4. Search Before Asking**', 
          value: 'Check previous messages and documentation before asking questions. Use <#help-support> for assistance.', 
          inline: false 
        },
        { 
          name: '💡 **5. Share Knowledge & Help Others**', 
          value: 'Be helpful! Share your Lokus workflows, answer questions, and contribute to the community.', 
          inline: false 
        },
        {
          name: '🏆 **6. Quality Over Quantity**',
          value: 'Focus on meaningful contributions rather than post count. Quality discussions help everyone learn.',
          inline: false
        }
      )
      .addFields(
        {
          name: '📚 **Useful Links**',
          value: '• [Lokus Website](https://lokus.dev)\n• [Documentation](https://docs.lokus.dev)\n• [GitHub Repository](https://github.com/CodeWithInferno/lokus)',
          inline: true
        },
        {
          name: '🎭 **Role Information**',
          value: '• <@&${roles.admin.id}> - Server administrators\n• <@&${roles.moderator.id}> - Community moderators\n• <@&${roles.developer.id}> - Core developers\n• <@&${roles.contributor.id}> - Active contributors',
          inline: true
        }
      )
      .setFooter({ text: 'Violations may result in warnings, timeouts, or bans • Last updated' })
      .setTimestamp();

    await rulesChannel.send({ embeds: [rulesEmbed] });
  }

  // Create welcome message
  const welcomeChannel = guild.channels.cache.find(c => c.name === '🎯・welcome');
  if (welcomeChannel?.isTextBased()) {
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
          name: '🌟 **Get Started**',
          value: '• Check <#📋・rules> for community guidelines\n• Ask questions in <#🤝・help-support>\n• Share ideas in <#💡・feature-ideas>\n• Show off your setup in <#🎨・showcase>',
          inline: false
        },
        {
          name: '🔗 **Important Links**',
          value: '[Download Lokus](https://lokus.dev/download) • [Documentation](https://docs.lokus.dev) • [GitHub](https://github.com/CodeWithInferno/lokus)',
          inline: false
        }
      )
      .setThumbnail('https://lokus.dev/logo.png') // You can replace with actual logo URL
      .setFooter({ text: 'Ready to revolutionize your note-taking? Let\'s build the future together!' });

    await welcomeChannel.send({ embeds: [welcomeEmbed] });
  }

  // Final success message
  await message.reply('✅ **🎉 Lokus Server Setup Complete!**\n\n**🎯 Successfully Created:**\n• **6 Premium Roles** with unique colors & permissions\n• **5 Organized Categories** with professional naming\n• **15+ Channels** including forums and announcements\n• **Voice Channels** with optimized settings\n• **Professional Welcome & Rules** with rich embeds\n• **Proper Permissions** for all roles\n\n**🚀 Your Lokus community server is now ready for action!**\n\n*You\'ve been assigned the* <@&${roles.admin.id}> *role automatically.*');
  
  logger.info(`Server setup completed for guild: ${guild.name} (${guild.id}) by ${message.author.tag}`);
}

export async function finishSetup(message: Message) {
  const guild = message.guild!;
  
  logger.info(`Starting finish setup for guild: ${guild.name} (${guild.id})`);
  if (message.channel.isTextBased()) {
    await message.channel.send('🎯 **Finishing Lokus Server Setup...**');
  }
  
  try {
    // Find existing roles
    logger.info('Looking for existing roles...');
    const allRoles = guild.roles.cache.map(r => r.name).join(', ');
    logger.info(`Available roles: ${allRoles}`);
    
    const adminRole = guild.roles.cache.find(r => r.name.includes('LOKUS ADMIN'));
    
    if (!adminRole) {
      logger.warn('Admin role not found during finish setup');
      await message.reply('❌ Could not find admin role. Please run `!setup` first.');
      return;
    }

    logger.info(`Found admin role: ${adminRole.name} (${adminRole.id})`);

    // Assign admin role if not already assigned
    const member = guild.members.cache.get(message.author.id);
    if (member && !member.roles.cache.has(adminRole.id)) {
      logger.info(`Assigning admin role to ${message.author.tag}`);
      await member.roles.add(adminRole);
      if (message.channel.isTextBased()) {
        await message.channel.send('✅ **Admin role assigned!**');
      }
    } else {
      logger.info(`User ${message.author.tag} already has admin role`);
    }

    // Create welcome and rules content
    logger.info('Looking for rules and welcome channels...');
    const allChannels = guild.channels.cache.map(c => c.name).join(', ');
    logger.info(`Available channels: ${allChannels}`);
    
    const rulesChannel = guild.channels.cache.find(c => c.name.includes('rules') && c.isTextBased());
    const welcomeChannel = guild.channels.cache.find(c => c.name.includes('welcome') && c.isTextBased());
    
    logger.info(`Rules channel found: ${rulesChannel ? rulesChannel.name : 'not found'}`);
    logger.info(`Welcome channel found: ${welcomeChannel ? welcomeChannel.name : 'not found'}`);

    if (rulesChannel?.isTextBased() && rulesChannel.messages) {
      const messages = await rulesChannel.messages.fetch();
      if (messages.size === 0) {
        const rulesEmbed = new EmbedBuilder()
          .setTitle('📋 Lokus Community Guidelines')
          .setColor(0x6C5CE7)
          .setDescription('Welcome to the **Lokus Community**! 🚀\n\nTo maintain a productive and welcoming environment for everyone, please follow these guidelines:')
          .addFields(
            { name: '🤝 **1. Be Respectful & Professional**', value: 'Treat all community members with respect. No harassment, discrimination, or toxic behavior.', inline: false },
            { name: '🎯 **2. Stay On Topic**', value: 'Keep discussions relevant to each channel\'s purpose.', inline: false },
            { name: '🚫 **3. No Spam or Self-Promotion**', value: 'Avoid repetitive messages, excessive pings, or unauthorized promotional content.', inline: false },
            { name: '🔍 **4. Search Before Asking**', value: 'Check previous messages and documentation before asking questions.', inline: false },
            { name: '💡 **5. Share Knowledge & Help Others**', value: 'Be helpful! Share your Lokus workflows, answer questions, and contribute to the community.', inline: false }
          )
          .setFooter({ text: 'Violations may result in warnings, timeouts, or bans • Last updated' })
          .setTimestamp();

        await rulesChannel.send({ embeds: [rulesEmbed] });
        if (message.channel.isTextBased()) {
          await message.channel.send('✅ **Rules channel set up!**');
        }
      }
    }

    if (welcomeChannel?.isTextBased() && welcomeChannel.messages) {
      const messages = await welcomeChannel.messages.fetch();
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
              name: '🔗 **Important Links**',
              value: '[Download Lokus](https://lokus.dev/download) • [Documentation](https://docs.lokus.dev) • [GitHub](https://github.com/CodeWithInferno/lokus)',
              inline: false
            }
          )
          .setFooter({ text: 'Ready to revolutionize your note-taking? Let\'s build the future together!' });

        await welcomeChannel.send({ embeds: [welcomeEmbed] });
        if (message.channel.isTextBased()) {
          await message.channel.send('✅ **Welcome channel set up!**');
        }
      }
    }

    await message.reply('🎉 **Lokus Server Setup Complete!**\n\n✅ Your professional Lokus community server is ready!\n\n🚀 **What\'s been created:**\n• Premium roles with unique colors\n• Organized categories and channels\n• Professional welcome & rules\n• Proper permissions for all roles\n\n*You now have the* ⚡ LOKUS ADMIN *role!*');
    
  } catch (error) {
    logger.error('Error in finish setup:', error);
    await message.reply('❌ Could not complete all steps, but your server looks great! Check the channels and roles.');
  }
}