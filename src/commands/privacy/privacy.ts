/**
 * Privacy Commands
 * GDPR compliance - data export, deletion, viewing, and consent management
 */

import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, AttachmentBuilder } from 'discord.js';
import { complianceService } from '../../services/complianceService';
import logger from '../../utils/logger';

export default {
  data: new SlashCommandBuilder()
    .setName('privacy')
    .setDescription('Manage your personal data and privacy settings')
    .addSubcommand(subcommand =>
      subcommand
        .setName('export')
        .setDescription('Export all your personal data (GDPR Article 15)')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('delete')
        .setDescription('Request deletion of your personal data (GDPR Article 17 - Right to be Forgotten)')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('view')
        .setDescription('View what data is stored about you')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('consent')
        .setDescription('Manage your consent preferences')
        .addStringOption(option =>
          option
            .setName('type')
            .setDescription('Type of consent to manage')
            .setRequired(true)
            .addChoices(
              { name: 'Analytics', value: 'analytics' },
              { name: 'Marketing', value: 'marketing' },
              { name: 'Data Processing', value: 'data_processing' },
              { name: 'Third Party Sharing', value: 'third_party' }
            )
        )
        .addBooleanOption(option =>
          option
            .setName('granted')
            .setDescription('Grant or revoke consent')
            .setRequired(true)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('settings')
        .setDescription('View and manage your privacy settings')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('status')
        .setDescription('Check the status of your data deletion request')
    ),

  async execute(interaction: CommandInteraction) {
    try {
      if (!interaction.guildId) {
        await interaction.reply({
          content: 'This command can only be used in a server!',
          ephemeral: true
        });
        return;
      }

      await interaction.deferReply({ ephemeral: true });

      const subcommand = interaction.options.data[0].name;

      switch (subcommand) {
        case 'export':
          await this.handleExport(interaction);
          break;
        case 'delete':
          await this.handleDelete(interaction);
          break;
        case 'view':
          await this.handleView(interaction);
          break;
        case 'consent':
          await this.handleConsent(interaction);
          break;
        case 'settings':
          await this.handleSettings(interaction);
          break;
        case 'status':
          await this.handleStatus(interaction);
          break;
        default:
          await interaction.editReply('Unknown subcommand');
      }
    } catch (error) {
      logger.error('Error in privacy command:', error);
      await interaction.editReply({
        content: 'An error occurred while processing your privacy request.'
      });
    }
  },

  async handleExport(interaction: CommandInteraction) {
    try {
      const exportData = await complianceService.exportUserData(
        interaction.user.id,
        interaction.guildId!,
        interaction.user
      );

      const embed = complianceService.formatDataExportEmbed(exportData);

      // Create JSON file
      const jsonData = JSON.stringify(exportData, null, 2);
      const buffer = Buffer.from(jsonData, 'utf-8');
      const attachment = new AttachmentBuilder(buffer, {
        name: `data-export-${interaction.user.id}-${Date.now()}.json`
      });

      await interaction.editReply({
        content: '✅ Your data export is ready!',
        embeds: [embed],
        files: [attachment]
      });

      // Send additional info
      const infoEmbed = new EmbedBuilder()
        .setTitle('📋 About Your Data Export')
        .setColor(0x0099ff)
        .setDescription('Your personal data has been exported in accordance with GDPR Article 15 (Right of Access).')
        .addFields(
          {
            name: 'What\'s Included',
            value: [
              '• Profile information',
              '• Ticket history',
              '• Warning records',
              '• Moderation history',
              '• Audit logs',
              '• Privacy settings'
            ].join('\n'),
            inline: true
          },
          {
            name: 'File Format',
            value: 'The attached JSON file contains all your data in a structured, machine-readable format.',
            inline: true
          },
          {
            name: '🔒 Security Notice',
            value: 'This data contains sensitive information. Please keep it secure and do not share it with untrusted parties.',
            inline: false
          }
        )
        .setFooter({ text: 'Data exported under GDPR Article 15 - Right of Access' })
        .setTimestamp();

      await interaction.followUp({ embeds: [infoEmbed], ephemeral: true });

      logger.info(`Data export completed for user ${interaction.user.tag}`);
    } catch (error) {
      logger.error('Error exporting user data:', error);
      await interaction.editReply('Failed to export your data. Please contact an administrator if the issue persists.');
    }
  },

  async handleDelete(interaction: CommandInteraction) {
    try {
      // Show confirmation message first
      const confirmEmbed = new EmbedBuilder()
        .setTitle('⚠️ Data Deletion Request')
        .setColor(0xff0000)
        .setDescription('You are about to request deletion of all your personal data.')
        .addFields(
          {
            name: 'What will be deleted',
            value: [
              '• Your warnings and violation history',
              '• Your privacy settings',
              '• Your encrypted personal data',
              '• Your activity logs (where legally permissible)'
            ].join('\n'),
            inline: false
          },
          {
            name: 'What will be retained',
            value: [
              '• Moderation logs (required for server safety)',
              '• Consent records (required for compliance)',
              '• Critical security audit logs'
            ].join('\n'),
            inline: false
          },
          {
            name: '⚠️ Important',
            value: 'This action cannot be undone. Your data will be permanently deleted within 30 days in accordance with GDPR Article 17.',
            inline: false
          }
        )
        .setFooter({ text: 'GDPR Article 17 - Right to be Forgotten' });

      await interaction.editReply({
        content: '**Please review this information carefully before proceeding.**',
        embeds: [confirmEmbed]
      });

      // In a real implementation, you'd add buttons for confirmation
      // For now, we'll process the request
      const deletionRequest = await complianceService.requestDataDeletion(
        interaction.user.id,
        interaction.guildId!
      );

      const resultEmbed = new EmbedBuilder()
        .setTitle('✅ Data Deletion Request Submitted')
        .setColor(0x00ff00)
        .setDescription('Your data deletion request has been submitted and will be processed within 30 days.')
        .addFields(
          { name: 'Request ID', value: deletionRequest.id, inline: true },
          { name: 'Status', value: deletionRequest.status, inline: true },
          { name: 'Submitted', value: new Date(deletionRequest.requestedAt).toLocaleString(), inline: true },
          {
            name: 'Next Steps',
            value: [
              '1. Your request will be reviewed by our team',
              '2. Data will be deleted within 30 days',
              '3. You will receive confirmation once complete',
              '',
              'Use `/privacy status` to check your request status'
            ].join('\n'),
            inline: false
          }
        )
        .setFooter({ text: 'You can use /privacy status to check the progress of your request' });

      await interaction.followUp({ embeds: [resultEmbed], ephemeral: true });

      logger.info(`Data deletion requested by user ${interaction.user.tag}`);
    } catch (error) {
      logger.error('Error requesting data deletion:', error);
      await interaction.editReply('Failed to submit deletion request. Please contact an administrator.');
    }
  },

  async handleView(interaction: CommandInteraction) {
    try {
      const settings = await complianceService.getPrivacySettings(interaction.user.id, interaction.guildId!);

      const embed = new EmbedBuilder()
        .setTitle('📊 Your Stored Data Overview')
        .setColor(0x0099ff)
        .setDescription('Here\'s an overview of the data we store about you.')
        .addFields(
          {
            name: 'Data Categories',
            value: [
              '✅ Profile Information',
              settings.messageHistory ? '✅ Message History' : '❌ Message History',
              settings.activityTracking ? '✅ Activity Tracking' : '❌ Activity Tracking',
              settings.analytics ? '✅ Analytics Data' : '❌ Analytics Data',
              '✅ Moderation Records',
              '✅ Security Audit Logs'
            ].join('\n'),
            inline: true
          },
          {
            name: 'Privacy Settings',
            value: [
              `Data Collection: ${settings.dataCollection ? '✅ Enabled' : '❌ Disabled'}`,
              `Public Profile: ${settings.publicProfile ? '✅ Visible' : '❌ Hidden'}`,
              `Analytics: ${settings.analytics ? '✅ Enabled' : '❌ Disabled'}`,
              `Marketing: ${settings.marketing ? '✅ Opted In' : '❌ Opted Out'}`,
              `Third Party Sharing: ${settings.thirdPartySharing ? '✅ Allowed' : '❌ Blocked'}`
            ].join('\n'),
            inline: true
          },
          {
            name: 'Your Rights',
            value: [
              '• `/privacy export` - Export all your data',
              '• `/privacy delete` - Request data deletion',
              '• `/privacy consent` - Manage consent',
              '• `/privacy settings` - Update settings'
            ].join('\n'),
            inline: false
          }
        )
        .setFooter({ text: 'Protected under GDPR regulations' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      logger.error('Error viewing user data:', error);
      await interaction.editReply('Failed to retrieve your data overview.');
    }
  },

  async handleConsent(interaction: CommandInteraction) {
    try {
      const consentType = interaction.options.data[0].options?.find(opt => opt.name === 'type')?.value as string;
      const granted = interaction.options.data[0].options?.find(opt => opt.name === 'granted')?.value as boolean;

      await complianceService.recordConsent({
        userId: interaction.user.id,
        guildId: interaction.guildId!,
        consentType: consentType as any,
        granted,
        version: '1.0'
      });

      const embed = new EmbedBuilder()
        .setTitle(granted ? '✅ Consent Granted' : '❌ Consent Revoked')
        .setColor(granted ? 0x00ff00 : 0xff0000)
        .setDescription(`Your consent preference for **${consentType}** has been updated.`)
        .addFields(
          { name: 'Consent Type', value: consentType, inline: true },
          { name: 'Status', value: granted ? 'Granted' : 'Revoked', inline: true },
          { name: 'Updated', value: new Date().toLocaleString(), inline: true }
        )
        .setFooter({ text: 'Your privacy choices are important to us' });

      const descriptions: Record<string, string> = {
        analytics: 'We will ' + (granted ? 'collect' : 'not collect') + ' analytics data about your activity to improve our services.',
        marketing: 'You will ' + (granted ? 'receive' : 'not receive') + ' marketing communications and promotional content.',
        data_processing: 'We ' + (granted ? 'may' : 'will not') + ' process your data for additional purposes beyond core functionality.',
        third_party: 'Your data ' + (granted ? 'may be shared' : 'will not be shared') + ' with approved third-party services.'
      };

      embed.addFields({
        name: 'What this means',
        value: descriptions[consentType] || 'Your preference has been recorded.',
        inline: false
      });

      await interaction.editReply({ embeds: [embed] });

      logger.info(`Consent ${granted ? 'granted' : 'revoked'} by ${interaction.user.tag} for ${consentType}`);
    } catch (error) {
      logger.error('Error updating consent:', error);
      await interaction.editReply('Failed to update your consent preferences.');
    }
  },

  async handleSettings(interaction: CommandInteraction) {
    try {
      const settings = await complianceService.getPrivacySettings(interaction.user.id, interaction.guildId!);

      const embed = new EmbedBuilder()
        .setTitle('⚙️ Privacy Settings')
        .setColor(0x0099ff)
        .setDescription('Your current privacy settings and data collection preferences.')
        .addFields(
          {
            name: '📊 Data Collection',
            value: [
              `**General Data Collection**: ${settings.dataCollection ? '✅ Enabled' : '❌ Disabled'}`,
              `**Analytics**: ${settings.analytics ? '✅ Enabled' : '❌ Disabled'}`,
              `**Activity Tracking**: ${settings.activityTracking ? '✅ Enabled' : '❌ Disabled'}`,
              `**Message History**: ${settings.messageHistory ? '✅ Stored' : '❌ Not Stored'}`
            ].join('\n'),
            inline: true
          },
          {
            name: '🔒 Privacy Options',
            value: [
              `**Public Profile**: ${settings.publicProfile ? '✅ Visible' : '❌ Hidden'}`,
              `**Marketing**: ${settings.marketing ? '✅ Opted In' : '❌ Opted Out'}`,
              `**Third Party Sharing**: ${settings.thirdPartySharing ? '✅ Allowed' : '❌ Blocked'}`
            ].join('\n'),
            inline: true
          },
          {
            name: '💡 How to Update',
            value: 'Use `/privacy consent <type> <true/false>` to change individual settings.\n\nAvailable types: analytics, marketing, data_processing, third_party',
            inline: false
          }
        )
        .setFooter({ text: 'GDPR Compliant • Your data, your choice' })
        .setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      logger.error('Error fetching privacy settings:', error);
      await interaction.editReply('Failed to retrieve your privacy settings.');
    }
  },

  async handleStatus(interaction: CommandInteraction) {
    try {
      const deletionRequest = await complianceService.getDeletionRequestStatus(
        interaction.user.id,
        interaction.guildId!
      );

      if (!deletionRequest) {
        await interaction.editReply({
          content: 'You do not have any active data deletion requests.',
        });
        return;
      }

      const statusColors: Record<string, number> = {
        pending: 0xffaa00,
        processing: 0x0099ff,
        completed: 0x00ff00,
        failed: 0xff0000
      };

      const statusEmojis: Record<string, string> = {
        pending: '⏳',
        processing: '⚙️',
        completed: '✅',
        failed: '❌'
      };

      const embed = new EmbedBuilder()
        .setTitle(`${statusEmojis[deletionRequest.status]} Data Deletion Request Status`)
        .setColor(statusColors[deletionRequest.status])
        .addFields(
          { name: 'Request ID', value: deletionRequest.id, inline: true },
          { name: 'Status', value: deletionRequest.status.toUpperCase(), inline: true },
          { name: 'Submitted', value: new Date(deletionRequest.requestedAt).toLocaleString(), inline: true }
        );

      if (deletionRequest.processedAt) {
        embed.addFields({
          name: 'Processed',
          value: new Date(deletionRequest.processedAt).toLocaleString(),
          inline: true
        });
      }

      if (deletionRequest.deletedRecords > 0) {
        embed.addFields({
          name: 'Records Deleted',
          value: deletionRequest.deletedRecords.toString(),
          inline: true
        });
      }

      if (deletionRequest.error) {
        embed.addFields({
          name: 'Error',
          value: deletionRequest.error,
          inline: false
        });
      }

      const statusDescriptions: Record<string, string> = {
        pending: 'Your request has been received and is awaiting processing.',
        processing: 'Your data is currently being deleted. This may take some time.',
        completed: 'Your data has been successfully deleted from our systems.',
        failed: 'There was an error processing your request. Please contact support.'
      };

      embed.setDescription(statusDescriptions[deletionRequest.status]);
      embed.setFooter({ text: 'GDPR Article 17 - Right to be Forgotten' });
      embed.setTimestamp();

      await interaction.editReply({ embeds: [embed] });
    } catch (error) {
      logger.error('Error checking deletion status:', error);
      await interaction.editReply('Failed to check your deletion request status.');
    }
  }
};
