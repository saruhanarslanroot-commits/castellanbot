const {
  SlashCommandBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  MessageFlags,
} = require('discord.js');
const supabase = require('../services/supabase');
const { isGuardAdmin } = require('../utils/guardPermissions');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('guard-cikar')
    .setDescription('Bir kullaniciyi guard listesinden cikarir')
    .addUserOption((option) =>
      option.setName('kullanici').setDescription('Cikarilacak kullanici').setRequired(true),
    ),

  async execute(interaction, client) {
    if (!isGuardAdmin(interaction.user.id, client.config)) {
      return interaction.reply({
        content: 'Bu komutu kullanma yetkiniz yok.',
        ephemeral: true,
      });
    }

    const target = interaction.options.getUser('kullanici', true);
    const guildId = interaction.guild.id;

    const { data: existing } = await supabase
      .from('guard_whitelist')
      .select('id')
      .eq('guild_id', guildId)
      .eq('user_id', target.id)
      .maybeSingle();

    if (!existing) {
      return interaction.reply({
        content: `${target} guard listesinde degil.`,
        ephemeral: true,
      });
    }

    const { error } = await supabase.from('guard_whitelist').delete().eq('id', existing.id);
    if (error) {
      return interaction.reply({ content: `Hata: ${error.message}`, ephemeral: true });
    }

    await client.guardService.loadWhitelist(guildId);

    const container = new ContainerBuilder()
      .setAccentColor(0x373a40)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent('## Guard Listesinden Cikarildi'),
        new TextDisplayBuilder().setContent(`**Kullanici:** ${target}`),
      );

    await interaction.reply({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
      ephemeral: true,
    });
  },
};
