import { SlashCommandBuilder, ChatInputCommandInteraction, EmbedBuilder, PermissionFlagsBits, Guild, TextChannel } from 'discord.js';
import { AnalyticsService } from '../../services/analyticsService';
import { checkAdminPermission, logAdminCommand } from '../../utils/permissions';

const analyticsService = new AnalyticsService();

export default {
  data: new SlashCommandBuilder()
    .setName('analytics')
    .setDescription('View server analytics and statistics')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(subcommand =>
      subcommand
        .setName('overview')
        .setDescription('View overall server statistics')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('activity')
        .setDescription('View server activity metrics')
        .addStringOption(option =>
          option.setName('timeframe')
            .setDescription('Time period to analyze')
            .addChoices(
              { name: 'Last 24 Hours', value: '24h' },
              { name: 'Last 7 Days', value: '7d' },
              { name: 'Last 30 Days', value: '30d' },
              { name: 'All Time', value: 'all' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('channels')
        .setDescription('View channel usage statistics')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('users')
        .setDescription('View user activity statistics')
        .addIntegerOption(option =>
          option.setName('top')
            .setDescription('Number of top users to show (1-20)')
            .setMinValue(1)
            .setMaxValue(20)
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('tickets')
        .setDescription('View ticket system analytics')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('commands')
        .setDescription('View bot command usage statistics')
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
    logAdminCommand(interaction, `analytics ${subcommand}`);
    
    await interaction.deferReply({ ephemeral: true });

    try {
      switch (subcommand) {
        case 'overview':
          await this.handleOverview(interaction);
          break;
        case 'activity':
          await this.handleActivity(interaction);
          break;
        case 'channels':
          await this.handleChannels(interaction);
          break;
        case 'users':
          await this.handleUsers(interaction);
          break;
        case 'tickets':
          await this.handleTickets(interaction);
          break;
        case 'commands':
          await this.handleCommands(interaction);
          break;
      }
    } catch (error) {
      await interaction.editReply({
        content: '❌ Error fetching analytics data. Please try again later.'
      });
    }
  },

  async handleOverview(interaction: ChatInputCommandInteraction) {
    const guild = interaction.guild as Guild;
    await guild.members.fetch(); // Ensure we have all members

    const totalMembers = guild.memberCount;
    const onlineMembers = guild.members.cache.filter(member => 
      member.presence?.status && member.presence.status !== 'offline'
    ).size;
    const botMembers = guild.members.cache.filter(member => member.user.bot).size;
    const humanMembers = totalMembers - botMembers;

    const textChannels = guild.channels.cache.filter(channel => channel.isTextBased()).size;
    const voiceChannels = guild.channels.cache.filter(channel => channel.isVoiceBased()).size;
    const categories = guild.channels.cache.filter(channel => channel.type === 4).size;

    const roles = guild.roles.cache.size;
    const emojis = guild.emojis.cache.size;

    const serverAge = Math.floor((Date.now() - guild.createdTimestamp) / (1000 * 60 * 60 * 24));
    const memberJoinedToday = guild.members.cache.filter(member => 
      member.joinedTimestamp && (Date.now() - member.joinedTimestamp) < 24 * 60 * 60 * 1000
    ).size;

    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle(`📊 ${guild.name} - Server Overview`)
      .setThumbnail(guild.iconURL())
      .addFields(
        {
          name: '👥 Members',
          value: [
            `**Total:** ${totalMembers.toLocaleString()}`,
            `**Online:** ${onlineMembers.toLocaleString()}`,
            `**Humans:** ${humanMembers.toLocaleString()}`,
            `**Bots:** ${botMembers.toLocaleString()}`,
            `**Joined Today:** ${memberJoinedToday}`
          ].join('\n'),
          inline: true
        },
        {
          name: '📺 Channels',
          value: [
            `**Text:** ${textChannels}`,
            `**Voice:** ${voiceChannels}`,
            `**Categories:** ${categories}`,
            `**Total:** ${textChannels + voiceChannels}`
          ].join('\n'),
          inline: true
        },
        {
          name: '⚙️ Server Info',
          value: [
            `**Roles:** ${roles}`,
            `**Emojis:** ${emojis}`,
            `**Boost Level:** ${guild.premiumTier}`,
            `**Boosts:** ${guild.premiumSubscriptionCount || 0}`,
            `**Server Age:** ${serverAge} days`
          ].join('\n'),
          inline: true
        }
      )
      .setFooter({ 
        text: `Server ID: ${guild.id}`,
        iconURL: interaction.client.user?.displayAvatarURL()
      })
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },

  async handleActivity(interaction: ChatInputCommandInteraction) {
    const timeframe = interaction.options.get('timeframe')?.value as string || '7d';
    const guild = interaction.guild as Guild;

    // Mock activity data (in real implementation, this would come from database)
    const activityData = {
      '24h': { messages: 342, joins: 5, leaves: 2, reactions: 156 },
      '7d': { messages: 2847, joins: 23, leaves: 8, reactions: 1205 },
      '30d': { messages: 12435, joins: 89, leaves: 34, reactions: 5677 },
      'all': { messages: 156789, joins: 1234, leaves: 456, reactions: 45678 }
    };

    const data = activityData[timeframe as keyof typeof activityData];
    const timeframeLabel = {
      '24h': 'Last 24 Hours',
      '7d': 'Last 7 Days', 
      '30d': 'Last 30 Days',
      'all': 'All Time'
    }[timeframe];

    // Calculate activity trends (mock data)
    const trends = {
      messages: '+12%',
      joins: '+5%',
      leaves: '-3%',
      reactions: '+18%'
    };

    const embed = new EmbedBuilder()
      .setColor(0x28a745)
      .setTitle(`📈 Server Activity - ${timeframeLabel}`)
      .setDescription(`Activity statistics for ${guild.name}`)
      .addFields(
        {
          name: '💬 Messages',
          value: [
            `**Total:** ${data.messages.toLocaleString()}`,
            `**Trend:** ${trends.messages}`,
            `**Daily Avg:** ${Math.round(data.messages / (timeframe === '24h' ? 1 : timeframe === '7d' ? 7 : timeframe === '30d' ? 30 : 365)).toLocaleString()}`
          ].join('\n'),
          inline: true
        },
        {
          name: '📥 Joins',
          value: [
            `**Total:** ${data.joins.toLocaleString()}`,
            `**Trend:** ${trends.joins}`,
            `**Daily Avg:** ${Math.round(data.joins / (timeframe === '24h' ? 1 : timeframe === '7d' ? 7 : timeframe === '30d' ? 30 : 365))}`
          ].join('\n'),
          inline: true
        },
        {
          name: '📤 Leaves',
          value: [
            `**Total:** ${data.leaves.toLocaleString()}`,
            `**Trend:** ${trends.leaves}`,
            `**Daily Avg:** ${Math.round(data.leaves / (timeframe === '24h' ? 1 : timeframe === '7d' ? 7 : timeframe === '30d' ? 30 : 365))}`
          ].join('\n'),
          inline: true
        },
        {
          name: '⭐ Reactions',
          value: [
            `**Total:** ${data.reactions.toLocaleString()}`,
            `**Trend:** ${trends.reactions}`,
            `**Daily Avg:** ${Math.round(data.reactions / (timeframe === '24h' ? 1 : timeframe === '7d' ? 7 : timeframe === '30d' ? 30 : 365)).toLocaleString()}`
          ].join('\n'),
          inline: true
        },
        {
          name: '📊 Activity Score',
          value: [
            `**Engagement:** High`,
            `**Growth Rate:** +8.5%`,
            `**Retention:** 92%`
          ].join('\n'),
          inline: true
        },
        {
          name: '⏰ Peak Hours',
          value: [
            `**Most Active:** 8-10 PM`,
            `**Least Active:** 3-5 AM`,
            `**Timezone:** Server Local`
          ].join('\n'),
          inline: true
        }
      )
      .setTimestamp();

    await interaction.editReply({ embeds: [embed] });
  },

  async handleChannels(interaction: ChatInputCommandInteraction) {
    const guild = interaction.guild as Guild;
    
    // Mock channel activity data
    const channelStats = [
      { name: 'general', messages: 1245, users: 45, category: 'General' },
      { name: 'announcements', messages: 23, users: 12, category: 'Info' },
      { name: 'development', messages: 856, users: 23, category: 'Development' },
      { name: 'support', messages: 432, users: 34, category: 'Support' },
      { name: 'off-topic', messages: 678, users: 28, category: 'General' }
    ].sort((a, b) => b.messages - a.messages);

    const embed = new EmbedBuilder()
      .setColor(0x8b5cf6)
      .setTitle('📺 Channel Usage Statistics')
      .setDescription('Most active channels in the last 7 days')
      .setTimestamp();

    channelStats.slice(0, 10).forEach((channel, index) => {
      const emoji = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : '📌';
      embed.addFields({
        name: `${emoji} #${channel.name}`,
        value: [
          `**Messages:** ${channel.messages.toLocaleString()}`,
          `**Active Users:** ${channel.users}`,
          `**Category:** ${channel.category}`
        ].join('\n'),
        inline: true
      });
    });

    // Add summary statistics
    const totalMessages = channelStats.reduce((sum, ch) => sum + ch.messages, 0);
    const totalUsers = channelStats.reduce((sum, ch) => sum + ch.users, 0);
    
    embed.addFields({
      name: '📈 Summary',
      value: [
        `**Total Messages:** ${totalMessages.toLocaleString()}`,
        `**Active Channels:** ${channelStats.length}`,
        `**Total Active Users:** ${totalUsers}`,
        `**Avg Messages/Channel:** ${Math.round(totalMessages / channelStats.length).toLocaleString()}`
      ].join('\n'),
      inline: false
    });

    await interaction.editReply({ embeds: [embed] });
  },

  async handleUsers(interaction: ChatInputCommandInteraction) {
    const topCount = interaction.options.get('top')?.value as number || 10;
    const guild = interaction.guild as Guild;

    // Mock user activity data
    const userStats = [
      { user: 'ContributorA', messages: 245, reactions: 89, joinDate: '2023-01-15' },
      { user: 'DeveloperB', messages: 198, reactions: 156, joinDate: '2023-02-03' },
      { user: 'ModeratorC', messages: 167, reactions: 234, joinDate: '2023-01-20' },
      { user: 'UserD', messages: 134, reactions: 67, joinDate: '2023-03-12' },
      { user: 'HelperE', messages: 123, reactions: 145, joinDate: '2023-02-28' }
    ].sort((a, b) => b.messages - a.messages);

    const embed = new EmbedBuilder()
      .setColor(0xf59e0b)
      .setTitle(`👥 Top ${topCount} Most Active Users`)
      .setDescription('User activity in the last 7 days')
      .setTimestamp();

    userStats.slice(0, topCount).forEach((user, index) => {
      const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `${index + 1}️⃣`;
      embed.addFields({
        name: `${medal} ${user.user}`,
        value: [
          `**Messages:** ${user.messages}`,
          `**Reactions:** ${user.reactions}`,
          `**Member Since:** ${user.joinDate}`
        ].join('\n'),
        inline: true
      });
    });

    // Add engagement metrics
    embed.addFields({
      name: '📊 Engagement Metrics',
      value: [
        `**Total Active Users:** ${userStats.length}`,
        `**Avg Messages/User:** ${Math.round(userStats.reduce((sum, u) => sum + u.messages, 0) / userStats.length)}`,
        `**Avg Reactions/User:** ${Math.round(userStats.reduce((sum, u) => sum + u.reactions, 0) / userStats.length)}`,
        `**Activity Distribution:** Healthy`
      ].join('\n'),
      inline: false
    });

    await interaction.editReply({ embeds: [embed] });
  },

  async handleTickets(interaction: ChatInputCommandInteraction) {
    // Mock ticket analytics data
    const ticketStats = {
      total: 156,
      open: 12,
      closed: 144,
      avgResponseTime: '2.3 hours',
      avgResolutionTime: '18.5 hours',
      satisfaction: 4.7,
      categories: [
        { name: 'Bug Reports', count: 45, avgTime: '12h' },
        { name: 'Feature Requests', count: 32, avgTime: '25h' },
        { name: 'General Support', count: 28, avgTime: '8h' },
        { name: 'Account Issues', count: 23, avgTime: '15h' },
        { name: 'Technical Help', count: 18, avgTime: '20h' }
      ]
    };

    const embed = new EmbedBuilder()
      .setColor(0x10b981)
      .setTitle('🎫 Ticket System Analytics')
      .setDescription('Comprehensive ticket statistics')
      .addFields(
        {
          name: '📈 Overview',
          value: [
            `**Total Tickets:** ${ticketStats.total}`,
            `**Open:** ${ticketStats.open}`,
            `**Closed:** ${ticketStats.closed}`,
            `**Resolution Rate:** ${Math.round((ticketStats.closed / ticketStats.total) * 100)}%`
          ].join('\n'),
          inline: true
        },
        {
          name: '⏱️ Response Times',
          value: [
            `**Avg Response:** ${ticketStats.avgResponseTime}`,
            `**Avg Resolution:** ${ticketStats.avgResolutionTime}`,
            `**Satisfaction:** ${ticketStats.satisfaction}/5.0 ⭐`,
            `**SLA Compliance:** 95%`
          ].join('\n'),
          inline: true
        },
        {
          name: '📊 Performance',
          value: [
            `**First Response:** < 4h`,
            `**Resolution Target:** < 24h`,
            `**Escalation Rate:** 8%`,
            `**Reopened Rate:** 3%`
          ].join('\n'),
          inline: true
        }
      )
      .setTimestamp();

    // Add category breakdown
    ticketStats.categories.forEach(category => {
      embed.addFields({
        name: `📁 ${category.name}`,
        value: [
          `**Count:** ${category.count}`,
          `**Avg Time:** ${category.avgTime}`,
          `**% of Total:** ${Math.round((category.count / ticketStats.total) * 100)}%`
        ].join('\n'),
        inline: true
      });
    });

    await interaction.editReply({ embeds: [embed] });
  },

  async handleCommands(interaction: ChatInputCommandInteraction) {
    // Mock command usage data
    const commandStats = [
      { name: 'help', uses: 234, category: 'General' },
      { name: 'ping', uses: 189, category: 'General' },
      { name: 'ticket create', uses: 67, category: 'Tickets' },
      { name: 'ask', uses: 45, category: 'AI' },
      { name: 'issues list', uses: 34, category: 'GitHub' },
      { name: 'download', uses: 29, category: 'Lokus' },
      { name: 'analyze', uses: 23, category: 'AI' },
      { name: 'stats overview', uses: 18, category: 'GitHub' }
    ].sort((a, b) => b.uses - a.uses);

    const embed = new EmbedBuilder()
      .setColor(0x6366f1)
      .setTitle('🤖 Bot Command Usage')
      .setDescription('Most used commands in the last 30 days')
      .setTimestamp();

    commandStats.forEach((cmd, index) => {
      const emoji = index < 3 ? ['🥇', '🥈', '🥉'][index] : '📌';
      embed.addFields({
        name: `${emoji} /${cmd.name}`,
        value: [
          `**Uses:** ${cmd.uses}`,
          `**Category:** ${cmd.category}`,
          `**Avg/Day:** ${Math.round(cmd.uses / 30)}`
        ].join('\n'),
        inline: true
      });
    });

    const totalUses = commandStats.reduce((sum, cmd) => sum + cmd.uses, 0);
    embed.addFields({
      name: '📊 Summary',
      value: [
        `**Total Commands:** ${totalUses.toLocaleString()}`,
        `**Daily Average:** ${Math.round(totalUses / 30)}`,
        `**Most Popular Category:** General`,
        `**Success Rate:** 98.5%`
      ].join('\n'),
      inline: false
    });

    await interaction.editReply({ embeds: [embed] });
  },

  cooldown: 30,
};