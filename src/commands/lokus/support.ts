import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle, StringSelectMenuBuilder, ModalBuilder, TextInputBuilder, TextInputStyle, ComponentType } from 'discord.js';
import { Command } from '../../types';
import { lokusService } from '../../services/lokusService';
import { logger } from '../../utils/logger';

export const command: Command = {
  data: new SlashCommandBuilder()
    .setName('lokus-support')
    .setDescription('Get help and support for Lokus')
    .addStringOption(option =>
      option.setName('category')
        .setDescription('Type of support needed')
        .setRequired(false)
        .addChoices(
          { name: 'Bug Report', value: 'bug' },
          { name: 'Feature Request', value: 'feature' },
          { name: 'General Support', value: 'support' },
          { name: 'Installation Help', value: 'installation' },
          { name: 'Account Issues', value: 'account' }
        )
    )
    .addStringOption(option =>
      option.setName('urgency')
        .setDescription('How urgent is your issue?')
        .setRequired(false)
        .addChoices(
          { name: 'Low - General question', value: 'low' },
          { name: 'Medium - Feature not working', value: 'medium' },
          { name: 'High - Blocking workflow', value: 'high' },
          { name: 'Critical - Data loss/corruption', value: 'critical' }
        )
    ),

  async execute(interaction: CommandInteraction) {
    await interaction.deferReply();

    try {
      const category = interaction.options.get('category')?.value as string;
      const urgency = interaction.options.get('urgency')?.value as string;
      
      const supportResources = lokusService.getSupportResources();

      // Create main support embed
      const embed = new EmbedBuilder()
        .setTitle('🆘 Lokus Support & Help')
        .setDescription('We\'re here to help you get the most out of Lokus')
        .setColor(0x10b981)
        .setThumbnail('https://lokus.dev/support-icon.png')
        .setTimestamp()
        .setFooter({ text: 'Choose the best support option for your needs' });

      // Add category-specific help if provided
      if (category) {
        const categoryInfo = getCategoryInfo(category);
        embed.addFields([{
          name: `${categoryInfo.emoji} ${categoryInfo.title}`,
          value: categoryInfo.description,
          inline: false
        }]);

        if (categoryInfo.quickTips) {
          embed.addFields([{
            name: '💡 Quick Tips',
            value: categoryInfo.quickTips.join('\n• '),
            inline: false
          }]);
        }
      } else {
        // Show general support options
        embed.addFields([
          {
            name: '📖 Self-Help Resources',
            value: [
              '• [Documentation](https://docs.lokus.dev) - Comprehensive guides',
              '• [FAQ](https://docs.lokus.dev/faq) - Common questions',
              '• [Video Tutorials](https://lokus.dev/tutorials) - Step-by-step guides',
              '• [Troubleshooting](https://docs.lokus.dev/troubleshooting) - Fix common issues'
            ].join('\n'),
            inline: false
          },
          {
            name: '👥 Community Support',
            value: [
              '• [Discord Community](https://discord.gg/lokus) - Live chat support',
              '• [GitHub Discussions](https://github.com/lokus-team/lokus/discussions) - Q&A forum',
              '• [Reddit Community](https://reddit.com/r/lokus) - Community discussions'
            ].join('\n'),
            inline: true
          },
          {
            name: '🎫 Direct Support',
            value: [
              '• Create support ticket below',
              '• Email: support@lokus.dev',
              '• Response time: 24-48 hours',
              '• Priority support for Pro users'
            ].join('\n'),
            inline: true
          }
        ]);
      }

      // Add urgency info if provided
      if (urgency) {
        const urgencyInfo = getUrgencyInfo(urgency);
        embed.addFields([{
          name: `${urgencyInfo.emoji} ${urgencyInfo.title}`,
          value: urgencyInfo.description,
          inline: false
        }]);
      }

      // Create support type selection menu
      const supportMenu = new StringSelectMenuBuilder()
        .setCustomId('select_support_type')
        .setPlaceholder('Choose your support type')
        .addOptions([
          {
            label: 'Bug Report',
            value: 'bug',
            description: 'Report a bug or unexpected behavior',
            emoji: '🐛'
          },
          {
            label: 'Feature Request',
            value: 'feature',
            description: 'Request a new feature or improvement',
            emoji: '✨'
          },
          {
            label: 'Installation Help',
            value: 'installation',
            description: 'Help with installing or setting up Lokus',
            emoji: '⚙️'
          },
          {
            label: 'General Support',
            value: 'support',
            description: 'General questions or usage help',
            emoji: '❓'
          },
          {
            label: 'Account Issues',
            value: 'account',
            description: 'Issues with your account or subscription',
            emoji: '👤'
          }
        ]);

      const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>()
        .addComponents(supportMenu);

      // Create action buttons
      const buttonRow = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId('create_support_ticket')
            .setLabel('Create Ticket')
            .setStyle(ButtonStyle.Primary)
            .setEmoji('🎫'),
          new ButtonBuilder()
            .setCustomId('common_issues')
            .setLabel('Common Issues')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('🔧'),
          new ButtonBuilder()
            .setCustomId('contact_info')
            .setLabel('Contact Information')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('📞'),
          new ButtonBuilder()
            .setLabel('Live Chat')
            .setStyle(ButtonStyle.Link)
            .setURL('https://discord.gg/lokus')
            .setEmoji('💬')
        );

      const response = await interaction.editReply({
        embeds: [embed],
        components: [selectRow, buttonRow]
      });

      // Handle select menu interactions
      const selectCollector = response.createMessageComponentCollector({
        componentType: ComponentType.StringSelect,
        time: 600000
      });

      selectCollector.on('collect', async (selectInteraction) => {
        if (selectInteraction.customId === 'select_support_type') {
          const supportType = selectInteraction.values[0];
          const typeEmbed = createSupportTypeEmbed(supportType);
          await selectInteraction.reply({
            embeds: [typeEmbed],
            ephemeral: true
          });
        }
      });

      // Handle button interactions
      const buttonCollector = response.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 600000
      });

      buttonCollector.on('collect', async (buttonInteraction) => {
        if (buttonInteraction.customId === 'create_support_ticket') {
          const modal = createSupportTicketModal();
          await buttonInteraction.showModal(modal);
        }
        
        if (buttonInteraction.customId === 'common_issues') {
          const issuesEmbed = createCommonIssuesEmbed();
          await buttonInteraction.reply({
            embeds: [issuesEmbed],
            ephemeral: true
          });
        }

        if (buttonInteraction.customId === 'contact_info') {
          const contactEmbed = createContactInfoEmbed(supportResources);
          await buttonInteraction.reply({
            embeds: [contactEmbed],
            ephemeral: true
          });
        }
      });

      // Handle modal submissions
      const modalCollector = interaction.client.on('interactionCreate', async (modalInteraction) => {
        if (!modalInteraction.isModalSubmit() || modalInteraction.customId !== 'support_ticket_modal') return;

        try {
          await handleTicketSubmission(modalInteraction);
        } catch (error) {
          logger.error('Error handling ticket submission:', error);
        }
      });

      // Cleanup collectors
      selectCollector.on('end', async () => {
        try {
          const disabledSelect = ActionRowBuilder.from(selectRow);
          disabledSelect.components[0].setDisabled(true);
          
          const disabledButtons = ActionRowBuilder.from(buttonRow);
          disabledButtons.components.forEach(component => {
            if (component instanceof ButtonBuilder && component.data.style !== ButtonStyle.Link) {
              component.setDisabled(true);
            }
          });

          await interaction.editReply({
            components: [disabledSelect, disabledButtons] as any[]
          });
        } catch (error) {
          // Ignore errors when editing expired interaction
        }
      });

      logger.info(`Support command used by ${interaction.user.tag} - category: ${category}, urgency: ${urgency}`);

    } catch (error) {
      logger.error('Error in support command:', error);
      await interaction.editReply({
        content: '❌ An error occurred while loading support information. Please try again later.',
      });
    }
  },

  cooldown: 5
};

