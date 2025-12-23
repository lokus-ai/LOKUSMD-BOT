/**
 * Integration Hub Commands
 *
 * Commands for managing external integrations:
 * - /integrations list - Show all integrations
 * - /integrations enable - Enable an integration
 * - /integrations disable - Disable an integration
 * - /integrations config - Configure an integration
 * - /integrations test - Test integration connection
 */

import {
  SlashCommandBuilder,
  CommandInteraction,
  EmbedBuilder,
  PermissionFlagsBits,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} from 'discord.js';
import { IntegrationHubService, IntegrationType } from '../../services/integrationHub';

// ==================== LIST INTEGRATIONS ====================

export const listCommand = {
  data: new SlashCommandBuilder()
    .setName('integrations-list')
    .setDescription('List all available integrations')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction: CommandInteraction, integrationHub: IntegrationHubService) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const integrations = await integrationHub.getIntegrations(interaction.guildId!);

      const embed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle('Integration Hub')
        .setDescription('Manage external integrations for your server')
        .setTimestamp();

      // Define all available integrations
      const allIntegrations: Array<{ type: IntegrationType; name: string; description: string; emoji: string }> = [
        { type: 'github', name: 'GitHub', description: 'Code repository and PR management', emoji: '<:github:123456789>' },
        { type: 'trello', name: 'Trello', description: 'Project board updates', emoji: '📋' },
        { type: 'notion', name: 'Notion', description: 'Database change notifications', emoji: '📝' },
        { type: 'jira', name: 'Jira', description: 'Issue tracking and sprint updates', emoji: '🎯' },
        { type: 'linear', name: 'Linear', description: 'Modern issue tracking', emoji: '⚡' },
        { type: 'twitter', name: 'Twitter', description: 'Social media cross-posting', emoji: '🐦' },
        { type: 'linkedin', name: 'LinkedIn', description: 'Professional updates', emoji: '💼' },
        { type: 'blog', name: 'Blog', description: 'Article previews and updates', emoji: '📰' },
      ];

      for (const intDef of allIntegrations) {
        const existing = integrations.find(i => i.type === intDef.type);
        const status = existing
          ? existing.enabled
            ? '✅ Enabled'
            : '❌ Disabled'
          : '⚪ Not Configured';

        const channels = existing && existing.channels.length > 0
          ? `Channels: ${existing.channels.map(c => `<#${c}>`).join(', ')}`
          : 'No channels configured';

        embed.addFields({
          name: `${intDef.emoji} ${intDef.name}`,
          value: `${intDef.description}\n**Status:** ${status}\n${channels}`,
          inline: true,
        });
      }

      embed.setFooter({ text: 'Use /integrations-enable to enable an integration' });

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply('Error fetching integrations. Please try again.');
    }
  },
};

// ==================== ENABLE INTEGRATION ====================

export const enableCommand = {
  data: new SlashCommandBuilder()
    .setName('integrations-enable')
    .setDescription('Enable an integration')
    .addStringOption(option =>
      option.setName('type')
        .setDescription('Integration type')
        .setRequired(true)
        .addChoices(
          { name: 'GitHub', value: 'github' },
          { name: 'Trello', value: 'trello' },
          { name: 'Notion', value: 'notion' },
          { name: 'Jira', value: 'jira' },
          { name: 'Linear', value: 'linear' },
          { name: 'Twitter', value: 'twitter' },
          { name: 'LinkedIn', value: 'linkedin' },
          { name: 'Blog', value: 'blog' }
        )
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction: CommandInteraction, integrationHub: IntegrationHubService) {
    const type = interaction.options.get('type', true).value as IntegrationType;

    // Show configuration instructions based on type
    const configInstructions = getConfigInstructions(type);

    const embed = new EmbedBuilder()
      .setColor(0x28a745)
      .setTitle(`Enable ${type.charAt(0).toUpperCase() + type.slice(1)} Integration`)
      .setDescription(configInstructions.description)
      .addFields(
        { name: 'Required Configuration', value: configInstructions.required, inline: false },
        { name: 'Next Steps', value: configInstructions.steps, inline: false }
      );

    await interaction.reply({ embeds: [embed], ephemeral: true });
  },
};

