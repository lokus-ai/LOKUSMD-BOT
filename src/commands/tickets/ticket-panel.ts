import { 
  CommandInteraction, 
  EmbedBuilder, 
  ActionRowBuilder, 
  ButtonBuilder, 
  ButtonStyle, 
  StringSelectMenuBuilder, 
  StringSelectMenuOptionBuilder,
  ChannelType,
  TextChannel,
  CategoryChannel,
  PermissionFlagsBits
} from 'discord.js';
import { TicketService } from '../../services/ticketService';
import { TicketUtils } from '../../utils/ticketUtils';
import { TicketCategory } from '../../types';
import logger from '../../utils/logger';

export class TicketPanel {
  private ticketService: TicketService;

  constructor(ticketService: TicketService) {
    this.ticketService = ticketService;
  }

  /**
   * Create and setup a ticket panel in the specified channel
   */
  async createTicketPanel(
    interaction: CommandInteraction, 
    channelId?: string,
    panelType: 'basic' | 'advanced' | 'custom' = 'basic'
  ): Promise<void> {
    if (!interaction.guild) {
      await interaction.reply({
        content: '❌ This command can only be used in a server.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      // Get target channel (current channel if not specified)
      const targetChannel = channelId 
        ? interaction.guild.channels.cache.get(channelId) as TextChannel
        : interaction.channel as TextChannel;

      if (!targetChannel || !targetChannel.isTextBased()) {
        await interaction.editReply({
          content: '❌ Invalid channel. Please specify a text channel.'
        });
        return;
      }

      // Check permissions
      const botMember = interaction.guild.members.me!;
      const permissions = targetChannel.permissionsFor(botMember);
      
      if (!permissions?.has([
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks,
        PermissionFlagsBits.ViewChannel
      ])) {
        await interaction.editReply({
          content: '❌ I don\'t have sufficient permissions in that channel. Please ensure I can send messages, embed links, and view the channel.'
        });
        return;
      }

      // Get configuration
      const config = await this.ticketService.getTicketConfig();
      
      // Create panel based on type
      let panelMessage;
      switch (panelType) {
        case 'basic':
          panelMessage = await this.createBasicPanel(targetChannel, config.categories);
          break;
        case 'advanced':
          panelMessage = await this.createAdvancedPanel(targetChannel, config.categories);
          break;
        case 'custom':
          panelMessage = await this.createCustomPanel(targetChannel, config.categories);
          break;
      }

      if (panelMessage) {
        const successEmbed = new EmbedBuilder()
          .setColor(0x00D166)
          .setTitle('✅ Ticket Panel Created')
          .setDescription(`Successfully created a ${panelType} ticket panel in ${targetChannel}.`)
          .addFields(
            { name: 'Panel Type', value: panelType.charAt(0).toUpperCase() + panelType.slice(1), inline: true },
            { name: 'Channel', value: `${targetChannel}`, inline: true },
            { name: 'Categories', value: config.categories.length.toString(), inline: true }
          )
          .setFooter({ text: 'Users can now create tickets using this panel' })
          .setTimestamp();

        await interaction.editReply({ embeds: [successEmbed] });
      } else {
        throw new Error('Failed to create panel message');
      }

    } catch (error) {
      logger.error('Error creating ticket panel:', error);
      
      const errorEmbed = new EmbedBuilder()
        .setColor(0xFF4757)
        .setTitle('❌ Panel Creation Error')
        .setDescription('Failed to create the ticket panel. Please try again.')
        .setTimestamp();

      await interaction.editReply({ embeds: [errorEmbed] });
    }
  }

  /**
   * Create a basic ticket panel with simple buttons
   */
  private async createBasicPanel(
    channel: TextChannel, 
    categories: TicketCategory[]
  ): Promise<any> {
    const panelEmbed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle('🎫 Support Tickets')
      .setDescription([
        'Need help or want to report an issue? Create a support ticket below!',
        '',
        '**What to expect:**',
        '• Quick response from our support team',
        '• Professional assistance with your inquiry',
        '• Private channel for detailed discussion',
        '',
        '**Please choose the category that best describes your issue:**'
      ].join('\n'))
      .setFooter({ text: 'Click a button below to create a ticket • Lokus Support System' })
      .setTimestamp();

    // Create buttons for each category (max 5 per row)
    const buttons: ButtonBuilder[] = [];
    const defaultCategories = [
      { id: 'bug', name: '🐛 Bug Report', style: ButtonStyle.Danger },
      { id: 'feature', name: '💡 Feature Request', style: ButtonStyle.Primary },
      { id: 'support', name: '🛠️ Support', style: ButtonStyle.Secondary },
      { id: 'billing', name: '💳 Billing', style: ButtonStyle.Success },
      { id: 'other', name: '❓ Other', style: ButtonStyle.Secondary }
    ];

    // Use configured categories or default ones
    const categoriesToUse = categories.length > 0 ? categories : defaultCategories;

    for (const category of categoriesToUse.slice(0, 5)) {
      const button = new ButtonBuilder()
        .setCustomId(`create_ticket_${typeof category === 'string' ? category : category.id}`)
        .setLabel(typeof category === 'string' ? category : category.name)
        .setStyle(typeof category === 'string' ? ButtonStyle.Primary : 
                 category.name.includes('🐛') ? ButtonStyle.Danger :
                 category.name.includes('💡') ? ButtonStyle.Primary :
                 category.name.includes('💳') ? ButtonStyle.Success :
                 ButtonStyle.Secondary);

      buttons.push(button);
    }

    // Create action rows (max 5 buttons per row)
    const actionRows: ActionRowBuilder<ButtonBuilder>[] = [];
    for (let i = 0; i < buttons.length; i += 5) {
      const row = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(buttons.slice(i, i + 5));
      actionRows.push(row);
    }

    return await channel.send({
      embeds: [panelEmbed],
      components: actionRows
    });
  }

  /**
   * Create an advanced ticket panel with select menu and additional features
   */
  private async createAdvancedPanel(
    channel: TextChannel, 
    categories: TicketCategory[]
  ): Promise<any> {
    const panelEmbed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle('🎫 Advanced Support System')
      .setDescription([
        '**Professional Support at Your Service**',
        '',
        'Our dedicated support team is here to assist you with any questions, issues, or feedback you may have.',
        '',
        '**Support Categories:**'
      ].join('\n'))
      .addFields(
        {
          name: '🐛 Bug Reports',
          value: 'Found a bug? Help us squash it! Include detailed reproduction steps.',
          inline: true
        },
        {
          name: '💡 Feature Requests',
          value: 'Have an idea? Share it with us! We value your innovative suggestions.',
          inline: true
        },
        {
          name: '🛠️ Technical Support',
          value: 'Need technical help? Our experts are ready to assist you.',
          inline: true
        },
        {
          name: '💳 Billing Inquiries',
          value: 'Questions about billing, payments, or subscriptions? We\'re here to help.',
          inline: true
        },
        {
          name: '❓ General Questions',
          value: 'Any other questions or feedback? Don\'t hesitate to reach out.',
          inline: true
        },
        {
          name: '📊 Response Times',
          value: '• Critical: 30 minutes\n• High: 2 hours\n• Medium: 8 hours\n• Low: 24 hours',
          inline: true
        }
      )
      .setFooter({ text: 'Select a category below to create your ticket • Available 24/7' })
      .setThumbnail(channel.guild.iconURL())
      .setTimestamp();

    // Create select menu for categories
    const selectMenuOptions: StringSelectMenuOptionBuilder[] = [];
    
    const defaultOptions = [
      { label: 'Bug Report', value: 'bug', description: 'Report a bug or technical issue', emoji: '🐛' },
      { label: 'Feature Request', value: 'feature', description: 'Suggest a new feature or improvement', emoji: '💡' },
      { label: 'Technical Support', value: 'support', description: 'Get help with technical issues', emoji: '🛠️' },
      { label: 'Billing Support', value: 'billing', description: 'Questions about billing and payments', emoji: '💳' },
      { label: 'General Question', value: 'other', description: 'Other questions or feedback', emoji: '❓' }
    ];

    // Use configured categories or default ones
    const optionsToUse = categories.length > 0 ? categories : defaultOptions;

    for (const option of optionsToUse.slice(0, 25)) { // Discord limit
      const menuOption = new StringSelectMenuOptionBuilder()
        .setLabel(typeof option === 'string' ? option : option.label || option.name)
        .setValue(typeof option === 'string' ? option : option.value || option.id)
        .setDescription(typeof option === 'string' ? `Create a ${option} ticket` : option.description);

      if (typeof option !== 'string' && option.emoji) {
        menuOption.setEmoji(option.emoji);
      }

      selectMenuOptions.push(menuOption);
    }

    const selectMenu = new StringSelectMenuBuilder()
      .setCustomId('ticket_category_select')
      .setPlaceholder('🎫 Select a ticket category...')
      .addOptions(selectMenuOptions);

    const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>()
      .addComponents(selectMenu);

    // Quick action buttons
    const quickActionRow = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('ticket_status_check')
          .setLabel('📊 Check Ticket Status')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('ticket_faq')
          .setLabel('❓ Frequently Asked Questions')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('ticket_emergency')
          .setLabel('🚨 Emergency Support')
          .setStyle(ButtonStyle.Danger)
      );

    return await channel.send({
      embeds: [panelEmbed],
      components: [selectRow, quickActionRow]
    });
  }

  /**
   * Create a custom ticket panel with organization-specific branding
   */
  private async createCustomPanel(
    channel: TextChannel, 
    categories: TicketCategory[]
  ): Promise<any> {
    const guild = channel.guild;
    
    const panelEmbed = new EmbedBuilder()
      .setColor(0x7289DA) // Discord blue
      .setTitle(`🎫 ${guild.name} Support Center`)
      .setDescription([
        `Welcome to **${guild.name}**'s professional support system!`,
        '',
        '**Why create a ticket?**',
        '✅ Direct access to our expert support team',
        '✅ Private and secure communication channel',
        '✅ Detailed tracking and follow-up',
        '✅ Priority-based response system',
        '',
        '**Before creating a ticket:**',
        '• Check our FAQ channel for common questions',
        '• Search previous announcements',
        '• Provide as much detail as possible',
        '',
        '**Choose your support category below:**'
      ].join('\n'))
      .setThumbnail(guild.iconURL({ size: 256 }))
      .setImage('https://via.placeholder.com/600x200/7289DA/FFFFFF?text=Support+Available+24/7')
      .addFields(
        {
          name: '⭐ Premium Support Features',
          value: [
            '🔒 **Private Channels** - Secure 1-on-1 support',
            '📊 **SLA Guarantee** - Response time commitments',
            '📝 **Ticket History** - Complete conversation records',
            '⚡ **Priority Escalation** - Urgent issue handling',
            '📈 **Satisfaction Tracking** - Rate your experience'
          ].join('\n'),
          inline: false
        }
      )
      .setFooter({ 
        text: `${guild.name} Support • Powered by Lokus Ticket System`, 
        iconURL: guild.iconURL() || undefined 
      })
      .setTimestamp();

    // Create category buttons with custom styling
    const categoryRows: ActionRowBuilder<ButtonBuilder>[] = [];
    
    if (categories.length > 0) {
      // Use configured categories
      for (let i = 0; i < categories.length; i += 4) {
        const row = new ActionRowBuilder<ButtonBuilder>();
        const categorySlice = categories.slice(i, i + 4);
        
        for (const category of categorySlice) {
          const button = new ButtonBuilder()
            .setCustomId(`create_ticket_${category.id}`)
            .setLabel(category.name)
            .setStyle(this.getCategoryButtonStyle(category.id))
            .setEmoji(category.emoji || '🎫');
          
          row.addComponents(button);
        }
        
        categoryRows.push(row);
      }
    } else {
      // Default categories with custom styling
      const defaultRow1 = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId('create_ticket_bug')
            .setLabel('Report Bug')
            .setEmoji('🐛')
            .setStyle(ButtonStyle.Danger),
          new ButtonBuilder()
            .setCustomId('create_ticket_feature')
            .setLabel('Request Feature')
            .setEmoji('💡')
            .setStyle(ButtonStyle.Primary),
          new ButtonBuilder()
            .setCustomId('create_ticket_support')
            .setLabel('Get Support')
            .setEmoji('🛠️')
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId('create_ticket_billing')
            .setLabel('Billing Help')
            .setEmoji('💳')
            .setStyle(ButtonStyle.Success)
        );

      const defaultRow2 = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId('create_ticket_other')
            .setLabel('Other Question')
            .setEmoji('❓')
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId('ticket_my_tickets')
            .setLabel('My Tickets')
            .setEmoji('📋')
            .setStyle(ButtonStyle.Secondary),
          new ButtonBuilder()
            .setCustomId('ticket_contact_info')
            .setLabel('Contact Info')
            .setEmoji('📞')
            .setStyle(ButtonStyle.Secondary)
        );

      categoryRows.push(defaultRow1, defaultRow2);
    }

