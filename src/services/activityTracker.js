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
   * Periyodik kontrolü başlat (her 24 saatte bir)
   */
  start() {
    console.log('[ACTIVITY] Inaktif uye kontrol servisi baslatildi. (Kontrol: her 24 saatte bir)');

    this.ensureDefaultSettings().then(() => {
      setTimeout(() => {
        this.checkInactiveMembers();
      }, 60000);
    });

    this.checkInterval = setInterval(() => {
      this.checkInactiveMembers();
    }, 24 * 60 * 60 * 1000);
  }

  stop() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }
}

module.exports = ActivityTracker;