import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, ComponentType } from 'discord.js';
import { Command } from '../../types';
import { lokusService, LokusRoadmapItem } from '../../services/lokusService';
import { logger } from '../../utils/logger';

export const command: Command = {
  data: new SlashCommandBuilder()
    .setName('lokus-roadmap')
    .setDescription('View Lokus development roadmap and upcoming features')
    .addStringOption(option =>
      option.setName('status')
        .setDescription('Filter by development status')
        .setRequired(false)
        .addChoices(
          { name: 'Planning', value: 'planning' },
          { name: 'In Progress', value: 'in_progress' },
          { name: 'Under Review', value: 'review' },
          { name: 'Completed', value: 'completed' }
        )
    )
    .addStringOption(option =>
      option.setName('priority')
        .setDescription('Filter by priority level')
        .setRequired(false)
        .addChoices(
          { name: 'Critical', value: 'critical' },
          { name: 'High', value: 'high' },
          { name: 'Medium', value: 'medium' },
          { name: 'Low', value: 'low' }
        )
    )
    .addStringOption(option =>
      option.setName('category')
        .setDescription('Filter by category')
        .setRequired(false)
        .addChoices(
          { name: 'New Features', value: 'feature' },
          { name: 'Improvements', value: 'improvement' },
          { name: 'Bug Fixes', value: 'fix' },
          { name: 'Breaking Changes', value: 'breaking' }
        )
    ),

  async execute(interaction: CommandInteraction) {
    await interaction.deferReply();

    try {
      const statusFilter = interaction.options.get('status')?.value as string;
      const priorityFilter = interaction.options.get('priority')?.value as string;
      const categoryFilter = interaction.options.get('category')?.value as string;
      
      let roadmapItems = lokusService.getRoadmap();
      
      // Apply filters
      if (statusFilter) {
        roadmapItems = roadmapItems.filter(item => item.status === statusFilter);
      }
      if (priorityFilter) {
        roadmapItems = roadmapItems.filter(item => item.priority === priorityFilter);
      }
      if (categoryFilter) {
        roadmapItems = roadmapItems.filter(item => item.category === categoryFilter);
      }

      if (roadmapItems.length === 0) {
        await interaction.editReply({
          content: '❌ No roadmap items found matching your criteria. Try adjusting your filters.',
        });
        return;
      }

      // Sort by priority and status
      roadmapItems.sort((a, b) => {
        const priorityOrder = { critical: 4, high: 3, medium: 2, low: 1 };
        const statusOrder = { in_progress: 4, review: 3, planning: 2, completed: 1, cancelled: 0 };
        
        if (a.priority !== b.priority) {
          return priorityOrder[b.priority] - priorityOrder[a.priority];
        }
        return statusOrder[b.status] - statusOrder[a.status];
      });

      // Create main roadmap embed
      const embed = createRoadmapOverviewEmbed(roadmapItems, statusFilter, priorityFilter, categoryFilter);
      
      // Create item selection menu
      const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('select_roadmap_item')
        .setPlaceholder('Select an item to see details')
        .addOptions(
          roadmapItems.slice(0, 25).map(item => ({
            label: item.title,
            value: item.id,
            description: `${getStatusEmoji(item.status)} ${item.category} - ${item.progress}% complete`,
            emoji: getPriorityEmoji(item.priority)
          }))
        );

      const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>()
        .addComponents(selectMenu);

      // Create action buttons
      const buttonRow = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setCustomId('roadmap_timeline')
            .setLabel('Timeline View')
            .setStyle(ButtonStyle.Primary)
            .setEmoji('📅'),
          new ButtonBuilder()
            .setCustomId('roadmap_stats')
            .setLabel('Statistics')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('📊'),
          new ButtonBuilder()
            .setCustomId('roadmap_milestones')
            .setLabel('Milestones')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('🎯'),
          new ButtonBuilder()
            .setLabel('Suggest Feature')
            .setStyle(ButtonStyle.Link)
            .setURL('https://github.com/lokus-team/lokus/discussions/new?category=ideas')
            .setEmoji('💡')
        );

      const response = await interaction.editReply({
        embeds: [embed],
        components: [selectRow, buttonRow]
      });

      // Handle select menu interactions
      const selectCollector = response.createMessageComponentCollector({
        componentType: ComponentType.StringSelect,
        time: 600000 // 10 minutes
      });

      selectCollector.on('collect', async (selectInteraction) => {
        if (selectInteraction.customId === 'select_roadmap_item') {
          const itemId = selectInteraction.values[0];
          const item = roadmapItems.find(i => i.id === itemId);
          
          if (item) {
            const itemEmbed = createRoadmapItemEmbed(item);
            await selectInteraction.reply({
              embeds: [itemEmbed],
              ephemeral: true
            });
          }
        }
      });

      // Handle button interactions
      const buttonCollector = response.createMessageComponentCollector({
        componentType: ComponentType.Button,
        time: 600000
      });

      buttonCollector.on('collect', async (buttonInteraction) => {
        if (buttonInteraction.customId === 'roadmap_timeline') {
          const timelineEmbed = createTimelineEmbed(roadmapItems);
          await buttonInteraction.reply({
            embeds: [timelineEmbed],
            ephemeral: true
          });
        }
        
        if (buttonInteraction.customId === 'roadmap_stats') {
          const statsEmbed = createStatsEmbed(roadmapItems);
          await buttonInteraction.reply({
            embeds: [statsEmbed],
            ephemeral: true
          });
        }

        if (buttonInteraction.customId === 'roadmap_milestones') {
          const milestonesEmbed = createMilestonesEmbed(roadmapItems);
          await buttonInteraction.reply({
            embeds: [milestonesEmbed],
            ephemeral: true
          });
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

      logger.info(`Roadmap command used by ${interaction.user.tag} with filters: status=${statusFilter}, priority=${priorityFilter}, category=${categoryFilter}`);

    } catch (error) {
      logger.error('Error in roadmap command:', error);
      await interaction.editReply({
        content: '❌ An error occurred while fetching roadmap information. Please try again later.',
      });
    }
  },

  cooldown: 10
};

/**
 * Create roadmap overview embed
 */
function createRoadmapOverviewEmbed(
  items: LokusRoadmapItem[], 
  statusFilter?: string, 
  priorityFilter?: string, 
  categoryFilter?: string
): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle('🗺️ Lokus Development Roadmap')
    .setDescription('Track the development progress and upcoming features for Lokus')
    .setColor(0x6366f1)
    .setThumbnail('https://lokus.dev/roadmap-icon.png')
    .setTimestamp()
    .setFooter({ text: 'Roadmap subject to change based on community feedback' });

  // Add filter info if any
  const filterText = [];
  if (statusFilter) filterText.push(`Status: ${statusFilter}`);
  if (priorityFilter) filterText.push(`Priority: ${priorityFilter}`);
  if (categoryFilter) filterText.push(`Category: ${categoryFilter}`);
  
  if (filterText.length > 0) {
    embed.setDescription(`${embed.data.description}\n\n**Filters:** ${filterText.join(', ')}`);
  }

  // Group items by status
  const statusGroups = items.reduce((acc, item) => {
    if (!acc[item.status]) acc[item.status] = [];
    acc[item.status].push(item);
    return acc;
  }, {} as Record<string, LokusRoadmapItem[]>);

  // Add items by status
  const statusOrder = ['in_progress', 'review', 'planning', 'completed'];
  statusOrder.forEach(status => {
    if (statusGroups[status] && statusGroups[status].length > 0) {
      const statusItems = statusGroups[status].slice(0, 5); // Limit to 5 per status
      const itemsList = statusItems.map(item => 
        `${getPriorityEmoji(item.priority)} **${item.title}** (${item.progress}%)`
      ).join('\n');

      embed.addFields([{
        name: `${getStatusEmoji(status)} ${getStatusDisplayName(status)} (${statusGroups[status].length})`,
        value: itemsList,
        inline: false
      }]);
    }
  });

  // Add progress summary
  const totalItems = items.length;
  const completedItems = items.filter(i => i.status === 'completed').length;
  const inProgressItems = items.filter(i => i.status === 'in_progress' || i.status === 'review').length;
  const averageProgress = Math.round(items.reduce((sum, item) => sum + item.progress, 0) / totalItems);

  embed.addFields([{
    name: '📊 Progress Overview',
    value: [
      `**Total Items:** ${totalItems}`,
      `**Completed:** ${completedItems} (${Math.round(completedItems/totalItems*100)}%)`,
      `**Active:** ${inProgressItems}`,
      `**Average Progress:** ${averageProgress}%`
    ].join('\n'),
    inline: true
  }]);

  return embed;
}

/**
 * Create detailed roadmap item embed
 */
function createRoadmapItemEmbed(item: LokusRoadmapItem): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle(`${getPriorityEmoji(item.priority)} ${item.title}`)
    .setDescription(item.description)
    .setColor(getStatusColor(item.status))
    .setTimestamp();

  // Add progress bar
  const progressBar = createProgressBar(item.progress);
  
  embed.addFields([
    {
      name: '📊 Progress',
      value: `${progressBar} ${item.progress}%`,
      inline: false
    },
    {
      name: '🏷️ Category',
      value: getCategoryDisplayName(item.category),
      inline: true
    },
    {
      name: '⚡ Priority',
      value: `${getPriorityEmoji(item.priority)} ${item.priority.charAt(0).toUpperCase() + item.priority.slice(1)}`,
      inline: true
    },
    {
      name: '📍 Status',
      value: `${getStatusEmoji(item.status)} ${getStatusDisplayName(item.status)}`,
      inline: true
    }
  ]);

  // Add estimated completion if available
  if (item.estimatedCompletion) {
    embed.addFields([{
      name: '📅 Estimated Completion',
      value: item.estimatedCompletion,
      inline: true
    }]);
  }

  // Add milestone version if available
  if (item.milestoneVersion) {
    embed.addFields([{
      name: '🎯 Target Version',
      value: `v${item.milestoneVersion}`,
      inline: true
    }]);
  }

  // Add assignees if available
  if (item.assignees.length > 0) {
    embed.addFields([{
      name: '👥 Assignees',
      value: item.assignees.map(a => `• ${a}`).join('\n'),
      inline: true
    }]);
  }

  // Add dependencies if available
  if (item.dependencies && item.dependencies.length > 0) {
    embed.addFields([{
      name: '🔗 Dependencies',
      value: item.dependencies.map(d => `• ${d}`).join('\n'),
      inline: false
    }]);
  }

  return embed;
}

