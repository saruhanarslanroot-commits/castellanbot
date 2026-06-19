const {
  SlashCommandBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  MessageFlags,
} = require('discord.js');
const supabase = require('../services/supabase');
const { isGuardAdmin, GUARD_PERMISSIONS } = require('../utils/guardPermissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('guard-liste')
    .setDescription('Guard listesindeki tum kullanicilari gosterir'),

  async execute(interaction, client) {
    if (!isGuardAdmin(interaction.user.id, client.config)) {
      return interaction.reply({
        content: 'Bu komutu kullanma yetkiniz yok.',
        ephemeral: true,
      });
    }

    const guildId = interaction.guild.id;

    const { data: whitelist } = await supabase
      .from('guard_whitelist')
      .select('*, guard_whitelist_permissions(permission_key)')
      .eq('guild_id', guildId);

    if (!whitelist?.length) {
      return interaction.reply({
        content: 'Guard listesi bos.',
        ephemeral: true,
      });
    }

    const container = new ContainerBuilder()
      .setAccentColor(0x373a40)
      .addTextDisplayComponents(new TextDisplayBuilder().setContent('## Guard Listesi'));

    for (const entry of whitelist) {
      let permText;
      if (entry.has_all_permissions) {
        permText = 'Tum izinler';
      } else {
        const perms = (entry.guard_whitelist_permissions || []).map(
          (p) => GUARD_PERMISSIONS[p.permission_key]?.label || p.permission_key,
        );
        permText = perms.length ? perms.join(', ') : 'Izin yok';
      }

      container
        .addSeparatorComponents(new SeparatorBuilder())
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(`**<@${entry.user_id}>**\n${permText}`),
        );
    }

    await interaction.reply({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
      ephemeral: true,
    });
  },
};
