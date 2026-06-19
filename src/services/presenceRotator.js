const { ActivityType, PresenceUpdateStatus } = require('discord.js');
const { formatDuration } = require('../utils/format');

const ROTATE_MS = 10_000;

const STATUS_MESSAGES = [
  "Castellan Bot's | discord.gg/castellan",
  'discord.gg/castellan',
];

class PresenceRotator {
  constructor(client) {
    this.client = client;
    this.startedAt = Date.now();
    this.index = 0;
    this.interval = null;
  }

  getUptimeText() {
    const seconds = Math.floor((Date.now() - this.startedAt) / 1000);
    return `Uptime: ${formatDuration(seconds)}`;
  }

  getNextMessage() {
    if (this.index < STATUS_MESSAGES.length) {
      return STATUS_MESSAGES[this.index++];
    }
    this.index = 0;
    return this.getUptimeText();
  }

  applyPresence(text) {
    this.client.user.setPresence({
      status: PresenceUpdateStatus.DoNotDisturb,
      activities: [
        {
          name: 'Custom Status',
          type: ActivityType.Custom,
          state: text,
        },
      ],
    });
  }

  start() {
    this.startedAt = Date.now();
    this.index = 0;
    this.applyPresence(STATUS_MESSAGES[0]);
    this.index = 1;

    this.interval = setInterval(() => {
      try {
        this.applyPresence(this.getNextMessage());
      } catch (err) {
        console.error('[PRESENCE] Durum guncelleme hatasi:', err.message);
      }
    }, ROTATE_MS);
  }

  stop() {
    if (this.interval) {
      clearInterval(this.interval);
      this.interval = null;
    }
  }
}

module.exports = PresenceRotator;
