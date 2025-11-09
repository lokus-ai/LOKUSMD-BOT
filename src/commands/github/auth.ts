import { SlashCommandBuilder, CommandInteraction, EmbedBuilder, ButtonBuilder, ActionRowBuilder, ButtonStyle } from 'discord.js';
import { GitHubOAuthService } from '../../services/githubOAuth';
import { GitHubService } from '../../services/githubService';

const oauthService = new GitHubOAuthService();
const githubService = new GitHubService();

export default {
  data: new SlashCommandBuilder()
    .setName('auth')
    .setDescription('GitHub authentication and verification')
    .addSubcommand(subcommand =>
      subcommand
        .setName('verify')
        .setDescription('Verify your GitHub account')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('status')
        .setDescription('Check your verification status')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('profile')
        .setDescription('View your GitHub profile information')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('repositories')
        .setDescription('View your GitHub repositories')
        .addStringOption(option =>
          option.setName('type')
            .setDescription('Repository type')
            .addChoices(
              { name: 'Owned by me', value: 'owner' },
              { name: 'Member of', value: 'member' },
              { name: 'All', value: 'all' }
            )
            .setRequired(false)
        )
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('revoke')
        .setDescription('Revoke GitHub verification and permissions')
    )
    .addSubcommand(subcommand =>
      subcommand
        .setName('contributor')
        .setDescription('Check if you are a contributor to this repository')
    ),

  async execute(interaction: CommandInteraction) {
    if (!oauthService.isConfigured()) {
      await interaction.reply({
        content: '🔧 GitHub OAuth is not configured. Please contact an administrator.',
        ephemeral: true
      });
      return;
    }

    const subcommand = interaction.options.getSubcommand();
    
    try {
      switch (subcommand) {
        case 'verify':
          await this.handleVerify(interaction);
          break;
        case 'status':
          await this.handleStatus(interaction);
          break;
        case 'profile':
          await this.handleProfile(interaction);
          break;
        case 'repositories':
          await this.handleRepositories(interaction);
          break;
        case 'revoke':
          await this.handleRevoke(interaction);
          break;
        case 'contributor':
          await this.handleContributor(interaction);
          break;
      }
    } catch (error) {
      await interaction.reply({
        content: '❌ Error processing authentication request. Please try again later.',
        ephemeral: true
      });
    }
  },

  async handleVerify(interaction: CommandInteraction) {
    const discordUserId = interaction.user.id;

    // Check if already verified
    if (oauthService.isUserVerified(discordUserId)) {
      const verification = oauthService.getUserVerification(discordUserId);
      await interaction.reply({
        content: `✅ You are already verified with GitHub as **${verification?.githubUsername}**.\nUse \`/auth status\` to see your verification details.`,
        ephemeral: true
      });
      return;
    }

    // Generate OAuth URL
    const authUrl = oauthService.generateAuthUrl(discordUserId);

    const embed = new EmbedBuilder()
      .setColor(0x24292e)
      .setTitle('🔐 GitHub Account Verification')
      .setDescription([
        '**Connect your GitHub account to unlock premium features:**',
        '',
        '🔹 **Enhanced Repository Access** - View private repos you have access to',
        '🔹 **Contributor Verification** - Prove you\'re a project contributor',
        '🔹 **Priority Support** - Get faster help with verified status',
        '🔹 **Exclusive Commands** - Access GitHub management features',
        '',
        '**Click the button below to start verification:**'
      ].join('\n'))
      .addFields(
        {
          name: '🔒 Privacy & Security',
          value: [
            '• We only request necessary permissions',
            '• Your data is encrypted and secure',
            '• You can revoke access anytime',
            '• We never access private repository content'
          ].join('\n'),
          inline: false
        },
        {
          name: '📋 Permissions Requested',
          value: [
            '• **read:user** - Basic profile information',
            '• **user:email** - Your email address',
            '• **repo** - Repository access (for contributor verification)',
            '• **read:org** - Organization membership (if applicable)'
          ].join('\n'),
          inline: false
        }
      )
      .setFooter({ text: 'Authorization expires in 10 minutes' })
      .setThumbnail('https://github.githubassets.com/images/modules/logos_page/GitHub-Mark.png')
      .setTimestamp();

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('🔗 Verify with GitHub')
          .setStyle(ButtonStyle.Link)
          .setURL(authUrl),
        new ButtonBuilder()
          .setLabel('📚 Learn More')
          .setStyle(ButtonStyle.Link)
          .setURL('https://docs.github.com/en/developers/apps/building-oauth-apps/authorizing-oauth-apps')
      );

    await interaction.reply({
      embeds: [embed],
      components: [buttons],
      ephemeral: true
    });
  },

  async handleStatus(interaction: CommandInteraction) {
    const discordUserId = interaction.user.id;
    
    await interaction.deferReply({ ephemeral: true });

    if (!oauthService.isUserVerified(discordUserId)) {
      const embed = new EmbedBuilder()
        .setColor(0xff6b6b)
        .setTitle('❌ Not Verified')
        .setDescription('You have not verified your GitHub account yet.\nUse `/auth verify` to get started.')
        .addFields({
          name: '🎯 Benefits of Verification',
          value: [
            '• Enhanced repository access',
            '• Contributor verification',
            '• Priority support access',
            '• Exclusive GitHub features'
          ].join('\n'),
          inline: false
        });

      await interaction.editReply({ embeds: [embed] });
      return;
    }

    const verification = oauthService.getUserVerification(discordUserId);
    if (!verification) {
      await interaction.editReply({ content: '❌ Error retrieving verification data.' });
      return;
    }

    const githubUser = await oauthService.getVerifiedGitHubUser(discordUserId);
    if (!githubUser) {
      await interaction.editReply({ content: '❌ Error retrieving GitHub user data.' });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x28a745)
      .setTitle('✅ GitHub Account Verified')
      .setDescription(`Connected to GitHub as **${githubUser.login}**`)
      .setThumbnail(githubUser.avatar_url)
      .addFields(
        { name: '👤 GitHub Username', value: githubUser.login, inline: true },
        { name: '📧 Email', value: githubUser.email || 'Private', inline: true },
        { name: '📅 Verified On', value: `<t:${Math.floor(verification.verifiedAt.getTime() / 1000)}:F>`, inline: true },
        { name: '📊 Public Repositories', value: githubUser.public_repos.toString(), inline: true },
        { name: '👥 Followers', value: githubUser.followers.toString(), inline: true },
        { name: '👤 Following', value: githubUser.following.toString(), inline: true }
      );

    if (githubUser.name) {
      embed.addFields({ name: '📛 Display Name', value: githubUser.name, inline: true });
    }

    if (githubUser.company) {
      embed.addFields({ name: '🏢 Company', value: githubUser.company, inline: true });
    }

    if (githubUser.location) {
      embed.addFields({ name: '📍 Location', value: githubUser.location, inline: true });
    }

    if (verification.permissions.length > 0) {
      embed.addFields({
        name: '🔑 Granted Permissions',
        value: verification.permissions.map(p => `• ${p}`).join('\n'),
        inline: false
      });
    }

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View GitHub Profile')
          .setStyle(ButtonStyle.Link)
          .setURL(githubUser.html_url)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleProfile(interaction: CommandInteraction) {
    const discordUserId = interaction.user.id;
    
    if (!oauthService.isUserVerified(discordUserId)) {
      await interaction.reply({
        content: '❌ You must verify your GitHub account first. Use `/auth verify`.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    const githubUser = await oauthService.getVerifiedGitHubUser(discordUserId);
    if (!githubUser) {
      await interaction.editReply({ content: '❌ Error retrieving GitHub profile.' });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x24292e)
      .setTitle(`📋 ${githubUser.login}'s GitHub Profile`)
      .setURL(githubUser.html_url)
      .setThumbnail(githubUser.avatar_url)
      .addFields(
        { name: '👤 Username', value: githubUser.login, inline: true },
        { name: '📧 Email', value: githubUser.email || 'Private', inline: true },
        { name: '📅 Joined GitHub', value: `<t:${Math.floor(new Date(githubUser.created_at).getTime() / 1000)}:D>`, inline: true },
        { name: '📊 Public Repos', value: githubUser.public_repos.toString(), inline: true },
        { name: '👥 Followers', value: githubUser.followers.toString(), inline: true },
        { name: '👤 Following', value: githubUser.following.toString(), inline: true }
      );

    if (githubUser.name) {
      embed.addFields({ name: '📛 Display Name', value: githubUser.name, inline: false });
    }

    if (githubUser.bio) {
      embed.addFields({ name: '📝 Bio', value: githubUser.bio, inline: false });
    }

    if (githubUser.company) {
      embed.addFields({ name: '🏢 Company', value: githubUser.company, inline: true });
    }

    if (githubUser.location) {
      embed.addFields({ name: '📍 Location', value: githubUser.location, inline: true });
    }

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View on GitHub')
          .setStyle(ButtonStyle.Link)
          .setURL(githubUser.html_url)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  async handleRepositories(interaction: CommandInteraction) {
    const discordUserId = interaction.user.id;
    const type = interaction.options.get('type')?.value as string || 'owner';
    
    if (!oauthService.isUserVerified(discordUserId)) {
      await interaction.reply({
        content: '❌ You must verify your GitHub account first. Use `/auth verify`.',
        ephemeral: true
      });
      return;
    }

    if (!oauthService.hasPermission(discordUserId, 'repo')) {
      await interaction.reply({
        content: '❌ You need to grant repository permissions during verification.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    const repositories = await oauthService.getUserRepositories(discordUserId, type as any);
    if (!repositories) {
      await interaction.editReply({ content: '❌ Error retrieving repositories.' });
      return;
    }

    if (repositories.length === 0) {
      await interaction.editReply({ content: `📋 No ${type} repositories found.` });
      return;
    }

    const verification = oauthService.getUserVerification(discordUserId);
    const embed = new EmbedBuilder()
      .setColor(0x24292e)
      .setTitle(`📚 ${verification?.githubUsername}'s Repositories (${type})`)
      .setDescription(`Found ${repositories.length} repositories`)
      .setTimestamp();

    // Show first 10 repositories
    repositories.slice(0, 10).forEach(repo => {
      const language = repo.language || 'Unknown';
      const stars = repo.stargazers_count || 0;
      const isPrivate = repo.private ? '🔒' : '🔓';
      const lastUpdate = new Date(repo.updated_at).toLocaleDateString();

      embed.addFields({
        name: `${isPrivate} ${repo.name}`,
        value: [
          `**Language:** ${language}`,
          `**Stars:** ${stars}`,
          `**Updated:** ${lastUpdate}`,
          `[View Repository](${repo.html_url})`
        ].join('\n'),
        inline: true
      });
    });

    if (repositories.length > 10) {
      embed.setFooter({ text: `... and ${repositories.length - 10} more repositories` });
    }

    await interaction.editReply({ embeds: [embed] });
  },

  async handleRevoke(interaction: CommandInteraction) {
    const discordUserId = interaction.user.id;
    
    if (!oauthService.isUserVerified(discordUserId)) {
      await interaction.reply({
        content: '❌ You are not currently verified with GitHub.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    const success = await oauthService.revokeVerification(discordUserId);

    if (success) {
      const embed = new EmbedBuilder()
        .setColor(0x28a745)
        .setTitle('✅ Verification Revoked')
        .setDescription([
          'Your GitHub verification has been successfully revoked.',
          '',
          '• All permissions have been removed',
          '• Your GitHub token has been invalidated',
          '• Local verification data has been deleted',
          '',
          'You can re-verify anytime using `/auth verify`.'
        ].join('\n'));

      await interaction.editReply({ embeds: [embed] });
    } else {
      await interaction.editReply({
        content: '⚠️ Verification was removed locally, but there was an issue revoking the GitHub token. Please check your GitHub settings.'
      });
    }
  },

  async handleContributor(interaction: CommandInteraction) {
    const discordUserId = interaction.user.id;
    
    if (!oauthService.isUserVerified(discordUserId)) {
      await interaction.reply({
        content: '❌ You must verify your GitHub account first. Use `/auth verify`.',
        ephemeral: true
      });
      return;
    }

    if (!githubService.isServiceEnabled()) {
      await interaction.reply({
        content: '❌ GitHub service is not configured.',
        ephemeral: true
      });
      return;
    }

    await interaction.deferReply({ ephemeral: true });

    const repoConfig = require('../../utils/config').config.githubRepo;
    const isContributor = await oauthService.isRepositoryContributor(
      discordUserId,
      repoConfig.owner,
      repoConfig.name
    );

    const verification = oauthService.getUserVerification(discordUserId);
    const repoUrl = `https://github.com/${repoConfig.owner}/${repoConfig.name}`;

    const embed = new EmbedBuilder()
      .setColor(isContributor ? 0x28a745 : 0xff6b6b)
      .setTitle(`${isContributor ? '✅' : '❌'} Contributor Status`)
      .setDescription(`**GitHub User:** ${verification?.githubUsername}`)
      .addFields(
        { name: '📂 Repository', value: `[${repoConfig.owner}/${repoConfig.name}](${repoUrl})`, inline: false },
        { name: '🤝 Contributor Status', value: isContributor ? '✅ Verified Contributor' : '❌ Not a Contributor', inline: false }
      );

    if (isContributor) {
      embed.addFields({
        name: '🎉 Benefits',
        value: [
          '• Priority support in Discord',
          '• Access to contributor-only channels',
          '• Enhanced GitHub command permissions',
          '• Direct line to maintainers'
        ].join('\n'),
        inline: false
      });
    } else {
      embed.addFields({
        name: '🚀 How to Become a Contributor',
        value: [
          '• Submit pull requests',
          '• Report and help fix bugs',
          '• Improve documentation',
          '• Participate in discussions',
          '• Help other users'
        ].join('\n'),
        inline: false
      });
    }

    const buttons = new ActionRowBuilder<ButtonBuilder>()
      .addComponents(
        new ButtonBuilder()
          .setLabel('View Repository')
          .setStyle(ButtonStyle.Link)
          .setURL(repoUrl),
        new ButtonBuilder()
          .setLabel('Contributing Guide')
          .setStyle(ButtonStyle.Link)
          .setURL(`${repoUrl}/blob/main/CONTRIBUTING.md`)
      );

    await interaction.editReply({ embeds: [embed], components: [buttons] });
  },

  cooldown: 10,
};