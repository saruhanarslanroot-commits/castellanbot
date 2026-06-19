const supabase = require('./supabase');
const { nowISO } = require('../utils/dateUtils');

class VoiceTracker {
  constructor(client) {
    this.client = client;
    this.activeSessions = new Map();
    this.syncInterval = null;
  }

  sessionKey(guildId, userId) {
    return `${guildId}:${userId}`;
  }

  async logEvent(guildId, userId, eventType, data = {}) {
    const { error } = await supabase.from('voice_event_logs').insert({
      guild_id: guildId,
      user_id: userId,
      channel_id: data.channelId || null,
      channel_name: data.channelName || null,
      event_type: eventType,
      event_data: data,
      session_id: data.sessionId || null,
    });
    if (error) console.error('[VOICE] Log hatasi:', error.message);
  }

  async upsertUserStats(guildId, userId, updates) {
    const { data: existing } = await supabase
      .from('voice_user_stats')
      .select('*')
      .eq('guild_id', guildId)
      .eq('user_id', userId)
      .maybeSingle();

    if (existing) {
      const { error } = await supabase
        .from('voice_user_stats')
        .update({ ...updates, updated_at: nowISO() })
        .eq('id', existing.id);
      if (error) console.error('[VOICE] Stats guncelleme hatasi:', error.message);
    } else {
      const { error } = await supabase.from('voice_user_stats').insert({
        guild_id: guildId,
        user_id: userId,
        ...updates,
      });
      if (error) console.error('[VOICE] Stats olusturma hatasi:', error.message);
    }
  }

  async startSession(guildId, userId, channelId, channelName) {
    const key = this.sessionKey(guildId, userId);
    if (this.activeSessions.has(key)) return;

    const { data, error } = await supabase
      .from('voice_sessions')
      .insert({
        guild_id: guildId,
        user_id: userId,
        channel_id: channelId,
        channel_name: channelName,
        started_at: nowISO(),
        is_active: true,
      })
      .select()
      .single();

    if (error) {
      console.error('[VOICE] Oturum baslatma hatasi:', error.message);
      return;
    }

    this.activeSessions.set(key, {
      sessionId: data.id,
      startedAt: Date.now(),
      channelId,
      channelName,
    });

    await this.logEvent(guildId, userId, 'join', {
      channelId,
      channelName,
      sessionId: data.id,
    });

    await this.upsertUserStats(guildId, userId, {
      last_channel_id: channelId,
      last_channel_name: channelName,
      last_joined_at: nowISO(),
    });
  }

  async endSession(guildId, userId) {
    const key = this.sessionKey(guildId, userId);
    const session = this.activeSessions.get(key);
    if (!session) return;

    const durationSeconds = Math.floor((Date.now() - session.startedAt) / 1000);

    const { error } = await supabase
      .from('voice_sessions')
      .update({
        ended_at: nowISO(),
        duration_seconds: durationSeconds,
        is_active: false,
      })
      .eq('id', session.sessionId);

    if (error) console.error('[VOICE] Oturum bitirme hatasi:', error.message);

    await this.logEvent(guildId, userId, 'leave', {
      channelId: session.channelId,
      channelName: session.channelName,
      sessionId: session.sessionId,
      durationSeconds,
    });

    const { data: stats } = await supabase
      .from('voice_user_stats')
      .select('*')
      .eq('guild_id', guildId)
      .eq('user_id', userId)
      .maybeSingle();

    const newTotal = (stats?.total_seconds || 0) + durationSeconds;
    const newSessions = (stats?.total_sessions || 0) + 1;
    const longest = Math.max(stats?.longest_session_seconds || 0, durationSeconds);

    await this.upsertUserStats(guildId, userId, {
      total_seconds: newTotal,
      total_sessions: newSessions,
      longest_session_seconds: longest,
      last_left_at: nowISO(),
    });

    this.activeSessions.delete(key);
  }

