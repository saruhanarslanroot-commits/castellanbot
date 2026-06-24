const supabase = require('./supabase');
const { nowISO } = require('../utils/dateUtils');

// Sabit: 4 gün = 345600000 ms
const INACTIVITY_THRESHOLD_MS = 4 * 24 * 60 * 60 * 1000; // 345600000 ms

class ActivityTracker {
  constructor(client) {
    this.client = client;
    this.checkInterval = null;
  }

  /**
   * Kullanıcının son aktivitesini güncelle (İstanbul saati ile)
   */
  async updateActivity(guildId, userId, activityType, data = {}) {
    const now = nowISO();

    // Önce mevcut kaydı kontrol et
    const { data: existing } = await supabase
      .from('user_activity')
      .select('id, last_activity_at')
      .eq('guild_id', guildId)
      .eq('user_id', userId)
      .maybeSingle();

    if (existing) {
      await supabase
        .from('user_activity')
        .update({
          last_activity_at: now,
          updated_at: now,
        })
        .eq('id', existing.id);
    } else {
      await supabase
        .from('user_activity')
        .insert({
          guild_id: guildId,
          user_id: userId,
          last_activity_at: now,
          created_at: now,
          updated_at: now,
        });
    }

    // Aktivite log'u ekle
    await supabase
      .from('user_activity_logs')
      .insert({
        guild_id: guildId,
        user_id: userId,
        activity_type: activityType,
        activity_data: data,
        created_at: now,
      })
      .then(({ error }) => {
        if (error) console.error('[ACTIVITY] Log hatasi:', error.message);
      });
  }

  /**
   * Tüm üyeleri başlangıç kaydı olarak ekle (İstanbul saati ile)
   */
  async bootstrapAllMembers() {
    for (const guild of this.client.guilds.cache.values()) {
      const members = await guild.members.fetch();
      const now = nowISO();

      for (const member of members.values()) {
        if (member.user.bot) continue;

        const { data: existing } = await supabase
          .from('user_activity')
          .select('id')
          .eq('guild_id', guild.id)
          .eq('user_id', member.id)
          .maybeSingle();

        if (!existing) {
          await supabase
            .from('user_activity')
            .insert({
              guild_id: guild.id,
              user_id: member.id,
              last_activity_at: now,
              created_at: now,
              updated_at: now,
            })
            .then(({ error }) => {
              if (error) console.error('[ACTIVITY] Bootstrap hatasi:', error.message);
            });
        }
      }

      console.log(`[ACTIVITY] ${guild.name}: ${members.size} uye baslangic kaydi eklendi.`);
    }
  }