    return await channel.send({
      embeds: [panelEmbed],
      components: categoryRows
    });
  }

  /**
   * Setup the initial ticket system configuration
   */
  async setupTicketSystem(interaction: CommandInteraction): Promise<void> {
    if (!interaction.guild) {
      await interaction.reply({
        content: '❌ This command can only be used in a server.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    try {
      // Check if system is already configured
      const existingConfig = await this.ticketService.getTicketConfig();
      
      if (existingConfig.ticketCategoryId) {
        const setupEmbed = new EmbedBuilder()
          .setColor(0xFFC107)
          .setTitle('⚠️ System Already Configured')
          .setDescription('The ticket system is already set up for this server.')
          .addFields(
            { name: 'Ticket Category', value: `<#${existingConfig.ticketCategoryId}>`, inline: true },
            { name: 'Log Channel', value: existingConfig.logChannelId ? `<#${existingConfig.logChannelId}>` : 'Not Set', inline: true },
            { name: 'Staff Roles', value: existingConfig.staffRoles.length.toString(), inline: true }
          )
          .setFooter({ text: 'Use the configuration command to modify settings' });

        const actionRow = new ActionRowBuilder<ButtonBuilder>()
          .addComponents(
            new ButtonBuilder()
              .setCustomId('setup_reconfigure')
              .setLabel('🔧 Reconfigure')
              .setStyle(ButtonStyle.Primary),
            new ButtonBuilder()
              .setCustomId('setup_create_panel')
              .setLabel('🎫 Create Panel')
              .setStyle(ButtonStyle.Success)
          );

        await interaction.editReply({ 
          embeds: [setupEmbed],
          components: [actionRow]
        });
        return;
      }

      // Initial setup
      await this.runInitialSetup(interaction);

    } catch (error) {
      logger.error('Error setting up ticket system:', error);
      
      const errorEmbed = new EmbedBuilder()
        .setColor(0xFF4757)
        .setTitle('❌ Setup Error')
        .setDescription('Failed to set up the ticket system. Please try again.')
        .setTimestamp();

      await interaction.editReply({ embeds: [errorEmbed] });
    }
  }

  /**
   * Run the initial ticket system setup wizard
   */
  private async runInitialSetup(interaction: CommandInteraction): Promise<void> {
    const guild = interaction.guild!;

    // Create setup embed
    const setupEmbed = new EmbedBuilder()
      .setColor(0x5865F2)
      .setTitle('🚀 Ticket System Setup')
      .setDescription([
        'Welcome to the Lokus Ticket System setup wizard!',
        '',
        'This will help you configure:',
        '• Ticket categories and channels',
        '• Staff roles and permissions',
        '• Automation settings',
        '• SLA and response times',
        '',
        '**Step 1: Channel Setup**',
        'We\'ll create the necessary categories and channels for your ticket system.'
      ].join('\n'))
      .addFields(
        {
          name: '📂 What will be created:',
          value: [
            '• 🎫 Support Tickets (Category)',
            '• 📦 Archived Tickets (Category)',
            '• 📋 Ticket Logs (Channel)',
            '• 🎫 Create Ticket (Channel)'
          ].join('\n'),
          inline: false
        }
      )
      .setFooter({ text: 'Click Continue to start the setup process' })
      .setTimestamp();

    const setupRow = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('setup_continue')
          .setLabel('🚀 Continue Setup')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('setup_custom')
          .setLabel('⚙️ Custom Setup')
          .setStyle(ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('setup_cancel')
          .setLabel('❌ Cancel')
          .setStyle(ButtonStyle.Danger)
      );

    await interaction.editReply({
      embeds: [setupEmbed],
      components: [setupRow]
    });

    // Continue with automatic setup if user chooses
    // This would be handled by button interaction handlers
  }

  /**
   * Create default channels and categories for the ticket system
   */
  async createDefaultChannels(guild: any): Promise<{
    ticketCategory: CategoryChannel;
    archiveCategory: CategoryChannel;
    logChannel: TextChannel;
    panelChannel: TextChannel;
  }> {
    // Create ticket category
    const ticketCategory = await guild.channels.create({
      name: '🎫 Support Tickets',
      type: ChannelType.GuildCategory,
      position: 0,
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel]
        }
      ]
    });

    // Create archive category
    const archiveCategory = await guild.channels.create({
      name: '📦 Archived Tickets',
      type: ChannelType.GuildCategory,
      position: 1,
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel]
        }
      ]
    });

    // Create log channel
    const logChannel = await guild.channels.create({
      name: '📋-ticket-logs',
      type: ChannelType.GuildText,
      parent: null,
      topic: 'Automated logs for ticket system activities',
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          deny: [PermissionFlagsBits.ViewChannel]
        }
      ]
    });

    // Create panel channel
    const panelChannel = await guild.channels.create({
      name: '🎫-create-ticket',
      type: ChannelType.GuildText,
      parent: null,
      topic: 'Create support tickets using the panel below',
      permissionOverwrites: [
        {
          id: guild.roles.everyone.id,
          allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.ReadMessageHistory],
          deny: [PermissionFlagsBits.SendMessages]
        }
      ]
    });

    return {
      ticketCategory,
      archiveCategory,
      logChannel,
      panelChannel
    };
  }

  /**
   * Get button style for category
   */
  private getCategoryButtonStyle(categoryId: string): ButtonStyle {
    switch (categoryId) {
      case 'bug': return ButtonStyle.Danger;
      case 'feature': return ButtonStyle.Primary;
      case 'billing': return ButtonStyle.Success;
      default: return ButtonStyle.Secondary;
    }
  }
}