/**
 * Create timeline embed
 */
function createTimelineEmbed(items: LokusRoadmapItem[]): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle('📅 Development Timeline')
    .setDescription('Timeline view of upcoming releases and features')
    .setColor(0x10b981);

  // Group by estimated completion quarters
  const timeline = items
    .filter(item => item.estimatedCompletion)
    .reduce((acc, item) => {
      const quarter = item.estimatedCompletion!;
      if (!acc[quarter]) acc[quarter] = [];
      acc[quarter].push(item);
      return acc;
    }, {} as Record<string, LokusRoadmapItem[]>);

  // Sort quarters chronologically
  const sortedQuarters = Object.keys(timeline).sort();

  sortedQuarters.forEach(quarter => {
    const quarterItems = timeline[quarter];
    const itemsList = quarterItems.map(item => 
      `${getStatusEmoji(item.status)} ${item.title} (${item.progress}%)`
    ).join('\n');

    embed.addFields([{
      name: `🗓️ ${quarter}`,
      value: itemsList || 'No items scheduled',
      inline: false
    }]);
  });

  // Add items without estimated completion
  const noEstimate = items.filter(item => !item.estimatedCompletion);
  if (noEstimate.length > 0) {
    const noEstimateList = noEstimate.slice(0, 5).map(item => 
      `${getStatusEmoji(item.status)} ${item.title} (${item.progress}%)`
    ).join('\n');

    embed.addFields([{
      name: '❓ No Estimated Date',
      value: noEstimateList,
      inline: false
    }]);
  }

  return embed;
}