  /**
   * Inaktif üyeleri kontrol et ve gerekli işlemleri yap
   */
  async checkInactiveMembers() {
    console.log('[ACTIVITY] Inaktif uyeler kontrol ediliyor...');
    const now = Date.now();
    const thresholdDate = new Date(now - INACTIVITY_THRESHOLD_MS).toISOString();

    for (const guild of this.client.guilds.cache.values()) {
      try {
        const { data: settings } = await supabase
          .from('inactivity_settings')
          .select('*')
          .eq('guild_id', guild.id)
          .maybeSingle();

        if (!settings) {
          console.log(`[ACTIVITY] ${guild.name}: Inactivity ayari bulunamadi, atlaniyor.`);
          continue;
        }
        if (!settings.enabled) {
          continue;
        }

        const { data: inactiveUsers } = await supabase
          .from('user_activity')
          .select('user_id')
          .eq('guild_id', guild.id)
          .lt('last_activity_at', thresholdDate);

        if (!inactiveUsers || inactiveUsers.length === 0) {
          console.log(`[ACTIVITY] ${guild.name}: Inaktif uye bulunamadi.`);
          continue;
        }

        const { data: alreadyProcessed } = await supabase
          .from('inactivity_punishments')
          .select('user_id')
          .eq('guild_id', guild.id);

        const processedSet = new Set((alreadyProcessed || []).map(p => p.user_id));

        const targetRoles = (settings.roles_to_remove || []).filter(Boolean);
        const inactiveRoleId = settings.inactive_role_id;
        const finalInactiveRoleId = inactiveRoleId || '1479247419735675023';

        for (const record of inactiveUsers) {
          if (processedSet.has(record.user_id)) continue;

          const member = await guild.members.fetch(record.user_id).catch(() => null);
          if (!member || member.user.bot) continue;

          try {
            let removedRoles = [];

            if (targetRoles.length > 0) {
              for (const roleId of targetRoles) {
                const role = guild.roles.cache.get(roleId);
                if (role && member.roles.cache.has(roleId) && role.editable) {
                  await member.roles.remove(roleId, '[Inactivity] 4 gun boyunca aktif degildi.');
                  removedRoles.push(role.name || roleId);
                }
              }
            } else {
              for (const role of member.roles.cache.values()) {
                if (role.id === guild.id) continue;
                if (role.managed) continue;
                if (role.id === finalInactiveRoleId) continue;
                if (role.position >= guild.members.me.roles.highest.position) continue;
                if (role.editable) {
                  await member.roles.remove(role, '[Inactivity] 4 gun boyunca aktif degildi.');
                  removedRoles.push(role.name);
                }
              }
            }

            const inactiveRole = guild.roles.cache.get(finalInactiveRoleId);
            if (inactiveRole && inactiveRole.editable) {
              await member.roles.add(finalInactiveRoleId, '[Inactivity] Inaktif uye rolu verildi.');
            } else {
              console.log(`[ACTIVITY] ${guild.name}: Inactive rolu (${finalInactiveRoleId}) bulunamadi veya yetki yok.`);
            }

            await supabase
              .from('inactivity_punishments')
              .insert({
                guild_id: guild.id,
                user_id: record.user_id,
                removed_roles: removedRoles,
                given_role_id: finalInactiveRoleId,
                processed_at: nowISO(),
              })
              .then(({ error }) => {
                if (error) console.error('[ACTIVITY] Ceza kaydi hatasi:', error.message);
              });

            console.log(`[ACTIVITY] ${member.user.tag} (${guild.name}): ${removedRoles.length} rol alindi, ${finalInactiveRoleId} rolu verildi.`);
          } catch (err) {
            console.error(`[ACTIVITY] ${record.user_id} islenirken hata:`, err.message);
          }
        }
      } catch (err) {
        console.error(`[ACTIVITY] ${guild.name} kontrol hatasi:`, err.message);
      }
    }
  }

  /**
   * Tüm sunucular için varsayılan inactivity ayarlarını oluştur
   */
  async ensureDefaultSettings() {
    for (const guild of this.client.guilds.cache.values()) {
      const { data: existing } = await supabase
        .from('inactivity_settings')
        .select('guild_id')
        .eq('guild_id', guild.id)
        .maybeSingle();

      if (!existing) {
        await supabase
          .from('inactivity_settings')
          .insert({
            guild_id: guild.id,
            enabled: true,
            inactive_role_id: '1479247419735675023',
            roles_to_remove: ['1509214116613586964', '1479248277290619128'],
            inactivity_days: 4,
          })
          .then(({ error }) => {
            if (error) console.error(`[ACTIVITY] ${guild.name} varsayilan ayar eklenirken hata:`, error.message);
            else console.log(`[ACTIVITY] ${guild.name} icin varsayilan inactivity ayarlari olusturuldu.`);
          });
      }
    }
  }

  /**
   * Tarihin inaktivite takviminde olup olmadığını kontrol eder (veya her 3 günde bir döngüsü)
   */
  isCheckDay(dateStr) {
    const scheduled = [
      '2026-06-26', '2026-06-29',
      '2026-07-02', '2026-07-05', '2026-07-08', '2026-07-11', '2026-07-14', '2026-07-17', '2026-07-20', '2026-07-23', '2026-07-26', '2026-07-29',
      '2026-08-01', '2026-08-04', '2026-08-07', '2026-08-10', '2026-08-13', '2026-08-16', '2026-08-19', '2026-08-22', '2026-08-25', '2026-08-28', '2026-08-31',
      '2026-09-03', '2026-09-06', '2026-09-09', '2026-09-12', '2026-09-15', '2026-09-18', '2026-09-21', '2026-09-24'
    ];
    if (scheduled.includes(dateStr)) {
      return true;
    }

    // Fallback: 26.06.2026 başlangıçlı her 3 günde bir döngüsü
    const startDate = new Date('2026-06-26T00:00:00+03:00');
    const currentDate = new Date(dateStr + 'T00:00:00+03:00');
    const diffTime = currentDate - startDate;
    if (diffTime < 0) return false;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    return diffDays % 3 === 0;
  }

