const {
  SlashCommandBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  MessageFlags,
  ChannelType,
} = require('discord.js');
const supabase = require('../services/supabase');
const { nowISO } = require('../utils/dateUtils');
const { isGuardAdmin } = require('../utils/guardPermissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('guard-log-ayarla')
    .setDescription('Guard log kanalini ayarlar')
    .addChannelOption((option) =>
      option
        .setName('kanal')
        .setDescription('Log kanali')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
        .setRequired(true),
    ),

  async execute(interaction, client) {
    if (!isGuardAdmin(interaction.user.id, client.config)) {
      return interaction.reply({
        content: 'Bu komutu kullanma yetkiniz yok.',
        ephemeral: true,
      });
    }

    const channel = interaction.options.getChannel('kanal', true);
    const guildId = interaction.guild.id;

    const { error } = await supabase.from('guard_settings').upsert(
      {
        guild_id: guildId,
        log_channel_id: channel.id,
        updated_at: nowISO(),
      },
      { onConflict: 'guild_id' },
    );

    if (error) {
      return interaction.reply({ content: `Hata: ${error.message}`, ephemeral: true });
    }

    await client.guardService.loadGuildSettings(guildId);

    const container = new ContainerBuilder()
      .setAccentColor(0x373a40)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent('## Guard Log Kanali'),
        new TextDisplayBuilder().setContent(`Log kanali ${channel} olarak ayarlandi.`),
      );

    await interaction.reply({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
      ephemeral: true,
    });
  },
};
