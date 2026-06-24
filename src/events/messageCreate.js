const { Events } = require('discord.js');

module.exports = {
  name: Events.MessageCreate,
  once: false,
  async execute(message, client) {
    if (message.author.bot) return;
    if (!message.guild) return;

    try {
      // 1. Anti-Reklam kontrolü - yönetici olmayanların discord.gg linklerini sil
      const deleted = await client.antiAdvertisement.checkMessage(message);
      if (deleted) return; // Mesaj silindiyse aktiviteyi güncelleme

      // 2. Selamlaşma Yanıtlayıcısı (Embedsiz)
      const cleanContent = message.content
        .toLowerCase()
        .trim()
        .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?]/g, '');
      const greetings = ['sa', 's.a', 'selam', 'selamlar', 'selamun aleykum', 'selamun aleyküm', 'selamün aleyküm', 'sea'];
      if (greetings.includes(cleanContent)) {
        await message.reply('Aleyküm Selam, hoş geldin! 🌸');
      }

      // 3. Aktivite takibini güncelle
      await client.activityTracker.updateActivity(
        message.guild.id,
        message.author.id,
        'message',
        { channel_id: message.channel.id }
      );
    } catch (err) {
      // Hataları botStatusReporter'a bildir
      if (client.statusReporter) {
        client.statusReporter.incrementWarning();
      }
      console.error('[ACTIVITY] Mesaj aktivitesi guncellenirken hata:', err.message);
    }
  },
};