/**
 * Get category information
 */
function getCategoryInfo(category: string) {
  const categories: Record<string, {emoji: string, title: string, description: string, quickTips?: string[]}> = {
    bug: {
      emoji: '🐛',
      title: 'Bug Report',
      description: 'Help us fix issues by providing detailed bug reports with steps to reproduce.',
      quickTips: [
        'Include your Lokus version and operating system',
        'Describe what you expected vs what happened',
        'Provide steps to reproduce the issue',
        'Include screenshots or error messages if applicable'
      ]
    },
    feature: {
      emoji: '✨',
      title: 'Feature Request',
      description: 'Share your ideas for new features or improvements to existing functionality.',
      quickTips: [
        'Explain the problem your feature would solve',
        'Describe your ideal solution',
        'Consider how it would fit into existing workflows',
        'Check if similar features have been requested'
      ]
    },
    support: {
      emoji: '❓',
      title: 'General Support',
      description: 'Get help with using Lokus features, configuration, or general questions.',
      quickTips: [
        'Check the documentation first',
        'Be specific about what you\'re trying to accomplish',
        'Include screenshots of any confusing interfaces',
        'Mention what you\'ve already tried'
      ]
    },
    installation: {
      emoji: '⚙️',
      title: 'Installation Help',
      description: 'Get assistance with installing, updating, or configuring Lokus on your system.',
      quickTips: [
        'Specify your operating system and version',
        'Include any error messages you\'re seeing',
        'Mention if you\'re using antivirus software',
        'Try running as administrator (Windows) or with sudo (Linux/Mac)'
      ]
    },
    account: {
      emoji: '👤',
      title: 'Account Issues',
      description: 'Help with account management, billing, subscriptions, or login problems.',
      quickTips: [
        'Include your account email (we\'ll verify securely)',
        'Describe the specific account issue',
        'Mention any error messages',
        'For billing issues, include approximate purchase date'
      ]
    }
  };

  return categories[category] || categories.support;
}

