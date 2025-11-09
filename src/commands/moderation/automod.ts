import {
  SlashCommandBuilder,
  CommandInteraction,
  PermissionFlagsBits,
  EmbedBuilder,
  GuildMember,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ButtonBuilder,
  ButtonStyle,
  ComponentType,
  TextChannel,
  Role,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ChannelSelectMenuBuilder,
  RoleSelectMenuBuilder,
  ChannelType
} from 'discord.js';
import database from '../../utils/database';
import logger from '../../utils/logger';
import ModerationUtils from '../../utils/moderationUtils';
import moderationService from '../../services/moderationService';

export default {
  data: new SlashCommandBuilder()
    .setName('automod')
    .setDescription('Configure comprehensive auto-moderation system')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(subcommand =>
      subcommand
        .setName('setup')
        .setDescription('Interactive setup wizard for auto-moderation')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('status')
        .setDescription('View current auto-moderation configuration')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('enable')
        .setDescription('Enable auto-moderation system')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('disable')
        .setDescription('Disable auto-moderation system')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('whitelist')
        .setDescription('Manage whitelisted channels and roles')
        .addStringOption(option =>
          option.setName('action')
            .setDescription('Action to perform')
            .setRequired(true)
            .addChoices(
              { name: 'Add Channel', value: 'add_channel' },
              { name: 'Remove Channel', value: 'remove_channel' },
              { name: 'Add Role', value: 'add_role' },
              { name: 'Remove Role', value: 'remove_role' },
              { name: 'List All', value: 'list' }
            )
        )
        .addChannelOption(option =>
          option.setName('channel')
            .setDescription('Channel to whitelist/remove')
            .setRequired(false)
        )
        .addRoleOption(option =>
          option.setName('role')
            .setDescription('Role to whitelist/remove')
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('filter')
        .setDescription('Configure specific filter settings')
        .addStringOption(option =>
          option.setName('type')
            .setDescription('Filter type to configure')
            .setRequired(true)
            .addChoices(
              { name: 'Spam Detection', value: 'spam' },
              { name: 'Link Filter', value: 'links' },
              { name: 'Profanity Filter', value: 'profanity' },
              { name: 'Caps Filter', value: 'caps' },
              { name: 'Mention Spam', value: 'mentions' },
              { name: 'Duplicate Messages', value: 'duplicates' }
            )
        )
    ),

  async execute(interaction: CommandInteraction) {
    if (!interaction.guild) {
      await interaction.reply({
        content: '❌ This command can only be used in a server!',
        ephemeral: true
      });
      return;
    }

    const moderator = interaction.member as GuildMember;

    // Permission checks
    const permissionCheck = ModerationUtils.checkPermissions(moderator, 'automod');
    if (!permissionCheck.hasPermission) {
      await interaction.reply({
        content: `❌ Missing permissions: ${permissionCheck.missingPermissions.join(', ')}`,
        ephemeral: true
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();

    switch (subcommand) {
      case 'setup':
        await this.handleSetup(interaction);
        break;
      case 'status':
        await this.handleStatus(interaction);
        break;
      case 'enable':
        await this.handleToggle(interaction, true);
        break;
      case 'disable':
        await this.handleToggle(interaction, false);
        break;
      case 'whitelist':
        await this.handleWhitelist(interaction);
        break;
      case 'filter':
        await this.handleFilter(interaction);
        break;
    }
  },

  async handleSetup(interaction: CommandInteraction) {
    const embed = new EmbedBuilder()
      .setTitle('🛡️ Auto-Moderation Setup Wizard')
      .setDescription('Welcome to the comprehensive auto-moderation setup! This wizard will guide you through configuring enterprise-grade moderation features.')
      .setColor(0x17a2b8)
      .addFields(
        { name: 'Features Include', value: '• Spam Detection\n• Link Filtering\n• Profanity Filter\n• Caps Lock Control\n• Mention Spam Prevention\n• Duplicate Message Detection', inline: true },
        { name: 'Safety Features', value: '• Role-based Exemptions\n• Channel Whitelisting\n• Escalation Rules\n• Audit Logging\n• Appeal System', inline: true }
      )
      .setFooter({ text: 'Click "Start Setup" to begin configuration' })
      .setTimestamp();

    const startButton = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('start_automod_setup')
          .setLabel('Start Setup')
          .setStyle(ButtonStyle.Primary)
          .setEmoji('🚀'),
        new ButtonBuilder()
          .setCustomId('cancel_automod_setup')
          .setLabel('Cancel')
          .setStyle(ButtonStyle.Secondary)
          .setEmoji('❌')
      );

    const response = await interaction.reply({
      embeds: [embed],
      components: [startButton],
      ephemeral: true
    });

    try {
      const buttonInteraction = await response.awaitMessageComponent({
        componentType: ComponentType.Button,
        time: 60000,
        filter: i => i.user.id === interaction.user.id
      });

      if (buttonInteraction.customId === 'cancel_automod_setup') {
        await buttonInteraction.update({
          content: '❌ Auto-moderation setup cancelled.',
          embeds: [],
          components: []
        });
        return;
      }

      await this.startSetupWizard(buttonInteraction);

    } catch (error) {
      await interaction.editReply({
        content: '❌ Setup timeout. Please try again.',
        embeds: [],
        components: []
      });
    }
  },

  async startSetupWizard(interaction: any) {
    const config = await moderationService.getAutomodConfig(interaction.guild!.id);
    let step = 1;
    const maxSteps = 7;

    // Step 1: Log Channel Selection
    const logChannelEmbed = new EmbedBuilder()
      .setTitle(`🛡️ Auto-Mod Setup - Step ${step}/${maxSteps}`)
      .setDescription('**Select Log Channel**\n\nChoose a channel where auto-moderation actions will be logged. This is essential for monitoring and appeals.')
      .setColor(0x17a2b8)
      .addFields({
        name: 'Recommended Features',
        value: '• Private staff channel\n• Proper permissions\n• Easy to monitor',
        inline: false
      });

    const channelSelect = new ActionRowBuilder<ChannelSelectMenuBuilder>()
      .addComponents(
        new ChannelSelectMenuBuilder()
          .setCustomId('select_log_channel')
          .setPlaceholder('Select a log channel...')
          .addChannelTypes(ChannelType.GuildText)
          .setMinValues(1)
          .setMaxValues(1)
      );

    await interaction.update({
      embeds: [logChannelEmbed],
      components: [channelSelect]
    });

    try {
      const channelResponse = await interaction.followUp({
        content: 'Waiting for channel selection...',
        ephemeral: true
      }).then(() => interaction.message.awaitMessageComponent({
        componentType: ComponentType.ChannelSelect,
        time: 120000,
        filter: i => i.user.id === interaction.user.id
      }));

      const selectedChannel = channelResponse.channels.first()!;
      config.logChannelId = selectedChannel.id;

      // Step 2: Spam Detection Configuration
      step = 2;
      await this.configureSpamDetection(channelResponse, config, step, maxSteps);

    } catch (error) {
      await interaction.editReply({
        content: '❌ Setup timeout. Configuration cancelled.',
        embeds: [],
        components: []
      });
    }
  },

  async configureSpamDetection(interaction: any, config: any, step: number, maxSteps: number) {
    const spamEmbed = new EmbedBuilder()
      .setTitle(`🛡️ Auto-Mod Setup - Step ${step}/${maxSteps}`)
      .setDescription('**Spam Detection Settings**\n\nConfigure how the system detects and handles spam messages.')
      .setColor(0x17a2b8)
      .addFields(
        { name: 'Current Settings', value: `Enabled: ${config.spamDetection.enabled ? '✅' : '❌'}\nThreshold: ${config.spamDetection.threshold} messages\nTime Window: ${config.spamDetection.timeWindow} seconds`, inline: false }
      );

    const spamButtons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('spam_enable')
          .setLabel('Enable')
          .setStyle(config.spamDetection.enabled ? ButtonStyle.Success : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('spam_configure')
          .setLabel('Configure Settings')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('spam_next')
          .setLabel('Next →')
          .setStyle(ButtonStyle.Primary)
      );

    await interaction.update({
      embeds: [spamEmbed],
      components: [spamButtons]
    });

    try {
      const spamResponse = await interaction.message.awaitMessageComponent({
        componentType: ComponentType.Button,
        time: 120000,
        filter: i => i.user.id === interaction.user.id
      });

      if (spamResponse.customId === 'spam_enable') {
        config.spamDetection.enabled = !config.spamDetection.enabled;
        await this.configureSpamDetection(spamResponse, config, step, maxSteps);
      } else if (spamResponse.customId === 'spam_configure') {
        await this.showSpamConfigModal(spamResponse, config, step, maxSteps);
      } else if (spamResponse.customId === 'spam_next') {
        await this.configureLinkFilter(spamResponse, config, step + 1, maxSteps);
      }

    } catch (error) {
      await interaction.editReply({
        content: '❌ Setup timeout. Configuration cancelled.',
        embeds: [],
        components: []
      });
    }
  },

  async showSpamConfigModal(interaction: any, config: any, step: number, maxSteps: number) {
    const modal = new ModalBuilder()
      .setCustomId('spam_config_modal')
      .setTitle('Spam Detection Configuration');

    const thresholdInput = new TextInputBuilder()
      .setCustomId('spam_threshold')
      .setLabel('Message Threshold (1-20)')
      .setStyle(TextInputStyle.Short)
      .setValue(config.spamDetection.threshold.toString())
      .setRequired(true)
      .setMaxLength(2);

    const timeWindowInput = new TextInputBuilder()
      .setCustomId('spam_time_window')
      .setLabel('Time Window in Seconds (5-60)')
      .setStyle(TextInputStyle.Short)
      .setValue(config.spamDetection.timeWindow.toString())
      .setRequired(true)
      .setMaxLength(2);

    const actionInput = new TextInputBuilder()
      .setCustomId('spam_action')
      .setLabel('Action (warn, timeout, kick)')
      .setStyle(TextInputStyle.Short)
      .setValue(config.spamDetection.action)
      .setRequired(true)
      .setMaxLength(10);

    modal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(thresholdInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(timeWindowInput),
      new ActionRowBuilder<TextInputBuilder>().addComponents(actionInput)
    );

    await interaction.showModal(modal);

    try {
      const modalResponse = await interaction.awaitModalSubmit({ time: 120000 });
      
      const threshold = parseInt(modalResponse.fields.getTextInputValue('spam_threshold'));
      const timeWindow = parseInt(modalResponse.fields.getTextInputValue('spam_time_window'));
      const action = modalResponse.fields.getTextInputValue('spam_action').toLowerCase();

      if (threshold < 1 || threshold > 20) {
        throw new Error('Invalid threshold value');
      }
      if (timeWindow < 5 || timeWindow > 60) {
        throw new Error('Invalid time window value');
      }
      if (!['warn', 'timeout', 'kick'].includes(action)) {
        throw new Error('Invalid action value');
      }

      config.spamDetection.threshold = threshold;
      config.spamDetection.timeWindow = timeWindow;
      config.spamDetection.action = action;

      await modalResponse.deferUpdate();
      await this.configureSpamDetection(modalResponse, config, step, maxSteps);

    } catch (error) {
      await interaction.followUp({
        content: `❌ Invalid configuration: ${error instanceof Error ? error.message : 'Unknown error'}`,
        ephemeral: true
      });
    }
  },

  async configureLinkFilter(interaction: any, config: any, step: number, maxSteps: number) {
    const linkEmbed = new EmbedBuilder()
      .setTitle(`🛡️ Auto-Mod Setup - Step ${step}/${maxSteps}`)
      .setDescription('**Link Filter Settings**\n\nControl which links are allowed and block invite links.')
      .setColor(0x17a2b8)
      .addFields(
        { 
          name: 'Current Settings', 
          value: `Link Filter: ${config.linkFilter.enabled ? '✅' : '❌'}\nBlock Invites: ${config.linkFilter.blockInvites ? '✅' : '❌'}\nWhitelisted Domains: ${config.linkFilter.allowedDomains.length}`, 
          inline: false 
        }
      );

    const linkButtons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('link_enable')
          .setLabel('Toggle Filter')
          .setStyle(config.linkFilter.enabled ? ButtonStyle.Success : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('link_invites')
          .setLabel('Toggle Invite Block')
          .setStyle(config.linkFilter.blockInvites ? ButtonStyle.Danger : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId('link_domains')
          .setLabel('Manage Domains')
          .setStyle(ButtonStyle.Primary),
        new ButtonBuilder()
          .setCustomId('link_next')
          .setLabel('Next →')
          .setStyle(ButtonStyle.Primary)
      );

    await interaction.update({
      embeds: [linkEmbed],
      components: [linkButtons]
    });

    try {
      const linkResponse = await interaction.message.awaitMessageComponent({
        componentType: ComponentType.Button,
        time: 120000,
        filter: i => i.user.id === interaction.user.id
      });

      switch (linkResponse.customId) {
        case 'link_enable':
          config.linkFilter.enabled = !config.linkFilter.enabled;
          await this.configureLinkFilter(linkResponse, config, step, maxSteps);
          break;
        case 'link_invites':
          config.linkFilter.blockInvites = !config.linkFilter.blockInvites;
          await this.configureLinkFilter(linkResponse, config, step, maxSteps);
          break;
        case 'link_domains':
          await this.manageDomains(linkResponse, config, step, maxSteps);
          break;
        case 'link_next':
          await this.finishSetup(linkResponse, config, step + 1, maxSteps);
          break;
      }

    } catch (error) {
      await interaction.editReply({
        content: '❌ Setup timeout. Configuration cancelled.',
        embeds: [],
        components: []
      });
    }
  },

  async manageDomains(interaction: any, config: any, step: number, maxSteps: number) {
    const domainModal = new ModalBuilder()
      .setCustomId('domain_config_modal')
      .setTitle('Whitelist Domains Configuration');

    const domainsInput = new TextInputBuilder()
      .setCustomId('allowed_domains')
      .setLabel('Allowed Domains (comma separated)')
      .setStyle(TextInputStyle.Paragraph)
      .setValue(config.linkFilter.allowedDomains.join(', '))
      .setRequired(false)
      .setPlaceholder('example.com, trusted-site.org, youtube.com')
      .setMaxLength(1000);

    domainModal.addComponents(
      new ActionRowBuilder<TextInputBuilder>().addComponents(domainsInput)
    );

    await interaction.showModal(domainModal);

    try {
      const modalResponse = await interaction.awaitModalSubmit({ time: 120000 });
      
      const domainsText = modalResponse.fields.getTextInputValue('allowed_domains');
      const domains = domainsText
        .split(',')
        .map(d => d.trim())
        .filter(d => d.length > 0 && /^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(d));

      config.linkFilter.allowedDomains = domains;

      await modalResponse.deferUpdate();
      await this.configureLinkFilter(modalResponse, config, step, maxSteps);

    } catch (error) {
      await interaction.followUp({
        content: `❌ Error configuring domains: ${error instanceof Error ? error.message : 'Unknown error'}`,
        ephemeral: true
      });
    }
  },

  async finishSetup(interaction: any, config: any, step: number, maxSteps: number) {
    try {
      // Save configuration to database
      await database.updateAutomodConfig(interaction.guild!.id, {
        enabled: true,
        spamEnabled: config.spamDetection.enabled,
        spamThreshold: config.spamDetection.threshold,
        spamTimeWindow: config.spamDetection.timeWindow,
        linksEnabled: config.linkFilter.enabled,
        allowedDomains: JSON.stringify(config.linkFilter.allowedDomains),
        inviteLinksEnabled: config.linkFilter.blockInvites,
        logChannelId: config.logChannelId,
        // Set reasonable defaults for other settings
        profanityEnabled: true,
        profanityWords: JSON.stringify([]),
        capsEnabled: true,
        capsThreshold: 70,
        duplicationEnabled: true,
        duplicationThreshold: 3,
        mentionEnabled: true,
        mentionThreshold: 10,
        excludedChannels: JSON.stringify([]),
        excludedRoles: JSON.stringify([])
      });

      const successEmbed = new EmbedBuilder()
        .setTitle('✅ Auto-Moderation Setup Complete!')
        .setDescription('Your auto-moderation system has been configured successfully.')
        .setColor(0x28a745)
        .addFields(
          { name: 'Status', value: '🟢 **ACTIVE**', inline: true },
          { name: 'Log Channel', value: `<#${config.logChannelId}>`, inline: true },
          { name: 'Features Enabled', value: `• Spam Detection: ${config.spamDetection.enabled ? '✅' : '❌'}\n• Link Filter: ${config.linkFilter.enabled ? '✅' : '❌'}\n• Invite Block: ${config.linkFilter.blockInvites ? '✅' : '❌'}`, inline: false },
          { name: 'Next Steps', value: '• Use `/automod filter` to configure additional filters\n• Use `/automod whitelist` to exempt channels/roles\n• Monitor logs for system activity', inline: false }
        )
        .setFooter({ text: 'Auto-moderation is now protecting your server!' })
        .setTimestamp();

      await interaction.update({
        embeds: [successEmbed],
        components: []
      });

      // Log the setup completion
      logger.info('Auto-moderation setup completed', {
        guild: interaction.guild!.id,
        moderator: interaction.user.id,
        config: {
          spam: config.spamDetection.enabled,
          links: config.linkFilter.enabled,
          invites: config.linkFilter.blockInvites,
          logChannel: config.logChannelId
        }
      });

    } catch (error) {
      logger.error('Failed to save automod configuration', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild!.id
      });

      await interaction.update({
        content: '❌ Failed to save configuration. Please try again or contact an administrator.',
        embeds: [],
        components: []
      });
    }
  },

  async handleStatus(interaction: CommandInteraction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const config = await moderationService.getAutomodConfig(interaction.guild!.id);
      
      const statusEmbed = new EmbedBuilder()
        .setTitle('🛡️ Auto-Moderation Status')
        .setColor(config.enabled ? 0x28a745 : 0x6c757d)
        .addFields(
          { name: 'System Status', value: config.enabled ? '🟢 **ACTIVE**' : '🔴 **DISABLED**', inline: true },
          { name: 'Log Channel', value: config.logChannelId ? `<#${config.logChannelId}>` : 'Not set', inline: true }
        );

      if (config.enabled) {
        statusEmbed.addFields(
          { 
            name: 'Active Filters', 
            value: [
              `Spam Detection: ${config.spamDetection.enabled ? '✅' : '❌'}`,
              `Link Filter: ${config.linkFilter.enabled ? '✅' : '❌'}`,
              `Profanity Filter: ${config.profanityFilter.enabled ? '✅' : '❌'}`,
              `Caps Filter: ${config.capsFilter.enabled ? '✅' : '❌'}`,
              `Mention Spam: ${config.mentionSpam.enabled ? '✅' : '❌'}`,
              `Duplicate Detection: ${config.duplicateMessages.enabled ? '✅' : '❌'}`
            ].join('\n'),
            inline: false 
          },
          { 
            name: 'Exclusions', 
            value: `Whitelisted Channels: ${config.excludedChannels.length}\nWhitelisted Roles: ${config.excludedRoles.length}`,
            inline: true 
          }
        );

        if (config.linkFilter.enabled) {
          statusEmbed.addFields({
            name: 'Link Filter Details',
            value: `Block Invites: ${config.linkFilter.blockInvites ? '✅' : '❌'}\nAllowed Domains: ${config.linkFilter.allowedDomains.length}`,
            inline: true
          });
        }
      }

      statusEmbed.setTimestamp();

      await interaction.editReply({ embeds: [statusEmbed] });

    } catch (error) {
      logger.error('Failed to fetch automod status', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id
      });

      await interaction.editReply({
        content: '❌ Failed to fetch auto-moderation status. Please try again.'
      });
    }
  },

  async handleToggle(interaction: CommandInteraction, enable: boolean) {
    await interaction.deferReply({ ephemeral: true });

    try {
      await database.updateAutomodConfig(interaction.guild!.id, { enabled: enable });

      const embed = new EmbedBuilder()
        .setTitle(`🛡️ Auto-Moderation ${enable ? 'Enabled' : 'Disabled'}`)
        .setDescription(`Auto-moderation system has been ${enable ? 'activated' : 'deactivated'}.`)
        .setColor(enable ? 0x28a745 : 0x6c757d)
        .setTimestamp();

      if (enable) {
        embed.addFields({
          name: 'System Active',
          value: 'All configured filters are now monitoring your server for violations.',
          inline: false
        });
      } else {
        embed.addFields({
          name: 'System Inactive',
          value: 'Auto-moderation filters have been temporarily disabled. Use `/automod enable` to reactivate.',
          inline: false
        });
      }

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Auto-moderation ${enable ? 'enabled' : 'disabled'}`, {
        guild: interaction.guild!.id,
        moderator: interaction.user.id
      });

    } catch (error) {
      logger.error('Failed to toggle automod status', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id,
        enable
      });

      await interaction.editReply({
        content: '❌ Failed to update auto-moderation status. Please try again.'
      });
    }
  },

  async handleWhitelist(interaction: CommandInteraction) {
    const action = interaction.options.get('action', true).value as string;
    const channel = interaction.options.getChannel('channel');
    const role = interaction.options.getRole('role');

    await interaction.deferReply({ ephemeral: true });

    try {
      const config = await moderationService.getAutomodConfig(interaction.guild!.id);

      switch (action) {
        case 'add_channel':
          if (!channel) {
            await interaction.editReply({ content: '❌ Please specify a channel to whitelist.' });
            return;
          }
          if (!config.excludedChannels.includes(channel.id)) {
            config.excludedChannels.push(channel.id);
            await database.updateAutomodConfig(interaction.guild!.id, {
              excludedChannels: JSON.stringify(config.excludedChannels)
            });
            await interaction.editReply({ content: `✅ Added ${channel} to whitelist.` });
          } else {
            await interaction.editReply({ content: '❌ Channel is already whitelisted.' });
          }
          break;

        case 'remove_channel':
          if (!channel) {
            await interaction.editReply({ content: '❌ Please specify a channel to remove.' });
            return;
          }
          const channelIndex = config.excludedChannels.indexOf(channel.id);
          if (channelIndex > -1) {
            config.excludedChannels.splice(channelIndex, 1);
            await database.updateAutomodConfig(interaction.guild!.id, {
              excludedChannels: JSON.stringify(config.excludedChannels)
            });
            await interaction.editReply({ content: `✅ Removed ${channel} from whitelist.` });
          } else {
            await interaction.editReply({ content: '❌ Channel is not whitelisted.' });
          }
          break;

        case 'add_role':
          if (!role) {
            await interaction.editReply({ content: '❌ Please specify a role to whitelist.' });
            return;
          }
          if (!config.excludedRoles.includes(role.id)) {
            config.excludedRoles.push(role.id);
            await database.updateAutomodConfig(interaction.guild!.id, {
              excludedRoles: JSON.stringify(config.excludedRoles)
            });
            await interaction.editReply({ content: `✅ Added ${role} to whitelist.` });
          } else {
            await interaction.editReply({ content: '❌ Role is already whitelisted.' });
          }
          break;

        case 'remove_role':
          if (!role) {
            await interaction.editReply({ content: '❌ Please specify a role to remove.' });
            return;
          }
          const roleIndex = config.excludedRoles.indexOf(role.id);
          if (roleIndex > -1) {
            config.excludedRoles.splice(roleIndex, 1);
            await database.updateAutomodConfig(interaction.guild!.id, {
              excludedRoles: JSON.stringify(config.excludedRoles)
            });
            await interaction.editReply({ content: `✅ Removed ${role} from whitelist.` });
          } else {
            await interaction.editReply({ content: '❌ Role is not whitelisted.' });
          }
          break;

        case 'list':
          const listEmbed = new EmbedBuilder()
            .setTitle('🛡️ Auto-Mod Whitelist')
            .setColor(0x17a2b8)
            .addFields(
              {
                name: 'Whitelisted Channels',
                value: config.excludedChannels.length > 0 
                  ? config.excludedChannels.map(id => `<#${id}>`).join('\n')
                  : 'None',
                inline: true
              },
              {
                name: 'Whitelisted Roles',
                value: config.excludedRoles.length > 0
                  ? config.excludedRoles.map(id => `<@&${id}>`).join('\n')
                  : 'None',
                inline: true
              }
            )
            .setTimestamp();

          await interaction.editReply({ embeds: [listEmbed] });
          break;
      }

    } catch (error) {
      logger.error('Failed to handle whitelist command', {
        error: error instanceof Error ? error.message : 'Unknown error',
        guild: interaction.guild?.id,
        action
      });

      await interaction.editReply({
        content: '❌ Failed to update whitelist. Please try again.'
      });
    }
  },

  async handleFilter(interaction: CommandInteraction) {
    const filterType = interaction.options.get('type', true).value as string;
    
    await interaction.reply({
      content: `🛠️ **${filterType.toUpperCase()} Filter Configuration**\n\nThis feature allows fine-tuning of specific filter parameters. Use the setup wizard with \`/automod setup\` for comprehensive configuration, or contact an administrator for advanced filter customization.`,
      ephemeral: true
    });
  },

  cooldown: 5,
};