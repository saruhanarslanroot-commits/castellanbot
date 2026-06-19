const { Events } = require('discord.js');

module.exports = {
  name: Events.VoiceStateUpdate,
  async execute(oldState, newState, client) {
    try {
      await client.voiceTracker.handleVoiceStateUpdate(oldState, newState);

      // Ses kanalına giriş/çıkış/taşınma aktivitelerini kaydet
      const guildId = newState.guild?.id || oldState.guild?.id;
      const userId = newState.id || oldState.id;
      if (!guildId || !userId || newState.member?.user?.bot) return;

      const oldChannel = oldState.channel;
      const newChannel = newState.channel;

      if (!oldChannel && newChannel) {
        // Ses kanalına girdi
        await client.activityTracker.updateActivity(guildId, userId, 'voice_join', {
          channel_id: newChannel.id,
          channel_name: newChannel.name,
        });
      } else if (oldChannel && !newChannel) {
        // Ses kanalından çıktı
        await client.activityTracker.updateActivity(guildId, userId, 'voice_leave', {
          channel_id: oldChannel.id,
          channel_name: oldChannel.name,
        });
      } else if (oldChannel && newChannel && oldChannel.id !== newChannel.id) {
        // Ses kanalı değiştirdi
        await client.activityTracker.updateActivity(guildId, userId, 'voice_move', {
          from_channel_id: oldChannel.id,
          from_channel_name: oldChannel.name,
          to_channel_id: newChannel.id,
          to_channel_name: newChannel.name,
        });
      }
    } catch (error) {
      console.error('[VOICE] VoiceStateUpdate hatasi:', error);
    }
  },
};
