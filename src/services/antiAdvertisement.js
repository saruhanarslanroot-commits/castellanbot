const { PermissionFlagsBits } = require('discord.js');
const { nowISO } = require('../utils/dateUtils');

// Discord davet linki regex desenleri
const DISCORD_INVITE_PATTERNS = [
  /discord\.gg\/\S+/gi,
  /discord\.com\/invite\/\S+/gi,
  /discordapp\.com\/invite\/\S+/gi,
  /discord\.me\/\S+/gi,
  /dsc\.gg\/\S+/gi,
  /discord\.io\/\S+/gi,
  /discord(?:app)?\.com\/invite\/\w+/gi,
  /(?:https?:\/\/)?(?:www\.)?discord(?:app)?\.(?:com|gg|me|io)\/(?:invite\/)?\w+/gi,
];

class AntiAdvertisement {
  constructor(client) {
    this.client = client;
  }

  /**
   * Metin içinde Discord davet linki var mı kontrol et
   */
  containsDiscordInvite(text) {
    if (!text || typeof text !== 'string') return false;
    
    // Özel karakterleri temizle (**, __, vb.)
    const cleanText = text.replace(/\*\*|__|\*|_|~~|`|>|\|/g, '');
    
    for (const pattern of DISCORD_INVITE_PATTERNS) {
      if (pattern.test(cleanText)) {
        return true;
      }
    }
    return false;
  }

  /**
   * Mesajı kontrol et ve gerekirse sil
   * @returns {boolean} - Mesaj silindiyse true, silinmediyse false
   */
  async checkMessage(message) {
    if (message.author.bot) return false;
    if (!message.guild) return false;

    const member = message.member;
    if (!member) return false;

    // Yönetici yetkisi olanları atla
    if (member.permissions.has(PermissionFlagsBits.Administrator)) return false;
    
    // Bot owner'ı atla
    if (member.id === this.client.config.botOwnerId) return false;
    
    // Guard adminlerini atla
    if (this.client.config.guardAdminIds?.includes(member.id)) return false;

    const content = message.content || '';
    
    // Embed varsa embed içeriğini de kontrol et
    let fullText = content;
    if (message.embeds && message.embeds.length > 0) {
      for (const embed of message.embeds) {
        if (embed.description) fullText += ' ' + embed.description;
        if (embed.title) fullText += ' ' + embed.title;
        if (embed.fields) {
          for (const field of embed.fields) {
            if (field.name) fullText += ' ' + field.name;
            if (field.value) fullText += ' ' + field.value;
          }
        }
      }
    }

    if (!this.containsDiscordInvite(fullText)) return false;

    try {
      await message.delete();
      
      const warning = await message.channel.send({
        content: `${message.author}, Discord sunucu reklamı yapmak yasaktır! Bu bir uyarıdır.`,
      });

      setTimeout(() => {
        warning.delete().catch(() => {});
      }, 5000);

      const supabase = require('./supabase');
      await supabase
        .from('user_activity_logs')
        .insert({
          guild_id: message.guild.id,
          user_id: message.author.id,
          activity_type: 'ad_deleted',
          activity_data: {
            channel_id: message.channel.id,
            deleted_content: content.substring(0, 500),
          },
          created_at: nowISO(),
        })
        .then(({ error }) => {
          if (error) console.error('[ANTI-AD] Log hatasi:', error.message);
        });

      console.log(`[ANTI-AD] ${message.author.tag} reklam mesaji silindi: ${message.guild.name}`);
      return true;
    } catch (err) {
      console.error('[ANTI-AD] Mesaj silme hatasi:', err.message);
      return false;
    }
  }
}

module.exports = AntiAdvertisement;