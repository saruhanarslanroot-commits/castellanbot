const {
  AuditLogEvent,
  PermissionFlagsBits,
} = require('discord.js');
const supabase = require('./supabase');
const { getPermissionByAuditType, GUARD_PERMISSIONS } = require('../utils/guardPermissions');
const { renderGuardLogCard } = require('../utils/canvas/guardLogCard');

class GuardService {
  constructor(client) {
    this.client = client;
    this.settingsCache = new Map();
    this.whitelistCache = new Map();
    this.processing = new Set();
  }

  async loadGuildSettings(guildId) {
    const { data } = await supabase
      .from('guard_settings')
      .select('*')
      .eq('guild_id', guildId)
      .maybeSingle();

    const settings = data || { guild_id: guildId, enabled: true, log_channel_id: null };
    this.settingsCache.set(guildId, settings);
    return settings;
  }

  async loadWhitelist(guildId) {
    const { data: whitelist } = await supabase
      .from('guard_whitelist')
      .select('*, guard_whitelist_permissions(permission_key)')
      .eq('guild_id', guildId);

    const map = new Map();
    for (const entry of whitelist || []) {
      const perms = entry.has_all_permissions
        ? Object.keys(GUARD_PERMISSIONS)
        : (entry.guard_whitelist_permissions || []).map((p) => p.permission_key);
      map.set(entry.user_id, { ...entry, permissions: perms });
    }
    this.whitelistCache.set(guildId, map);
    return map;
  }

  async isWhitelisted(guildId, userId, permissionKey) {
    let whitelist = this.whitelistCache.get(guildId);
    if (!whitelist) whitelist = await this.loadWhitelist(guildId);

    const entry = whitelist.get(userId);
    if (!entry) return false;
    if (entry.has_all_permissions) return true;
    return entry.permissions.includes(permissionKey);
  }

  async isEnabled(guildId) {
    let settings = this.settingsCache.get(guildId);
    if (!settings) settings = await this.loadGuildSettings(guildId);
    return settings.enabled !== false;
  }

  async logAction(guildId, data) {
    const { error } = await supabase.from('guard_action_logs').insert({
      guild_id: guildId,
      executor_id: data.executorId,
      action_type: data.actionType,
      target_id: data.targetId || null,
      target_type: data.targetType || null,
      punishment_type: data.punishmentType,
      punishment_detail: data.punishmentDetail || null,
      was_whitelisted: data.wasWhitelisted || false,
      audit_log_id: data.auditLogId || null,
      extra_data: data.extraData || {},
    });
    if (error) console.error('[GUARD] Log kayit hatasi:', error.message);
  }

  async sendLog(guild, data) {
    const settings = this.settingsCache.get(guild.id) || (await this.loadGuildSettings(guild.id));
    if (!settings.log_channel_id) return;

    const channel = guild.channels.cache.get(settings.log_channel_id);
    if (!channel?.isTextBased()) return;

    try {
      const buffer = await renderGuardLogCard(guild, data);
      await channel.send({
        files: [{ attachment: buffer, name: 'guard-log.png' }],
      });
    } catch (err) {
      console.error('[GUARD] Log gonderim hatasi:', err.message);
    }
  }

  findResponsibleRole(member, guild, permissionKey) {
    if (!member) return null;

    const permMap = {
      channel_delete: PermissionFlagsBits.ManageChannels,
      channel_create: PermissionFlagsBits.ManageChannels,
      channel_permissions: PermissionFlagsBits.ManageChannels,
      url_change: PermissionFlagsBits.ManageGuild,
      server_name_change: PermissionFlagsBits.ManageGuild,
      server_icon_change: PermissionFlagsBits.ManageGuild,
      role_delete: PermissionFlagsBits.ManageRoles,
      role_create: PermissionFlagsBits.ManageRoles,
      role_edit: PermissionFlagsBits.ManageRoles,
      role_permissions: PermissionFlagsBits.ManageRoles,
      bot_add: PermissionFlagsBits.ManageGuild,
      admin_role_grant: PermissionFlagsBits.ManageRoles,
      ban: PermissionFlagsBits.BanMembers,
      kick: PermissionFlagsBits.KickMembers,
    };

    const permFlag = permMap[permissionKey];
    if (!permFlag) return this.findHighestRole(member, guild);

    const roles = member.roles.cache
      .filter((r) => r.id !== guild.id && r.permissions.has(permFlag))
      .sort((a, b) => b.position - a.position);

    return roles.first() || this.findHighestRole(member, guild);
  }

  findHighestRole(member, guild) {
    if (!member) return null;
    return member.roles.cache
      .filter((r) => r.id !== guild.id)
      .sort((a, b) => b.position - a.position)
      .first() || null;
  }

