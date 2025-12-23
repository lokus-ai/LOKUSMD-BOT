/**
 * Enhanced Ticket Management Commands
 * Provides comprehensive staff management tools for tickets
 */

import {
  SlashCommandBuilder,
  CommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  ChannelType,
  GuildMember
} from 'discord.js';
import { TicketService } from '../../services/ticketService';
import { TicketUtils } from '../../utils/ticketUtils';
import logger from '../../utils/logger';

export const data = new SlashCommandBuilder()
  .setName('ticket-manage')
  .setDescription('Staff ticket management commands')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
  .addSubcommand(subcommand =>
    subcommand
      .setName('assign')
      .setDescription('Assign ticket to a staff member')
      .addUserOption(option =>
        option
          .setName('user')
          .setDescription('Staff member to assign')
          .setRequired(true)
      )
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('priority')
      .setDescription('Change ticket priority')
      .addStringOption(option =>
        option
          .setName('level')
          .setDescription('Priority level')
          .setRequired(true)
          .addChoices(
            { name: '🟢 Low', value: 'low' },
            { name: '🟡 Medium', value: 'medium' },
            { name: '🟠 High', value: 'high' },
            { name: '🔴 Critical', value: 'critical' }
          )
      )
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('close')
      .setDescription('Close ticket with reason')
      .addStringOption(option =>
        option
          .setName('reason')
          .setDescription('Closure reason')
          .setRequired(true)
      )
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('escalate')
      .setDescription('Escalate ticket to higher priority')
      .addStringOption(option =>
        option
          .setName('reason')
          .setDescription('Escalation reason')
          .setRequired(true)
      )
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('merge')
      .setDescription('Merge duplicate ticket into another')
      .addChannelOption(option =>
        option
          .setName('target')
          .setDescription('Target ticket channel to merge into')
          .setRequired(true)
          .addChannelTypes(ChannelType.GuildText)
      )
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('status')
      .setDescription('Change ticket status')
      .addStringOption(option =>
        option
          .setName('status')
          .setDescription('New status')
          .setRequired(true)
          .addChoices(
            { name: 'Open', value: 'open' },
            { name: 'Awaiting User', value: 'awaiting_user' },
            { name: 'Awaiting Staff', value: 'awaiting_staff' },
            { name: 'Escalated', value: 'escalated' },
            { name: 'Resolved', value: 'resolved' }
          )
      )
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('add-user')
      .setDescription('Add user to ticket')
      .addUserOption(option =>
        option
          .setName('user')
          .setDescription('User to add')
          .setRequired(true)
      )
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('remove-user')
      .setDescription('Remove user from ticket')
      .addUserOption(option =>
        option
          .setName('user')
          .setDescription('User to remove')
          .setRequired(true)
      )
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('note')
      .setDescription('Add internal staff note to ticket')
      .addStringOption(option =>
        option
          .setName('content')
          .setDescription('Note content')
          .setRequired(true)
      )
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('claim')
      .setDescription('Claim this ticket')
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('transcript')
      .setDescription('Generate ticket transcript')
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('workload')
      .setDescription('View staff workload report')
  )
  .addSubcommand(subcommand =>
    subcommand
      .setName('stats')
      .setDescription('View ticket statistics')
      .addStringOption(option =>
        option
          .setName('period')
          .setDescription('Time period')
          .addChoices(
            { name: 'Today', value: 'today' },
            { name: 'This Week', value: 'week' },
            { name: 'This Month', value: 'month' },
            { name: 'All Time', value: 'all' }
          )
      )
  );

