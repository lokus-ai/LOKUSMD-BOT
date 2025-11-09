import { SlashCommandBuilder, CommandInteraction, PermissionFlagsBits, EmbedBuilder, User } from 'discord.js';
import database from '../../utils/database';
import logger from '../../utils/logger';

export default {
  data: new SlashCommandBuilder()
    .setName('timeout')
    .setDescription('Timeout a user for a specified duration')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(option =>
      option.setName('user')
        .setDescription('User to timeout')
        .setRequired(true)
    )
    .addStringOption(option =>
      option.setName('duration')
        .setDescription('Timeout duration')
        .setRequired(true)
        .addChoices(
          { name: '1 minute', value: '1m' },
          { name: '5 minutes', value: '5m' },
          { name: '10 minutes', value: '10m' },
          { name: '30 minutes', value: '30m' },
          { name: '1 hour', value: '1h' },
          { name: '6 hours', value: '6h' },
          { name: '12 hours', value: '12h' },
          { name: '1 day', value: '1d' },
          { name: '1 week', value: '7d' }
        )
    )
    .addStringOption(option =>
      option.setName('reason')
        .setDescription('Reason for the timeout')
        .setRequired(false)
        .setMaxLength(500)
    ),

  async execute(interaction: CommandInteraction) {
    if (!interaction.guild) {
      await interaction.reply({ content: '❌ This command can only be used in a server!', ephemeral: true });
      return;
    }

    const user = interaction.options.getUser('user', true);
    const durationStr = interaction.options.get('duration', true).value as string;
    const reason = interaction.options.get('reason')?.value as string || 'No reason provided';

    const member = interaction.guild.members.cache.get(user.id);
    if (!member) {
      await interaction.reply({ content: '❌ User not found in this server.', ephemeral: true });
      return;
    }

    // Validation checks
    if (member.id === interaction.user.id) {
      await interaction.reply({ content: '❌ You cannot timeout yourself!', ephemeral: true });
      return;
    }

    if (member.permissions.has(PermissionFlagsBits.Administrator)) {
      await interaction.reply({ content: '❌ You cannot timeout administrators!', ephemeral: true });
      return;
    }

    const moderatorMember = interaction.guild.members.cache.get(interaction.user.id);
    if (moderatorMember && member.roles.highest.position >= moderatorMember.roles.highest.position) {
      await interaction.reply({ content: '❌ You cannot timeout users with equal or higher roles!', ephemeral: true });
      return;
    }

    await interaction.deferReply();

    try {
      // Parse duration
      const duration = this.parseDuration(durationStr);
      const durationMs = duration.milliseconds;
      
      if (durationMs > 28 * 24 * 60 * 60 * 1000) { // 28 days Discord limit
        await interaction.editReply({
          content: '❌ Timeout duration cannot exceed 28 days.'
        });
        return;
      }

      await member.timeout(durationMs, reason);

      // Log to database
      await database.logModerationAction(
        interaction.guild.id,
        user.id,
        interaction.user.id,
        'TIMEOUT',
        reason,
        durationMs,
        `Duration: ${duration.formatted}`,
        undefined,
        interaction.channel?.id
      );

      // Add mute record
      await database.addMuteRecord(
        interaction.guild.id,
        user.id,
        interaction.user.id,
        durationMs,
        reason
      );

      const embed = new EmbedBuilder()
        .setColor(0xff6b35)
        .setTitle('⏰ User Timed Out')
        .addFields(
          { name: 'User', value: `${user}`, inline: true },
          { name: 'Moderator', value: `${interaction.user}`, inline: true },
          { name: 'Duration', value: duration.formatted, inline: true },
          { name: 'Ends', value: `<t:${Math.floor((Date.now() + durationMs) / 1000)}:R>`, inline: true },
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
          .setDescription(`You have been timed out in **${interaction.guild.name}**`)
          .addFields(
            { name: 'Duration', value: duration.formatted, inline: true },
            { name: 'Ends', value: `<t:${Math.floor((Date.now() + durationMs) / 1000)}:R>`, inline: true },
            { name: 'Reason', value: reason, inline: false },
            { name: 'Moderator', value: interaction.user.tag, inline: true }
          )
          .setFooter({ text: 'Please use this time to reflect on the server rules.' })
          .setTimestamp();

        await user.send({ embeds: [dmEmbed] });
      } catch (error) {
        logger.debug('Failed to DM user timeout', { userId: user.id, error: error instanceof Error ? error.message : 'Unknown error' });
      }

      // Log to moderation channel
      await this.logToModChannel(interaction, user, reason, duration.formatted);

    } catch (error) {
      logger.error('Failed to timeout user', { error: error instanceof Error ? error.message : 'Unknown error' });
      await interaction.editReply({
        content: '❌ Failed to timeout user. Please check my permissions and role hierarchy.'
      });
    }
  },

  parseDuration(durationStr: string): { milliseconds: number; formatted: string } {
    const match = durationStr.match(/^(\d+)([mhd])$/);
    if (!match) {
      throw new Error('Invalid duration format');
    }

    const amount = parseInt(match[1]);
    const unit = match[2];

    let milliseconds: number;
    let formatted: string;

    switch (unit) {
      case 'm':
        milliseconds = amount * 60 * 1000;
        formatted = `${amount} minute${amount !== 1 ? 's' : ''}`;
        break;
      case 'h':
        milliseconds = amount * 60 * 60 * 1000;
        formatted = `${amount} hour${amount !== 1 ? 's' : ''}`;
        break;
      case 'd':
        milliseconds = amount * 24 * 60 * 60 * 1000;
        formatted = `${amount} day${amount !== 1 ? 's' : ''}`;
        break;
      default:
        throw new Error('Invalid duration unit');
    }

    return { milliseconds, formatted };
  },

  async logToModChannel(interaction: CommandInteraction, user: User, reason: string, duration: string) {
    const logChannel = interaction.guild!.channels.cache.find(
      channel => channel.name === 'mod-logs' || channel.name === 'moderation-logs'
    );

    if (!logChannel || !logChannel.isTextBased()) return;

    const embed = new EmbedBuilder()
      .setColor(0xff6b35)
      .setTitle('📋 Moderation Action: Timeout')
      .addFields(
        { name: 'User', value: `${user} (${user.tag})`, inline: true },
        { name: 'Moderator', value: `${interaction.user}`, inline: true },
        { name: 'Channel', value: `${interaction.channel}`, inline: true },
        { name: 'Duration', value: duration, inline: true },
        { name: 'Reason', value: reason, inline: false }
      )
      .setThumbnail(user.displayAvatarURL())
      .setTimestamp();

    try {
      await logChannel.send({ embeds: [embed] });
    } catch (error) {
      logger.error('Failed to log timeout action', error);
    }
  },

  cooldown: 3,
};