const { Events } = require('discord.js');
const { registerCommands } = require('../handlers/commandHandler');
const PresenceRotator = require('../services/presenceRotator');

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(_clientUser, client) {
    try {
      console.log(`[BOT] ${client.user.tag} olarak giris yapildi.`);

      // Önce bot durumunu ayarla (en kritik işlem - hemen çalıştır)
      client.presenceRotator = new PresenceRotator(client);
      client.presenceRotator.start();
      console.log('[PRESENCE] Rahatsiz etme modu ve durum rotasyonu baslatildi.');

      // Diğer işlemleri sırayla dene, hata olsa bile bot durumu çalışmaya devam etsin
      try {
        await registerCommands(client);
      } catch (e) {
        console.error('[READY] Komut kaydi hatasi:', e.message);
      }

      try {
        await client.guardService.preloadAllGuilds();
      } catch (e) {
        console.error('[READY] Guard preload hatasi:', e.message);
      }

      try {
        await client.voiceTracker.syncActiveSessions();
        client.voiceTracker.startPeriodicSync();
      } catch (e) {
        console.error('[READY] Voice sync hatasi:', e.message);
      }

      try {
        await client.activityTracker.bootstrapAllMembers();
        client.activityTracker.start();
      } catch (e) {
        console.error('[READY] Activity tracker hatasi:', e.message);
      }

      client.statusReporter.start();
      console.log('[REPORT] Bot durum raporlama baslatildi.');
      console.log('[ANTI-AD] Reklam engelleme sistemi aktif.');
    } catch (err) {
      console.error('[READY] Genel hata:', err);
    }
  },
};
