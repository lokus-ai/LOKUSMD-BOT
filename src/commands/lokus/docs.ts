import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ActionRowBuilder, StringSelectMenuBuilder, ButtonBuilder, ButtonStyle, ComponentType } from 'discord.js';
import { Command } from '../../types';
import { lokusService } from '../../services/lokusService';
import { logger } from '../../utils/logger';

export const command: Command = {
  data: new SlashCommandBuilder()
    .setName('lokus-docs')
    .setDescription('Access Lokus documentation and learning resources')
    .addStringOption(option =>
      option.setName('category')
        .setDescription('Specific documentation category')
        .setRequired(false)
        .addChoices(
          { name: 'Getting Started', value: 'getting-started' },
          { name: 'Core Features', value: 'features' },
          { name: 'Advanced Topics', value: 'advanced' },
          { name: 'AI Integration', value: 'ai' },
          { name: 'Developer Docs', value: 'developer' }
        )
    )
    .addStringOption(option =>
      option.setName('search')
        .setDescription('Search documentation for specific topics')
        .setRequired(false)
    ),

  async execute(interaction: CommandInteraction) {
    await interaction.deferReply();

    try {
      const category = interaction.options.get('category')?.value as string;
      const searchTerm = interaction.options.get('search')?.value as string;
      
      const docsLinks = lokusService.getDocumentationLinks();

      // Create main documentation embed
      const embed = new EmbedBuilder()
        .setTitle('📚 Lokus Documentation')
        .setDescription('Comprehensive guides and references for Lokus')
        .setColor(0x8b5cf6)
        .setThumbnail('https://docs.lokus.dev/logo.png')
        .setTimestamp()
        .setFooter({ text: 'Visit docs.lokus.dev for the full documentation' });

      // If searching, show search results
      if (searchTerm) {
        embed.setTitle(`📚 Documentation Search: "${searchTerm}"`);
        const searchResults = searchDocumentation(searchTerm, docsLinks);
        
        if (searchResults.length > 0) {
          searchResults.forEach(result => {
            embed.addFields([{
              name: `📄 ${result.name}`,
              value: `[View Documentation](${result.url})\n*Category: ${result.category}*`,
              inline: true
            }]);
          });
        } else {
          embed.addFields([{
            name: '❌ No Results Found',
            value: `No documentation found for "${searchTerm}". Try broader search terms or browse categories below.`,
            inline: false
          }]);
        }
      }
      // If specific category requested, show that category
      else if (category) {
        const categoryData = getCategoryData(category, docsLinks);
        if (categoryData) {
          embed.setTitle(`📚 ${categoryData.name} Documentation`);
          embed.setDescription(categoryData.description);
          
          categoryData.links.forEach(link => {
            embed.addFields([{
              name: `📄 ${link.name}`,
              value: `[View Guide](${link.url})`,
              inline: true
            }]);
          });

          // Add category-specific tips
          if (categoryData.tips) {
            embed.addFields([{
              name: '💡 Tips',
              value: categoryData.tips.join('\n• '),
              inline: false
            }]);
          }
        }
      }
      // Show overview of all categories
      else {
        Object.entries(docsLinks).forEach(([categoryName, links]) => {
          const linkList = links.slice(0, 3).map(link => `[${link.name}](${link.url})`).join('\n');
          const moreText = links.length > 3 ? `\n*...and ${links.length - 3} more*` : '';
          
          embed.addFields([{
            name: getCategoryEmoji(categoryName) + ' ' + categoryName,
            value: linkList + moreText,
            inline: true
          }]);
        });

        // Add quick start section
        embed.addFields([{
          name: '🚀 Quick Start',
          value: [
            '1. [Install Lokus](https://docs.lokus.dev/getting-started/installation)',
            '2. [Setup Workspace](https://docs.lokus.dev/getting-started/workspace-setup)',
            '3. [First Steps](https://docs.lokus.dev/getting-started/quick-start)',
            '4. [Explore Features](https://docs.lokus.dev/features/overview)'
          ].join('\n'),
          inline: false
        }]);
      }

      // Create category selection menu
      const categoryOptions = Object.keys(docsLinks).map(categoryName => ({
        label: categoryName,
        value: getCategoryValue(categoryName),
        description: `Browse ${categoryName.toLowerCase()} documentation`,
        emoji: getCategoryEmoji(categoryName)
      }));

      const selectMenu = new StringSelectMenuBuilder()
        .setCustomId('select_docs_category')
        .setPlaceholder('Browse documentation by category')
        .addOptions(categoryOptions);

      const selectRow = new ActionRowBuilder<StringSelectMenuBuilder>()
        .addComponents(selectMenu);

      // Create action buttons
      const buttonRow = new ActionRowBuilder<ButtonBuilder>()
        .addComponents(
          new ButtonBuilder()
            .setLabel('Full Documentation')
            .setStyle(ButtonStyle.Link)
            .setURL('https://docs.lokus.dev')
            .setEmoji('📖'),
          new ButtonBuilder()
            .setLabel('Video Tutorials')
            .setStyle(ButtonStyle.Link)
            .setURL('https://lokus.dev/tutorials')
            .setEmoji('🎥'),
          new ButtonBuilder()
            .setCustomId('docs_faq')
            .setLabel('FAQ')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('❓'),
          new ButtonBuilder()
            .setCustomId('docs_shortcuts')
            .setLabel('Keyboard Shortcuts')
            .setStyle(ButtonStyle.Secondary)
            .setEmoji('⌨️')
        );

      const response = await interaction.editReply({
        embeds: [embed],
        components: [selectRow, buttonRow]
      });

      // Handle select menu interactions
      const selectCollector = response.createMessageComponentCollector({
        componentType: ComponentType.StringSelect,
        time: 300000
      });

      selectCollector.on('collect', async (selectInteraction) => {
        if (selectInteraction.customId === 'select_docs_category') {
          const selectedCategory = selectInteraction.values[0];
          const categoryData = getCategoryDataByValue(selectedCategory, docsLinks);
          
          if (categoryData) {
            const categoryEmbed = createCategoryEmbed(categoryData);
            await selectInteraction.reply({
              embeds: [categoryEmbed],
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
        if (buttonInteraction.customId === 'docs_faq') {
          const faqEmbed = createFAQEmbed();
          await buttonInteraction.reply({
            embeds: [faqEmbed],
            ephemeral: true
          });
        }
        
        if (buttonInteraction.customId === 'docs_shortcuts') {
          const shortcutsEmbed = createShortcutsEmbed();
          await buttonInteraction.reply({
            embeds: [shortcutsEmbed],
            ephemeral: true
          });
        }
      });

      // Cleanup collectors
      selectCollector.on('end', async () => {
        try {
          const disabledRow = ActionRowBuilder.from(selectRow);
          disabledRow.components[0].setDisabled(true);
          
          const disabledButtons = ActionRowBuilder.from(buttonRow);
          disabledButtons.components.forEach(component => {
            if (component instanceof ButtonBuilder && component.data.style !== ButtonStyle.Link) {
              component.setDisabled(true);
            }
          });

          await interaction.editReply({
            components: [disabledRow, disabledButtons] as any[]
          });
        } catch (error) {
          // Ignore errors when editing expired interaction
        }
      });

      logger.info(`Docs command used by ${interaction.user.tag} - category: ${category}, search: ${searchTerm}`);

    } catch (error) {
      logger.error('Error in docs command:', error);
      await interaction.editReply({
        content: '❌ An error occurred while fetching documentation. Please try again later.',
      });
    }
  },

  cooldown: 5
};

/**
 * Search documentation
 */
function searchDocumentation(searchTerm: string, docsLinks: Record<string, Array<{name: string, url: string}>>) {
  const results: Array<{name: string, url: string, category: string}> = [];
  const term = searchTerm.toLowerCase();
  
  Object.entries(docsLinks).forEach(([category, links]) => {
    links.forEach(link => {
      if (link.name.toLowerCase().includes(term) || link.url.toLowerCase().includes(term)) {
        results.push({
          name: link.name,
          url: link.url,
          category
        });
      }
    });
  });
  
  return results.slice(0, 10); // Limit results
}

/**
 * Get category data by name
 */
function getCategoryData(category: string, docsLinks: Record<string, Array<{name: string, url: string}>>) {
  const categoryMap: Record<string, {name: string, key: string, description: string, tips?: string[]}> = {
    'getting-started': {
      name: 'Getting Started',
      key: 'Getting Started',
      description: 'Everything you need to start using Lokus effectively',
      tips: [
        'Start with the Quick Start Guide for a rapid introduction',
        'Set up your workspace before importing existing notes',
        'Explore the tutorial to learn core concepts'
      ]
    },
    'features': {
      name: 'Core Features',
      key: 'Core Features',
      description: 'Detailed guides for all Lokus features and capabilities',
      tips: [
        'Try the Canvas mode for visual organization',
        'Use the Knowledge Graph to discover connections',
        'Explore search features for better navigation'
      ]
    },
    'advanced': {
      name: 'Advanced Topics',
      key: 'Advanced',
      description: 'Advanced configuration, customization, and troubleshooting',
      tips: [
        'Customize themes to match your workflow',
        'Optimize performance for large workspaces',
        'Learn security best practices'
      ]
    },
    'ai': {
      name: 'AI Integration',
      key: 'AI Integration',
      description: 'Setup and use AI-powered features in Lokus',
      tips: [
        'Configure your preferred AI model',
        'Learn about MCP integration for enhanced capabilities',
        'Explore AI-powered writing assistance'
      ]
    },
    'developer': {
      name: 'Developer Documentation',
      key: 'Developer',
      description: 'Build plugins, use APIs, and extend Lokus functionality',
      tips: [
        'Start with the Plugin API for custom functionality',
        'Use the MCP protocol for AI integrations',
        'Contribute to the open-source project'
      ]
    }
  };

  const categoryInfo = categoryMap[category];
  if (categoryInfo && docsLinks[categoryInfo.key]) {
    return {
      name: categoryInfo.name,
      description: categoryInfo.description,
      links: docsLinks[categoryInfo.key],
      tips: categoryInfo.tips
    };
  }
  return null;
}

/**
 * Get category data by value
 */
function getCategoryDataByValue(value: string, docsLinks: Record<string, Array<{name: string, url: string}>>) {
  return getCategoryData(value, docsLinks);
}

/**
 * Get category value for select menu
 */
function getCategoryValue(categoryName: string): string {
  const valueMap: Record<string, string> = {
    'Getting Started': 'getting-started',
    'Core Features': 'features',
    'Advanced': 'advanced',
    'AI Integration': 'ai'
  };
  return valueMap[categoryName] || categoryName.toLowerCase().replace(/\s+/g, '-');
}

/**
 * Get emoji for category
 */
function getCategoryEmoji(categoryName: string): string {
  const emojiMap: Record<string, string> = {
    'Getting Started': '🚀',
    'Core Features': '⭐',
    'Advanced': '🛠️',
    'AI Integration': '🤖'
  };
  return emojiMap[categoryName] || '📄';
}

/**
 * Create category embed
 */
function createCategoryEmbed(categoryData: any): EmbedBuilder {
  const embed = new EmbedBuilder()
    .setTitle(`📚 ${categoryData.name}`)
    .setDescription(categoryData.description)
    .setColor(0x8b5cf6)
    .setTimestamp();

  categoryData.links.forEach((link: any) => {
    embed.addFields([{
      name: `📄 ${link.name}`,
      value: `[View Documentation](${link.url})`,
      inline: true
    }]);
  });

  if (categoryData.tips) {
    embed.addFields([{
      name: '💡 Pro Tips',
      value: '• ' + categoryData.tips.join('\n• '),
      inline: false
    }]);
  }

  return embed;
}

/**
 * Create FAQ embed
 */
function createFAQEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle('❓ Frequently Asked Questions')
    .setDescription('Common questions and answers about Lokus')
    .setColor(0xf59e0b)
    .addFields([
      {
        name: '🔧 How do I install Lokus?',
        value: 'Download from [lokus.dev](https://lokus.dev) and follow the [installation guide](https://docs.lokus.dev/getting-started/installation)',
        inline: false
      },
      {
        name: '🤖 How do I set up AI features?',
        value: 'Check our [AI integration guide](https://docs.lokus.dev/features/ai) for setup instructions and API configuration',
        inline: false
      },
      {
        name: '🔗 How do I sync across devices?',
        value: 'Enable sync in Settings > Sync. You can use Git, cloud storage, or the built-in sync service',
        inline: false
      },
      {
        name: '🔌 How do I install plugins?',
        value: 'Use the Plugin Manager (Ctrl/Cmd+Shift+P → "Install Plugin") or visit the [plugin documentation](https://docs.lokus.dev/developers/plugins)',
        inline: false
      },
      {
        name: '📱 Is there a mobile app?',
        value: 'Mobile apps are in development! Follow our [roadmap](https://docs.lokus.dev/roadmap) for updates',
        inline: false
      },
      {
        name: '🆘 Where can I get help?',
        value: 'Join our [Discord community](https://discord.gg/lokus), check [GitHub discussions](https://github.com/lokus-team/lokus/discussions), or email support@lokus.dev',
        inline: false
      }
    ])
    .setFooter({ text: 'Still have questions? Ask in our Discord community!' });
}

/**
 * Create shortcuts embed
 */
function createShortcutsEmbed(): EmbedBuilder {
  return new EmbedBuilder()
    .setTitle('⌨️ Keyboard Shortcuts')
    .setDescription('Essential keyboard shortcuts for efficient Lokus usage')
    .setColor(0x06b6d4)
    .addFields([
      {
        name: '📝 Editor',
        value: [
          '`Ctrl/Cmd + N` - New note',
          '`Ctrl/Cmd + S` - Save note',
          '`Ctrl/Cmd + P` - Command palette',
          '`Ctrl/Cmd + F` - Find in note',
          '`Ctrl/Cmd + G` - Find next'
        ].join('\n'),
        inline: true
      },
      {
        name: '🧭 Navigation',
        value: [
          '`Ctrl/Cmd + O` - Quick open',
          '`Ctrl/Cmd + Shift + P` - Command palette',
          '`Ctrl/Cmd + \\` - Toggle sidebar',
          '`Ctrl/Cmd + ,` - Open settings',
          '`Alt + ←/→` - Back/Forward'
        ].join('\n'),
        inline: true
      },
      {
        name: '🎨 Canvas',
        value: [
          '`Space + Drag` - Pan canvas',
          '`Ctrl/Cmd + Scroll` - Zoom',
          '`Ctrl/Cmd + 0` - Reset zoom',
          '`Delete` - Delete selected',
          '`Ctrl/Cmd + D` - Duplicate'
        ].join('\n'),
        inline: true
      },
      {
        name: '🕸️ Graph View',
        value: [
          '`G` - Toggle graph view',
          '`F` - Focus on node',
          '`R` - Refresh graph',
          '`Ctrl/Cmd + F` - Search nodes',
          '`Esc` - Clear selection'
        ].join('\n'),
        inline: true
      },
      {
        name: '🔗 Links & References',
        value: [
          '`[[` - Create wiki link',
          '`Ctrl/Cmd + K` - Insert link',
          '`Ctrl/Cmd + Shift + K` - View backlinks',
          '`Ctrl/Cmd + E` - Follow link',
          '`Ctrl/Cmd + Shift + O` - Open link in new tab'
        ].join('\n'),
        inline: true
      },
      {
        name: '🔍 Search',
        value: [
          '`Ctrl/Cmd + Shift + F` - Global search',
          '`Ctrl/Cmd + H` - Replace',
          '`F3` - Find next',
          '`Shift + F3` - Find previous',
          '`Ctrl/Cmd + Shift + L` - Select all matches'
        ].join('\n'),
        inline: true
      }
    ])
    .setFooter({ text: 'Customize shortcuts in Settings > Keyboard Shortcuts' });
}