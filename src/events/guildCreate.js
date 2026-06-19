const { Events } = require('discord.js');

module.exports = {
  name: Events.GuildCreate,
  async execute(guild, client) {
    await client.guardService.loadGuildSettings(guild.id);
    await client.guardService.loadWhitelist(guild.id);
    await client.voiceTracker.syncActiveSessions();
  },
};
