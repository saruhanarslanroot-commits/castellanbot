const {
  SlashCommandBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  MessageFlags,
  PermissionFlagsBits,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('mute')
    .setDescription('Bir kullaniciyi susturur (Timeout/Zaman Asimi uygular)')
    .addUserOption((option) =>
      option.setName('kullanici').setDescription('Susturulacak kullanici').setRequired(true),
    )
    .addIntegerOption((option) =>
      option
        .setName('sure')
        .setDescription('Susturma suresi')
        .setRequired(true)
        .addChoices(
          { name: '1 Dakika', value: 60 },
          { name: '5 Dakika', value: 300 },
          { name: '10 Dakika', value: 600 },
          { name: '1 Saat', value: 3600 },
          { name: '1 Gün', value: 86400 },
          { name: '1 Hafta', value: 604800 },
        ),
    )
    .addStringOption((option) =>
      option.setName('sebep').setDescription('Susturma sebebi').setRequired(false),
    ),

  async execute(interaction, client) {
    const targetUser = interaction.options.getUser('kullanici', true);
    const durationSeconds = interaction.options.getInteger('sure', true);
    const reason = interaction.options.getString('sebep') || 'Sebep belirtilmedi.';
    const guild = interaction.guild;

    // Yetki Kontrolleri
    if (!interaction.member.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      return interaction.reply({
        content: 'Bu komutu kullanmak için `Üyeleri Sustur` (Moderate Members) yetkiniz olmalıdır.',
        ephemeral: true,
      });
    }

    if (!guild.members.me.permissions.has(PermissionFlagsBits.ModerateMembers)) {
      return interaction.reply({
        content: 'Botun `Üyeleri Sustur` yetkisi bulunmuyor. Lütfen bot yetkilerini kontrol edin.',
        ephemeral: true,
      });
    }

    const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);

    if (!targetMember) {
      return interaction.reply({
        content: 'Bu kullanıcı sunucuda bulunamadığı için susturulamaz.',
        ephemeral: true,
      });
    }

    // Kendini susturma engeli
    if (targetUser.id === interaction.user.id) {
      return interaction.reply({
        content: 'Kendinizi susturamazsınız!',
        ephemeral: true,
      });
    }

    // Botu susturma engeli
    if (targetUser.id === client.user.id) {
      return interaction.reply({
        content: 'Beni susturamazsınız!',
        ephemeral: true,
      });
    }

    // Sunucu sahibini susturma engeli
    if (targetUser.id === guild.ownerId) {
      return interaction.reply({
        content: 'Sunucu sahibini susturamazsınız!',
        ephemeral: true,
      });
    }

    // Rol Hiyerarşisi Kontrolleri
    if (targetMember.roles.highest.position >= interaction.member.roles.highest.position) {
      return interaction.reply({
        content: 'Bu kullanıcının rolü sizden yüksek veya sizinle aynı seviyede olduğu için susturamazsınız.',
        ephemeral: true,
      });
    }

    if (targetMember.roles.highest.position >= guild.members.me.roles.highest.position) {
      return interaction.reply({
        content: 'Bu kullanıcının rolü botun rolünden yüksek veya botla aynı seviyede olduğu için susturamıyorum.',
        ephemeral: true,
      });
    }

    // Susturma işlemi
    const auditReason = `${interaction.user.tag}: ${reason}`;
    await targetMember.timeout(durationSeconds * 1000, auditReason);

    const formatSeconds = (sec) => {
      if (sec < 3600) return `${sec / 60} Dakika`;
      if (sec < 86400) return `${sec / 3600} Saat`;
      return `${sec / 86400} Gün`;
    };

    const container = new ContainerBuilder()
      .setAccentColor(0x5bc0de)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent('## 🔇 Kullanıcı Susturuldu'),
        new TextDisplayBuilder().setContent(
          `**Susturulan:** ${targetUser} (${targetUser.tag})\n**Yetkili:** ${interaction.user}\n**Süre:** ${formatSeconds(durationSeconds)}\n**Sebep:** ${reason}`,
        ),
      );

    await interaction.reply({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
    });
  },
};
