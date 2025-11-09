import { SlashCommandBuilder, CommandInteraction, PermissionFlagsBits, ChannelType, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, StringSelectMenuOptionBuilder } from 'discord.js';
import database from '../../utils/database';
import { v4 as uuidv4 } from 'uuid';

export default {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Ticket system management')
    .addSubcommand(subcommand =>
      subcommand
        .setName('create')
        .setDescription('Create a new support ticket')
        .addStringOption(option =>
          option.setName('type')
            .setDescription('Type of ticket')
            .setRequired(true)
            .addChoices(
              { name: '🐛 Bug Report', value: 'bug' },
              { name: '💡 Feature Request', value: 'feature' },
              { name: '🛠️ Technical Support', value: 'support' },
              { name: '❓ Other', value: 'other' }
            )
        )
        .addStringOption(option =>
          option.setName('title')
            .setDescription('Brief description of your issue')
            .setRequired(true)
            .setMaxLength(100)
        )
        .addStringOption(option =>
          option.setName('description')
            .setDescription('Detailed description of your issue')
            .setRequired(false)
            .setMaxLength(500)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('close')
        .setDescription('Close the current ticket (use in ticket channel)')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('add')
        .setDescription('Add a user to the current ticket')
        .addUserOption(option =>
          option.setName('user')
            .setDescription('User to add to the ticket')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('remove')
        .setDescription('Remove a user from the current ticket')
        .addUserOption(option =>
          option.setName('user')
            .setDescription('User to remove from the ticket')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('list')
        .setDescription('List all open tickets (Staff only)')
        .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('setup')
        .setDescription('Set up ticket system with panels (Admin only)')
        .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    ),

  async execute(interaction: CommandInteraction) {
    if (!interaction.guild) {
      await interaction.reply({ content: 'This command can only be used in a server!', ephemeral: true });
      return;
    }

    const subcommand = interaction.options.getSubcommand();
    
    try {
      switch (subcommand) {
        case 'create':
          await this.createTicket(interaction);
          break;
        case 'close':
          await this.closeTicket(interaction);
          break;
        case 'add':
          await this.addUserToTicket(interaction);
          break;
        case 'remove':
          await this.removeUserFromTicket(interaction);
          break;
        case 'list':
          await this.listTickets(interaction);
          break;
        case 'setup':
          await this.setupTicketSystem(interaction);
          break;
      }
    } catch (error) {
      console.error('Ticket error:', error);
      await interaction.reply({
        content: '❌ An error occurred. Please try again later.',
        ephemeral: true
      });
    }
  },

  async createTicket(interaction: CommandInteraction) {
    const type = interaction.options.get('type', true).value as string;
    const title = interaction.options.get('title', true).value as string;
    const description = interaction.options.get('description')?.value as string || 'No additional details provided.';

    await interaction.deferReply({ ephemeral: true });

    // Find or create ticket category
    let ticketCategory = interaction.guild!.channels.cache.find(
      channel => channel.name.toLowerCase() === 'tickets' && channel.type === ChannelType.GuildCategory
    );

    if (!ticketCategory) {
      ticketCategory = await interaction.guild!.channels.create({
        name: '🎫 Tickets',
        type: ChannelType.GuildCategory,
      });
    }

    // Generate unique ticket ID
    const ticketId = uuidv4().split('-')[0];
    const channelName = `ticket-${ticketId}`;

    // Create ticket channel
    const ticketChannel = await interaction.guild!.channels.create({
      name: channelName,
      type: ChannelType.GuildText,
      parent: ticketCategory,
      permissionOverwrites: [
        {
          id: interaction.guild!.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel],
        },
        {
          id: interaction.user.id,
          allow: [
            PermissionFlagsBits.ViewChannel,
            PermissionFlagsBits.SendMessages,
            PermissionFlagsBits.ReadMessageHistory,
          ],
        },
      ],
    });

    // Add staff roles to ticket
    const staffRoles = ['Helper', 'Moderator', 'Admin'];
    for (const roleName of staffRoles) {
      const role = interaction.guild!.roles.cache.find(r => r.name === roleName);
      if (role) {
        await ticketChannel.permissionOverwrites.create(role, {
          ViewChannel: true,
          SendMessages: true,
          ReadMessageHistory: true,
        });
      }
    }

    // Save ticket to database
    await database.createTicket({
      id: ticketId,
      userId: interaction.user.id,
      channelId: ticketChannel.id,
      categoryId: ticketCategory.id,
      type: type as 'bug' | 'feature' | 'support' | 'other',
      status: 'open',
      assignedTo: undefined,
    });

    // Create ticket embed
    const typeEmojis = {
      bug: '🐛',
      feature: '💡',
      support: '🛠️',
      other: '❓',
    };

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle(`${typeEmojis[type as keyof typeof typeEmojis]} Ticket #${ticketId}`)
      .setDescription(`**${title}**\n\n${description}`)
      .addFields(
        { name: 'Type', value: type.charAt(0).toUpperCase() + type.slice(1), inline: true },
        { name: 'Created by', value: `${interaction.user}`, inline: true },
        { name: 'Status', value: '🟢 Open', inline: true }
      )
      .setFooter({ text: `Ticket ID: ${ticketId}` })
      .setTimestamp();

    const actionRow = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId(`ticket_claim_${ticketId}`)
          .setLabel('🙋‍♂️ Claim Ticket')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId(`ticket_close_${ticketId}`)
          .setLabel('🔒 Close Ticket')
          .setStyle(ButtonStyle.Danger)
      );

    await ticketChannel.send({
      content: `${interaction.user} Welcome to your ticket! A staff member will be with you shortly.`,
      embeds: [embed],
      components: [actionRow]
    });

    await interaction.editReply({
      content: `✅ Ticket created successfully! Please check ${ticketChannel}.`
    });

    // Notify staff in a staff channel
    const staffChannel = interaction.guild!.channels.cache.find(
      ch => ch.name === 'mod-logs' || ch.name === 'staff-chat'
    );
    if (staffChannel && staffChannel.isTextBased()) {
      const staffEmbed = new EmbedBuilder()
        .setColor(0xffc107)
        .setTitle('🎫 New Ticket Created')
        .setDescription(`**${title}**`)
        .addFields(
          { name: 'Type', value: type, inline: true },
          { name: 'Created by', value: interaction.user.tag, inline: true },
          { name: 'Channel', value: `${ticketChannel}`, inline: true }
        )
        .setTimestamp();

      await staffChannel.send({ embeds: [staffEmbed] });
    }
  },

  async closeTicket(interaction: CommandInteraction) {
    if (!interaction.channel || !interaction.channel.name.startsWith('ticket-')) {
      await interaction.reply({
        content: '❌ This command can only be used in a ticket channel.',
        ephemeral: true
      });
      return;
    }

    const ticketId = interaction.channel.name.split('-')[1];
    const ticket = await database.getTicket(ticketId);

    if (!ticket) {
      await interaction.reply({
        content: '❌ Ticket not found in database.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply();

    // Close ticket in database
    await database.closeTicket(ticketId);

    const embed = new EmbedBuilder()
      .setColor(0xdc3545)
      .setTitle('🔒 Ticket Closed')
      .setDescription(`This ticket has been closed by ${interaction.user}.`)
      .addFields(
        { name: 'Closed by', value: `${interaction.user}`, inline: true },
        { name: 'Closed at', value: `<t:${Math.floor(Date.now() / 1000)}:F>`, inline: true }
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });

    // Delete channel after 10 seconds
    setTimeout(async () => {
      try {
        await interaction.channel?.delete();
      } catch (error) {
        console.error('Error deleting ticket channel:', error);
      }
    }, 10000);
  },

  async addUserToTicket(interaction: CommandInteraction) {
    if (!interaction.channel || !interaction.channel.name.startsWith('ticket-')) {
      await interaction.reply({
        content: '❌ This command can only be used in a ticket channel.',
        ephemeral: true
      });
      return;
    }

    const user = interaction.options.getUser('user', true);
    
    try {
      await (interaction.channel as any).permissionOverwrites.create(user, {
        ViewChannel: true,
        SendMessages: true,
        ReadMessageHistory: true,
      });

      await interaction.reply({
        content: `✅ ${user} has been added to this ticket.`
      });
    } catch (error) {
      await interaction.reply({
        content: '❌ Failed to add user to ticket. Please check my permissions.',
        ephemeral: true
      });
    }
  },

  async removeUserFromTicket(interaction: CommandInteraction) {
    if (!interaction.channel || !interaction.channel.name.startsWith('ticket-')) {
      await interaction.reply({
        content: '❌ This command can only be used in a ticket channel.',
        ephemeral: true
      });
      return;
    }

    const user = interaction.options.getUser('user', true);
    
    try {
      await (interaction.channel as any).permissionOverwrites.delete(user);

      await interaction.reply({
        content: `✅ ${user} has been removed from this ticket.`
      });
    } catch (error) {
      await interaction.reply({
        content: '❌ Failed to remove user from ticket. Please check my permissions.',
        ephemeral: true
      });
    }
  },

  async listTickets(interaction: CommandInteraction) {
    await interaction.deferReply({ ephemeral: true });

    const openTickets = await database.getOpenTickets();

    if (openTickets.length === 0) {
      await interaction.editReply({
        content: '📭 No open tickets found.'
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('🎫 Open Tickets')
      .setDescription(`There are ${openTickets.length} open tickets.`)
      .setTimestamp();

    for (const ticket of openTickets.slice(0, 10)) { // Show up to 10 tickets
      const channel = interaction.guild!.channels.cache.get(ticket.channelId);
      const user = await interaction.client.users.fetch(ticket.userId);
      
      embed.addFields({
        name: `#${ticket.id}`,
        value: `Type: ${ticket.type}\nUser: ${user.tag}\nChannel: ${channel ? `<#${channel.id}>` : 'Deleted'}\nCreated: <t:${Math.floor(new Date(ticket.createdAt).getTime() / 1000)}:R>`,
        inline: true
      });
    }

    if (openTickets.length > 10) {
      embed.setFooter({ text: `Showing 10 of ${openTickets.length} tickets` });
    }

    await interaction.editReply({ embeds: [embed] });
  },

  async setupTicketSystem(interaction: CommandInteraction) {
    await interaction.deferReply();

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('🎫 Lokus Support Tickets')
      .setDescription('Need help or want to report an issue? Create a ticket below!')
      .addFields(
        {
          name: '🐛 Bug Report',
          value: 'Found a bug in Lokus? Report it here and help us improve!',
          inline: true
        },
        {
          name: '💡 Feature Request',
          value: 'Have an idea for a new feature? Share it with us!',
          inline: true
        },
        {
          name: '🛠️ Technical Support',
          value: 'Need help with installation, setup, or usage? Get assistance here.',
          inline: true
        },
        {
          name: '❓ Other',
          value: 'General questions or feedback that doesn\'t fit other categories.',
          inline: true
        }
      )
      .setFooter({ text: 'Click a button below to create a ticket' });

    const actionRow = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('create_ticket_bug')
          .setLabel('🐛 Bug Report')
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId('create_ticket_feature')
          .setLabel('💡 Feature Request')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('create_ticket_support')
          .setLabel('🛠️ Tech Support')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('create_ticket_other')
          .setLabel('❓ Other')
          .setStyle(ButtonStyle.Secondary)
      );

    await interaction.editReply({
      embeds: [embed],
      components: [actionRow]
    });

    const successEmbed = new EmbedBuilder()
      .setColor(0x28a745)
      .setTitle('✅ Ticket System Setup Complete')
      .setDescription('The ticket system has been set up successfully! Users can now create tickets using the buttons above.');

    await interaction.followUp({ embeds: [successEmbed], ephemeral: true });
  },

  cooldown: 5,
};