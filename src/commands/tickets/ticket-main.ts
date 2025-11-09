import { 
  SlashCommandBuilder, 
  CommandInteraction, 
  PermissionFlagsBits, 
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelType,
  CategoryChannel,
  GuildMember
} from 'discord.js';
import { TicketService } from '../../services/ticketService';
import { TicketUtils } from '../../utils/ticketUtils';
import { Command } from '../../types';
import logger from '../../utils/logger';

export default {
  data: new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Comprehensive ticket management system')
    .addSubcommandGroup(group =>
      group
        .setName('create')
        .setDescription('Create ticket operations')
        .addSubcommand(subcommand =>
          subcommand
            .setName('new')
            .setDescription('Create a new support ticket')
            .addStringOption(option =>
              option.setName('category')
                .setDescription('Ticket category')
                .setRequired(true)
                .addChoices(
                  { name: '🐛 Bug Report', value: 'bug' },
                  { name: '💡 Feature Request', value: 'feature' },
                  { name: '🛠️ Support', value: 'support' },
                  { name: '💳 Billing', value: 'billing' },
                  { name: '❓ Other', value: 'other' }
                )
            )
            .addStringOption(option =>
              option.setName('priority')
                .setDescription('Ticket priority level')
                .setRequired(false)
                .addChoices(
                  { name: '🔴 Critical', value: 'critical' },
                  { name: '🟠 High', value: 'high' },
                  { name: '🟡 Medium', value: 'medium' },
                  { name: '🟢 Low', value: 'low' }
                )
            )
            .addStringOption(option =>
              option.setName('title')
                .setDescription('Brief description of the issue')
                .setRequired(true)
                .setMaxLength(100)
            )
        )
    )
    .addSubcommandGroup(group =>
      group
        .setName('manage')
        .setDescription('Ticket management operations')
        .addSubcommand(subcommand =>
          subcommand
            .setName('close')
            .setDescription('Close the current ticket')
            .addStringOption(option =>
              option.setName('reason')
                .setDescription('Reason for closing')
                .setRequired(false)
                .setMaxLength(200)
            )
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('claim')
            .setDescription('Claim ownership of a ticket')
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('assign')
            .setDescription('Assign a ticket to a staff member')
            .addUserOption(option =>
              option.setName('user')
                .setDescription('Staff member to assign')
                .setRequired(true)
            )
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('priority')
            .setDescription('Change ticket priority')
            .addStringOption(option =>
              option.setName('level')
                .setDescription('New priority level')
                .setRequired(true)
                .addChoices(
                  { name: '🔴 Critical', value: 'critical' },
                  { name: '🟠 High', value: 'high' },
                  { name: '🟡 Medium', value: 'medium' },
                  { name: '🟢 Low', value: 'low' }
                )
            )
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
            .setName('transcript')
            .setDescription('Generate a ticket transcript')
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('note')
            .setDescription('Add an internal note to the ticket')
            .addStringOption(option =>
              option.setName('content')
                .setDescription('Note content')
                .setRequired(true)
                .setMaxLength(500)
            )
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('status')
            .setDescription('Change ticket status')
            .addStringOption(option =>
              option.setName('new_status')
                .setDescription('New status')
                .setRequired(true)
                .addChoices(
                  { name: '🟢 Open', value: 'open' },
                  { name: '⏳ Awaiting User', value: 'awaiting_user' },
                  { name: '⌛ Awaiting Staff', value: 'awaiting_staff' },
                  { name: '🔺 Escalated', value: 'escalated' },
                  { name: '✅ Resolved', value: 'resolved' },
                  { name: '🔒 Closed', value: 'closed' }
                )
            )
        )
    )
    .addSubcommandGroup(group =>
      group
        .setName('admin')
        .setDescription('Administrative ticket operations')
        .addSubcommand(subcommand =>
          subcommand
            .setName('panel')
            .setDescription('Create a ticket panel')
            .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('config')
            .setDescription('Configure ticket system settings')
            .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('stats')
            .setDescription('View ticket statistics')
            .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
            .addStringOption(option =>
              option.setName('period')
                .setDescription('Time period for statistics')
                .setRequired(false)
                .addChoices(
                  { name: 'Today', value: 'today' },
                  { name: 'This Week', value: 'week' },
                  { name: 'This Month', value: 'month' },
                  { name: 'All Time', value: 'all' }
                )
            )
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('list')
            .setDescription('List tickets with filters')
            .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
            .addStringOption(option =>
              option.setName('filter')
                .setDescription('Filter tickets')
                .setRequired(false)
                .addChoices(
                  { name: 'All', value: 'all' },
                  { name: 'Open', value: 'open' },
                  { name: 'Closed', value: 'closed' },
                  { name: 'Escalated', value: 'escalated' },
                  { name: 'My Tickets', value: 'mine' },
                  { name: 'Unassigned', value: 'unassigned' }
                )
            )
            .addUserOption(option =>
              option.setName('user')
                .setDescription('Filter by user')
                .setRequired(false)
            )
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('archive')
            .setDescription('Archive closed tickets')
            .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
            .addIntegerOption(option =>
              option.setName('days')
                .setDescription('Archive tickets closed more than X days ago')
                .setRequired(false)
                .setMinValue(1)
                .setMaxValue(365)
            )
        )
        .addSubcommand(subcommand =>
          subcommand
            .setName('export')
            .setDescription('Export ticket data')
            .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
            .addStringOption(option =>
              option.setName('format')
                .setDescription('Export format')
                .setRequired(false)
                .addChoices(
                  { name: 'JSON', value: 'json' },
                  { name: 'CSV', value: 'csv' }
                )
            )
        )
    ),

  async execute(interaction: CommandInteraction) {
    if (!interaction.guild || !interaction.member) {
      await interaction.reply({ 
        content: '❌ This command can only be used in a server!', 
        ephemeral: true 
      });
      return;
    }

    try {
      const commandGroup = interaction.options.getSubcommandGroup();
      const subcommand = interaction.options.getSubcommand();
      
      const ticketService = new TicketService(interaction.guild);
      
      // Initialize ticket service
      await ticketService.initialize();

      switch (commandGroup) {
        case 'create':
          switch (subcommand) {
            case 'new':
              await this.handleCreateTicket(interaction, ticketService);
              break;
          }
          break;

        case 'manage':
          switch (subcommand) {
            case 'close':
              await this.handleCloseTicket(interaction, ticketService);
              break;
            case 'claim':
              await this.handleClaimTicket(interaction, ticketService);
              break;
            case 'assign':
              await this.handleAssignTicket(interaction, ticketService);
              break;
            case 'priority':
              await this.handleChangePriority(interaction, ticketService);
              break;
            case 'add':
              await this.handleAddUser(interaction, ticketService);
              break;
            case 'remove':
              await this.handleRemoveUser(interaction, ticketService);
              break;
            case 'transcript':
              await this.handleGenerateTranscript(interaction, ticketService);
              break;
            case 'note':
              await this.handleAddNote(interaction, ticketService);
              break;
            case 'status':
              await this.handleChangeStatus(interaction, ticketService);
              break;
          }
          break;

        case 'admin':
          switch (subcommand) {
            case 'panel':
              await this.handleCreatePanel(interaction, ticketService);
              break;
            case 'config':
              await this.handleConfig(interaction, ticketService);
              break;
            case 'stats':
              await this.handleStats(interaction, ticketService);
              break;
            case 'list':
              await this.handleListTickets(interaction, ticketService);
              break;
            case 'archive':
              await this.handleArchiveTickets(interaction, ticketService);
              break;
            case 'export':
              await this.handleExportTickets(interaction, ticketService);
              break;
          }
          break;

        default:
          await interaction.reply({
            content: '❌ Invalid command usage.',
            ephemeral: true
          });
      }

    } catch (error) {
      logger.error('Ticket command error:', error);
      
      const errorEmbed = new EmbedBuilder()
        .setColor(0xFF0000)
        .setTitle('❌ Error')
        .setDescription('An unexpected error occurred while processing your request.')
        .setFooter({ text: 'Please try again or contact an administrator.' })
        .setTimestamp();

      if (interaction.replied || interaction.deferred) {
        await interaction.editReply({ embeds: [errorEmbed] });
      } else {
        await interaction.reply({ embeds: [errorEmbed], ephemeral: true });
      }
    }
  },

  async handleCreateTicket(interaction: CommandInteraction, ticketService: TicketService) {
    const category = interaction.options.get('category', true).value as string;
    const priority = interaction.options.get('priority')?.value as string || 'medium';
    const title = interaction.options.get('title', true).value as string;

    // Check if user has reached ticket limit
    const userTicketCount = await ticketService.getUserOpenTicketCount(interaction.user.id);
    const config = await ticketService.getTicketConfig();
    
    if (userTicketCount >= config.maxTicketsPerUser) {
      const embed = new EmbedBuilder()
        .setColor(0xFF6B35)
        .setTitle('🚫 Ticket Limit Reached')
        .setDescription(`You have reached the maximum number of open tickets (${config.maxTicketsPerUser}).`)
        .addFields(
          { name: 'Current Open Tickets', value: userTicketCount.toString(), inline: true },
          { name: 'Limit', value: config.maxTicketsPerUser.toString(), inline: true }
        )
        .setFooter({ text: 'Please close an existing ticket before creating a new one.' });

      await interaction.reply({ embeds: [embed], ephemeral: true });
      return;
    }

    // Create modal for detailed information
    const modal = new ModalBuilder()
      .setCustomId(`ticket_create_${category}_${priority}`)
      .setTitle(`Create ${category.toUpperCase()} Ticket`);

    const titleInput = new TextInputBuilder()
      .setCustomId('ticket_title')
      .setLabel('Title')
      .setStyle(TextInputStyle.Short)
      .setValue(title)
      .setMaxLength(100)
      .setRequired(true);

    const descriptionInput = new TextInputBuilder()
      .setCustomId('ticket_description')
      .setLabel('Detailed Description')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Please provide a detailed description of your issue...')
      .setMaxLength(2000)
      .setRequired(true);

    const reproductionInput = new TextInputBuilder()
      .setCustomId('ticket_reproduction')
      .setLabel('Steps to Reproduce (if applicable)')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('1. Go to...\n2. Click on...\n3. See error...')
      .setMaxLength(1000)
      .setRequired(false);

    const additionalInput = new TextInputBuilder()
      .setCustomId('ticket_additional')
      .setLabel('Additional Information')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Environment, browser version, etc.')
      .setMaxLength(500)
      .setRequired(false);

    const firstActionRow = new ActionRowBuilder<TextInputBuilder>().addComponents(titleInput);
    const secondActionRow = new ActionRowBuilder<TextInputBuilder>().addComponents(descriptionInput);
    const thirdActionRow = new ActionRowBuilder<TextInputBuilder>().addComponents(reproductionInput);
    const fourthActionRow = new ActionRowBuilder<TextInputBuilder>().addComponents(additionalInput);

    modal.addComponents(firstActionRow, secondActionRow, thirdActionRow, fourthActionRow);

    await interaction.showModal(modal);
  },

  async handleCloseTicket(interaction: CommandInteraction, ticketService: TicketService) {
    const reason = interaction.options.get('reason')?.value as string;
    
    if (!TicketUtils.isTicketChannel(interaction.channel)) {
      await interaction.reply({
        content: '❌ This command can only be used in a ticket channel.',
        ephemeral: true
      });
      return;
    }

    await ticketService.closeTicket(
      interaction.channel.id, 
      interaction.user.id, 
      reason
    );

    const embed = new EmbedBuilder()
      .setColor(0xFF4757)
      .setTitle('🔒 Ticket Closing')
      .setDescription('This ticket is being closed...')
      .addFields(
        { name: 'Closed by', value: `${interaction.user}`, inline: true },
        { name: 'Reason', value: reason || 'No reason provided', inline: true }
      )
      .setFooter({ text: 'This channel will be archived shortly.' })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },

  async handleClaimTicket(interaction: CommandInteraction, ticketService: TicketService) {
    if (!TicketUtils.isTicketChannel(interaction.channel)) {
      await interaction.reply({
        content: '❌ This command can only be used in a ticket channel.',
        ephemeral: true
      });
      return;
    }

    const member = interaction.member as GuildMember;
    if (!TicketUtils.isStaffMember(member)) {
      await interaction.reply({
        content: '❌ You do not have permission to claim tickets.',
        ephemeral: true
      });
      return;
    }

    const success = await ticketService.claimTicket(
      interaction.channel.id, 
      interaction.user.id
    );

    if (success) {
      const embed = new EmbedBuilder()
        .setColor(0x5865F2)
        .setTitle('✋ Ticket Claimed')
        .setDescription(`${interaction.user} has claimed this ticket.`)
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } else {
      await interaction.reply({
        content: '❌ Failed to claim ticket. It may already be assigned.',
        ephemeral: true
      });
    }
  },

  async handleAssignTicket(interaction: CommandInteraction, ticketService: TicketService) {
    if (!TicketUtils.isTicketChannel(interaction.channel)) {
      await interaction.reply({
        content: '❌ This command can only be used in a ticket channel.',
        ephemeral: true
      });
      return;
    }

    const member = interaction.member as GuildMember;
    if (!TicketUtils.isStaffMember(member)) {
      await interaction.reply({
        content: '❌ You do not have permission to assign tickets.',
        ephemeral: true
      });
      return;
    }

    const assignee = interaction.options.getUser('user', true);
    const assigneeMember = await interaction.guild!.members.fetch(assignee.id);

    if (!TicketUtils.isStaffMember(assigneeMember)) {
      await interaction.reply({
        content: '❌ You can only assign tickets to staff members.',
        ephemeral: true
      });
      return;
    }

    const success = await ticketService.assignTicket(
      interaction.channel.id,
      assignee.id,
      interaction.user.id
    );

    if (success) {
      const embed = new EmbedBuilder()
        .setColor(0x00D166)
        .setTitle('👤 Ticket Assigned')
        .setDescription(`${assignee} has been assigned to this ticket.`)
        .addFields(
          { name: 'Assigned by', value: `${interaction.user}`, inline: true },
          { name: 'Assigned to', value: `${assignee}`, inline: true }
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } else {
      await interaction.reply({
        content: '❌ Failed to assign ticket.',
        ephemeral: true
      });
    }
  },

  async handleChangePriority(interaction: CommandInteraction, ticketService: TicketService) {
    if (!TicketUtils.isTicketChannel(interaction.channel)) {
      await interaction.reply({
        content: '❌ This command can only be used in a ticket channel.',
        ephemeral: true
      });
      return;
    }

    const member = interaction.member as GuildMember;
    if (!TicketUtils.isStaffMember(member)) {
      await interaction.reply({
        content: '❌ You do not have permission to change ticket priority.',
        ephemeral: true
      });
      return;
    }

    const newPriority = interaction.options.get('level', true).value as string;
    
    const success = await ticketService.changePriority(
      interaction.channel.id,
      newPriority as any,
      interaction.user.id
    );

    if (success) {
      const priorityEmojis = {
        critical: '🔴',
        high: '🟠',
        medium: '🟡',
        low: '🟢'
      };

      const embed = new EmbedBuilder()
        .setColor(0xFFC107)
        .setTitle('⚡ Priority Changed')
        .setDescription(`Ticket priority has been changed to ${priorityEmojis[newPriority as keyof typeof priorityEmojis]} **${newPriority.toUpperCase()}**.`)
        .addFields(
          { name: 'Changed by', value: `${interaction.user}`, inline: true }
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } else {
      await interaction.reply({
        content: '❌ Failed to change priority.',
        ephemeral: true
      });
    }
  },

  async handleAddUser(interaction: CommandInteraction, ticketService: TicketService) {
    if (!TicketUtils.isTicketChannel(interaction.channel)) {
      await interaction.reply({
        content: '❌ This command can only be used in a ticket channel.',
        ephemeral: true
      });
      return;
    }

    const user = interaction.options.getUser('user', true);
    
    const success = await ticketService.addUserToTicket(
      interaction.channel.id,
      user.id,
      interaction.user.id
    );

    if (success) {
      const embed = new EmbedBuilder()
        .setColor(0x00D166)
        .setTitle('➕ User Added')
        .setDescription(`${user} has been added to this ticket.`)
        .addFields(
          { name: 'Added by', value: `${interaction.user}`, inline: true }
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } else {
      await interaction.reply({
        content: '❌ Failed to add user to ticket.',
        ephemeral: true
      });
    }
  },

  async handleRemoveUser(interaction: CommandInteraction, ticketService: TicketService) {
    if (!TicketUtils.isTicketChannel(interaction.channel)) {
      await interaction.reply({
        content: '❌ This command can only be used in a ticket channel.',
        ephemeral: true
      });
      return;
    }

    const user = interaction.options.getUser('user', true);
    
    const success = await ticketService.removeUserFromTicket(
      interaction.channel.id,
      user.id,
      interaction.user.id
    );

    if (success) {
      const embed = new EmbedBuilder()
        .setColor(0xFF4757)
        .setTitle('➖ User Removed')
        .setDescription(`${user} has been removed from this ticket.`)
        .addFields(
          { name: 'Removed by', value: `${interaction.user}`, inline: true }
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } else {
      await interaction.reply({
        content: '❌ Failed to remove user from ticket.',
        ephemeral: true
      });
    }
  },

  async handleGenerateTranscript(interaction: CommandInteraction, ticketService: TicketService) {
    if (!TicketUtils.isTicketChannel(interaction.channel)) {
      await interaction.reply({
        content: '❌ This command can only be used in a ticket channel.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    const transcript = await ticketService.generateTranscript(interaction.channel.id);
    
    if (transcript) {
      await interaction.editReply({
        content: '✅ Transcript generated successfully!',
        files: [transcript]
      });
    } else {
      await interaction.editReply({
        content: '❌ Failed to generate transcript.'
      });
    }
  },

  async handleAddNote(interaction: CommandInteraction, ticketService: TicketService) {
    if (!TicketUtils.isTicketChannel(interaction.channel)) {
      await interaction.reply({
        content: '❌ This command can only be used in a ticket channel.',
        ephemeral: true
      });
      return;
    }

    const member = interaction.member as GuildMember;
    if (!TicketUtils.isStaffMember(member)) {
      await interaction.reply({
        content: '❌ You do not have permission to add notes.',
        ephemeral: true
      });
      return;
    }

    const content = interaction.options.get('content', true).value as string;
    
    const success = await ticketService.addNote(
      interaction.channel.id,
      interaction.user.id,
      content
    );

    if (success) {
      const embed = new EmbedBuilder()
        .setColor(0x6C5CE7)
        .setTitle('📝 Internal Note Added')
        .setDescription(content)
        .addFields(
          { name: 'Added by', value: `${interaction.user}`, inline: true }
        )
        .setFooter({ text: 'This note is only visible to staff members.' })
        .setTimestamp();

      await interaction.reply({ embeds: [embed], ephemeral: true });
    } else {
      await interaction.reply({
        content: '❌ Failed to add note.',
        ephemeral: true
      });
    }
  },

  async handleChangeStatus(interaction: CommandInteraction, ticketService: TicketService) {
    if (!TicketUtils.isTicketChannel(interaction.channel)) {
      await interaction.reply({
        content: '❌ This command can only be used in a ticket channel.',
        ephemeral: true
      });
      return;
    }

    const member = interaction.member as GuildMember;
    if (!TicketUtils.isStaffMember(member)) {
      await interaction.reply({
        content: '❌ You do not have permission to change ticket status.',
        ephemeral: true
      });
      return;
    }

    const newStatus = interaction.options.get('new_status', true).value as string;
    
    const success = await ticketService.changeStatus(
      interaction.channel.id,
      newStatus as any,
      interaction.user.id
    );

    if (success) {
      const statusEmojis = {
        open: '🟢',
        awaiting_user: '⏳',
        awaiting_staff: '⌛',
        escalated: '🔺',
        resolved: '✅',
        closed: '🔒'
      };

      const embed = new EmbedBuilder()
        .setColor(0x74B9FF)
        .setTitle('📊 Status Changed')
        .setDescription(`Ticket status has been changed to ${statusEmojis[newStatus as keyof typeof statusEmojis]} **${newStatus.replace('_', ' ').toUpperCase()}**.`)
        .addFields(
          { name: 'Changed by', value: `${interaction.user}`, inline: true }
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } else {
      await interaction.reply({
        content: '❌ Failed to change status.',
        ephemeral: true
      });
    }
  },

  async handleCreatePanel(interaction: CommandInteraction, ticketService: TicketService) {
    // This will be implemented in ticket-panel.ts
    await interaction.reply({
      content: '🚧 Panel creation feature coming soon!',
      ephemeral: true
    });
  },

  async handleConfig(interaction: CommandInteraction, ticketService: TicketService) {
    // This will be implemented in ticket-manage.ts
    await interaction.reply({
      content: '🚧 Configuration feature coming soon!',
      ephemeral: true
    });
  },

  async handleStats(interaction: CommandInteraction, ticketService: TicketService) {
    const period = interaction.options.get('period')?.value as string || 'all';
    
    await interaction.deferReply();
    
    const stats = await ticketService.getTicketStats(period as any);
    
    const embed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle('📊 Ticket Statistics')
      .setDescription(`Statistics for: **${period === 'all' ? 'All Time' : period}**`)
      .addFields(
        { name: '📋 Total Tickets', value: stats.total.toString(), inline: true },
        { name: '🟢 Open', value: stats.open.toString(), inline: true },
        { name: '🔒 Closed', value: stats.closed.toString(), inline: true },
        { name: '✅ Resolved', value: stats.resolved.toString(), inline: true },
        { name: '🔺 Escalated', value: stats.escalated.toString(), inline: true },
        { name: '⚡ Avg Response', value: TicketUtils.formatDuration(stats.averageResponseTime), inline: true },
        { name: '🏁 Avg Resolution', value: TicketUtils.formatDuration(stats.averageResolutionTime), inline: true },
        { name: '⚠️ SLA Breaches', value: stats.slaBreaches.toString(), inline: true },
        { name: '⭐ Satisfaction', value: `${stats.satisfactionRating.toFixed(1)}/5.0`, inline: true }
      )
      .setFooter({ text: 'Lokus Ticket System' })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },

  async handleListTickets(interaction: CommandInteraction, ticketService: TicketService) {
    const filter = interaction.options.get('filter')?.value as string || 'all';
    const user = interaction.options.getUser('user');
    
    await interaction.deferReply({ ephemeral: true });
    
    const tickets = await ticketService.getTickets(filter as any, user?.id);
    
    if (tickets.length === 0) {
      await interaction.editReply({
        content: '📭 No tickets found matching your criteria.'
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle('🎫 Ticket List')
      .setDescription(`Found ${tickets.length} tickets`)
      .setTimestamp();

    // Show first 10 tickets
    const displayTickets = tickets.slice(0, 10);
    
    for (const ticket of displayTickets) {
      const user = await interaction.client.users.fetch(ticket.userId).catch(() => null);
      const channel = interaction.guild!.channels.cache.get(ticket.channelId);
      
      embed.addFields({
        name: `#${ticket.id.slice(-8)} | ${ticket.type.toUpperCase()}`,
        value: `**${ticket.title}**\nUser: ${user?.tag || 'Unknown'}\nStatus: ${ticket.status}\nPriority: ${ticket.priority}\nChannel: ${channel ? `<#${channel.id}>` : 'Deleted'}\nCreated: <t:${Math.floor(new Date(ticket.createdAt).getTime() / 1000)}:R>`,
        inline: false
      });
    }

    if (tickets.length > 10) {
      embed.setFooter({ text: `Showing 10 of ${tickets.length} tickets` });
    }

    await interaction.editReply({ embeds: [embed] });
  },

  async handleArchiveTickets(interaction: CommandInteraction, ticketService: TicketService) {
    const days = interaction.options.getInteger('days') || 30;
    
    await interaction.deferReply({ ephemeral: true });
    
    const archivedCount = await ticketService.archiveOldTickets(days);
    
    const embed = new EmbedBuilder()
      .setColor(0x00D166)
      .setTitle('📦 Tickets Archived')
      .setDescription(`Successfully archived ${archivedCount} tickets that were closed more than ${days} days ago.`)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },

  async handleExportTickets(interaction: CommandInteraction, ticketService: TicketService) {
    const format = interaction.options.get('format')?.value as string || 'json';
    
    await interaction.deferReply({ ephemeral: true });
    
    const exportFile = await ticketService.exportTickets(format as 'json' | 'csv');
    
    if (exportFile) {
      await interaction.editReply({
        content: `✅ Ticket data exported successfully in ${format.toUpperCase()} format!`,
        files: [exportFile]
      });
    } else {
      await interaction.editReply({
        content: '❌ Failed to export ticket data.'
      });
    }
  },

  cooldown: 3,
} as Command;