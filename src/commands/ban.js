const {
  SlashCommandBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  MessageFlags,
  PermissionFlagsBits,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Bir kullaniciyi sunucudan yasaklar')
    .addUserOption((option) =>
      option.setName('kullanici').setDescription('Yasaklanacak kullanici').setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('sebep').setDescription('Yasaklama sebebi').setRequired(false),
    ),

  async execute(interaction, client) {
    const targetUser = interaction.options.getUser('kullanici', true);
    const reason = interaction.options.getString('sebep') || 'Sebep belirtilmedi.';
    const guild = interaction.guild;

    // Yetki Kontrolleri
    if (!interaction.member.permissions.has(PermissionFlagsBits.BanMembers)) {
      return interaction.reply({
        content: 'Bu komutu kullanmak için `Üyeleri Yasakla` (Ban Members) yetkiniz olmalıdır.',
        ephemeral: true,
      });
    }

    if (!guild.members.me.permissions.has(PermissionFlagsBits.BanMembers)) {
      return interaction.reply({
        content: 'Botun `Üyeleri Yasakla` yetkisi bulunmuyor. Lütfen bot yetkilerini kontrol edin.',
        ephemeral: true,
      });
    }

    const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);

    if (targetMember) {
      // Kendini yasaklama engeli
      if (targetUser.id === interaction.user.id) {
        return interaction.reply({
          content: 'Kendinizi yasaklayamazsınız!',
          ephemeral: true,
        });
      }

      // Botu yasaklama engeli
      if (targetUser.id === client.user.id) {
        return interaction.reply({
          content: 'Beni yasaklayamazsınız!',
          ephemeral: true,
        });
      }

      // Sunucu sahibini yasaklama engeli
      if (targetUser.id === guild.ownerId) {
        return interaction.reply({
          content: 'Sunucu sahibini yasaklayamazsınız!',
          ephemeral: true,
        });
      }

      // Rol Hiyerarşisi Kontrolleri
      if (targetMember.roles.highest.position >= interaction.member.roles.highest.position) {
        return interaction.reply({
          content: 'Bu kullanıcının rolü sizden yüksek veya sizinle aynı seviyede olduğu için yasaklayamazsınız.',
          ephemeral: true,
        });
      }

      if (targetMember.roles.highest.position >= guild.members.me.roles.highest.position) {
        return interaction.reply({
          content: 'Bu kullanıcının rolü botun rolünden yüksek veya botla aynı seviyede olduğu için yasaklayamıyorum.',
          ephemeral: true,
        });
      }
    }

    // Yasaklama işlemi
    const auditReason = `${interaction.user.tag}: ${reason}`;
    await guild.members.ban(targetUser.id, { reason: auditReason });

    const container = new ContainerBuilder()
      .setAccentColor(0xd9534f)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent('## 🔨 Kullanıcı Yasaklandı'),
        new TextDisplayBuilder().setContent(
          `**Yasaklanan:** ${targetUser} (${targetUser.tag})\n**Yetkili:** ${interaction.user}\n**Sebep:** ${reason}`,
        ),
      );

    await interaction.reply({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
    });
  },
};
