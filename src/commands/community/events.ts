import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ButtonBuilder, ActionRowBuilder, ButtonStyle, PermissionFlagsBits } from 'discord.js';
import { CommunityService } from '../../services/communityService';

const communityService = new CommunityService();

export default {
  data: new SlashCommandBuilder()
    .setName('events')
    .setDescription('Manage community events')
    .addSubcommand(subcommand =>
      subcommand
        .setName('create')
        .setDescription('Create a new community event')
        .addStringOption(option =>
          option.setName('title')
            .setDescription('Event title')
            .setRequired(true)
            .setMaxLength(100)
        )
        .addStringOption(option =>
          option.setName('description')
            .setDescription('Event description')
            .setRequired(true)
            .setMaxLength(500)
        )
        .addStringOption(option =>
          option.setName('datetime')
            .setDescription('Event date and time (YYYY-MM-DD HH:MM)')
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('type')
            .setDescription('Event type')
            .addChoices(
              { name: '🎮 Gaming Session', value: 'gaming' },
              { name: '💻 Coding Workshop', value: 'workshop' },
              { name: '🎙️ Community Call', value: 'call' },
              { name: '🎉 Social Event', value: 'social' },
              { name: '📚 Study Group', value: 'study' },
              { name: '🏆 Competition', value: 'competition' },
              { name: '🎨 Creative Session', value: 'creative' },
              { name: '📢 Announcement', value: 'announcement' }
            )
            .setRequired(false)
        )
        .addIntegerOption(option =>
          option.setName('max_participants')
            .setDescription('Maximum number of participants (0 for unlimited)')
            .setMinValue(0)
            .setMaxValue(1000)
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('List upcoming events')
        .addStringOption(option =>
          option.setName('filter')
            .setDescription('Filter events by type')
            .addChoices(
              { name: 'All Events', value: 'all' },
              { name: 'Gaming', value: 'gaming' },
              { name: 'Workshops', value: 'workshop' },
              { name: 'Community Calls', value: 'call' },
              { name: 'Social Events', value: 'social' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('join')
        .setDescription('Join an event')
        .addStringOption(option =>
          option.setName('event_id')
            .setDescription('Event ID to join')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('leave')
        .setDescription('Leave an event')
        .addStringOption(option =>
          option.setName('event_id')
            .setDescription('Event ID to leave')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('details')
        .setDescription('View event details')
        .addStringOption(option =>
          option.setName('event_id')
            .setDescription('Event ID to view')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('cancel')
        .setDescription('Cancel an event (organizer or admin only)')
        .addStringOption(option =>
          option.setName('event_id')
            .setDescription('Event ID to cancel')
            .setRequired(true)
        )
    ),

  async execute(interaction: CommandInteraction) {
    if (!interaction.guild) {
      await interaction.reply({
        content: '❌ This command can only be used in a server.',
        ephemeral: true
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();
    
    try {
      switch (subcommand) {
        case 'create':
          await this.handleCreate(interaction);
          break;
        case 'list':
          await this.handleList(interaction);
          break;
        case 'join':
          await this.handleJoin(interaction);
          break;
        case 'leave':
          await this.handleLeave(interaction);
          break;
        case 'details':
          await this.handleDetails(interaction);
          break;
        case 'cancel':
          await this.handleCancel(interaction);
          break;
      }
    } catch (error) {
      await interaction.reply({
        content: '❌ Error managing events. Please try again later.',
        ephemeral: true
      });
    }
  },

  async handleCreate(interaction: CommandInteraction) {
    const title = interaction.options.get('title', true).value as string;
    const description = interaction.options.get('description', true).value as string;
    const datetime = interaction.options.get('datetime', true).value as string;
    const type = interaction.options.get('type')?.value as string || 'social';
    const maxParticipants = interaction.options.get('max_participants')?.value as number || 0;

    // Parse datetime
    const eventDate = new Date(datetime);
    if (isNaN(eventDate.getTime()) || eventDate < new Date()) {
      await interaction.reply({
        content: '❌ Invalid date/time. Please use format: YYYY-MM-DD HH:MM and ensure it\'s in the future.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply();

    try {
      const event = await communityService.createEvent({
        title,
        description,
        dateTime: eventDate,
        type,
        maxParticipants,
        organizerId: interaction.user.id,
        guildId: interaction.guild!.id
      });

      const typeEmojis: Record<string, string> = {
        gaming: '🎮',
        workshop: '💻',
        call: '🎙️',
        social: '🎉',
        study: '📚',
        competition: '🏆',
        creative: '🎨',
        announcement: '📢'
      };

      const embed = new EmbedBuilder()
        .setColor(0x10b981)
        .setTitle('✅ Event Created Successfully!')
        .setDescription(`Your event "${title}" has been created and scheduled.`)
        .addFields(
          { name: '🎯 Event', value: `${typeEmojis[type]} ${title}`, inline: false },
          { name: '📅 Date & Time', value: `<t:${Math.floor(eventDate.getTime() / 1000)}:F>`, inline: true },
          { name: '👥 Capacity', value: maxParticipants > 0 ? `${maxParticipants} participants` : 'Unlimited', inline: true },
          { name: '🆔 Event ID', value: `\`${event.id}\``, inline: true },
          { name: '📝 Description', value: description, inline: false }
        )
        .setTimestamp()
        .setFooter({ 
          text: `Organized by ${interaction.user.tag}`,
          iconURL: interaction.user.displayAvatarURL()
        });

      const buttons = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId(`event_join_${event.id}`)
            .setLabel('Join Event')
            .setStyle(ButtonStyle.Success)
            .setEmoji('✅'),
          new ButtonBuilder()
            .setCustomId(`event_details_${event.id}`)
            .setLabel('View Details')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('ℹ️')
        );

      await interaction.editReply({ embeds: [embed], components: [buttons] });
    } catch (error) {
      await interaction.editReply('❌ Failed to create event. Please try again later.');
    }
  },

  async handleList(interaction: CommandInteraction) {
    const filter = interaction.options.get('filter')?.value as string || 'all';
    
    await interaction.deferReply();

    const events = await communityService.getUpcomingEvents(interaction.guild!.id, filter);

    if (events.length === 0) {
      await interaction.editReply('📅 No upcoming events found.');
      return;
    }

    const typeEmojis: Record<string, string> = {
      gaming: '🎮',
      workshop: '💻',
      call: '🎙️',
      social: '🎉',
      study: '📚',
      competition: '🏆',
      creative: '🎨',
      announcement: '📢'
    };

    const embed = new EmbedBuilder()
      .setColor(0x3b82f6)
      .setTitle('📅 Upcoming Community Events')
      .setDescription(`Showing ${events.length} upcoming events`)
      .setTimestamp();

    events.slice(0, 10).forEach(event => {
      const emoji = typeEmojis[event.type] || '📌';
      const timeUntil = Math.floor((event.dateTime.getTime() - Date.now()) / (1000 * 60 * 60 * 24));
      const timeText = timeUntil === 0 ? 'Today' : timeUntil === 1 ? 'Tomorrow' : `${timeUntil} days`;
      
      embed.addFields({
        name: `${emoji} ${event.title}`,
        value: [
          `**When:** <t:${Math.floor(event.dateTime.getTime() / 1000)}:R> (${timeText})`,
          `**Participants:** ${event.participants}${event.maxParticipants > 0 ? `/${event.maxParticipants}` : ''}`,
          `**ID:** \`${event.id}\``,
          `**Description:** ${event.description.substring(0, 100)}${event.description.length > 100 ? '...' : ''}`
        ].join('\n'),
        inline: false
      });
    });

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('events_refresh')
          .setLabel('Refresh')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('🔄'),
        new ButtonBuilder()
          .setCustomId('events_calendar')
          .setLabel('Calendar View')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('📅')
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleJoin(interaction: CommandInteraction) {
    const eventId = interaction.options.get('event_id', true).value as string;
    
    await interaction.deferReply({ ephemeral: true });

    try {
      const result = await communityService.joinEvent(eventId, interaction.user.id);
      
      if (result.success) {
        await interaction.editReply({
          content: `✅ Successfully joined "${result.event.title}"! You'll receive a reminder before the event starts.`
        });
      } else {
        await interaction.editReply({
          content: `❌ ${result.error}`
        });
      }
    } catch (error) {
      await interaction.editReply('❌ Failed to join event. Please check the event ID and try again.');
    }
  },

  async handleLeave(interaction: CommandInteraction) {
    const eventId = interaction.options.get('event_id', true).value as string;
    
    await interaction.deferReply({ ephemeral: true });

    try {
      const result = await communityService.leaveEvent(eventId, interaction.user.id);
      
      if (result.success) {
        await interaction.editReply({
          content: `✅ Successfully left "${result.event.title}".`
        });
      } else {
        await interaction.editReply({
          content: `❌ ${result.error}`
        });
      }
    } catch (error) {
      await interaction.editReply('❌ Failed to leave event. Please check the event ID and try again.');
    }
  },

  async handleDetails(interaction: CommandInteraction) {
    const eventId = interaction.options.get('event_id', true).value as string;
    
    await interaction.deferReply();

    try {
      const event = await communityService.getEvent(eventId);
      
      if (!event) {
        await interaction.editReply('❌ Event not found. Please check the event ID.');
        return;
      }

      const typeEmojis: Record<string, string> = {
        gaming: '🎮',
        workshop: '💻',
        call: '🎙️',
        social: '🎉',
        study: '📚',
        competition: '🏆',
        creative: '🎨',
        announcement: '📢'
      };

      const embed = new EmbedBuilder()
        .setColor(0x7c3aed)
        .setTitle(`${typeEmojis[event.type]} ${event.title}`)
        .setDescription(event.description)
        .addFields(
          { name: '📅 Date & Time', value: `<t:${Math.floor(event.dateTime.getTime() / 1000)}:F>`, inline: true },
          { name: '⏰ Time Until', value: `<t:${Math.floor(event.dateTime.getTime() / 1000)}:R>`, inline: true },
          { name: '👥 Participants', value: `${event.participants}${event.maxParticipants > 0 ? `/${event.maxParticipants}` : ''}`, inline: true },
          { name: '🎯 Event Type', value: event.type.charAt(0).toUpperCase() + event.type.slice(1), inline: true },
          { name: '👤 Organizer', value: `<@${event.organizerId}>`, inline: true },
          { name: '🆔 Event ID', value: `\`${event.id}\``, inline: true }
        )
        .setTimestamp(event.createdAt)
        .setFooter({ text: 'Event created' });

      const buttons = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId(`event_join_${event.id}`)
            .setLabel('Join Event')
            .setStyle(ButtonStyle.Success)
            .setEmoji('✅'),
          new ButtonBuilder()
            .setCustomId(`event_leave_${event.id}`)
            .setLabel('Leave Event')
            .setStyle(ButtonStyle.Danger)
            .setEmoji('❌'),
          new ButtonBuilder()
            .setCustomId(`event_remind_${event.id}`)
            .setLabel('Set Reminder')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('⏰')
        );

      await interaction.editReply({ embeds: [embed], components: [buttons] });
    } catch (error) {
      await interaction.editReply('❌ Failed to fetch event details. Please try again later.');
    }
  },

  async handleCancel(interaction: CommandInteraction) {
    const eventId = interaction.options.get('event_id', true).value as string;
    
    await interaction.deferReply({ ephemeral: true });

    try {
      const result = await communityService.cancelEvent(eventId, interaction.user.id);
      
      if (result.success) {
        await interaction.editReply({
          content: `✅ Event "${result.event.title}" has been cancelled. All participants have been notified.`
        });
      } else {
        await interaction.editReply({
          content: `❌ ${result.error}`
        });
      }
    } catch (error) {
      await interaction.editReply('❌ Failed to cancel event. Please check the event ID and try again.');
    }
  },

  cooldown: 5,
};