  async punish(guild, executor, permission, auditEntry) {
    const guildId = guild.id;
    const executorId = executor?.id;

    if (!executorId || executorId === this.client.user.id) return;
    if (executorId === guild.ownerId) return;

    const whitelisted = await this.isWhitelisted(guildId, executorId, permission.key);
    if (whitelisted) {
      await this.logAction(guildId, {
        executorId,
        actionType: permission.key,
        targetId: auditEntry.targetId,
        punishmentType: 'none',
        wasWhitelisted: true,
        auditLogId: auditEntry.id,
      });
      return;
    }

    const logData = {
      executorId,
      actionType: permission.key,
      actionLabel: permission.label,
      targetId: auditEntry.targetId,
      punishmentType: permission.severity,
      auditLogId: auditEntry.id,
    };

    try {
      if (permission.punishTarget === 'bot') {
        const botMember = await guild.members.fetch(auditEntry.targetId).catch(() => null);
        if (botMember) {
          await botMember.ban({ reason: `[Guard] Izinsiz bot eklendi - ${executor.tag}` });
          logData.punishmentDetail = `Bot yasaklandi: ${botMember.user.tag}`;
        }
        await this.punishExecutor(guild, executor, permission, logData);
      } else if (permission.severity === 'severe') {
        await this.punishExecutor(guild, executor, permission, logData, 'ban');
      } else {
        await this.punishExecutor(guild, executor, permission, logData, 'remove_role');
      }

      await this.logAction(guildId, logData);
      await this.sendLog(guild, logData);
    } catch (err) {
      console.error('[GUARD] Ceza uygulama hatasi:', err.message);
    }
  }

  async punishExecutor(guild, executor, permission, logData, forceType) {
    const type = forceType || (permission.severity === 'severe' ? 'ban' : 'remove_role');

    if (type === 'ban') {
      try {
        await guild.members.ban(executor.id, {
          reason: `[Guard] ${permission.label} ihlali`,
          deleteMessageSeconds: 0,
        });
        logData.punishmentType = 'ban';
        logData.punishmentDetail = `${executor.user.tag} yasaklandi`;
      } catch {
        logData.punishmentDetail = 'Yasaklama basarisiz (yetki yetersiz)';
      }
      return;
    }

    const member = await guild.members.fetch(executor.id).catch(() => null);
    if (!member) return;

    const role = this.findResponsibleRole(member, guild, permission.key);
    if (role && role.editable && role.position < guild.members.me.roles.highest.position) {
      await member.roles.remove(role, `[Guard] ${permission.label} ihlali - rol alindi`);
      logData.punishmentType = 'remove_role';
      logData.punishmentDetail = `Rol alindi: ${role.name}`;
    } else {
      logData.punishmentType = 'remove_role_failed';
      logData.punishmentDetail = 'Uygun rol bulunamadi veya yetki yetersiz';
    }
  }

  async handleAuditLogEntry(auditEntry, guild) {
    const enabled = await this.isEnabled(guild.id);
    if (!enabled) return;

    const lockKey = `${guild.id}:${auditEntry.id}`;
    if (this.processing.has(lockKey)) return;
    this.processing.add(lockKey);
    setTimeout(() => this.processing.delete(lockKey), 10000);

    if (auditEntry.executor?.id === this.client.user.id) return;

    const changes = auditEntry.changes || [];

    if (auditEntry.action === AuditLogEvent.MemberRoleUpdate) {
      const hasAdminGrant = await this.checkAdminRoleGrant(auditEntry, guild);
      if (!hasAdminGrant) return;
      const permission = GUARD_PERMISSIONS.admin_role_grant;
      const executor = auditEntry.executor;
      if (!executor) return;
      const member = await guild.members.fetch(executor.id).catch(() => null);
      await this.punish(guild, member || executor, permission, auditEntry);
      return;
    }

    if (auditEntry.action === AuditLogEvent.GuildUpdate) {
      for (const change of changes) {
        for (const perm of Object.values(GUARD_PERMISSIONS)) {
          if (perm.guildUpdateField === change.key) {
            const executor = auditEntry.executor;
            if (!executor) continue;
            const member = await guild.members.fetch(executor.id).catch(() => null);
            await this.punish(guild, member || executor, perm, auditEntry);
          }
        }
      }
      return;
    }

    const permission = getPermissionByAuditType(auditEntry.action, changes);
    if (!permission) return;

    const executor = auditEntry.executor;
    if (!executor) return;

    const member = await guild.members.fetch(executor.id).catch(() => null);
    await this.punish(guild, member || executor, permission, auditEntry);
  }

  async checkAdminRoleGrant(auditEntry, guild) {
    const targetId = auditEntry.targetId;
    if (!targetId) return false;

    const member = await guild.members.fetch(targetId).catch(() => null);
    if (!member) return false;

    for (const change of auditEntry.changes || []) {
      if (change.key !== '$add') continue;
      for (const roleData of change.new || []) {
        const role = guild.roles.cache.get(roleData.id);
        if (role?.permissions.has(PermissionFlagsBits.Administrator)) return true;
      }
    }
    return false;
  }

  async preloadAllGuilds() {
    for (const guild of this.client.guilds.cache.values()) {
      await this.loadGuildSettings(guild.id);
      await this.loadWhitelist(guild.id);
    }
  }
}

module.exports = GuardService;