// ==================== DISABLE INTEGRATION ====================

export const disableCommand = {
  data: new SlashCommandBuilder()
    .setName('integrations-disable')
    .setDescription('Disable an integration')
    .addStringOption(option =>
      option.setName('type')
        .setDescription('Integration type')
        .setRequired(true)
        .addChoices(
          { name: 'GitHub', value: 'github' },
          { name: 'Trello', value: 'trello' },
          { name: 'Notion', value: 'notion' },
          { name: 'Jira', value: 'jira' },
          { name: 'Linear', value: 'linear' },
          { name: 'Twitter', value: 'twitter' },
          { name: 'LinkedIn', value: 'linkedin' },
          { name: 'Blog', value: 'blog' }
        )
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction: CommandInteraction, integrationHub: IntegrationHubService) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const type = interaction.options.get('type', true).value as IntegrationType;
      const success = await integrationHub.disableIntegration(interaction.guildId!, type);

      if (success) {
        await interaction.editReply({
          content: `✅ Successfully disabled **${type}** integration.\n\nYou can re-enable it anytime with \`/integrations-enable\`.`,
        });
      } else {
        await interaction.editReply('Failed to disable integration. Please try again.');
      }
    } catch (error) {
      await interaction.editReply('Error disabling integration. Please try again.');
    }
  },
};

// ==================== TEST INTEGRATION ====================

export const testCommand = {
  data: new SlashCommandBuilder()
    .setName('integrations-test')
    .setDescription('Test an integration connection')
    .addStringOption(option =>
      option.setName('type')
        .setDescription('Integration type')
        .setRequired(true)
        .addChoices(
          { name: 'GitHub', value: 'github' },
          { name: 'Trello', value: 'trello' },
          { name: 'Notion', value: 'notion' },
          { name: 'Jira', value: 'jira' },
          { name: 'Linear', value: 'linear' }
        )
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction: CommandInteraction, integrationHub: IntegrationHubService) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const type = interaction.options.get('type', true).value as IntegrationType;
      const result = await integrationHub.testIntegration(interaction.guildId!, type);

      const embed = new EmbedBuilder()
        .setColor(result.success ? 0x28a745 : 0xd73a49)
        .setTitle(`${type.charAt(0).toUpperCase() + type.slice(1)} Integration Test`)
        .setDescription(result.message)
        .addFields({
          name: 'Status',
          value: result.success ? '✅ Connected' : '❌ Failed',
          inline: true,
        })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply('Error testing integration. Please try again.');
    }
  },
};

// ==================== CONFIG INTEGRATION ====================

