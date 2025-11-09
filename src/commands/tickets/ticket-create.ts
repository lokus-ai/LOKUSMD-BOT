import { 
  ModalSubmitInteraction, 
  EmbedBuilder, 
  ActionRowBuilder, 
  ButtonBuilder, 
  ButtonStyle, 
  ChannelType, 
  PermissionFlagsBits,
  CategoryChannel,
  TextChannel
} from 'discord.js';
import { TicketService } from '../../services/ticketService';
import { TicketUtils } from '../../utils/ticketUtils';
import { TicketData, TicketCategory } from '../../types';
import { v4 as uuidv4 } from 'uuid';
import logger from '../../utils/logger';

export class TicketCreator {
  private ticketService: TicketService;

  constructor(ticketService: TicketService) {
    this.ticketService = ticketService;
  }

  /**
   * Handle ticket creation from modal submission
   */
  async handleModalSubmission(interaction: ModalSubmitInteraction): Promise<void> {
    if (!interaction.guild || !interaction.member) {
      await interaction.reply({
        content: '❌ This action can only be performed in a server.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      // Parse modal data
      const customId = interaction.customId; // Format: ticket_create_{category}_{priority}
      const parts = customId.split('_');
      const category = parts[2];
      const priority = parts[3] || 'medium';

      const title = interaction.fields.getTextInputValue('ticket_title');
      const description = interaction.fields.getTextInputValue('ticket_description');
      const reproduction = interaction.fields.getTextInputValue('ticket_reproduction') || '';
      const additional = interaction.fields.getTextInputValue('ticket_additional') || '';

      // Check rate limits and user limits
      const canCreate = await this.checkCreationLimits(interaction.user.id);
      if (!canCreate.allowed) {
        await interaction.editReply({
          content: `❌ ${canCreate.reason}`
        });
        return;
      }

      // Create the ticket
      const ticketData = await this.createTicketData({
        userId: interaction.user.id,
        category,
        priority: priority as any,
        title,
        description,
        reproduction,
        additional
      });

      // Create ticket channel and setup
      const ticketChannel = await this.createTicketChannel(
        interaction.guild,
        ticketData,
        interaction.user.id
      );

      if (!ticketChannel) {
        await interaction.editReply({
          content: '❌ Failed to create ticket channel. Please contact an administrator.'
        });
        return;
      }

      // Save ticket to database
      await this.ticketService.createTicket(ticketData);

      // Send ticket embed in channel
      await this.sendTicketEmbed(ticketChannel, ticketData, interaction);

      // Send success message
      const successEmbed = new EmbedBuilder()
        .setColor(0x00D166)
        .setTitle('✅ Ticket Created Successfully')
        .setDescription(`Your ticket has been created: ${ticketChannel}`)
        .addFields(
          { name: 'Ticket ID', value: `#${ticketData.id.slice(-8)}`, inline: true },
          { name: 'Category', value: category.toUpperCase(), inline: true },
          { name: 'Priority', value: priority.toUpperCase(), inline: true }
        )
        .setFooter({ text: 'A staff member will assist you shortly.' })
        .setTimestamp();

      await interaction.editReply({ embeds: [successEmbed] });

      // Notify staff
      await this.notifyStaff(interaction.guild, ticketData, ticketChannel);

      // Log activity
      await this.ticketService.logActivity(
        ticketData.id,
        interaction.user.id,
        'created',
        `Ticket created: ${title}`,
        { category, priority }
      );

    } catch (error) {
      logger.error('Error creating ticket:', error);
      
      const errorEmbed = new EmbedBuilder()
        .setColor(0xFF4757)
        .setTitle('❌ Error Creating Ticket')
        .setDescription('An error occurred while creating your ticket. Please try again or contact an administrator.')
        .setTimestamp();

      await interaction.editReply({ embeds: [errorEmbed] });
    }
  }

  /**
   * Handle button-based ticket creation
   */
  async handleButtonCreation(interaction: any, category: string): Promise<void> {
    const config = await this.ticketService.getTicketConfig();
    const categoryConfig = config.categories.find(c => c.id === category);

    if (!categoryConfig) {
      await interaction.reply({
        content: '❌ Invalid ticket category.',
        ephemeral: true
      });
      return;
    }

    // Check creation limits
    const canCreate = await this.checkCreationLimits(interaction.user.id);
    if (!canCreate.allowed) {
      await interaction.reply({
        content: `❌ ${canCreate.reason}`,
        ephemeral: true
      });
      return;
    }

    // Create modal with category-specific questions
    const modal = TicketUtils.createTicketModal(categoryConfig);
    await interaction.showModal(modal);
  }

  /**
   * Create ticket data object
   */
  private async createTicketData(params: {
    userId: string;
    category: string;
    priority: 'low' | 'medium' | 'high' | 'critical';
    title: string;
    description: string;
    reproduction?: string;
    additional?: string;
  }): Promise<TicketData> {
    const ticketId = uuidv4();
    const now = new Date();

    return {
      id: ticketId,
      userId: params.userId,
      channelId: '', // Will be set after channel creation
      categoryId: params.category,
      type: params.category as any,
      status: 'open',
      priority: params.priority,
      title: params.title,
      description: this.formatTicketDescription(params),
      createdAt: now,
      lastActivity: now,
      tags: [],
      assignedTo: undefined,
      claimedBy: undefined,
      closedAt: undefined,
      resolvedAt: undefined,
      escalatedReason: undefined,
      slaBreachTime: undefined,
      transcriptUrl: undefined,
      rating: undefined,
      feedbackNote: undefined
    };
  }

  /**
   * Format ticket description with all provided information
   */
  private formatTicketDescription(params: {
    description: string;
    reproduction?: string;
    additional?: string;
  }): string {
    let formatted = params.description;

    if (params.reproduction) {
      formatted += `\n\n**Steps to Reproduce:**\n${params.reproduction}`;
    }

    if (params.additional) {
      formatted += `\n\n**Additional Information:**\n${params.additional}`;
    }

    return formatted;
  }

  /**
   * Create ticket channel with proper permissions
   */
  private async createTicketChannel(
    guild: any,
    ticketData: TicketData,
    userId: string
  ): Promise<TextChannel | null> {
    try {
      const config = await this.ticketService.getTicketConfig();
      
      // Get or create ticket category
      let category: CategoryChannel | undefined;
      
      if (config.ticketCategoryId) {
        category = guild.channels.cache.get(config.ticketCategoryId) as CategoryChannel;
      }

      if (!category) {
        category = await guild.channels.create({
          name: '🎫 Support Tickets',
          type: ChannelType.GuildCategory,
          position: 0
        });
        
        // Update config with new category
        config.ticketCategoryId = category.id;
        await this.ticketService.updateTicketConfig(config);
      }

      // Generate channel name
      const channelName = `ticket-${ticketData.id.slice(-8).toLowerCase()}`;

      // Create ticket channel
      const channel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: category,
        topic: `${ticketData.type.toUpperCase()} | ${ticketData.title} | ${ticketData.priority.toUpperCase()}`,
        permissionOverwrites: [
          // Hide from everyone
          {
            id: guild.roles.everyone.id,
            deny: [PermissionFlagsBits.ViewChannel]
          },
          // Allow ticket creator
          {
            id: userId,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
              PermissionFlagsBits.AttachFiles,
              PermissionFlagsBits.EmbedLinks
            ]
          },
          // Allow bot
          {
            id: guild.client.user.id,
            allow: [
              PermissionFlagsBits.ViewChannel,
              PermissionFlagsBits.SendMessages,
              PermissionFlagsBits.ReadMessageHistory,
              PermissionFlagsBits.ManageMessages,
              PermissionFlagsBits.AttachFiles,
              PermissionFlagsBits.EmbedLinks,
              PermissionFlagsBits.ManageChannels
            ]
          }
        ]
      });

      // Add staff roles
      for (const roleId of config.staffRoles) {
        const role = guild.roles.cache.get(roleId);
        if (role) {
          await channel.permissionOverwrites.create(role, {
            ViewChannel: true,
            SendMessages: true,
            ReadMessageHistory: true,
            AttachFiles: true,
            EmbedLinks: true
          });
        }
      }

      // Update ticket data with channel ID
      ticketData.channelId = channel.id;

      return channel;

    } catch (error) {
      logger.error('Error creating ticket channel:', error);
      return null;
    }
  }

  /**
   * Send ticket embed with controls in the channel
   */
  private async sendTicketEmbed(
    channel: TextChannel,
    ticketData: TicketData,
    interaction: ModalSubmitInteraction
  ): Promise<void> {
    const config = await this.ticketService.getTicketConfig();
    const categoryConfig = config.categories.find(c => c.id === ticketData.categoryId);

    const priorityEmojis = {
      low: '🟢',
      medium: '🟡',
      high: '🟠',
      critical: '🔴'
    };

    const typeEmojis = {
      bug: '🐛',
      feature: '💡',
      support: '🛠️',
      billing: '💳',
      other: '❓'
    };

    const embed = new EmbedBuilder()
      .setColor(TicketUtils.getPriorityColor(ticketData.priority))
      .setTitle(`${typeEmojis[ticketData.type]} ${ticketData.title}`)
      .setDescription(ticketData.description)
      .addFields(
        { 
          name: '📋 Ticket Info', 
          value: [
            `**ID:** #${ticketData.id.slice(-8)}`,
            `**Type:** ${ticketData.type.toUpperCase()}`,
            `**Priority:** ${priorityEmojis[ticketData.priority]} ${ticketData.priority.toUpperCase()}`,
            `**Status:** 🟢 OPEN`,
            `**Created:** <t:${Math.floor(ticketData.createdAt.getTime() / 1000)}:F>`
          ].join('\n'),
          inline: true 
        },
        { 
          name: '👤 User Info', 
          value: [
            `**User:** ${interaction.user}`,
            `**ID:** ${interaction.user.id}`,
            `**Account Age:** <t:${Math.floor(interaction.user.createdTimestamp / 1000)}:R>`
          ].join('\n'),
          inline: true 
        }
      );

    // Add SLA information if enabled
    if (config.sla.enabled) {
      const slaTime = config.sla.responseTimeMinutes[ticketData.priority];
      const slaDeadline = new Date(ticketData.createdAt.getTime() + (slaTime * 60 * 1000));
      
      embed.addFields({
        name: '⏰ SLA Response Time',
        value: `**Target:** ${slaTime} minutes\n**Deadline:** <t:${Math.floor(slaDeadline.getTime() / 1000)}:R>`,
        inline: false
      });
    }

    // Control buttons
    const actionRow = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId(`ticket_claim_${ticketData.id}`)
          .setLabel('🙋‍♂️ Claim')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId(`ticket_priority_${ticketData.id}`)
          .setLabel('⚡ Priority')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`ticket_close_${ticketData.id}`)
          .setLabel('🔒 Close')
          .setStyle(ButtonStyle.Danger)
      );

    // Welcome message
    const welcomeMessage = categoryConfig?.description || 
      'Welcome to your support ticket! A staff member will be with you shortly.';

    await channel.send({
      content: `${interaction.user} ${welcomeMessage}`,
      embeds: [embed],
      components: [actionRow]
    });

    // Add helpful information based on ticket type
    await this.sendTicketTypeInfo(channel, ticketData.type);
  }

  /**
   * Send type-specific helpful information
   */
  private async sendTicketTypeInfo(channel: TextChannel, type: string): Promise<void> {
    let infoEmbed: EmbedBuilder | null = null;

    switch (type) {
      case 'bug':
        infoEmbed = new EmbedBuilder()
          .setColor(0xFF4757)
          .setTitle('🐛 Bug Report Guidelines')
          .setDescription('To help us resolve your bug report quickly, please make sure you\'ve provided:')
          .addFields(
            { name: '1. Clear Description', value: 'What exactly happened vs. what you expected', inline: false },
            { name: '2. Reproduction Steps', value: 'Step-by-step instructions to reproduce the issue', inline: false },
            { name: '3. Environment Details', value: 'OS, browser, version, etc.', inline: false },
            { name: '4. Screenshots/Videos', value: 'Visual evidence if applicable', inline: false }
          )
          .setFooter({ text: 'Providing detailed information helps us fix bugs faster!' });
        break;

      case 'feature':
        infoEmbed = new EmbedBuilder()
          .setColor(0x74B9FF)
          .setTitle('💡 Feature Request Guidelines')
          .setDescription('Thank you for your feature suggestion! To help us evaluate it:')
          .addFields(
            { name: '1. Use Case', value: 'Describe the problem this feature would solve', inline: false },
            { name: '2. Proposed Solution', value: 'How would you like this feature to work?', inline: false },
            { name: '3. Alternatives', value: 'What workarounds are you currently using?', inline: false },
            { name: '4. Impact', value: 'Who would benefit from this feature?', inline: false }
          )
          .setFooter({ text: 'We review all feature requests and consider user feedback!' });
        break;

      case 'support':
        infoEmbed = new EmbedBuilder()
          .setColor(0x00CEC9)
          .setTitle('🛠️ Technical Support Guidelines')
          .setDescription('We\'re here to help! For faster support:')
          .addFields(
            { name: '1. Describe the Issue', value: 'What are you trying to do and what\'s happening?', inline: false },
            { name: '2. Share Error Messages', value: 'Include any error messages or codes you\'re seeing', inline: false },
            { name: '3. Provide Context', value: 'When did this start? What changed recently?', inline: false },
            { name: '4. Include Screenshots', value: 'Visual aids help us understand the problem', inline: false }
          )
          .setFooter({ text: 'Our support team will assist you as soon as possible!' });
        break;

      case 'billing':
        infoEmbed = new EmbedBuilder()
          .setColor(0xFDCB6E)
          .setTitle('💳 Billing Support Guidelines')
          .setDescription('For billing inquiries, please provide:')
          .addFields(
            { name: '1. Account Information', value: 'Your account email or user ID', inline: false },
            { name: '2. Transaction Details', value: 'Order ID, date, or amount if applicable', inline: false },
            { name: '3. Issue Description', value: 'What billing issue are you experiencing?', inline: false },
            { name: '⚠️ Security Note', value: 'Never share payment card details or passwords', inline: false }
          )
          .setFooter({ text: 'We take your privacy and security seriously!' });
        break;
    }

    if (infoEmbed) {
      await channel.send({ embeds: [infoEmbed] });
    }
  }

  /**
   * Check if user can create a ticket
   */
  private async checkCreationLimits(userId: string): Promise<{ allowed: boolean; reason?: string }> {
    const config = await this.ticketService.getTicketConfig();
    
    // Check user's open ticket count
    const openTicketCount = await this.ticketService.getUserOpenTicketCount(userId);
    
    if (openTicketCount >= config.maxTicketsPerUser) {
      return {
        allowed: false,
        reason: `You have reached the maximum number of open tickets (${config.maxTicketsPerUser}). Please close an existing ticket before creating a new one.`
      };
    }

    // Check rate limiting (if implemented)
    // This could be expanded to include time-based rate limiting

    return { allowed: true };
  }

  /**
   * Notify staff of new ticket
   */
  private async notifyStaff(guild: any, ticketData: TicketData, channel: TextChannel): Promise<void> {
    try {
      const config = await this.ticketService.getTicketConfig();
      
      if (!config.logChannelId) return;

      const logChannel = guild.channels.cache.get(config.logChannelId);
      if (!logChannel || !logChannel.isTextBased()) return;

      const user = await guild.client.users.fetch(ticketData.userId);
      
      const notificationEmbed = new EmbedBuilder()
        .setColor(0xFFC107)
        .setTitle('🆕 New Ticket Created')
        .setDescription(`A new ${ticketData.type} ticket has been created.`)
        .addFields(
          { name: 'Ticket ID', value: `#${ticketData.id.slice(-8)}`, inline: true },
          { name: 'User', value: `${user.tag} (${user.id})`, inline: true },
          { name: 'Priority', value: ticketData.priority.toUpperCase(), inline: true },
          { name: 'Channel', value: `${channel}`, inline: true },
          { name: 'Title', value: ticketData.title, inline: false }
        )
        .setThumbnail(user.displayAvatarURL())
        .setTimestamp();

      // Mention staff roles if high/critical priority
      let content = '';
      if (['high', 'critical'].includes(ticketData.priority)) {
        const mentions = config.staffRoles
          .map(roleId => `<@&${roleId}>`)
          .join(' ');
        content = `${mentions} High priority ticket needs attention!`;
      }

      await logChannel.send({
        content,
        embeds: [notificationEmbed]
      });

    } catch (error) {
      logger.error('Error notifying staff of new ticket:', error);
    }
  }
}