const { Events } = require('discord.js');
const { registerCommands } = require('../handlers/commandHandler');
const PresenceRotator = require('../services/presenceRotator');

module.exports = {
  name: Events.ClientReady,
  once: true,
  async execute(_clientUser, client) {
    console.log(`[BOT] ${client.user.tag} olarak giris yapildi.`);

    await registerCommands(client);
    await client.guardService.preloadAllGuilds();
    await client.voiceTracker.syncActiveSessions();
    client.voiceTracker.startPeriodicSync();

    // Activity tracker'ı başlat ve tüm üyeleri bootstrap et
    await client.activityTracker.bootstrapAllMembers();
    client.activityTracker.start();

    // Bot durum raporlayıcıyı başlat
    client.statusReporter.start();

    client.presenceRotator = new PresenceRotator(client);
    client.presenceRotator.start();
    console.log('[PRESENCE] Rahatsiz etme modu ve durum rotasyonu baslatildi.');
    console.log('[ANTI-AD] Reklam engelleme sistemi aktif.');
    console.log('[REPORT] Bot durum raporlama baslatildi.');
  },
};
