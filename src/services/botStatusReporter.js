const { EmbedBuilder, version } = require('discord.js');
const os = require('os');
const { formatDate } = require('../utils/dateUtils');

class BotStatusReporter {
  constructor(client) {
    this.client = client;
    this.reportInterval = null;
    this.startTime = Date.now();
    this.errorCount = 0;
    this.warningCount = 0;
  }

  /**
   * Hata sayacını artır
   */
  incrementError() {
    this.errorCount++;
  }

  /**
   * Uyarı sayacını artır
   */
  incrementWarning() {
    this.warningCount++;
  }

  /**
   * Bot durum embed'ini oluştur (İstanbul saat dilimi ile)
   */
  createStatusEmbed() {
    const uptimeMs = Date.now() - this.startTime;
    const uptimeSeconds = Math.floor(uptimeMs / 1000);
    const days = Math.floor(uptimeSeconds / 86400);
    const hours = Math.floor((uptimeSeconds % 86400) / 3600);
    const minutes = Math.floor((uptimeSeconds % 3600) / 60);
    const seconds = uptimeSeconds % 60;

    const uptimeStr = `${days}g ${hours}s ${minutes}d ${seconds}sn`;

    // RAM kullanımı
    const usedMemory = process.memoryUsage();
    const totalMemory = os.totalmem();
    const memoryUsedMB = (usedMemory.heapUsed / 1024 / 1024).toFixed(2);
    const totalMemoryGB = (totalMemory / 1024 / 1024 / 1024).toFixed(2);
    const memoryUsagePercent = ((usedMemory.heapUsed / totalMemory) * 100).toFixed(2);

    // CPU bilgisi
    const cpus = os.cpus();
    const cpuModel = cpus.length > 0 ? cpus[0].model : 'Bilinmiyor';
    const cpuCores = cpus.length;

    // Ping
    const ping = this.client.ws.ping;

    // Toplam sunucu ve üye sayısı
    const guildCount = this.client.guilds.cache.size;
    let totalMembers = 0;
    for (const guild of this.client.guilds.cache.values()) {
      totalMembers += guild.memberCount;
    }

    // Toplam komut sayısı
    const commandCount = this.client.commands?.size || 
      (this.client.slashCommands?.size || 0) + (this.client.contextCommands?.size || 0) || 
      'Bilinmiyor';

    // İstanbul saatine göre rapor tarihi
    const reportDate = formatDate(new Date(), 'full');

    const embed = new EmbedBuilder()
      .setTitle('🤖 Bot Durum Raporu')
      .setColor(0x00FF00)
      .setDescription('Bot 12 saatlik periyodik durum raporu')
      .setThumbnail(this.client.user.displayAvatarURL())
      .addFields(
        {
          name: '⏱ Uptime',
          value: `\`\`\`${uptimeStr}\`\`\``,
          inline: false,
        },
        {
          name: '📡 Bağlantı',
          value: `\`\`\`Ping: ${ping}ms\nDurum: ${ping < 200 ? '✅ İyi' : ping < 500 ? '⚠️ Orta' : '❌ Kötü'}\`\`\``,
          inline: true,
        },
        {
          name: '📊 İstatistikler',
          value: `\`\`\`Sunucu: ${guildCount}\nÜye: ${totalMembers}\nKomut: ${commandCount}\`\`\``,
          inline: true,
        },
        {
          name: '💾 RAM Kullanımı',
          value: `\`\`\`Kullanım: ${memoryUsedMB}MB / ${totalMemoryGB}GB\nOran: %${memoryUsagePercent}\`\`\``,
          inline: true,
        },
        {
          name: '🖥 CPU',
          value: `\`\`\`Model: ${cpuModel.substring(0, 30)}...\nÇekirdek: ${cpuCores}\`\`\``,
          inline: true,
        },
        {
          name: '🛠 Sistem',
          value: `\`\`\`Platform: ${os.platform()}\nNode.js: ${process.version}\nDiscord.js: v${version}\nOS: ${os.release()}\`\`\``,
          inline: true,
        },
        {
          name: '⚠️ Hata İstatistikleri',
          value: `\`\`\`Son 12 saat:\nHata: ${this.errorCount}\nUyarı: ${this.warningCount}\nToplam: ${this.errorCount + this.warningCount}\`\`\``,
          inline: true,
        },
        {
          name: '🌐 Ağ',
          value: `\`\`\`Host: ${os.hostname()}\nIP: ${this.getLocalIP()}\`\`\``,
          inline: true,
        }
      )
      .setFooter({ 
        text: `🇹🇷 İstanbul • ${reportDate}` 
      })
      .setTimestamp();

    return embed;
  }

  /**
   * Yerel IP adresini al
   */
  getLocalIP() {
    const interfaces = os.networkInterfaces();
    for (const name of Object.keys(interfaces)) {
      for (const iface of interfaces[name]) {
        if (iface.family === 'IPv4' && !iface.internal) {
          return iface.address;
        }
      }
    }
    return 'Bilinmiyor';
  }

  /**
   * Raporu gönder (İstanbul saati ile)
   */
  async sendReport() {
    const embed = this.createStatusEmbed();

    // Hedef kullanıcı ID'leri
    const targetIds = ['578816597054193664', '1313475119716368485'];

    for (const userId of targetIds) {
      try {
        const user = await this.client.users.fetch(userId).catch(() => null);
        if (user) {
          await user.send({ embeds: [embed] });
          console.log(`[REPORT] ${user.tag} kullanicisina rapor gonderildi. (${formatDate(new Date(), 'datetime')})`);
        } else {
          console.log(`[REPORT] ${userId} kullanicisi bulunamadi.`);
        }
      } catch (err) {
        console.error(`[REPORT] ${userId} rapor gonderim hatasi:`, err.message);
      }
    }

    // Hata ve uyarı sayaçlarını sıfırla
    this.errorCount = 0;
    this.warningCount = 0;
  }

  /**
   * Periyodik raporlamayı başlat (12 saatte bir, İstanbul saati baz alınarak)
   */
  start() {
    console.log(`[REPORT] Bot durum raporlama baslatildi. (Rapor: her 12 saatte bir - ${formatDate(new Date(), 'datetime')})`);

    // İlk raporu 5 dakika sonra gönder
    setTimeout(() => {
      this.sendReport();
    }, 5 * 60 * 1000);

    // Sonra her 12 saatte bir
    this.reportInterval = setInterval(() => {
      this.sendReport();
    }, 12 * 60 * 60 * 1000);
  }

  stop() {
    if (this.reportInterval) {
      clearInterval(this.reportInterval);
      this.reportInterval = null;
    }
  }
}

module.exports = BotStatusReporter;