import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ChatInputCommandInteraction } from 'discord.js';
import { ExtendedClient } from '../../types';

export default {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Get help and see all available commands')
    .addStringOption(option =>
      option.setName('command')
        .setDescription('Get detailed help for a specific command')
        .setRequired(false)
    ),

  async execute(interaction: ChatInputCommandInteraction) {
    const commandName = interaction.options.getString('command');

    if (commandName) {
      // Show help for specific command
      const client = interaction.client as ExtendedClient;
      const command = client.commands?.get(commandName);
      
      if (!command) {
        await interaction.reply({ 
          content: `No command with name \`${commandName}\` found.`,
          ephemeral: true 
        });
        return;
      }

      const embed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle(`Help: /${command.data.name}`)
        .setDescription(command.data.description)
        .addFields(
          { name: 'Cooldown', value: `${command.cooldown || 3} seconds`, inline: true }
        )
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    } else {
      // Show general help
      const embed = new EmbedBuilder()
        .setColor(0x7289da)
        .setTitle('🤖 Lokus Bot Help')
        .setDescription('Here are all available commands organized by category:')
        .addFields(
          {
            name: '📋 General Commands',
            value: '`/ping` - Check bot latency\n`/help` - Show this help message\n`/info` - Bot and server information\n`/download` - Get Lokus download links',
            inline: false
          },
          {
            name: '🛠 GitHub Commands',
            value: '`/github issues` - View open issues\n`/github pr` - View pull requests\n`/github releases` - Latest releases\n`/github stats` - Repository statistics',
            inline: false
          },
          {
            name: '🤖 AI Commands',
            value: '`/ask` - Ask AI a question\n`/summarize` - Summarize text or links\n`/analyze` - Analyze code or content',
            inline: false
          },
          {
            name: '👑 Admin Commands',
            value: '`/channel create` - Create channels\n`/role create` - Create roles\n`/announce` - Server announcements\n`/stats` - Server statistics',
            inline: false
          },
          {
            name: '🛡 Moderation Commands',
            value: '`/warn` - Warn a user\n`/timeout` - Timeout a user\n`/kick` - Kick a user\n`/ban` - Ban a user\n`/ticket` - Create support ticket',
            inline: false
          },
          {
            name: '📊 Status Commands',
            value: '`/status` - Website status\n`/uptime` - Bot uptime\n`/monitor` - Monitor websites',
            inline: false
          }
        )
        .setFooter({ 
          text: 'Use /help <command> for detailed information about a specific command' 
        })
        .setTimestamp();

      await interaction.reply({ embeds: [embed] });
    }
  },
  
  cooldown: 3,
};