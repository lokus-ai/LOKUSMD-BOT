import { Events, GuildMember, EmbedBuilder } from 'discord.js';
import { config } from '../utils/config';
import logger from '../utils/logger';

export default {
  name: Events.GuildMemberAdd,
  async execute(member: GuildMember) {
    try {
      // Log the new member
      logger.info(`New member joined: ${member.user.tag} (${member.id})`);

      // Send welcome message to logs channel
      if (config.channels.logs) {
        const logsChannel = member.guild.channels.cache.get(config.channels.logs);
        
        if (logsChannel && logsChannel.isTextBased()) {
          const welcomeEmbed = new EmbedBuilder()
            .setColor(0x00FF00)
            .setTitle('👋 New Member Joined')
            .setDescription(`${member.user} has joined the server!`)
            .addFields(
              { name: 'Username', value: member.user.tag, inline: true },
              { name: 'Account Created', value: `<t:${Math.floor(member.user.createdTimestamp / 1000)}:R>`, inline: true },
              { name: 'Member Count', value: `${member.guild.memberCount}`, inline: true }
            )
            .setThumbnail(member.user.displayAvatarURL())
            .setTimestamp();

          await logsChannel.send({ embeds: [welcomeEmbed] });
        }
      }

      // Auto-assign @New User role if it exists
      const newUserRole = member.guild.roles.cache.find(role => role.name === 'New User');
      if (newUserRole) {
        await member.roles.add(newUserRole);
        logger.info(`Assigned @New User role to ${member.user.tag}`);
      }

      // Send welcome DM to user (optional)
      try {
        const welcomeDM = new EmbedBuilder()
          .setColor(0x7289da)
          .setTitle('🎉 Welcome to Lokus Community!')
          .setDescription(`
            **Welcome ${member.user.username}!**
            
            📝 **About Lokus:**
            Local-first, high-performance markdown note-taking app built with React + Rust
            
            🚀 **What makes us special:**
            • 100x faster search than alternatives
            • Built-in AI with 68+ tools
            • 3D knowledge graphs
            • Notion-like database views
            • Infinite canvas for visual thinking
            
            🔗 **Get Started:**
            1. Read our server rules
            2. Get your roles in #welcome
            3. Introduce yourself in #introductions
            4. Ask questions in #tech-support
            
            **Links:**
            🌐 Website: ${config.websiteUrl}
            📚 Docs: ${config.docsUrl}
            
            Need help? Just mention @Helper in any channel!
          `)
          .setThumbnail(member.guild.iconURL())
          .setFooter({ text: 'Welcome to the community! 🚀' });

        await member.send({ embeds: [welcomeDM] });
      } catch (error) {
        // User has DMs disabled, that's fine
        logger.info(`Could not send DM to ${member.user.tag}: DMs disabled`);
      }

    } catch (error) {
      logger.error('Error in guildMemberAdd event:', error);
    }
  },
};