/**
 * Create statistics embed
 */
function createStatsEmbed(items: LokusRoadmapItem[]): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle('📊 Roadmap Statistics')
    .setDescription('Development metrics and progress analytics')
    .setColor(0x8b5cf6);

  // Status breakdown
  const statusStats = items.reduce((acc, item) => {
    acc[item.status] = (acc[item.status] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const statusList = Object.entries(statusStats)
    .map(([status, count]) => `${getStatusEmoji(status)} ${getStatusDisplayName(status)}: ${count}`)
    .join('\n');

  embed.addFields([{
    name: '📈 Status Distribution',
    value: statusList,
    inline: true
  }]);

  // Priority breakdown
  const priorityStats = items.reduce((acc, item) => {
    acc[item.priority] = (acc[item.priority] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const priorityList = Object.entries(priorityStats)
    .map(([priority, count]) => `${getPriorityEmoji(priority)} ${priority}: ${count}`)
    .join('\n');

  embed.addFields([{
    name: '⚡ Priority Distribution',
    value: priorityList,
    inline: true
  }]);

  // Category breakdown
  const categoryStats = items.reduce((acc, item) => {
    acc[item.category] = (acc[item.category] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const categoryList = Object.entries(categoryStats)
    .map(([category, count]) => `${getCategoryEmoji(category)} ${getCategoryDisplayName(category)}: ${count}`)
    .join('\n');

  embed.addFields([{
    name: '🏷️ Category Distribution',
    value: categoryList,
    inline: false
  }]);

  // Progress analytics
  const totalProgress = Math.round(items.reduce((sum, item) => sum + item.progress, 0) / items.length);
  const highPriorityProgress = Math.round(
    items.filter(i => i.priority === 'high' || i.priority === 'critical')
      .reduce((sum, item) => sum + item.progress, 0) / 
    items.filter(i => i.priority === 'high' || i.priority === 'critical').length
  );

  embed.addFields([{
    name: '📊 Progress Analytics',
    value: [
      `**Overall Progress:** ${totalProgress}%`,
      `**High Priority Progress:** ${highPriorityProgress}%`,
      `**Items Completed:** ${items.filter(i => i.status === 'completed').length}`,
      `**Items In Progress:** ${items.filter(i => i.status === 'in_progress').length}`
    ].join('\n'),
    inline: false
  }]);

  return embed;
}

/**
 * Create milestones embed
 */
function createMilestonesEmbed(items: LokusRoadmapItem[]): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle('🎯 Version Milestones')
    .setDescription('Features grouped by target version releases')
    .setColor(0xf59e0b);

  // Group by milestone version
  const milestones = items
    .filter(item => item.milestoneVersion)
    .reduce((acc, item) => {
      const version = item.milestoneVersion!;
      if (!acc[version]) acc[version] = [];
      acc[version].push(item);
      return acc;
    }, {} as Record<string, LokusRoadmapItem[]>);

  // Sort versions
  const sortedVersions = Object.keys(milestones).sort((a, b) => {
    const aNum = parseFloat(a);
    const bNum = parseFloat(b);
    return aNum - bNum;
  });

  sortedVersions.forEach(version => {
    const versionItems = milestones[version];
    const completedCount = versionItems.filter(i => i.status === 'completed').length;
    const totalCount = versionItems.length;
    const progress = Math.round((completedCount / totalCount) * 100);
    
    const itemsList = versionItems.slice(0, 5).map(item => 
      `${getStatusEmoji(item.status)} ${item.title}`
    ).join('\n');

    embed.addFields([{
      name: `🚀 Version ${version} (${progress}% complete)`,
      value: itemsList,
      inline: false
    }]);
  });

  return embed;
}

/**
 * Utility functions
 */
function getStatusEmoji(status: string): string {
  const emojis: Record<string, string> = {
    planning: '📋',
    in_progress: '⚙️',
    review: '👀',
    completed: '✅',
    cancelled: '❌'
  };
  return emojis[status] || '❓';
}

function getPriorityEmoji(priority: string): string {
  const emojis: Record<string, string> = {
    critical: '🔴',
    high: '🟠',
    medium: '🟡',
    low: '🟢'
  };
  return emojis[priority] || '⚪';
}

function getStatusDisplayName(status: string): string {
  const names: Record<string, string> = {
    planning: 'Planning',
    in_progress: 'In Progress',
    review: 'Under Review',
    completed: 'Completed',
    cancelled: 'Cancelled'
  };
  return names[status] || status;
}

function getCategoryDisplayName(category: string): string {
  const names: Record<string, string> = {
    feature: 'New Feature',
    improvement: 'Improvement',
    fix: 'Bug Fix',
    breaking: 'Breaking Change'
  };
  return names[category] || category;
}

function getCategoryEmoji(category: string): string {
  const emojis: Record<string, string> = {
    feature: '✨',
    improvement: '⬆️',
    fix: '🐛',
    breaking: '💥'
  };
  return emojis[category] || '📦';
}

function getStatusColor(status: string): number {
  const colors: Record<string, number> = {
    planning: 0x6b7280,
    in_progress: 0x3b82f6,
    review: 0xf59e0b,
    completed: 0x10b981,
    cancelled: 0xef4444
  };
  return colors[status] || 0x6366f1;
}

function createProgressBar(progress: number): string {
  const totalBars = 10;
  const filledBars = Math.round((progress / 100) * totalBars);
  const emptyBars = totalBars - filledBars;
  
  return '█'.repeat(filledBars) + '░'.repeat(emptyBars);
}