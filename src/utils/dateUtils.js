/**
 * Tüm tarih işlemleri için İstanbul saat dilimi yardımcı modülü
 * Tüm bot, Türkiye / İstanbul saatine göre çalışır.
 */

const TIMEZONE = 'Europe/Istanbul';

/**
 * Şu anki zamanı İstanbul saat diliminde ISO string olarak döndürür
 */
function nowISO() {
  const now = new Date();
  // toISOString UTC döndürür, biz İstanbul'u baz alarak kaydediyoruz
  // Supabase'de TIMESTAMPTZ tipinde saklandığı için UTC+3 otomatik dönüşür
  return now.toISOString();
}

/**
 * Şu anki zamanı İstanbul saat diliminde Date objesi olarak döndürür
 */
function nowDate() {
  return new Date();
}

/**
 * Bir tarihi İstanbul saat diliminde formatlar
 * @param {Date|string} date - Tarih objesi veya ISO string
 * @param {string} format - 'full' | 'date' | 'time' | 'datetime'
 */
function formatDate(date, format = 'full') {
  const d = typeof date === 'string' ? new Date(date) : date;
  
  const options = {
    timeZone: TIMEZONE,
    locale: 'tr-TR',
  };

  switch (format) {
    case 'date':
      return d.toLocaleDateString('tr-TR', {
        ...options,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    case 'time':
      return d.toLocaleTimeString('tr-TR', {
        ...options,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h24',
      });
    case 'datetime':
      return d.toLocaleDateString('tr-TR', {
        ...options,
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h24',
      }) + ' ' + d.toLocaleTimeString('tr-TR', {
        ...options,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h24',
      });
    case 'full':
    default:
      return d.toLocaleString('tr-TR', {
        ...options,
        day: '2-digit',
        month: 'long',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h24',
      });
  }
}

/**
 * Bir tarihi İstanbul saat diliminde okuyup insan tarafından okunabilir string döndürür
 * Örn: "19 Haziran 2026 16:45:30"
 */
function humanReadable(date) {
  return formatDate(date, 'full');
}

/**
 * Belirtilen gün sayısı kadar geriye götürülmüş İstanbul tarihi
 */
function daysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

module.exports = {
  TIMEZONE,
  nowISO,
  nowDate,
  formatDate,
  humanReadable,
  daysAgo,
};