export async function execute(interaction: CommandInteraction): Promise<void> {
  if (!interaction.guild || !interaction.member) {
    await interaction.reply({
      content: '❌ This command can only be used in a server.',
      ephemeral: true
    });
    return;
  }

  // Check if user is staff
  const member = interaction.member as GuildMember;
  if (!TicketUtils.isStaffMember(member)) {
    await interaction.reply({
      content: '❌ You do not have permission to manage tickets.',
      ephemeral: true
    });
    return;
  }

  const ticketService = new TicketService(interaction.guild);
  await ticketService.initialize();

  const subcommand = interaction.options.data[0].name;

  try {
    switch (subcommand) {
      case 'assign':
        await handleAssign(interaction, ticketService);
        break;
      case 'priority':
        await handlePriority(interaction, ticketService);
        break;
      case 'close':
        await handleClose(interaction, ticketService);
        break;
      case 'escalate':
        await handleEscalate(interaction, ticketService);
        break;
      case 'merge':
        await handleMerge(interaction, ticketService);
        break;
      case 'status':
        await handleStatus(interaction, ticketService);
        break;
      case 'add-user':
        await handleAddUser(interaction, ticketService);
        break;
      case 'remove-user':
        await handleRemoveUser(interaction, ticketService);
        break;
      case 'note':
        await handleNote(interaction, ticketService);
        break;
      case 'claim':
        await handleClaim(interaction, ticketService);
        break;
      case 'transcript':
        await handleTranscript(interaction, ticketService);
        break;
      case 'workload':
        await handleWorkload(interaction, ticketService);
        break;
      case 'stats':
        await handleStats(interaction, ticketService);
        break;
      default:
        await interaction.reply({
          content: '❌ Unknown subcommand.',
          ephemeral: true
        });
    }
  } catch (error) {
    logger.error('Error in ticket-manage command:', error);
    await interaction.reply({
      content: '❌ An error occurred while processing your request.',
      ephemeral: true
    }).catch(() => {});
  }
}

async function handleAssign(interaction: CommandInteraction, service: TicketService): Promise<void> {
  if (!TicketUtils.isTicketChannel(interaction.channel)) {
    await interaction.reply({
      content: '❌ This command must be used in a ticket channel.',
      ephemeral: true
    });
    return;
  }

  const user = interaction.options.getUser('user', true);

  await interaction.deferReply();

  const success = await service.assignTicket(
    interaction.channel!.id,
    user.id,
    interaction.user.id
  );

  if (success) {
    const embed = new EmbedBuilder()
      .setColor(0x00D166)
      .setDescription(`✅ Ticket assigned to ${user}`)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } else {
    await interaction.editReply({ content: '❌ Failed to assign ticket.' });
  }
}

async function handlePriority(interaction: CommandInteraction, service: TicketService): Promise<void> {
  if (!TicketUtils.isTicketChannel(interaction.channel)) {
    await interaction.reply({
      content: '❌ This command must be used in a ticket channel.',
      ephemeral: true
    });
    return;
  }

  const level = interaction.options.getString('level', true) as 'low' | 'medium' | 'high' | 'critical';

  await interaction.deferReply();

  const success = await service.changePriority(
    interaction.channel!.id,
    level,
    interaction.user.id
  );

  if (success) {
    const emoji = TicketUtils.getPriorityEmoji(level);
    const embed = new EmbedBuilder()
      .setColor(TicketUtils.getPriorityColor(level))
      .setDescription(`${emoji} Priority changed to **${level.toUpperCase()}**`)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } else {
    await interaction.editReply({ content: '❌ Failed to change priority.' });
  }
}

async function handleClose(interaction: CommandInteraction, service: TicketService): Promise<void> {
  if (!TicketUtils.isTicketChannel(interaction.channel)) {
    await interaction.reply({
      content: '❌ This command must be used in a ticket channel.',
      ephemeral: true
    });
    return;
  }

  const reason = interaction.options.getString('reason', true);

  await interaction.deferReply();

  const success = await service.closeTicket(
    interaction.channel!.id,
    interaction.user.id,
    reason
  );

  if (success) {
    const embed = new EmbedBuilder()
      .setColor(0x808080)
      .setTitle('🔒 Ticket Closed')
      .setDescription(`This ticket has been closed by ${interaction.user}`)
      .addFields({ name: 'Reason', value: reason })
      .setFooter({ text: 'This channel will be archived shortly' })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } else {
    await interaction.editReply({ content: '❌ Failed to close ticket.' });
  }
}

async function handleEscalate(interaction: CommandInteraction, service: TicketService): Promise<void> {
  if (!TicketUtils.isTicketChannel(interaction.channel)) {
    await interaction.reply({
      content: '❌ This command must be used in a ticket channel.',
      ephemeral: true
    });
    return;
  }

  const reason = interaction.options.getString('reason', true);

  await interaction.deferReply();

  const success = await service.escalateTicket(
    interaction.channel!.id,
    interaction.user.id,
    reason
  );

  if (success) {
    const embed = new EmbedBuilder()
      .setColor(0xFF4757)
      .setTitle('🔺 Ticket Escalated')
      .setDescription('This ticket has been escalated to a higher priority')
      .addFields({ name: 'Reason', value: reason })
      .setFooter({ text: 'Management has been notified' })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } else {
    await interaction.editReply({ content: '❌ Failed to escalate ticket (may already be at max priority).' });
  }
}