  async handleVoiceStateUpdate(oldState, newState) {
    const guildId = newState.guild?.id || oldState.guild?.id;
    const userId = newState.id || oldState.id;
    if (!guildId || !userId || newState.member?.user?.bot) return;

    const oldChannel = oldState.channel;
    const newChannel = newState.channel;

    if (!oldChannel && newChannel) {
      await this.startSession(guildId, userId, newChannel.id, newChannel.name);
      return;
    }

    if (oldChannel && !newChannel) {
      await this.endSession(guildId, userId);
      return;
    }

    if (oldChannel && newChannel && oldChannel.id !== newChannel.id) {
      await this.endSession(guildId, userId);
      await this.startSession(guildId, userId, newChannel.id, newChannel.name);
      await this.logEvent(guildId, userId, 'move', {
        fromChannelId: oldChannel.id,
        fromChannelName: oldChannel.name,
        toChannelId: newChannel.id,
        toChannelName: newChannel.name,
      });
      return;
    }

    const session = this.activeSessions.get(this.sessionKey(guildId, userId));
    if (!session) return;

    if (oldState.selfMute !== newState.selfMute) {
      await this.logEvent(guildId, userId, newState.selfMute ? 'mute' : 'unmute', {
        channelId: newChannel?.id,
        channelName: newChannel?.name,
        sessionId: session.sessionId,
      });
    }

    if (oldState.selfDeaf !== newState.selfDeaf) {
      await this.logEvent(guildId, userId, newState.selfDeaf ? 'deafen' : 'undeafen', {
        channelId: newChannel?.id,
        channelName: newChannel?.name,
        sessionId: session.sessionId,
      });
    }
  }

  async syncActiveSessions() {
    for (const guild of this.client.guilds.cache.values()) {
      for (const channel of guild.channels.cache.values()) {
        if (channel.isVoiceBased?.()) {
          for (const member of channel.members.values()) {
            if (member.user.bot) continue;
            const key = this.sessionKey(guild.id, member.id);
            if (!this.activeSessions.has(key)) {
              await this.startSession(guild.id, member.id, channel.id, channel.name);
            }
          }
        }
      }
    }
  }

  async updateLiveDurations() {
    const now = Date.now();
    for (const [key, session] of this.activeSessions) {
      const [guildId, userId] = key.split(':');
      const liveDuration = Math.floor((now - session.startedAt) / 1000);

      const { data: stats } = await supabase
        .from('voice_user_stats')
        .select('total_seconds')
        .eq('guild_id', guildId)
        .eq('user_id', userId)
        .maybeSingle();

      const baseTotal = stats?.total_seconds || 0;

      await supabase
        .from('voice_sessions')
        .update({ duration_seconds: liveDuration })
        .eq('id', session.sessionId)
        .eq('is_active', true);
    }
  }

  startPeriodicSync() {
    this.syncInterval = setInterval(async () => {
      try {
        await this.updateLiveDurations();
      } catch (err) {
        console.error('[VOICE] Periyodik sync hatasi:', err.message);
      }
    }, 30000);
  }

  stop() {
    if (this.syncInterval) clearInterval(this.syncInterval);
  }

  async getUserStats(guildId, userId) {
    const { data: stats } = await supabase
      .from('voice_user_stats')
      .select('*')
      .eq('guild_id', guildId)
      .eq('user_id', userId)
      .maybeSingle();

    const { data: sessions } = await supabase
      .from('voice_sessions')
      .select('*')
      .eq('guild_id', guildId)
      .eq('user_id', userId)
      .order('started_at', { ascending: false })
      .limit(10);

    const { data: logs } = await supabase
      .from('voice_event_logs')
      .select('*')
      .eq('guild_id', guildId)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(20);

    const key = this.sessionKey(guildId, userId);
    const liveSession = this.activeSessions.get(key);
    let liveSeconds = 0;
    if (liveSession) {
      liveSeconds = Math.floor((Date.now() - liveSession.startedAt) / 1000);
    }

    return {
      stats: stats || {
        total_seconds: 0,
        total_sessions: 0,
        longest_session_seconds: 0,
      },
      sessions: sessions || [],
      logs: logs || [],
      liveSeconds,
      isInVoice: !!liveSession,
      currentChannel: liveSession?.channelName || null,
    };
  }
}

module.exports = VoiceTracker;
