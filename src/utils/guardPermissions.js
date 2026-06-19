const GUARD_PERMISSIONS = {
  channel_delete: {
    key: 'channel_delete',
    label: 'Kanal Silme',
    auditTypes: ['CHANNEL_DELETE'],
    severity: 'severe',
  },
  channel_create: {
    key: 'channel_create',
    label: 'Kanal Olusturma',
    auditTypes: ['CHANNEL_CREATE'],
    severity: 'minor',
  },
  channel_permissions: {
    key: 'channel_permissions',
    label: 'Kanal Izinleri',
    auditTypes: ['CHANNEL_OVERWRITE_CREATE', 'CHANNEL_OVERWRITE_UPDATE', 'CHANNEL_OVERWRITE_DELETE'],
    severity: 'minor',
  },
  url_change: {
    key: 'url_change',
    label: 'Sunucu URL Degistirme',
    auditTypes: ['GUILD_UPDATE'],
    severity: 'minor',
    guildUpdateField: 'vanity_url_code',
  },
  server_name_change: {
    key: 'server_name_change',
    label: 'Sunucu Ismi Degistirme',
    auditTypes: ['GUILD_UPDATE'],
    severity: 'minor',
    guildUpdateField: 'name',
  },
  server_icon_change: {
    key: 'server_icon_change',
    label: 'Sunucu Logosu Degistirme',
    auditTypes: ['GUILD_UPDATE'],
    severity: 'minor',
    guildUpdateField: 'icon_hash',
  },
  role_delete: {
    key: 'role_delete',
    label: 'Rol Silme',
    auditTypes: ['ROLE_DELETE'],
    severity: 'severe',
  },
  role_create: {
    key: 'role_create',
    label: 'Rol Olusturma',
    auditTypes: ['ROLE_CREATE'],
    severity: 'minor',
  },
  role_edit: {
    key: 'role_edit',
    label: 'Rol Duzenleme',
    auditTypes: ['ROLE_UPDATE'],
    severity: 'minor',
    excludePermissionChange: true,
  },
  role_permissions: {
    key: 'role_permissions',
    label: 'Rol Izinleri',
    auditTypes: ['ROLE_UPDATE'],
    severity: 'minor',
    permissionChangeOnly: true,
  },
  bot_add: {
    key: 'bot_add',
    label: 'Bot Ekleme',
    auditTypes: ['BOT_ADD'],
    severity: 'severe',
    punishTarget: 'bot',
  },
  admin_role_grant: {
    key: 'admin_role_grant',
    label: 'Yonetici Rol Verme',
    auditTypes: ['MEMBER_ROLE_UPDATE'],
    severity: 'severe',
    adminGrantOnly: true,
  },
  ban: {
    key: 'ban',
    label: 'Uye Yasaklama',
    auditTypes: ['MEMBER_BAN_ADD'],
    severity: 'severe',
  },
  kick: {
    key: 'kick',
    label: 'Uye Atma',
    auditTypes: ['MEMBER_KICK'],
    severity: 'severe',
  },
};

const ALL_PERMISSION_KEY = 'hepsi';

function getPermissionChoices() {
  return Object.values(GUARD_PERMISSIONS).map((p) => ({
    name: p.label,
    value: p.key,
  }));
}

function getPermissionByAuditType(auditType, changes = []) {
  for (const perm of Object.values(GUARD_PERMISSIONS)) {
    if (!perm.auditTypes.includes(auditType)) continue;

    if (auditType === 'GUILD_UPDATE' && perm.guildUpdateField) {
      const hasChange = changes.some((c) => c.key === perm.guildUpdateField);
      if (hasChange) return perm;
      continue;
    }

    if (auditType === 'ROLE_UPDATE') {
      const permChanged = changes.some((c) => c.key === 'permissions');
      if (perm.permissionChangeOnly && permChanged) return perm;
      if (perm.excludePermissionChange && !permChanged) return perm;
      continue;
    }

    if (perm.adminGrantOnly || perm.permissionChangeOnly || perm.guildUpdateField) continue;
    return perm;
  }
  return null;
}

function isGuardAdmin(userId, config) {
  return config.guardAdminIds.includes(userId);
}

module.exports = {
  GUARD_PERMISSIONS,
  ALL_PERMISSION_KEY,
  getPermissionChoices,
  getPermissionByAuditType,
  isGuardAdmin,
};