async function handleMerge(interaction: CommandInteraction, service: TicketService): Promise<void> {
  if (!TicketUtils.isTicketChannel(interaction.channel)) {
    await interaction.reply({
      content: '❌ This command must be used in a ticket channel.',
      ephemeral: true
    });
    return;
  }

  const targetChannel = interaction.options.getChannel('target', true);

  if (!TicketUtils.isTicketChannel(targetChannel)) {
    await interaction.reply({
      content: '❌ Target channel is not a ticket channel.',
      ephemeral: true
    });
    return;
  }

  await interaction.deferReply();

  const success = await service.mergeTickets(
    interaction.channel!.id,
    targetChannel.id,
    interaction.user.id
  );

  if (success) {
    const embed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setDescription(`✅ Ticket merged into ${targetChannel}`)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } else {
    await interaction.editReply({ content: '❌ Failed to merge tickets.' });
  }
}

async function handleStatus(interaction: CommandInteraction, service: TicketService): Promise<void> {
  if (!TicketUtils.isTicketChannel(interaction.channel)) {
    await interaction.reply({
      content: '❌ This command must be used in a ticket channel.',
      ephemeral: true
    });
    return;
  }

  const status = interaction.options.getString('status', true) as any;

  await interaction.deferReply();

  const success = await service.changeStatus(
    interaction.channel!.id,
    status,
    interaction.user.id
  );

  if (success) {
    const emoji = TicketUtils.getStatusEmoji(status);
    const embed = new EmbedBuilder()
      .setColor(TicketUtils.getStatusColor(status))
      .setDescription(`${emoji} Status changed to **${status.replace('_', ' ').toUpperCase()}**`)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } else {
    await interaction.editReply({ content: '❌ Failed to change status.' });
  }
}

async function handleAddUser(interaction: CommandInteraction, service: TicketService): Promise<void> {
  if (!TicketUtils.isTicketChannel(interaction.channel)) {
    await interaction.reply({
      content: '❌ This command must be used in a ticket channel.',
      ephemeral: true
    });
    return;
  }

  const user = interaction.options.getUser('user', true);

  await interaction.deferReply();

  const success = await service.addUserToTicket(
    interaction.channel!.id,
    user.id,
    interaction.user.id
  );

  if (success) {
    const embed = new EmbedBuilder()
      .setColor(0x00D166)
      .setDescription(`✅ ${user} added to ticket`)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } else {
    await interaction.editReply({ content: '❌ Failed to add user.' });
  }
}

async function handleRemoveUser(interaction: CommandInteraction, service: TicketService): Promise<void> {
  if (!TicketUtils.isTicketChannel(interaction.channel)) {
    await interaction.reply({
      content: '❌ This command must be used in a ticket channel.',
      ephemeral: true
    });
    return;
  }

  const user = interaction.options.getUser('user', true);

  await interaction.deferReply();

  const success = await service.removeUserFromTicket(
    interaction.channel!.id,
    user.id,
    interaction.user.id
  );

  if (success) {
    const embed = new EmbedBuilder()
      .setColor(0xFF4757)
      .setDescription(`✅ ${user} removed from ticket`)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } else {
    await interaction.editReply({ content: '❌ Failed to remove user.' });
  }
}

async function handleNote(interaction: CommandInteraction, service: TicketService): Promise<void> {
  if (!TicketUtils.isTicketChannel(interaction.channel)) {
    await interaction.reply({
      content: '❌ This command must be used in a ticket channel.',
      ephemeral: true
    });
    return;
  }

  const content = interaction.options.getString('content', true);

  await interaction.deferReply({ ephemeral: true });

  const success = await service.addNote(
    interaction.channel!.id,
    interaction.user.id,
    content
  );

  if (success) {
    await interaction.editReply({ content: '✅ Internal note added.' });
  } else {
    await interaction.editReply({ content: '❌ Failed to add note.' });
  }
}

