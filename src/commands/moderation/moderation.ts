import { SlashCommandBuilder, CommandInteraction, PermissionFlagsBits, EmbedBuilder, User, GuildMember } from 'discord.js';
import database from '../../utils/database';
import { hasModerationPermissions, logAdminCommand } from '../../utils/permissions';

export default {
  data: new SlashCommandBuilder()
    .setName('mod')
    .setDescription('Moderation commands')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addSubcommand(subcommand =>
      subcommand
        .setName('warn')
        .setDescription('Warn a user')
        .addUserOption(option =>
          option.setName('user')
            .setDescription('User to warn')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('reason')
            .setDescription('Reason for the warning')
            .setRequired(true)
            .setMaxLength(500)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('timeout')
        .setDescription('Timeout a user')
        .addUserOption(option =>
          option.setName('user')
            .setDescription('User to timeout')
            .setRequired(true)
        )
        .addIntegerOption(option =>
          option.setName('duration')
            .setDescription('Timeout duration in minutes')
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(10080) // 1 week max
        )
        .addStringOption(option =>
          option.setName('reason')
            .setDescription('Reason for the timeout')
            .setRequired(false)
            .setMaxLength(500)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('kick')
        .setDescription('Kick a user from the server')
        .addUserOption(option =>
          option.setName('user')
            .setDescription('User to kick')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('reason')
            .setDescription('Reason for the kick')
            .setRequired(false)
            .setMaxLength(500)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('ban')
        .setDescription('Ban a user from the server')
        .addUserOption(option =>
          option.setName('user')
            .setDescription('User to ban')
            .setRequired(true)
        )
        .addIntegerOption(option =>
          option.setName('delete_days')
            .setDescription('Days of messages to delete (0-7)')
            .setMinValue(0)
            .setMaxValue(7)
            .setRequired(false)
        )
        .addStringOption(option =>
          option.setName('reason')
            .setDescription('Reason for the ban')
            .setRequired(false)
            .setMaxLength(500)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('unban')
        .setDescription('Unban a user')
        .addStringOption(option =>
          option.setName('user_id')
            .setDescription('User ID to unban')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('reason')
            .setDescription('Reason for the unban')
            .setRequired(false)
            .setMaxLength(500)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('warnings')
        .setDescription('View warnings for a user')
        .addUserOption(option =>
          option.setName('user')
            .setDescription('User to check warnings for')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('purge')
        .setDescription('Delete multiple messages')
        .addIntegerOption(option =>
          option.setName('count')
            .setDescription('Number of messages to delete (1-100)')
            .setRequired(true)
            .setMinValue(1)
            .setMaxValue(100)
        )
        .addUserOption(option =>
          option.setName('user')
            .setDescription('Only delete messages from this user')
            .setRequired(false)
        )
    ),

  async execute(interaction: CommandInteraction) {
    if (!interaction.guild) {
      await interaction.reply({ content: 'This command can only be used in a server!', ephemeral: true });
      return;
    }

    const subcommand = interaction.options.getSubcommand();
    
    try {
      switch (subcommand) {
        case 'warn':
          await this.warnUser(interaction);
          break;
        case 'timeout':
          await this.timeoutUser(interaction);
          break;
        case 'kick':
          await this.kickUser(interaction);
          break;
        case 'ban':
          await this.banUser(interaction);
          break;
        case 'unban':
          await this.unbanUser(interaction);
          break;
        case 'warnings':
          await this.viewWarnings(interaction);
          break;
        case 'purge':
          await this.purgeMessages(interaction);
          break;
      }
    } catch (error) {
      console.error('Moderation error:', error);
      if (interaction.replied || interaction.deferred) {
        await interaction.editReply({
          content: '❌ An error occurred while executing the moderation action.'
        });
      } else {
        await interaction.reply({
          content: '❌ An error occurred while executing the moderation action.',
          ephemeral: true
        });
      }
    }
  },

  async warnUser(interaction: CommandInteraction) {
    const user = interaction.options.getUser('user', true);
    const reason = interaction.options.get('reason', true).value as string;

    if (user.id === interaction.user.id) {
      await interaction.reply({ content: '❌ You cannot warn yourself!', ephemeral: true });
      return;
    }

    if (user.bot) {
      await interaction.reply({ content: '❌ You cannot warn bots!', ephemeral: true });
      return;
    }

    await interaction.deferReply();

    // Add warning to database
    await database.addWarning(user.id, reason, interaction.user.id);

    // Get total warning count
    const warningCount = await database.getWarningCount(user.id);

    const embed = new EmbedBuilder()
      .setColor(0xffc107)
      .setTitle('⚠️ User Warned')
      .addFields(
        { name: 'User', value: `${user}`, inline: true },
        { name: 'Moderator', value: `${interaction.user}`, inline: true },
        { name: 'Warnings', value: `${warningCount}`, inline: true },
        { name: 'Reason', value: reason, inline: false }
      )
      .setThumbnail(user.displayAvatarURL())
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });

    // Try to DM the user
    try {
      const dmEmbed = new EmbedBuilder()
        .setColor(0xffc107)
        .setTitle('⚠️ Warning Received')
        .setDescription(`You have been warned in **${interaction.guild!.name}**`)
        .addFields(
          { name: 'Reason', value: reason, inline: false },
          { name: 'Warning Count', value: `${warningCount}`, inline: true },
          { name: 'Moderator', value: interaction.user.tag, inline: true }
        )
        .setFooter({ text: 'Please follow the server rules to avoid further action.' })
        .setTimestamp();

      await user.send({ embeds: [dmEmbed] });
    } catch (error) {
      // User has DMs disabled
    }

    // Auto-moderation based on warning count
    if (warningCount >= 3) {
      const member = interaction.guild!.members.cache.get(user.id);
      if (member) {
        try {
          await member.timeout(10 * 60 * 1000, `Auto-timeout: ${warningCount} warnings`); // 10 minutes
          await interaction.followUp({
            content: `⏰ ${user} has been automatically timed out for 10 minutes due to ${warningCount} warnings.`
          });
        } catch (error) {
          console.error('Auto-timeout failed:', error);
        }
      }
    }

    // Log to mod channel
    await this.logModerationAction(interaction, 'Warning', user, reason, `Total warnings: ${warningCount}`);
  },

  async timeoutUser(interaction: CommandInteraction) {
    const user = interaction.options.getUser('user', true);
    const duration = interaction.options.get('duration', true).value as number;
    const reason = interaction.options.get('reason')?.value as string || 'No reason provided';

    const member = interaction.guild!.members.cache.get(user.id);
    if (!member) {
      await interaction.reply({ content: '❌ User not found in this server.', ephemeral: true });
      return;
    }

    if (member.id === interaction.user.id) {
      await interaction.reply({ content: '❌ You cannot timeout yourself!', ephemeral: true });
      return;
    }

    if (member.permissions.has(PermissionFlagsBits.Administrator)) {
      await interaction.reply({ content: '❌ You cannot timeout administrators!', ephemeral: true });
      return;
    }

    await interaction.deferReply();

    try {
      const timeoutDuration = duration * 60 * 1000; // Convert minutes to milliseconds
      await member.timeout(timeoutDuration, reason);

      const embed = new EmbedBuilder()
        .setColor(0xff6b35)
        .setTitle('⏰ User Timed Out')
        .addFields(
          { name: 'User', value: `${user}`, inline: true },
          { name: 'Moderator', value: `${interaction.user}`, inline: true },
          { name: 'Duration', value: `${duration} minutes`, inline: true },
          { name: 'Reason', value: reason, inline: false }
        )
        .setThumbnail(user.displayAvatarURL())
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });

      // Try to DM the user
      try {
        const dmEmbed = new EmbedBuilder()
          .setColor(0xff6b35)
          .setTitle('⏰ You Have Been Timed Out')
          .setDescription(`You have been timed out in **${interaction.guild!.name}**`)
          .addFields(
            { name: 'Duration', value: `${duration} minutes`, inline: true },
            { name: 'Reason', value: reason, inline: false },
            { name: 'Moderator', value: interaction.user.tag, inline: true }
          )
          .setFooter({ text: 'Please use this time to reflect on the server rules.' })
          .setTimestamp();

        await user.send({ embeds: [dmEmbed] });
      } catch (error) {
        // User has DMs disabled
      }

      await this.logModerationAction(interaction, 'Timeout', user, reason, `Duration: ${duration} minutes`);
    } catch (error) {
      await interaction.editReply({
        content: '❌ Failed to timeout user. Please check my permissions and role hierarchy.'
      });
    }
  },

  async kickUser(interaction: CommandInteraction) {
    const user = interaction.options.getUser('user', true);
    const reason = interaction.options.get('reason')?.value as string || 'No reason provided';

    const member = interaction.guild!.members.cache.get(user.id);
    if (!member) {
      await interaction.reply({ content: '❌ User not found in this server.', ephemeral: true });
      return;
    }

    if (member.id === interaction.user.id) {
      await interaction.reply({ content: '❌ You cannot kick yourself!', ephemeral: true });
      return;
    }

    if (member.permissions.has(PermissionFlagsBits.Administrator)) {
      await interaction.reply({ content: '❌ You cannot kick administrators!', ephemeral: true });
      return;
    }

    await interaction.deferReply();

    try {
      // Try to DM user before kicking
      try {
        const dmEmbed = new EmbedBuilder()
          .setColor(0xe74c3c)
          .setTitle('👢 You Have Been Kicked')
          .setDescription(`You have been kicked from **${interaction.guild!.name}**`)
          .addFields(
            { name: 'Reason', value: reason, inline: false },
            { name: 'Moderator', value: interaction.user.tag, inline: true }
          )
          .setFooter({ text: 'You can rejoin the server using an invite link.' })
          .setTimestamp();

        await user.send({ embeds: [dmEmbed] });
      } catch (error) {
        // User has DMs disabled
      }

      await member.kick(reason);

      const embed = new EmbedBuilder()
        .setColor(0xe74c3c)
        .setTitle('👢 User Kicked')
        .addFields(
          { name: 'User', value: `${user} (${user.tag})`, inline: true },
          { name: 'Moderator', value: `${interaction.user}`, inline: true },
          { name: 'Reason', value: reason, inline: false }
        )
        .setThumbnail(user.displayAvatarURL())
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
      await this.logModerationAction(interaction, 'Kick', user, reason);
    } catch (error) {
      await interaction.editReply({
        content: '❌ Failed to kick user. Please check my permissions and role hierarchy.'
      });
    }
  },

  async banUser(interaction: CommandInteraction) {
    const user = interaction.options.getUser('user', true);
    const deleteDays = interaction.options.get('delete_days')?.value as number || 0;
    const reason = interaction.options.get('reason')?.value as string || 'No reason provided';

    if (user.id === interaction.user.id) {
      await interaction.reply({ content: '❌ You cannot ban yourself!', ephemeral: true });
      return;
    }

    const member = interaction.guild!.members.cache.get(user.id);
    if (member && member.permissions.has(PermissionFlagsBits.Administrator)) {
      await interaction.reply({ content: '❌ You cannot ban administrators!', ephemeral: true });
      return;
    }

    await interaction.deferReply();

    try {
      // Try to DM user before banning
      try {
        const dmEmbed = new EmbedBuilder()
          .setColor(0x8b0000)
          .setTitle('🔨 You Have Been Banned')
          .setDescription(`You have been banned from **${interaction.guild!.name}**`)
          .addFields(
            { name: 'Reason', value: reason, inline: false },
            { name: 'Moderator', value: interaction.user.tag, inline: true }
          )
          .setFooter({ text: 'Contact server administrators if you believe this was a mistake.' })
          .setTimestamp();

        await user.send({ embeds: [dmEmbed] });
      } catch (error) {
        // User has DMs disabled or not in server
      }

      await interaction.guild!.members.ban(user, {
        deleteMessageDays: deleteDays,
        reason: reason
      });

      const embed = new EmbedBuilder()
        .setColor(0x8b0000)
        .setTitle('🔨 User Banned')
        .addFields(
          { name: 'User', value: `${user} (${user.tag})`, inline: true },
          { name: 'Moderator', value: `${interaction.user}`, inline: true },
          { name: 'Messages Deleted', value: `${deleteDays} days`, inline: true },
          { name: 'Reason', value: reason, inline: false }
        )
        .setThumbnail(user.displayAvatarURL())
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
      await this.logModerationAction(interaction, 'Ban', user, reason, `Deleted ${deleteDays} days of messages`);
    } catch (error) {
      await interaction.editReply({
        content: '❌ Failed to ban user. Please check my permissions.'
      });
    }
  },

  async unbanUser(interaction: CommandInteraction) {
    const userId = interaction.options.get('user_id', true).value as string;
    const reason = interaction.options.get('reason')?.value as string || 'No reason provided';

    await interaction.deferReply();

    try {
      const bannedUser = await interaction.client.users.fetch(userId);
      await interaction.guild!.members.unban(userId, reason);

      const embed = new EmbedBuilder()
        .setColor(0x28a745)
        .setTitle('🔓 User Unbanned')
        .addFields(
          { name: 'User', value: `${bannedUser} (${bannedUser.tag})`, inline: true },
          { name: 'Moderator', value: `${interaction.user}`, inline: true },
          { name: 'Reason', value: reason, inline: false }
        )
        .setThumbnail(bannedUser.displayAvatarURL())
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
      await this.logModerationAction(interaction, 'Unban', bannedUser, reason);
    } catch (error) {
      await interaction.editReply({
        content: '❌ Failed to unban user. Please check the user ID and ensure they are banned.'
      });
    }
  },

  async viewWarnings(interaction: CommandInteraction) {
    const user = interaction.options.getUser('user', true);

    await interaction.deferReply({ ephemeral: true });

    const warnings = await database.getUserWarnings(user.id);

    if (warnings.length === 0) {
      await interaction.editReply({
        content: `📋 ${user.tag} has no warnings.`
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0xffc107)
      .setTitle(`⚠️ Warnings for ${user.tag}`)
      .setDescription(`Total warnings: **${warnings.length}**`)
      .setThumbnail(user.displayAvatarURL())
      .setTimestamp();

    warnings.slice(0, 10).forEach((warning: any, index: number) => {
      const date = new Date(warning.createdAt).toLocaleDateString();
      embed.addFields({
        name: `Warning #${index + 1}`,
        value: `**Reason:** ${warning.reason}\n**Date:** ${date}\n**Moderator:** <@${warning.moderatorId}>`,
        inline: false
      });
    });

    if (warnings.length > 10) {
      embed.setFooter({ text: `Showing 10 of ${warnings.length} warnings` });
    }

    await interaction.editReply({ embeds: [embed] });
  },

  async purgeMessages(interaction: CommandInteraction) {
    const count = interaction.options.get('count', true).value as number;
    const targetUser = interaction.options.getUser('user');

    await interaction.deferReply({ ephemeral: true });

    if (!interaction.channel || !interaction.channel.isTextBased()) {
      await interaction.editReply({ content: '❌ This command can only be used in text channels.' });
      return;
    }

    try {
      const messages = await interaction.channel.messages.fetch({ limit: count });
      let messagesToDelete = messages;

      if (targetUser) {
        messagesToDelete = messages.filter(msg => msg.author.id === targetUser.id);
      }

      const deletedMessages = await interaction.channel.bulkDelete(messagesToDelete, true);

      const embed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle('🗑️ Messages Purged')
        .addFields(
          { name: 'Messages Deleted', value: `${deletedMessages.size}`, inline: true },
          { name: 'Moderator', value: `${interaction.user}`, inline: true },
          { name: 'Target User', value: targetUser ? `${targetUser}` : 'All users', inline: true }
        )
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
      await this.logModerationAction(
        interaction, 
        'Purge', 
        targetUser || { tag: 'All users' } as User, 
        'Message purge', 
        `${deletedMessages.size} messages deleted`
      );
    } catch (error) {
      await interaction.editReply({
        content: '❌ Failed to purge messages. Messages might be older than 14 days or I lack permissions.'
      });
    }
  },

  async logModerationAction(interaction: CommandInteraction, action: string, user: User, reason: string, additional?: string) {
    const logChannel = interaction.guild!.channels.cache.find(
      channel => channel.name === 'mod-logs' || channel.name === 'moderation-logs'
    );

    if (!logChannel || !logChannel.isTextBased()) return;

    const embed = new EmbedBuilder()
      .setColor(this.getActionColor(action))
      .setTitle(`📋 Moderation Action: ${action}`)
      .addFields(
        { name: 'User', value: `${user} (${user.tag})`, inline: true },
        { name: 'Moderator', value: `${interaction.user}`, inline: true },
        { name: 'Channel', value: `${interaction.channel}`, inline: true },
        { name: 'Reason', value: reason, inline: false }
      )
      .setThumbnail(user.displayAvatarURL())
      .setTimestamp();

    if (additional) {
      embed.addFields({ name: 'Additional Info', value: additional, inline: false });
    }

    try {
      await logChannel.send({ embeds: [embed] });
    } catch (error) {
      console.error('Failed to log moderation action:', error);
    }
  },

  getActionColor(action: string): number {
    const colors: { [key: string]: number } = {
      'Warning': 0xffc107,
      'Timeout': 0xff6b35,
      'Kick': 0xe74c3c,
      'Ban': 0x8b0000,
      'Unban': 0x28a745,
      'Purge': 0x7289da,
    };
    return colors[action] || 0x7289da;
  },

  cooldown: 3,
};