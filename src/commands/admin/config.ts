import { SlashCommandBuilder, ChatInputCommandInteraction, EmbedBuilder, PermissionFlagsBits, ChannelType } from 'discord.js';
import { ConfigService } from '../../services/configService';
import { checkAdminPermission, logAdminCommand } from '../../utils/permissions';

const configService = new ConfigService();

export default {
  data: new SlashCommandBuilder()
    .setName('config')
    .setDescription('Manage bot configuration')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(subcommand =>
      subcommand
        .setName('view')
        .setDescription('View current bot configuration')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('set')
        .setDescription('Set configuration values')
        .addStringOption(option =>
          option.setName('setting')
            .setDescription('Configuration setting to modify')
            .addChoices(
              { name: 'Moderation Channel', value: 'moderation_channel' },
              { name: 'Welcome Channel', value: 'welcome_channel' },
              { name: 'GitHub Channel', value: 'github_channel' },
              { name: 'Ticket Category', value: 'ticket_category' },
              { name: 'Auto Role', value: 'auto_role' },
              { name: 'Log Channel', value: 'log_channel' },
              { name: 'Bot Prefix', value: 'prefix' },
              { name: 'Welcome Message', value: 'welcome_message' }
            )
            .setRequired(true)
        )
        .addStringOption(option =>
          option.setName('value')
            .setDescription('New value for the setting')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('reset')
        .setDescription('Reset configuration to defaults')
        .addStringOption(option =>
          option.setName('setting')
            .setDescription('Setting to reset (leave empty to reset all)')
            .addChoices(
              { name: 'Moderation Settings', value: 'moderation' },
              { name: 'Welcome Settings', value: 'welcome' },
              { name: 'GitHub Settings', value: 'github' },
              { name: 'Ticket Settings', value: 'tickets' },
              { name: 'All Settings', value: 'all' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('export')
        .setDescription('Export current configuration')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('import')
        .setDescription('Import configuration from JSON')
        .addStringOption(option =>
          option.setName('config_json')
            .setDescription('Configuration JSON to import')
            .setRequired(true)
        )
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    // Check admin permissions first
    if (!await checkAdminPermission(interaction)) {
      return;
    }

    if (!interaction.guild) {
      await interaction.reply({
        content: '❌ This command can only be used in a server.',
        ephemeral: true
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();
    logAdminCommand(interaction, `config ${subcommand}`);
    
    try {
      switch (subcommand) {
        case 'view':
          await this.handleView(interaction);
          break;
        case 'set':
          await this.handleSet(interaction);
          break;
        case 'reset':
          await this.handleReset(interaction);
          break;
        case 'export':
          await this.handleExport(interaction);
          break;
        case 'import':
          await this.handleImport(interaction);
          break;
      }
    } catch (error) {
      await interaction.reply({
        content: '❌ Error managing configuration. Please try again later.',
        ephemeral: true
      });
    }
  },

  async handleView(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });

    const config = await configService.getGuildConfig(interaction.guild!.id);

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('⚙️ Bot Configuration')
      .setDescription(`Configuration for ${interaction.guild!.name}`)
      .setTimestamp();

    // Channels Configuration
    const channelFields = [];
    if (config.channels.moderation) {
      channelFields.push(`**Moderation:** <#${config.channels.moderation}>`);
    }
    if (config.channels.welcome) {
      channelFields.push(`**Welcome:** <#${config.channels.welcome}>`);
    }
    if (config.channels.github) {
      channelFields.push(`**GitHub:** <#${config.channels.github}>`);
    }
    if (config.channels.logs) {
      channelFields.push(`**Logs:** <#${config.channels.logs}>`);
    }

    if (channelFields.length > 0) {
      embed.addFields({
        name: '📺 Channels',
        value: channelFields.join('\n'),
        inline: false
      });
    }

    // Roles Configuration
    const roleFields = [];
    if (config.roles.autoRole) {
      roleFields.push(`**Auto Role:** <@&${config.roles.autoRole}>`);
    }
    if (config.roles.moderator) {
      roleFields.push(`**Moderator:** <@&${config.roles.moderator}>`);
    }
    if (config.roles.contributor) {
      roleFields.push(`**Contributor:** <@&${config.roles.contributor}>`);
    }

    if (roleFields.length > 0) {
      embed.addFields({
        name: '👥 Roles',
        value: roleFields.join('\n'),
        inline: false
      });
    }

    // Moderation Settings
    embed.addFields({
      name: '🛡️ Moderation',
      value: [
        `**Auto Mod:** ${config.moderation.autoMod ? '✅ Enabled' : '❌ Disabled'}`,
        `**Warn Threshold:** ${config.moderation.warnThreshold}`,
        `**Mute Duration:** ${config.moderation.muteDuration}m`,
        `**Delete Spam:** ${config.moderation.deleteSpam ? '✅ Yes' : '❌ No'}`
      ].join('\n'),
      inline: true
    });

    // Welcome Settings
    embed.addFields({
      name: '👋 Welcome',
      value: [
        `**Enabled:** ${config.welcome.enabled ? '✅ Yes' : '❌ No'}`,
        `**DM Users:** ${config.welcome.dmUser ? '✅ Yes' : '❌ No'}`,
        `**Auto Role:** ${config.welcome.autoRole ? '✅ Yes' : '❌ No'}`,
        `**Message Set:** ${config.welcome.message ? '✅ Yes' : '❌ No'}`
      ].join('\n'),
      inline: true
    });

    // Ticket Settings
    embed.addFields({
      name: '🎫 Tickets',
      value: [
        `**Category:** ${config.tickets.categoryId ? `<#${config.tickets.categoryId}>` : 'Not set'}`,
        `**Auto Close:** ${config.tickets.autoClose}h`,
        `**Max per User:** ${config.tickets.maxPerUser}`,
        `**Transcript:** ${config.tickets.saveTranscripts ? '✅ Yes' : '❌ No'}`
      ].join('\n'),
      inline: true
    });

    // General Settings
    embed.addFields({
      name: '⚙️ General',
      value: [
        `**Prefix:** \`${config.general.prefix}\``,
        `**Language:** ${config.general.language}`,
        `**Timezone:** ${config.general.timezone}`,
        `**Debug Mode:** ${config.general.debugMode ? '✅ On' : '❌ Off'}`
      ].join('\n'),
      inline: false
    });

    embed.setFooter({
      text: `Config ID: ${config.guildId} • Last updated: ${config.updatedAt.toLocaleDateString()}`
    });

    await interaction.editReply({ embeds: [embed] });
  },

  async handleSet(interaction: ChatInputCommandInteraction) {
    const setting = interaction.options.get('setting', true).value as string;
    const value = interaction.options.get('value', true).value as string;

    await interaction.deferReply({ ephemeral: true });

    try {
      const result = await configService.updateSetting(interaction.guild!.id, setting, value, interaction);
      
      if (result.success) {
        const embed = new EmbedBuilder()
          .setColor(0x10b981)
          .setTitle('✅ Configuration Updated')
          .setDescription(`Successfully updated **${result.settingName}**`)
          .addFields(
            { name: 'Setting', value: result.settingName, inline: true },
            { name: 'New Value', value: result.displayValue, inline: true }
          )
          .setTimestamp();

        await interaction.editReply({ embeds: [embed] });
      } else {
        await interaction.editReply(`❌ ${result.error}`);
      }
    } catch (error) {
      await interaction.editReply('❌ Failed to update configuration. Please try again.');
    }
  },

  async handleReset(interaction: ChatInputCommandInteraction) {
    const setting = interaction.options.get('setting')?.value as string || 'all';

    await interaction.deferReply({ ephemeral: true });

    try {
      const result = await configService.resetSettings(interaction.guild!.id, setting);
      
      const embed = new EmbedBuilder()
        .setColor(0xf59e0b)
        .setTitle('🔄 Configuration Reset')
        .setDescription(`Successfully reset **${result.category}** settings to defaults`)
        .addFields({
          name: 'Reset Items',
          value: result.resetItems.join('\n') || 'No items to reset',
          inline: false
        })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply('❌ Failed to reset configuration. Please try again.');
    }
  },

  async handleExport(interaction: ChatInputCommandInteraction) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const config = await configService.getGuildConfig(interaction.guild!.id);
      const exportData = configService.exportConfig(config);

      const embed = new EmbedBuilder()
        .setColor(0x3b82f6)
        .setTitle('📤 Configuration Export')
        .setDescription('Your server configuration has been exported')
        .addFields({
          name: '📋 Export Data',
          value: `\`\`\`json\n${JSON.stringify(exportData, null, 2).substring(0, 1800)}\`\`\``,
          inline: false
        })
        .setTimestamp();

      if (JSON.stringify(exportData, null, 2).length > 1800) {
        embed.setFooter({ text: 'Note: Configuration truncated for display. Full config available on request.' });
      }

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply('❌ Failed to export configuration. Please try again.');
    }
  },

  async handleImport(interaction: ChatInputCommandInteraction) {
    const configJson = interaction.options.get('config_json', true).value as string;

    await interaction.deferReply({ ephemeral: true });

    try {
      const parsedConfig = JSON.parse(configJson);
      const result = await configService.importConfig(interaction.guild!.id, parsedConfig);

      if (result.success) {
        const embed = new EmbedBuilder()
          .setColor(0x10b981)
          .setTitle('📥 Configuration Imported')
          .setDescription('Configuration has been successfully imported')
          .addFields(
            { name: 'Imported Settings', value: result.importedSettings.join('\n'), inline: false },
            { name: 'Warnings', value: result.warnings.length > 0 ? result.warnings.join('\n') : 'None', inline: false }
          )
          .setTimestamp();

        await interaction.editReply({ embeds: [embed] });
      } else {
        await interaction.editReply(`❌ Import failed: ${result.error}`);
      }
    } catch (error) {
      await interaction.editReply('❌ Invalid JSON format. Please check your configuration data.');
    }
  },

  cooldown: 5,
};