async function handleClaim(interaction: CommandInteraction, service: TicketService): Promise<void> {
  if (!TicketUtils.isTicketChannel(interaction.channel)) {
    await interaction.reply({
      content: '❌ This command must be used in a ticket channel.',
      ephemeral: true
    });
    return;
  }

  await interaction.deferReply();

  const success = await service.claimTicket(
    interaction.channel!.id,
    interaction.user.id
  );

  if (success) {
    const embed = new EmbedBuilder()
      .setColor(0x00D166)
      .setDescription(`✅ Ticket claimed by ${interaction.user}`)
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  } else {
    await interaction.editReply({ content: '❌ Failed to claim ticket (may already be claimed).' });
  }
}

async function handleTranscript(interaction: CommandInteraction, service: TicketService): Promise<void> {
  if (!TicketUtils.isTicketChannel(interaction.channel)) {
    await interaction.reply({
      content: '❌ This command must be used in a ticket channel.',
      ephemeral: true
    });
    return;
  }

  await interaction.deferReply({ ephemeral: true });

  const transcript = await service.generateTranscript(interaction.channel!.id);

  if (transcript) {
    await interaction.editReply({
      content: '📋 Ticket transcript generated:',
      files: [transcript]
    });
  } else {
    await interaction.editReply({ content: '❌ Failed to generate transcript.' });
  }
}

async function handleWorkload(interaction: CommandInteraction, service: TicketService): Promise<void> {
  await interaction.deferReply({ ephemeral: true });

  const report = await service.getWorkloadReport();

  if (!report) {
    await interaction.editReply({ content: '❌ Failed to generate workload report.' });
    return;
  }

  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle('📊 Staff Workload Report')
    .setDescription('Current ticket distribution across staff members')
    .addFields(
      {
        name: '📈 Overview',
        value: [
          `**Total Staff:** ${report.totalStaff}`,
          `**Active Staff:** ${report.activeStaff}`,
          `**Average Load:** ${report.averageLoad.toFixed(1)} tickets/staff`,
          `**Max Load:** ${report.maxLoad} tickets`,
          `**Min Load:** ${report.minLoad} tickets`
        ].join('\n'),
        inline: false
      }
    );

  if (report.staffBreakdown.length > 0) {
    const breakdown = report.staffBreakdown
      .slice(0, 10)
      .map((staff: any) => `<@${staff.userId}>: ${staff.activeTickets} active`)
      .join('\n');

    embed.addFields({
      name: '👥 Staff Breakdown',
      value: breakdown || 'No data',
      inline: false
    });
  }

  embed.setFooter({ text: 'Updated in real-time' });
  embed.setTimestamp();

  await interaction.editReply({ embeds: [embed] });
}

async function handleStats(interaction: CommandInteraction, service: TicketService): Promise<void> {
  await interaction.deferReply({ ephemeral: true });

  const period = (interaction.options.getString('period') || 'all') as any;
  const stats = await service.getTicketStats(period);

  const periodName = period === 'all' ? 'All Time' :
                      period === 'week' ? 'This Week' :
                      period === 'month' ? 'This Month' : 'Today';

  const embed = new EmbedBuilder()
    .setColor(0x5865F2)
    .setTitle(`📊 Ticket Statistics - ${periodName}`)
    .setDescription('Comprehensive ticket analytics')
    .addFields(
      {
        name: '📈 Ticket Counts',
        value: [
          `**Total:** ${stats.total}`,
          `**Open:** ${stats.open}`,
          `**Closed:** ${stats.closed}`,
          `**Resolved:** ${stats.resolved}`,
          `**Escalated:** ${stats.escalated}`
        ].join('\n'),
        inline: true
      },
      {
        name: '⚡ Performance',
        value: [
          `**Avg Response:** ${TicketUtils.formatDuration(stats.averageResponseTime)}`,
          `**Avg Resolution:** ${TicketUtils.formatDuration(stats.averageResolutionTime)}`,
          `**SLA Breaches:** ${stats.slaBreaches}`,
          `**Satisfaction:** ${stats.satisfactionRating.toFixed(1)}/5.0`
        ].join('\n'),
        inline: true
      }
    )
    .setFooter({ text: `Statistics for ${periodName}` })
    .setTimestamp();

  await interaction.editReply({ embeds: [embed] });
}
