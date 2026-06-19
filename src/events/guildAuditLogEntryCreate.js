const { Events } = require('discord.js');

module.exports = {
  name: Events.GuildAuditLogEntryCreate,
  async execute(auditEntry, guild, client) {
    try {
      await client.guardService.handleAuditLogEntry(auditEntry, guild);
    } catch (error) {
      console.error('[GUARD] AuditLog hatasi:', error);
    }
  },
};