/**
 * Get urgency information
 */
function getUrgencyInfo(urgency: string) {
  const urgencies: Record<string, {emoji: string, title: string, description: string}> = {
    low: {
      emoji: '🟢',
      title: 'Low Priority',
      description: 'Response within 2-3 business days. Perfect for general questions and feature requests.'
    },
    medium: {
      emoji: '🟡',
      title: 'Medium Priority',
      description: 'Response within 1-2 business days. For features not working as expected.'
    },
    high: {
      emoji: '🟠',
      title: 'High Priority',
      description: 'Response within 24 hours. For issues blocking your normal workflow.'
    },
    critical: {
      emoji: '🔴',
      title: 'Critical Priority',
      description: 'Immediate attention. For data loss, corruption, or complete app failure.'
    }
  };

  return urgencies[urgency] || urgencies.medium;
}

/**
 * Create support type embed
 */
function createSupportTypeEmbed(supportType: string): EmbedBuilder {
  const categoryInfo = getCategoryInfo(supportType);
  
  const embed = new EmbedBuilder()
    .setTitle(`${categoryInfo.emoji} ${categoryInfo.title} Guide`)
    .setDescription(categoryInfo.description)
    .setColor(0x10b981)
    .setTimestamp();

  if (categoryInfo.quickTips) {
    embed.addFields([{
      name: '📝 What to Include',
      value: '• ' + categoryInfo.quickTips.join('\n• '),
      inline: false
    }]);
  }

  // Add type-specific resources
  const resources = getTypeResources(supportType);
  if (resources.length > 0) {
    embed.addFields([{
      name: '📚 Helpful Resources',
      value: resources.join('\n'),
      inline: false
    }]);
  }

  return embed;
}

/**
 * Create support ticket modal
 */
