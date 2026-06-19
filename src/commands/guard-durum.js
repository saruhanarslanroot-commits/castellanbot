const {
  SlashCommandBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  MessageFlags,
} = require('discord.js');
const supabase = require('../services/supabase');
const { nowISO } = require('../utils/dateUtils');
const { isGuardAdmin } = require('../utils/guardPermissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('guard-durum')
    .setDescription('Guard sistemini acar veya kapatir')
    .addStringOption((option) =>
      option
        .setName('durum')
        .setDescription('Guard durumu')
        .setRequired(true)
        .addChoices({ name: 'Ac', value: 'ac' }, { name: 'Kapat', value: 'kapat' }),
    ),

  async execute(interaction, client) {
    if (!isGuardAdmin(interaction.user.id, client.config)) {
      return interaction.reply({
        content: 'Bu komutu kullanma yetkiniz yok.',
        ephemeral: true,
      });
    }

    const durum = interaction.options.getString('durum', true);
    const enabled = durum === 'ac';
    const guildId = interaction.guild.id;

    const { error } = await supabase.from('guard_settings').upsert(
      {
        guild_id: guildId,
        enabled,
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
        new TextDisplayBuilder().setContent('## Guard Durumu'),
        new TextDisplayBuilder().setContent(
          enabled ? 'Guard sistemi **acildi**.' : 'Guard sistemi **kapatildi**.',
        ),
      );

    await interaction.reply({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
      ephemeral: true,
    });
  },
};
