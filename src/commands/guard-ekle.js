const {
  SlashCommandBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  MessageFlags,
} = require('discord.js');
const supabase = require('../services/supabase');
const { nowISO } = require('../utils/dateUtils');
const {
  isGuardAdmin,
  GUARD_PERMISSIONS,
  ALL_PERMISSION_KEY,
  getPermissionChoices,
} = require('../utils/guardPermissions');

const permissionChoices = getPermissionChoices();
const allChoices = [...permissionChoices, { name: 'Hepsi', value: ALL_PERMISSION_KEY }];

function collectPermissions(interaction) {
  const keys = [
    interaction.options.getString('izinler'),
    interaction.options.getString('izin_2'),
    interaction.options.getString('izin_3'),
    interaction.options.getString('izin_4'),
    interaction.options.getString('izin_5'),
  ].filter(Boolean);

  if (keys.includes(ALL_PERMISSION_KEY)) {
    return { hasAll: true, permissions: Object.keys(GUARD_PERMISSIONS) };
  }

  return { hasAll: false, permissions: [...new Set(keys)] };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('guard-ekle')
    .setDescription('Bir kullaniciyi guard listesine ekler')
    .addUserOption((option) =>
      option.setName('kullanici').setDescription('Eklenecek kullanici').setRequired(true),
    )
    .addStringOption((option) =>
      option
        .setName('izinler')
        .setDescription('Ana guard izni')
        .setRequired(true)
        .addChoices(...allChoices),
    )
    .addStringOption((option) =>
      option.setName('izin_2').setDescription('Ek izin (opsiyonel)').addChoices(...permissionChoices),
    )
    .addStringOption((option) =>
      option.setName('izin_3').setDescription('Ek izin (opsiyonel)').addChoices(...permissionChoices),
    )
    .addStringOption((option) =>
      option.setName('izin_4').setDescription('Ek izin (opsiyonel)').addChoices(...permissionChoices),
    )
    .addStringOption((option) =>
      option.setName('izin_5').setDescription('Ek izin (opsiyonel)').addChoices(...permissionChoices),
    ),

  async execute(interaction, client) {
    if (!isGuardAdmin(interaction.user.id, client.config)) {
      return interaction.reply({
        content: 'Bu komutu kullanma yetkiniz yok.',
        ephemeral: true,
      });
    }

    const target = interaction.options.getUser('kullanici', true);
    const { hasAll, permissions } = collectPermissions(interaction);
    const guildId = interaction.guild.id;

    const { data: existing } = await supabase
      .from('guard_whitelist')
      .select('id, has_all_permissions')
      .eq('guild_id', guildId)
      .eq('user_id', target.id)
      .maybeSingle();

    let whitelistId;

    if (existing) {
      whitelistId = existing.id;
      await supabase
        .from('guard_whitelist')
        .update({
          has_all_permissions: hasAll || existing.has_all_permissions,
          updated_at: nowISO(),
        })
        .eq('id', existing.id);
    } else {
      const { data: inserted, error } = await supabase
        .from('guard_whitelist')
        .insert({
          guild_id: guildId,
          user_id: target.id,
          added_by: interaction.user.id,
          has_all_permissions: hasAll,
        })
        .select()
        .single();

      if (error) {
        return interaction.reply({ content: `Hata: ${error.message}`, ephemeral: true });
      }
      whitelistId = inserted.id;
    }

    if (!hasAll && !existing?.has_all_permissions) {
      for (const perm of permissions) {
        await supabase.from('guard_whitelist_permissions').upsert(
          { whitelist_id: whitelistId, permission_key: perm },
          { onConflict: 'whitelist_id,permission_key' },
        );
      }
    }

    if (hasAll) {
      await supabase.from('guard_whitelist_permissions').delete().eq('whitelist_id', whitelistId);
    }

    await client.guardService.loadWhitelist(guildId);

    const permLabels = hasAll
      ? ['Tum izinler']
      : permissions.map((p) => GUARD_PERMISSIONS[p]?.label || p);

    const container = new ContainerBuilder()
      .setAccentColor(0x373a40)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent('## Guard Listesine Eklendi'),
        new TextDisplayBuilder().setContent(
          `**Kullanici:** ${target}\n**Izinler:** ${permLabels.join(', ')}\n\nBu kullanici guard tarafindan cezalandirilmayacak.`,
        ),
      );

    await interaction.reply({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
      ephemeral: true,
    });
  },
};
