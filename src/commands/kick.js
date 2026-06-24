const {
  SlashCommandBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  MessageFlags,
  PermissionFlagsBits,
} = require('discord.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Bir kullaniciyi sunucudan atar')
    .addUserOption((option) =>
      option.setName('kullanici').setDescription('Atilacak kullanici').setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('sebep').setDescription('Atilma sebebi').setRequired(false),
    ),

  async execute(interaction, client) {
    const targetUser = interaction.options.getUser('kullanici', true);
    const reason = interaction.options.getString('sebep') || 'Sebep belirtilmedi.';
    const guild = interaction.guild;

    // Yetki Kontrolleri
    if (!interaction.member.permissions.has(PermissionFlagsBits.KickMembers)) {
      return interaction.reply({
        content: 'Bu komutu kullanmak için `Üyeleri At` (Kick Members) yetkiniz olmalıdır.',
        ephemeral: true,
      });
    }

    if (!guild.members.me.permissions.has(PermissionFlagsBits.KickMembers)) {
      return interaction.reply({
        content: 'Botun `Üyeleri At` yetkisi bulunmuyor. Lütfen bot yetkilerini kontrol edin.',
        ephemeral: true,
      });
    }

    const targetMember = await guild.members.fetch(targetUser.id).catch(() => null);

    if (!targetMember) {
      return interaction.reply({
        content: 'Bu kullanıcı sunucuda bulunamadığı için atılamaz.',
        ephemeral: true,
      });
    }

    // Kendini atma engeli
    if (targetUser.id === interaction.user.id) {
      return interaction.reply({
        content: 'Kendinizi atamazsınız!',
        ephemeral: true,
      });
    }

    // Botu atma engeli
    if (targetUser.id === client.user.id) {
      return interaction.reply({
        content: 'Beni atamazsınız!',
        ephemeral: true,
      });
    }

    // Sunucu sahibini atma engeli
    if (targetUser.id === guild.ownerId) {
      return interaction.reply({
        content: 'Sunucu sahibini atamazsınız!',
        ephemeral: true,
      });
    }

    // Rol Hiyerarşisi Kontrolleri
    if (targetMember.roles.highest.position >= interaction.member.roles.highest.position) {
      return interaction.reply({
        content: 'Bu kullanıcının rolü sizden yüksek veya sizinle aynı seviyede olduğu için atamazsınız.',
        ephemeral: true,
      });
    }

    if (targetMember.roles.highest.position >= guild.members.me.roles.highest.position) {
      return interaction.reply({
        content: 'Bu kullanıcının rolü botun rolünden yüksek veya botla aynı seviyede olduğu için atamıyorum.',
        ephemeral: true,
      });
    }

    // Atma işlemi
    const auditReason = `${interaction.user.tag}: ${reason}`;
    await targetMember.kick(auditReason);

    const container = new ContainerBuilder()
      .setAccentColor(0xf0ad4e)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent('## 👢 Kullanıcı Atıldı'),
        new TextDisplayBuilder().setContent(
          `**Atılan:** ${targetUser} (${targetUser.tag})\n**Yetkili:** ${interaction.user}\n**Sebep:** ${reason}`,
        ),
      );

    await interaction.reply({
      components: [container],
      flags: MessageFlags.IsComponentsV2,
    });
  },
};