function createSupportTicketModal(): ModalBuilder {
  return new ModalBuilder()
    .setCustomId('support_ticket_modal')
    .setTitle('Create Support Ticket')
    .addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('ticket_subject')
          .setLabel('Subject')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Brief description of your issue')
          .setRequired(true)
          .setMaxLength(100)
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('ticket_category')
          .setLabel('Category')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('bug, feature, support, installation, account')
          .setRequired(true)
          .setMaxLength(20)
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('ticket_description')
          .setLabel('Description')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Detailed description of your issue, including steps to reproduce if applicable')
          .setRequired(true)
          .setMaxLength(2000)
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('ticket_system_info')
          .setLabel('System Information')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('OS, Lokus version, any relevant system details')
          .setRequired(false)
          .setMaxLength(500)
      ),
      new ActionRowBuilder<TextInputBuilder>().addComponents(
        new TextInputBuilder()
          .setCustomId('ticket_contact')
          .setLabel('Contact Email (optional)')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('your.email@example.com')
          .setRequired(false)
          .setMaxLength(100)
      )
    );
}

/**
 * Handle ticket submission
 */
async function handleTicketSubmission(interaction: any) {
  const subject = interaction.fields.getTextInputValue('ticket_subject');
  const category = interaction.fields.getTextInputValue('ticket_category');
  const description = interaction.fields.getTextInputValue('ticket_description');
  const systemInfo = interaction.fields.getTextInputValue('ticket_system_info');
  const contact = interaction.fields.getTextInputValue('ticket_contact');

  // Generate ticket ID
  const ticketId = `LKS-${Date.now().toString(36).toUpperCase()}`;

  // Create ticket embed for logging
  const ticketEmbed = new EmbedBuilder()
    .setTitle(`🎫 New Support Ticket: ${ticketId}`)
    .setDescription(`**Subject:** ${subject}`)
    .setColor(0x3b82f6)
    .addFields([
      { name: 'Category', value: category, inline: true },
      { name: 'User', value: `${interaction.user.tag} (${interaction.user.id})`, inline: true },
      { name: 'Contact', value: contact || 'Discord only', inline: true },
      { name: 'Description', value: description.substring(0, 1024), inline: false }
    ])
    .setTimestamp();

  if (systemInfo) {
    ticketEmbed.addFields([{
      name: 'System Information',
      value: systemInfo.substring(0, 1024),
      inline: false
    }]);
  }

  // In a real implementation, you would:
  // 1. Save to database
  // 2. Send to support team channel
  // 3. Create GitHub issue if applicable
  // 4. Send confirmation email

  // For now, just acknowledge the submission
  await interaction.reply({
    embeds: [
      new EmbedBuilder()
        .setTitle('✅ Ticket Created Successfully')
        .setDescription(`Your support ticket **${ticketId}** has been created.`)
        .setColor(0x10b981)
        .addFields([
          {
            name: '📋 Next Steps',
            value: [
              '• You will receive a response within 24-48 hours',
              '• Check your DMs for updates',
              '• Reference ticket ID in future communications',
              '• Join our Discord for faster community support'
            ].join('\n'),
            inline: false
          },
          {
            name: '📞 Alternative Support',
            value: [
              '• Discord: [Join Community](https://discord.gg/lokus)',
              '• Email: support@lokus.dev',
              '• Docs: [docs.lokus.dev](https://docs.lokus.dev)'
            ].join('\n'),
            inline: false
          }
        ])
        .setFooter({ text: `Ticket ID: ${ticketId}` })
        .setTimestamp()
    ],
    ephemeral: true
  });

  logger.info(`Support ticket created: ${ticketId} by ${interaction.user.tag}`);
}

/**
 * Create common issues embed
 */
function createCommonIssuesEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle('🔧 Common Issues & Solutions')
    .setDescription('Quick fixes for frequently encountered problems')
    .setColor(0xf59e0b)
    .addFields([
      {
        name: '🚫 App Won\'t Start',
        value: [
          '• Restart your computer',
          '• Check if antivirus is blocking',
          '• Run as administrator',
          '• Reinstall Lokus'
        ].join('\n'),
        inline: true
      },
      {
        name: '🔄 Sync Issues',
        value: [
          '• Check internet connection',
          '• Verify account credentials',
          '• Clear local cache',
          '• Re-login to account'
        ].join('\n'),
        inline: true
      },
      {
        name: '💾 Files Not Saving',
        value: [
          '• Check disk space',
          '• Verify folder permissions',
          '• Close and reopen file',
          '• Restart application'
        ].join('\n'),
        inline: true
      },
      {
        name: '🐌 Performance Issues',
        value: [
          '• Close unused notes',
          '• Reduce graph complexity',
          '• Clear app cache',
          '• Update graphics drivers'
        ].join('\n'),
        inline: true
      },
      {
        name: '🔌 Plugin Problems',
        value: [
          '• Disable conflicting plugins',
          '• Update plugins',
          '• Clear plugin cache',
          '• Check plugin compatibility'
        ].join('\n'),
        inline: true
      },
      {
        name: '🤖 AI Not Working',
        value: [
          '• Check API key configuration',
          '• Verify internet connection',
          '• Check API usage limits',
          '• Try different AI model'
        ].join('\n'),
        inline: true
      }
    ])
    .setFooter({ text: 'Still having issues? Create a support ticket!' });
}