  /**
   * 7 günden eski logları ve pasif oturumları temizler
   */
  async cleanOldData() {
    console.log('[ACTIVITY] Gecmis veriler temizleniyor...');
    try {
      const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

      // 1. user_activity_logs temizle
      const { error: err1 } = await supabase
        .from('user_activity_logs')
        .delete()
        .lt('created_at', oneWeekAgo);

      if (err1) {
        console.error('[ACTIVITY] user_activity_logs temizleme hatasi:', err1.message);
      } else {
        console.log('[ACTIVITY] user_activity_logs tablosundan 7 gunden eski veriler temizlendi.');
      }

      // 2. voice_event_logs temizle
      const { error: err2 } = await supabase
        .from('voice_event_logs')
        .delete()
        .lt('created_at', oneWeekAgo);

      if (err2) {
        console.error('[ACTIVITY] voice_event_logs temizleme hatasi:', err2.message);
      } else {
        console.log('[ACTIVITY] voice_event_logs tablosundan 7 gunden eski veriler temizlendi.');
      }

      // 3. voice_sessions temizle ( ended_at 7 günden eskiyse ve aktif değilse )
      const { error: err3 } = await supabase
        .from('voice_sessions')
        .delete()
        .eq('is_active', false)
        .lt('ended_at', oneWeekAgo);

      if (err3) {
        console.error('[ACTIVITY] voice_sessions temizleme hatasi:', err3.message);
      } else {
        console.log('[ACTIVITY] voice_sessions tablosundan 7 gunden eski pasif oturumlar temizlendi.');
      }
    } catch (err) {
      console.error('[ACTIVITY] Gecmis verileri temizlerken genel hata:', err.message);
    }
  }

  /**
   * Periyodik kontrolü başlat (Özel takvim günlerinde ve tam saat 00:00'da kontrol yapar)
   */
  start() {
    console.log('[ACTIVITY] Inaktif uye kontrol servisi baslatildi. (Ozel takvim ve 00:00 kontrolu)');

    this.ensureDefaultSettings();

    let lastCheckedDate = null;

    this.checkInterval = setInterval(() => {
      try {
        const now = new Date();
        
        // Istanbul saat dilimindeki saat, dakika ve tarihi bul
        const timeFormatter = new Intl.DateTimeFormat('en-US', {
          timeZone: 'Europe/Istanbul',
          hour: '2-digit',
          minute: '2-digit',
          hourCycle: 'h23'
        });
        const dateFormatter = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Europe/Istanbul',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit'
        });

        const timeStr = timeFormatter.format(now); // Örn: "00:00"
        const dateStr = dateFormatter.format(now); // Örn: "2026-06-26"

        // Eger su anki saat 00:00 ise VE bugünün tarihi takvimde varsa VE bugun icin henüz kontrol yapilmadiysa
        if (timeStr === '00:00' && this.isCheckDay(dateStr) && lastCheckedDate !== dateStr) {
          lastCheckedDate = dateStr;
          console.log(`[ACTIVITY] Takvimdeki gun geldi (${dateStr} 00:00). Inaktivite kontrolü ve veri temizleme baslatiliyor...`);
          
          this.checkInactiveMembers().then(() => {
            return this.cleanOldData();
          }).catch(err => {
            console.error('[ACTIVITY] Kontrol/Temizlik sirasinda hata:', err.message);
          });
        }
      } catch (err) {
        console.error('[ACTIVITY] Zamanlayici hatasi:', err.message);
      }
    }, 30000); // Her 30 saniyede bir kontrol et
  }

  stop() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }
}

module.exports = ActivityTracker;