const {
  SlashCommandBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  MessageFlags,
  AttachmentBuilder,
} = require('discord.js');
const { renderStatsCard } = require('../../utils/canvas/statsCard');
const { formatDuration } = require('../../utils/format');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('stats')
    .setDescription('Bir kullanicinin ses istatistiklerini gosterir')
    .addUserOption((option) =>
      option.setName('kullanici').setDescription('Istatistikleri gorulecek kullanici').setRequired(true),
    ),

  async execute(interaction, client) {
    await interaction.deferReply();

    const user = interaction.options.getUser('kullanici', true);
    const guild = interaction.guild;

    const data = await client.voiceTracker.getUserStats(guild.id, user.id);
    const buffer = await renderStatsCard(user, guild, data);
    const attachment = new AttachmentBuilder(buffer, { name: 'stats.png' });

    const totalSeconds = (data.stats.total_seconds || 0) + (data.liveSeconds || 0);

    const container = new ContainerBuilder()
      .setAccentColor(0x373a40)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(`## Ses Istatistikleri`),
        new TextDisplayBuilder().setContent(
          `**Kullanici:** ${user}\n**Toplam Sure:** ${formatDuration(totalSeconds)}\n**Oturum:** ${data.stats.total_sessions || 0}`,
        ),
      );

    if (data.isInVoice) {
      container.addTextDisplayComponents(
        new TextDisplayBuilder().setContent(`**Durum:** Sesde (${data.currentChannel})`),
      );
    }

    await interaction.editReply({
      components: [container],
      files: [attachment],
      flags: MessageFlags.IsComponentsV2,
    });
  },
};