/**
 * Create contact info embed
 */
function createContactInfoEmbed(resources: any): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle('📞 Contact Information')
    .setDescription('Multiple ways to get in touch with our support team')
    .setColor(0x8b5cf6)
    .addFields([
      {
        name: '💬 Live Support',
        value: [
          '**Discord Community**',
          '[Join Server](https://discord.gg/lokus)',
          'Real-time chat with community and team',
          'Response time: Minutes to hours'
        ].join('\n'),
        inline: true
      },
      {
        name: '📧 Email Support',
        value: [
          '**Email Address**',
          'support@lokus.dev',
          'Detailed technical support',
          'Response time: 24-48 hours'
        ].join('\n'),
        inline: true
      },
      {
        name: '💭 GitHub',
        value: [
          '**Bug Reports & Features**',
          '[GitHub Issues](https://github.com/lokus-team/lokus/issues)',
          '[Discussions](https://github.com/lokus-team/lokus/discussions)',
          'Community-driven support'
        ].join('\n'),
        inline: true
      },
      {
        name: '🌐 Online Resources',
        value: [
          '• [Documentation](https://docs.lokus.dev)',
          '• [Video Tutorials](https://lokus.dev/tutorials)',
          '• [FAQ](https://docs.lokus.dev/faq)',
          '• [Troubleshooting Guide](https://docs.lokus.dev/troubleshooting)'
        ].join('\n'),
        inline: false
      },
      {
        name: '⏰ Support Hours',
        value: [
          '**Community Support:** 24/7',
          '**Email Support:** Mon-Fri, 9 AM - 6 PM EST',
          '**Priority Support:** 24/7 for Pro subscribers',
          '**Emergency Support:** Critical issues only'
        ].join('\n'),
        inline: false
      }
    ])
    .setFooter({ text: 'We\'re here to help you succeed with Lokus!' });
}

/**
 * Get type-specific resources
 */
function getTypeResources(type: string): string[] {
  const resourceMap: Record<string, string[]> = {
    bug: [
      '• [Bug Report Template](https://github.com/lokus-team/lokus/issues/new?template=bug_report.md)',
      '• [Troubleshooting Guide](https://docs.lokus.dev/troubleshooting)',
      '• [Known Issues](https://docs.lokus.dev/known-issues)'
    ],
    feature: [
      '• [Feature Request Template](https://github.com/lokus-team/lokus/discussions/new?category=ideas)',
      '• [Roadmap](https://docs.lokus.dev/roadmap)',
      '• [Community Discussions](https://github.com/lokus-team/lokus/discussions)'
    ],
    installation: [
      '• [Installation Guide](https://docs.lokus.dev/getting-started/installation)',
      '• [System Requirements](https://docs.lokus.dev/requirements)',
      '• [Platform-specific Guides](https://docs.lokus.dev/platforms)'
    ],
    support: [
      '• [User Guide](https://docs.lokus.dev/user-guide)',
      '• [FAQ](https://docs.lokus.dev/faq)',
      '• [Video Tutorials](https://lokus.dev/tutorials)'
    ],
    account: [
      '• [Account Management](https://lokus.dev/account)',
      '• [Billing Support](https://lokus.dev/billing)',
      '• [Privacy Policy](https://lokus.dev/privacy)'
    ]
  };

  return resourceMap[type] || resourceMap.support;
}