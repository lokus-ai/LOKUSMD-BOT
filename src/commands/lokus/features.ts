import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, ComponentType } from 'discord.js';
import { Command } from '../../types';
import { lokusService, LokusFeature } from '../../services/lokusService';
import { logger } from '../../utils/logger';

export const command: Command = {
  data: new SlashCommandBuilder()
    .setName('lokus-features')
    .setDescription('Explore Lokus features and capabilities')
    .addStringOption(option =>
      option.setName('category')
        .setDescription('Filter features by category')
        .setRequired(false)
        .addChoices(
          { name: 'Core Features', value: 'core' },
          { name: 'Productivity', value: 'productivity' },
          { name: 'AI Integration', value: 'ai' },
          { name: 'Collaboration', value: 'collaboration' },
          { name: 'Developer Tools', value: 'developer' }
        )
    )
    .addStringOption(option =>
      option.setName('status')
        .setDescription('Filter features by development status')
        .setRequired(false)
        .addChoices(
          { name: 'Stable', value: 'stable' },
          { name: 'Beta', value: 'beta' },
          { name: 'Experimental', value: 'experimental' },
          { name: 'Planned', value: 'planned' }
        )
    ),

  async execute(interaction: CommandInteraction) {
    await interaction.deferReply();

    try {
      const categoryFilter = interaction.options.get('category')?.value as string;
      const statusFilter = interaction.options.get('status')?.value as string;
      
      let features = lokusService.getFeatures();
      
      // Apply filters
      if (categoryFilter) {
        features = features.filter(f => f.category === categoryFilter);
      }
      if (statusFilter) {
        features = features.filter(f => f.status === statusFilter);
      }

      if (features.length === 0) {
        await interaction.editReply({
          content: '❌ No features found matching your criteria. Try adjusting your filters.',
        });
        return;
      }

      // Create main features overview embed
      const overviewEmbed = createFeaturesOverviewEmbed(features, categoryFilter, statusFilter);
      
      // Create feature selection menu
      const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('select_feature')
        .setPlaceholder('Select a feature to learn more')
        .addOptions(
          features.slice(0, 25).map(feature => ({
            label: feature.name,
            value: feature.id,
            description: feature.description.substring(0, 100),
            emoji: feature.icon
          }))
        );

      const actionRow = new ActionRowBuilder<StringSelectMenuBuilder>()
        .addComponents(selectMenu);

      // Create navigation buttons
      const buttonRow = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId('features_comparison')
            .setLabel('Feature Comparison')
            .setStyle(ButtonStyle.Primary)
            .setEmoji('📊'),
          new ButtonBuilder()
            .setCustomId('features_roadmap')
            .setLabel('Development Roadmap')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('🗺️'),
          new ButtonBuilder()
            .setLabel('Try Lokus')
            .setStyle(ButtonStyle.Link)
            .setURL('https://lokus.dev/app')
            .setEmoji('🚀')
        );

      const response = await interaction.editReply({
        embeds: [overviewEmbed],
        components: [actionRow, buttonRow]
      });

      // Handle interactions
      const collector = response.createMessageComponentCollector({
        componentType: ComponentType.StringSelect,
        time: 300000 // 5 minutes
      });

      collector.on('collect', async (selectInteraction) => {
        if (selectInteraction.customId === 'select_feature') {
          const featureId = selectInteraction.values[0];
          const feature = features.find(f => f.id === featureId);
          
          if (feature) {
            const featureEmbed = createFeatureDetailEmbed(feature);
            await selectInteraction.reply({
              embeds: [featureEmbed],
              ephemeral: true
            });
          }
        }
      });

      // Handle button interactions
      const buttonCollector = response.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 300000
      });

      buttonCollector.on('collect', async (buttonInteraction) => {
        if (buttonInteraction.customId === 'features_comparison') {
          const comparisonEmbed = createFeatureComparisonEmbed(features);
          await buttonInteraction.reply({
            embeds: [comparisonEmbed],
            ephemeral: true
          });
        }
        
        if (buttonInteraction.customId === 'features_roadmap') {
          // Redirect to roadmap command
          await buttonInteraction.reply({
            content: '🗺️ Use `/lokus-roadmap` to see our development roadmap!',
            ephemeral: true
          });
        }
      });

      collector.on('end', async () => {
        try {
          // Disable components when collector ends
          const disabledComponents = [actionRow, buttonRow].map(row => {
            const newRow = ActionRowBuilder.from(row);
            newRow.components.forEach(component => {
              if (component instanceof StringSelectMenuBuilder) {
                component.setDisabled(true);
              } else if (component instanceof ButtonBuilder && component.data.style !== ButtonStyle.Link) {
                component.setDisabled(true);
              }
            });
            return newRow;
          });

          await interaction.editReply({
            components: disabledComponents as any[]
          });
        } catch (error) {
          // Ignore errors when editing expired interaction
        }
      });

      logger.info(`Features command used by ${interaction.user.tag} with filters: category=${categoryFilter}, status=${statusFilter}`);

    } catch (error) {
      logger.error('Error in features command:', error);
      await interaction.editReply({
        content: '❌ An error occurred while fetching features information. Please try again later.',
      });
    }
  },

  cooldown: 10
};

