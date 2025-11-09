import { SlashCommandBuilder, ChatInputCommandInteraction, EmbedBuilder } from 'discord.js';

export default {
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('Get help and see all available commands'),

  async execute(interaction: ChatInputCommandInteraction) {
    const embed = new EmbedBuilder()
      .setColor(0x7289da)
      .setTitle('🤖 Lokus Bot Help')
      .setDescription('Here are the available commands:')
      .addFields(
        {
          name: '📋 General Commands',
          value: '`/ping` - Check bot latency\n`/help` - Show this help message',
          inline: false
        },
        {
          name: '🚀 Getting Started',
          value: 'Use `/setup server` to automatically set up your Lokus Discord server!',
          inline: false
        }
      )
      .setFooter({ 
        text: 'Lokus Discord Bot - Built for the community!' 
      })
      .setTimestamp();

    await interaction.reply({ embeds: [embed] });
  },
  
  cooldown: 3,
};