const {
  SlashCommandBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  MessageFlags,
} = require('discord.js');

const ALLOWED_ROLE_ID = '1479247739698286612';

module.exports = {
  data: new SlashCommandBuilder()
    .setName('mesaj-gonder')
    .setDescription('Belirli bir roldeki tüm üyelere özel mesaj (DM) gönderir')
    .addRoleOption((option) =>
      option.setName('rol').setDescription('Mesaj gönderilecek rol').setRequired(true),
    )
    .addStringOption((option) =>
      option.setName('mesaj').setDescription('Gönderilecek mesaj içeriği').setRequired(true),
    )
    .addBooleanOption((option) =>
      option
        .setName('embed_olsun')
        .setDescription('Mesaj embed (Components V2) olarak mı gönderilsin?')
        .setRequired(false),
    ),

  async execute(interaction, client) {
    // Rol yetkisi ve Bot Sahibi Kontrolü
    const hasRole = interaction.member.roles.cache.has(ALLOWED_ROLE_ID);
    const isOwner = interaction.user.id === client.config.botOwnerId;

    if (!hasRole && !isOwner) {
      return interaction.reply({
        content: 'Bu komutu kullanmak için gerekli yetkiye sahip değilsiniz.',
        ephemeral: true,
      });
    }

    await interaction.deferReply({ ephemeral: true });

    const role = interaction.options.getRole('rol', true);
    const messageText = interaction.options.getString('mesaj', true);
    const useEmbed = interaction.options.getBoolean('embed_olsun') || false;
    const guild = interaction.guild;

    // Sunucudaki tüm üyeleri çek
    await guild.members.fetch();

    // Rolü olan bot olmayan tüm üyeleri filtrele
    const targetMembers = role.members.filter((m) => !m.user.bot);

    if (targetMembers.size === 0) {
      const emptyContainer = new ContainerBuilder()
        .setAccentColor(0xd9534f)
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent('## ⚠️ Gönderim İptal Edildi'),
          new TextDisplayBuilder().setContent(`Seçilen rolde (${role}) mesaj gönderilecek üye bulunamadı.`),
        );

      return interaction.editReply({
        components: [emptyContainer],
        flags: MessageFlags.IsComponentsV2,
      });
    }

    let successCount = 0;
    let failCount = 0;

    // DM Payload Yapılandırması
    const payload = {};
    if (useEmbed) {
      const embedContainer = new ContainerBuilder()
        .setAccentColor(0x373a40)
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(`## 📢 Sunucu Duyurusu`),
          new TextDisplayBuilder().setContent(messageText),
        );
      payload.components = [embedContainer];
      payload.flags = MessageFlags.IsComponentsV2;
    } else {
      payload.content = messageText;
    }

    const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

    // Üyelere sırayla mesaj gönder
    for (const member of targetMembers.values()) {
      try {
        await member.send(payload);
        successCount++;
      } catch (err) {
        failCount++;
      }
      // Discord API limitlerini zorlamamak için kısa bir bekleme ekle
      await sleep(150);
    }

    const resultContainer = new ContainerBuilder()
      .setAccentColor(successCount > 0 ? 0x5cb85c : 0xd9534f)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent('## 📢 Duyuru Tamamlandı'),
        new TextDisplayBuilder().setContent(
          `**Hedef Rol:** ${role}\n**Toplam Üye:** ${targetMembers.size}\n**Başarılı:** ${successCount}\n**Başarısız (DM Kapalı vb.):** ${failCount}`,
        ),
      );

    await interaction.editReply({
      components: [resultContainer],
      flags: MessageFlags.IsComponentsV2,
    });
  },
};