/**
 * Create features overview embed
 */
function createFeaturesOverviewEmbed(features: LokusFeature[], categoryFilter?: string, statusFilter?: string): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle('✨ Lokus Features & Capabilities')
    .setDescription('Discover what makes Lokus your ultimate knowledge companion')
    .setColor(0x6366f1)
    .setThumbnail('https://lokus.dev/logo.png')
    .setTimestamp()
    .setFooter({ text: 'Select a feature below to learn more' });

  // Add filter info if any
  const filterText = [];
  if (categoryFilter) filterText.push(`Category: ${categoryFilter}`);
  if (statusFilter) filterText.push(`Status: ${statusFilter}`);
  
  if (filterText.length > 0) {
    embed.setDescription(`${embed.data.description}\n\n**Filters:** ${filterText.join(', ')}`);
  }

  // Group features by category
  const categories = features.reduce((acc, feature) => {
    if (!acc[feature.category]) acc[feature.category] = [];
    acc[feature.category].push(feature);
    return acc;
  }, {} as Record<string, LokusFeature[]>);

  // Add feature summary
  Object.entries(categories).forEach(([category, categoryFeatures]) => {
    const categoryName = getCategoryDisplayName(category);
    const featureList = categoryFeatures
      .map(f => `${f.icon} **${f.name}** ${getStatusBadge(f.status)}`)
      .join('\n');
    
    embed.addFields([{
      name: categoryName,
      value: featureList || 'No features in this category',
      inline: true
    }]);
  });

  // Add summary stats
  const statusCounts = features.reduce((acc, f) => {
    acc[f.status] = (acc[f.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const statusSummary = Object.entries(statusCounts)
    .map(([status, count]) => `${getStatusBadge(status)} ${count}`)
    .join(' • ');

  embed.addFields([{
    name: '📊 Overview',
    value: `**Total Features:** ${features.length}\n**Status:** ${statusSummary}`,
    inline: false
  }]);

  return embed;
}

/**
 * Create detailed feature embed
 */
function createFeatureDetailEmbed(feature: LokusFeature): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle(`${feature.icon} ${feature.name}`)
    .setDescription(feature.description)
    .setColor(getStatusColor(feature.status))
    .setTimestamp();

  // Add feature details
  embed.addFields([
    {
      name: '📋 Category',
      value: getCategoryDisplayName(feature.category),
      inline: true
    },
    {
      name: '🏷️ Status',
      value: `${getStatusBadge(feature.status)} ${feature.status.charAt(0).toUpperCase() + feature.status.slice(1)}`,
      inline: true
    },
    {
      name: '\u200B', // Empty field for spacing
      value: '\u200B',
      inline: true
    }
  ]);

  // Add benefits
  if (feature.benefits.length > 0) {
    embed.addFields([{
      name: '✅ Key Benefits',
      value: feature.benefits.map(b => `• ${b}`).join('\n'),
      inline: false
    }]);
  }

  // Add use cases
  if (feature.useCases.length > 0) {
    embed.addFields([{
      name: '🎯 Use Cases',
      value: feature.useCases.map(u => `• ${u}`).join('\n'),
      inline: false
    }]);
  }

  // Add requirements if any
  if (feature.requirements && feature.requirements.length > 0) {
    embed.addFields([{
      name: '⚠️ Requirements',
      value: feature.requirements.map(r => `• ${r}`).join('\n'),
      inline: false
    }]);
  }

  // Add learn more link
  if (feature.learnMoreUrl) {
    embed.addFields([{
      name: '📖 Learn More',
      value: `[View Documentation](${feature.learnMoreUrl})`,
      inline: false
    }]);
  }

  return embed;
}

/**
 * Create feature comparison embed
 */
function createFeatureComparisonEmbed(features: LokusFeature[]): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle('📊 Feature Comparison Matrix')
    .setDescription('Compare Lokus features across categories and development status')
    .setColor(0x10b981)
    .setTimestamp();

  // Create comparison table
  const categories = ['core', 'productivity', 'ai', 'collaboration', 'developer'];
  const statuses = ['stable', 'beta', 'experimental', 'planned'];

  const comparisonData: string[] = [];
  
  categories.forEach(category => {
    const categoryFeatures = features.filter(f => f.category === category);
    const statusBreakdown = statuses.map(status => {
      const count = categoryFeatures.filter(f => f.status === status).length;
      return count > 0 ? `${getStatusBadge(status)}${count}` : '';
    }).filter(Boolean).join(' ');

    if (categoryFeatures.length > 0) {
      comparisonData.push(`**${getCategoryDisplayName(category)}** (${categoryFeatures.length})\n${statusBreakdown}`);
    }
  });

  embed.addFields([{
    name: '📈 By Category',
    value: comparisonData.join('\n\n') || 'No features to compare',
    inline: false
  }]);

  // Add status distribution
  const statusDistribution = statuses.map(status => {
    const count = features.filter(f => f.status === status).length;
    const percentage = features.length > 0 ? Math.round((count / features.length) * 100) : 0;
    return `${getStatusBadge(status)} **${status.charAt(0).toUpperCase() + status.slice(1)}**: ${count} (${percentage}%)`;
  }).filter(line => !line.includes(': 0 ('));

  embed.addFields([{
    name: '📊 Development Status Distribution',
    value: statusDistribution.join('\n'),
    inline: false
  }]);

  // Add feature highlights
  const stableFeatures = features.filter(f => f.status === 'stable').length;
  const totalFeatures = features.length;
  const maturityPercentage = totalFeatures > 0 ? Math.round((stableFeatures / totalFeatures) * 100) : 0;

  embed.addFields([{
    name: '🏆 Highlights',
    value: [
      `• **${totalFeatures}** total features available`,
      `• **${stableFeatures}** production-ready features`,
      `• **${maturityPercentage}%** feature maturity`,
      `• Regular updates and improvements`,
      `• Community-driven development`
    ].join('\n'),
    inline: false
  }]);

  return embed;
}

/**
 * Get display name for category
 */
function getCategoryDisplayName(category: string): string {
  const names: Record<string, string> = {
    core: '🏗️ Core Features',
    productivity: '⚡ Productivity',
    ai: '🤖 AI Integration',
    collaboration: '👥 Collaboration',
    developer: '💻 Developer Tools'
  };
  return names[category] || category;
}

/**
 * Get status badge emoji
 */
function getStatusBadge(status: string): string {
  const badges: Record<string, string> = {
    stable: '✅',
    beta: '🧪',
    experimental: '⚗️',
    planned: '📋'
  };
  return badges[status] || '❓';
}

/**
 * Get status color
 */
function getStatusColor(status: string): number {
  const colors: Record<string, number> = {
    stable: 0x10b981,    // green
    beta: 0xf59e0b,      // yellow
    experimental: 0xf97316, // orange
    planned: 0x6b7280    // gray
  };
  return colors[status] || 0x6366f1;
}