export const configCommand = {
  data: new SlashCommandBuilder()
    .setName('integrations-config')
    .setDescription('View integration configuration')
    .addStringOption(option =>
      option.setName('type')
        .setDescription('Integration type')
        .setRequired(true)
        .addChoices(
          { name: 'GitHub', value: 'github' },
          { name: 'Trello', value: 'trello' },
          { name: 'Notion', value: 'notion' },
          { name: 'Jira', value: 'jira' },
          { name: 'Linear', value: 'linear' },
          { name: 'Twitter', value: 'twitter' },
          { name: 'LinkedIn', value: 'linkedin' },
          { name: 'Blog', value: 'blog' }
        )
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),

  async execute(interaction: CommandInteraction, integrationHub: IntegrationHubService) {
    await interaction.deferReply({ ephemeral: true });

    try {
      const type = interaction.options.get('type', true).value as IntegrationType;
      const integration = await integrationHub.getIntegration(interaction.guildId!, type);

      if (!integration) {
        await interaction.editReply({
          content: `**${type}** integration is not configured.\n\nUse \`/integrations-enable ${type}\` to set it up.`,
        });
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(integration.enabled ? 0x28a745 : 0x6f42c1)
        .setTitle(`${integration.name} Configuration`)
        .setDescription(`Status: ${integration.enabled ? '✅ Enabled' : '❌ Disabled'}`)
        .addFields(
          {
            name: 'Channels',
            value: integration.channels.length > 0
              ? integration.channels.map(c => `<#${c}>`).join(', ')
              : 'None configured',
            inline: false,
          },
          {
            name: 'Configuration',
            value: Object.keys(integration.config).length > 0
              ? Object.entries(integration.config)
                .filter(([key]) => !key.toLowerCase().includes('token') && !key.toLowerCase().includes('secret'))
                .map(([key, value]) => `**${key}:** ${value}`)
                .join('\n') || 'No public configuration'
              : 'No configuration',
            inline: false,
          }
        )
        .setFooter({ text: `Created: ${integration.created_at?.toLocaleDateString()}` })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      await interaction.editReply('Error fetching configuration. Please try again.');
    }
  },
};

// ==================== HELPER FUNCTIONS ====================

function getConfigInstructions(type: IntegrationType): { description: string; required: string; steps: string } {
  const instructions: Record<IntegrationType, { description: string; required: string; steps: string }> = {
    github: {
      description: 'Connect your GitHub repository to receive updates about PRs, issues, commits, and releases.',
      required: '• GitHub Personal Access Token\n• Repository name (owner/repo)\n• Webhook URL',
      steps: '1. Create a Personal Access Token in GitHub Settings\n2. Configure webhook in repository settings\n3. Use `/github-config` to complete setup',
    },
    trello: {
      description: 'Receive notifications when cards are moved, created, or updated on your Trello boards.',
      required: '• Trello API Key\n• Trello API Token\n• Board ID',
      steps: '1. Get API credentials from https://trello.com/app-key\n2. Configure webhook for your board\n3. Specify Discord channels for notifications',
    },
    notion: {
      description: 'Get notified about database changes and page updates in your Notion workspace.',
      required: '• Notion Integration Token\n• Database ID',
      steps: '1. Create integration at https://www.notion.so/my-integrations\n2. Share database with integration\n3. Configure notification channels',
    },
    jira: {
      description: 'Track issue status changes, assignments, and sprint updates from Jira.',
      required: '• Jira domain\n• Email address\n• API Token',
      steps: '1. Generate API token from Jira account settings\n2. Configure webhook in Jira project\n3. Map Jira projects to Discord channels',
    },
    linear: {
      description: 'Modern issue tracking integration for development workflows.',
      required: '• Linear API Key\n• Team ID',
      steps: '1. Create API key in Linear settings\n2. Configure webhook\n3. Specify notification channels',
    },
    twitter: {
      description: 'Automatically cross-post major announcements to Twitter.',
      required: '• Twitter API Key\n• API Secret\n• Access Token\n• Access Token Secret',
      steps: '1. Create Twitter Developer account\n2. Generate API credentials\n3. Configure posting rules',
    },
    linkedin: {
      description: 'Share professional updates and milestones on LinkedIn.',
      required: '• LinkedIn API Credentials\n• Organization Page ID',
      steps: '1. Create LinkedIn App\n2. Get authorization\n3. Configure posting rules',
    },
    blog: {
      description: 'Post article previews and blog updates to Discord.',
      required: '• Blog RSS/API URL\n• (Optional) API Key',
      steps: '1. Configure RSS feed or API endpoint\n2. Set update frequency\n3. Choose notification channel',
    },
  };

  return instructions[type] || {
    description: 'Integration configuration',
    required: 'See documentation',
    steps: 'Contact administrator',
  };
}

/**
 * Export all integration commands
 */
export const integrationCommands = {
  list: listCommand,
  enable: enableCommand,
  disable: disableCommand,
  test: testCommand,
  config: configCommand,
};
