import { 
  SlashCommandBuilder, 
  CommandInteraction, 
  PermissionFlagsBits, 
  EmbedBuilder, 
  ActionRowBuilder, 
  ButtonBuilder, 
  ButtonStyle,
  TextChannel,
  ComponentType,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder
} from 'discord.js';
import { SetupManager } from '../../utils/setup-utils';

interface RuleTemplate {
  name: string;
  description: string;
  style: 'professional' | 'friendly' | 'gaming' | 'technical' | 'strict';
  rules: RuleSection[];
}

interface RuleSection {
  title: string;
  emoji: string;
  rules: string[];
  description?: string;
}

export default {
  data: new SlashCommandBuilder()
    .setName('setup-rules')
    .setDescription('Post comprehensive community guidelines and rules')
    .setDefaultMemberPermissions(PermissionFlagsBits.Administrator)
    .addChannelOption(option =>
      option
        .setName('channel')
        .setDescription('Channel to post rules in (defaults to #rules)')
        .setRequired(false)
    )
    .addStringOption(option =>
      option
        .setName('style')
        .setDescription('Style of community rules')
        .addChoices(
          { name: 'Professional', value: 'professional' },
          { name: 'Friendly Community', value: 'friendly' },
          { name: 'Gaming Community', value: 'gaming' },
          { name: 'Technical/Dev', value: 'technical' },
          { name: 'Strict Moderation', value: 'strict' }
        )
        .setRequired(false)
    )
    .addStringOption(option =>
      option
        .setName('template')
        .setDescription('Rule template preset')
        .addChoices(
          { name: 'Complete Guidelines', value: 'complete' },
          { name: 'Basic Rules', value: 'basic' },
          { name: 'Development Focus', value: 'dev' },
          { name: 'Support Community', value: 'support' },
          { name: 'Open Source Project', value: 'opensource' }
        )
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option
        .setName('include-enforcement')
        .setDescription('Include enforcement policy and consequences')
        .setRequired(false)
    )
    .addBooleanOption(option =>
      option
        .setName('pin-message')
        .setDescription('Pin the rules message in the channel')
        .setRequired(false)
    ),

  async execute(interaction: CommandInteraction) {
    if (!interaction.guild) {
      await interaction.reply({ content: 'This command can only be used in a server!', ephemeral: true });
      return;
    }

    await interaction.deferReply();

    const setupManager = new SetupManager(interaction.guild, interaction);
    
    try {
      // Check permissions
      const requiredPermissions = [
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.UseExternalEmojis
      ];
      
      const permissionCheck = await setupManager.checkPermissions(requiredPermissions);
      if (!permissionCheck.hasPermission) {
        const errorEmbed = new EmbedBuilder()
          .setColor(0xFF0000)
          .setTitle('❌ Missing Permissions')
          .setDescription('I need the following permissions to post rules:')
          .addFields({
            name: 'Missing Permissions',
            value: permissionCheck.missing.join(', '),
            inline: false
          });

        await interaction.editReply({ embeds: [errorEmbed] });
        return;
      }

      const channel = interaction.options.getChannel('channel') as TextChannel;
      const style = interaction.options.getString('style') || 'technical';
      const template = interaction.options.getString('template') || 'complete';
      const includeEnforcement = interaction.options.getBoolean('include-enforcement') ?? true;
      const pinMessage = interaction.options.getBoolean('pin-message') ?? true;

      await setupManager.updateProgress('Preparing rules content...', 5);

      // Determine target channel
      const rulesChannel = channel || 
        interaction.guild.channels.cache.find(ch => ch.name === 'rules') as TextChannel ||
        interaction.guild.channels.cache.find(ch => ch.name === 'welcome') as TextChannel;

      if (!rulesChannel) {
        await interaction.editReply({ 
          content: '❌ No rules channel found. Please create a #rules channel or specify one.' 
        });
        return;
      }

      await setupManager.updateProgress('Generating community guidelines...');

      // Get rule template
      const ruleTemplate = this.getRuleTemplate(template, style as any);

      await setupManager.updateProgress('Confirming rules content...');

      // Show preview and confirm
      const confirmed = await this.confirmRulesPosting(
        setupManager,
        ruleTemplate,
        rulesChannel,
        includeEnforcement
      );

      if (!confirmed) {
        await interaction.editReply({ content: '❌ Rules posting cancelled.' });
        return;
      }

      await setupManager.updateProgress('Posting community guidelines...');

      // Post rules
      const postedMessages = await this.postRules(
        rulesChannel,
        setupManager,
        ruleTemplate,
        includeEnforcement,
        style as any
      );

      // Pin messages if requested
      if (pinMessage && postedMessages.length > 0) {
        await setupManager.updateProgress('Pinning rules messages...');
        await this.pinRulesMessages(rulesChannel, postedMessages);
      }

      await setupManager.updateProgress('Finalizing rules setup...');

      // Set up rules acknowledgment if needed
      await this.setupRulesAcknowledgment(rulesChannel, setupManager);

      await setupManager.completeSetup(
        'Community guidelines have been successfully posted!',
        [
          { name: 'Rules Channel', value: `<#${rulesChannel.id}>`, inline: true },
          { name: 'Style', value: style, inline: true },
          { name: 'Messages Posted', value: postedMessages.length.toString(), inline: true }
        ]
      );

    } catch (error) {
      console.error('Rules setup error:', error);
      await setupManager.handleError(error as Error, 'Rules Setup');
    }
  },

  getRuleTemplate(template: string, style: 'professional' | 'friendly' | 'gaming' | 'technical' | 'strict'): RuleTemplate {
    const baseRules: Record<string, RuleTemplate> = {
      complete: {
        name: 'Complete Community Guidelines',
        description: 'Comprehensive rules for a well-moderated community',
        style,
        rules: [
          {
            title: 'Respect & Kindness',
            emoji: '🤝',
            description: 'Treat everyone with respect and kindness',
            rules: [
              'Be respectful and kind to all community members',
              'No harassment, discrimination, hate speech, or toxicity',
              'Constructive criticism is welcome; personal attacks are not',
              'Respect different opinions and backgrounds',
              'No doxxing or sharing personal information without consent'
            ]
          },
          {
            title: 'Use Appropriate Channels',
            emoji: '📍',
            description: 'Keep discussions organized by using the right channels',
            rules: [
              'Use #bug-reports for bug reports (use the template!)',
              'Use #feature-requests for new feature suggestions',
              'Use #tech-support for installation help and troubleshooting',
              'Use #general for general Lokus discussion',
              'Use #off-topic for non-Lokus conversations',
              'Read channel descriptions and pinned messages'
            ]
          },
          {
            title: 'Search Before Asking',
            emoji: '🔍',
            description: 'Help reduce duplicate questions',
            rules: [
              'Search chat history before asking questions (Ctrl/Cmd+F)',
              'Check pinned messages in channels',
              'Review documentation at docs.lokus.dev',
              'Use Discord\'s search function to find previous discussions',
              'Check FAQ and known issues before reporting bugs'
            ]
          },
          {
            title: 'Provide Helpful Context',
            emoji: '📝',
            description: 'When reporting issues or asking for help',
            rules: [
              'Include Lokus version (Help → About)',
              'Specify your Operating System and version',
              'Provide clear steps to reproduce the issue',
              'Describe expected vs actual behavior',
              'Include screenshots/videos when relevant',
              'Use code blocks for error messages and logs'
            ]
          },
          {
            title: 'No Spam or Excessive Promotion',
            emoji: '🚫',
            description: 'Keep the community focused and valuable',
            rules: [
              'Don\'t repeat messages or use excessive caps/emojis',
              'No advertising unrelated products or services',
              'Self-promotion of Lokus-related content is okay in moderation',
              'No mass DMs or friend requests to members',
              'Use threads for extended discussions when appropriate'
            ]
          },
          {
            title: 'Be Patient & Understanding',
            emoji: '⏰',
            description: 'Remember this is a volunteer-driven community',
            rules: [
              'This is a community-driven open source project',
              'Maintainers and helpers are volunteers with limited time',
              'Response times vary; be patient for replies',
              'Bumping questions after 24 hours is acceptable',
              'Consider contributing back to help others'
            ]
          },
          {
            title: 'Follow Discord Terms of Service',
            emoji: '🛡️',
            description: 'Discord\'s rules apply here too',
            rules: [
              'All Discord ToS and Community Guidelines apply',
              'Minimum age requirement: 13 years old',
              'No NSFW content anywhere in the server',
              'No ban evasion or circumventing Discord features',
              'Report violations to moderators or Discord'
            ]
          },
          {
            title: 'Quality Contributions',
            emoji: '⭐',
            description: 'Help make this community valuable',
            rules: [
              'Share helpful tips, workflows, and discoveries',
              'Provide detailed bug reports with reproduction steps',
              'Suggest features that benefit the broader community',
              'Help newcomers learn Lokus effectively',
              'Contribute to documentation and knowledge sharing'
            ]
          }
        ]
      },
      basic: {
        name: 'Basic Community Rules',
        description: 'Essential rules for a friendly community',
        style,
        rules: [
          {
            title: 'Be Respectful',
            emoji: '🤝',
            rules: [
              'Treat everyone with kindness and respect',
              'No harassment, hate speech, or toxic behavior',
              'Keep discussions constructive and helpful'
            ]
          },
          {
            title: 'Use Correct Channels',
            emoji: '📍',
            rules: [
              'Read channel descriptions before posting',
              'Ask questions in the appropriate support channels',
              'Keep discussions on-topic for each channel'
            ]
          },
          {
            title: 'Follow Discord ToS',
            emoji: '🛡️',
            rules: [
              'All Discord Terms of Service apply',
              'No NSFW content',
              'Minimum age: 13 years old'
            ]
          }
        ]
      },
      dev: {
        name: 'Development Community Guidelines',
        description: 'Rules focused on development and contribution',
        style,
        rules: [
          {
            title: 'Code of Conduct',
            emoji: '👨‍💻',
            rules: [
              'Follow standard open source etiquette',
              'Be constructive in code reviews and discussions',
              'Respect different coding styles and approaches',
              'Help newcomers learn the codebase'
            ]
          },
          {
            title: 'Development Discussions',
            emoji: '🔧',
            rules: [
              'Use #contributors-chat for development discussions',
              'Post PRs and code reviews in #pull-requests',
              'Share progress updates in #dev-updates',
              'Ask technical questions with sufficient context'
            ]
          },
          {
            title: 'Bug Reports & Features',
            emoji: '🐛',
            rules: [
              'Use the bug report template with all required information',
              'Include minimal reproduction cases when possible',
              'Search existing issues before creating new ones',
              'Feature requests should include use cases and rationale'
            ]
          }
        ]
      }
    };

    return baseRules[template] || baseRules.complete;
  },

  async confirmRulesPosting(
    setupManager: SetupManager,
    template: RuleTemplate,
    channel: TextChannel,
    includeEnforcement: boolean
  ): Promise<boolean> {
    const rulePreview = template.rules.slice(0, 3).map(section => 
      `**${section.emoji} ${section.title}**\n${section.rules.slice(0, 2).join('\n')}${section.rules.length > 2 ? '\n...' : ''}`
    ).join('\n\n');

    return await setupManager.confirmAction(
      'Confirm Rules Posting',
      `**${template.name}** will be posted in ${channel}:\n\n${rulePreview}\n\n*...and ${template.rules.length - 3} more sections*`,
      includeEnforcement ? 'Enforcement policies will be included.' : 'No enforcement policies will be added.'
    );
  },

  async postRules(
    channel: TextChannel,
    setupManager: SetupManager,
    template: RuleTemplate,
    includeEnforcement: boolean,
    style: 'professional' | 'friendly' | 'gaming' | 'technical' | 'strict'
  ): Promise<any[]> {
    const postedMessages: any[] = [];

    try {
      // Clear existing messages (keep only last 10 messages)
      await channel.bulkDelete(10, true).catch(() => {});
    } catch (error) {
      console.log('Could not clear channel, continuing...');
    }

    // Post main rules header
    const headerEmbed = this.createRulesHeader(channel.guild, template, style);
    const headerMessage = await channel.send({ embeds: [headerEmbed] });
    postedMessages.push(headerMessage);

    // Post rules in chunks (Discord embed limits)
    const rulesPerEmbed = 3;
    for (let i = 0; i < template.rules.length; i += rulesPerEmbed) {
      const rulesChunk = template.rules.slice(i, i + rulesPerEmbed);
      const rulesEmbed = this.createRulesEmbed(rulesChunk, i + 1, template.rules.length);
      const rulesMessage = await channel.send({ embeds: [rulesEmbed] });
      postedMessages.push(rulesMessage);
    }

    // Post enforcement policy if requested
    if (includeEnforcement) {
      const enforcementEmbed = this.createEnforcementEmbed(style);
      const enforcementMessage = await channel.send({ embeds: [enforcementEmbed] });
      postedMessages.push(enforcementMessage);
    }

    // Post footer with additional information
    const footerEmbed = this.createRulesFooter(style);
    const footerMessage = await channel.send({ embeds: [footerEmbed] });
    postedMessages.push(footerMessage);

    return postedMessages;
  },

  createRulesHeader(guild: any, template: RuleTemplate, style: string): EmbedBuilder {
    const styleMessages = {
      professional: 'Please review our community guidelines to ensure a productive environment for all members.',
      friendly: 'Welcome to our awesome community! Here are some friendly guidelines to help everyone have a great time.',
      gaming: 'Welcome to the guild! Check out these rules to level up your community experience.',
      technical: 'Community guidelines for our technical discussion space.',
      strict: 'Community rules and regulations. All members must comply with these guidelines.'
    };

    return new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle('📜 Lokus Community Guidelines')
      .setDescription(`
        ${styleMessages[style as keyof typeof styleMessages] || styleMessages.technical}
        
        **About Our Community:**
        We're building an amazing community around Lokus, a powerful local-first note-taking application. Whether you're here to get help, contribute to development, share workflows, or just chat about productivity tools, these guidelines will help create a positive experience for everyone.
        
        **Our Values:**
        • **Respect** - Treat everyone with kindness and consideration
        • **Collaboration** - Work together to build something amazing
        • **Growth** - Help each other learn and improve
        • **Innovation** - Share ideas and push boundaries
        • **Transparency** - Communicate openly and honestly
        
        Please take a moment to read through all sections below.
      `)
      .setThumbnail(guild.iconURL())
      .setTimestamp()
      .setFooter({ text: `Last updated: ${new Date().toLocaleDateString()}` });
  },

  createRulesEmbed(rules: RuleSection[], startNum: number, total: number): EmbedBuilder {
    const embed = new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle(`📋 Community Guidelines (${startNum}-${Math.min(startNum + 2, total)})`)
      .setTimestamp();

    rules.forEach((section, index) => {
      const ruleText = section.rules.map(rule => `• ${rule}`).join('\n');
      embed.addFields({
        name: `${section.emoji} ${startNum + index}. ${section.title}`,
        value: section.description ? `*${section.description}*\n\n${ruleText}` : ruleText,
        inline: false
      });
    });

    return embed;
  },

  createEnforcementEmbed(style: string): EmbedBuilder {
    const enforcementPolicies = {
      professional: {
        title: 'Policy Enforcement',
        description: 'Our moderation team enforces these guidelines fairly and consistently.',
        consequences: [
          '**First violation:** Verbal warning and guidance',
          '**Second violation:** Written warning and temporary restrictions',
          '**Third violation:** Temporary timeout (1-24 hours)',
          '**Severe/Repeated violations:** Temporary or permanent removal',
          '**Zero tolerance:** Harassment, hate speech, doxxing, or illegal content'
        ]
      },
      friendly: {
        title: 'Keeping Things Friendly',
        description: 'Our awesome mod team helps keep the community positive!',
        consequences: [
          '**Gentle reminder:** We\'ll help you understand the guidelines',
          '**Friendly warning:** A quick chat about community expectations',
          '**Brief timeout:** Short break to cool down (10 minutes - 1 hour)',
          '**Longer break:** Temporary removal for serious issues',
          '**Community protection:** Permanent removal for harmful behavior'
        ]
      },
      strict: {
        title: 'Rule Enforcement',
        description: 'Rules are strictly enforced. Violations will result in immediate consequences.',
        consequences: [
          '**Minor violation:** Immediate warning and message deletion',
          '**Moderate violation:** 1-hour timeout',
          '**Major violation:** 24-hour timeout or temporary ban',
          '**Severe violation:** Immediate permanent ban',
          '**Appeal process:** Contact moderation team with evidence'
        ]
      }
    };

    const policy = enforcementPolicies[style as keyof typeof enforcementPolicies] || enforcementPolicies.professional;

    return new EmbedBuilder()
      .setColor(0xFF6B35)
      .setTitle(`⚖️ ${policy.title}`)
      .setDescription(policy.description)
      .addFields({
        name: 'Consequences',
        value: policy.consequences.join('\n'),
        inline: false
      })
      .addFields(
        {
          name: 'Appeals',
          value: 'Feel you were unfairly moderated? DM a moderator or admin with details.',
          inline: true
        },
        {
          name: 'Questions',
          value: 'Need clarification on rules? Ask in #server-info or DM staff.',
          inline: true
        }
      );
  },

  createRulesFooter(style: string): EmbedBuilder {
    const footerMessages = {
      professional: 'Thank you for helping maintain a professional and productive community environment.',
      friendly: 'Thanks for being part of our awesome community! Let\'s build something amazing together! 🚀',
      gaming: 'GG! You\'re all set to enjoy the community. Let\'s build something epic! 🎮',
      technical: 'These guidelines help us maintain a focused, productive development environment.',
      strict: 'Compliance with these rules is mandatory for all community members.'
    };

    return new EmbedBuilder()
      .setColor(0x28A745)
      .setTitle('✅ Ready to Get Started!')
      .setDescription(`
        ${footerMessages[style as keyof typeof footerMessages] || footerMessages.technical}
        
        **Quick Links:**
        🌐 **Website:** https://lokus.dev
        📚 **Documentation:** https://docs.lokus.dev
        💾 **GitHub:** https://github.com/lokus-dev/lokus
        🆘 **Support:** Use #tech-support for help
        💬 **General Chat:** Jump into #general
        
        **Getting Help:**
        • New to Lokus? Check out #installation-help
        • Found a bug? Use #bug-reports with the template
        • Have an idea? Share it in #feature-requests
        • Want to contribute? Visit #contributors-chat
        
        **Welcome to the Lokus community!** 🎉
      `)
      .setFooter({ text: 'Rules effective immediately • Subject to updates' });
  },

  async pinRulesMessages(channel: TextChannel, messages: any[]): Promise<void> {
    try {
      // Pin the first message (header) and last message (footer)
      if (messages.length > 0) {
        await messages[0].pin();
        if (messages.length > 1) {
          await messages[messages.length - 1].pin();
        }
      }
    } catch (error) {
      console.error('Failed to pin rules messages:', error);
    }
  },

  async setupRulesAcknowledgment(channel: TextChannel, setupManager: SetupManager): Promise<void> {
    // Create rules acknowledgment button
    const acknowledgmentEmbed = new EmbedBuilder()
      .setColor(0x7289DA)
      .setTitle('📋 Rules Acknowledgment')
      .setDescription(`
        **I have read and understand the community guidelines.**
        
        By clicking the button below, you acknowledge that you have read and agree to follow our community guidelines. This helps us maintain a positive environment for everyone.
        
        **What happens next?**
        • You'll get the "Verified" role if available
        • You'll gain access to additional channels
        • You can participate fully in the community
      `);

    const row = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setCustomId('acknowledge_rules')
          .setLabel('✅ I Agree to the Rules')
          .setStyle(ButtonStyle.Success)
          .setEmoji('📜')
      );

    await channel.send({ embeds: [acknowledgmentEmbed], components: [row] });
  },

  cooldown: 120 // 2 minutes cooldown
};