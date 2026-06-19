const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { formatDuration, formatDate } = require('../format');

async function renderStatsCard(user, guild, data) {
  const width = 680;
  const height = 420;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  const bg = '#1a1b1e';
  const surface = '#25262b';
  const border = '#373a40';
  const textPrimary = '#e9ecef';
  const textMuted = '#909296';
  const accent = '#495057';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = surface;
  ctx.beginPath();
  ctx.roundRect(16, 16, width - 32, height - 32, 12);
  ctx.fill();

  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(16, 16, width - 32, height - 32, 12);
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.fillRect(16, 16, 4, height - 32);

  try {
    const avatar = await loadImage(
      user.displayAvatarURL({ extension: 'png', size: 128, forceStatic: true }),
    );
    ctx.save();
    ctx.beginPath();
    ctx.arc(72, 72, 36, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(avatar, 36, 36, 72, 72);
    ctx.restore();
  } catch {
    ctx.fillStyle = border;
    ctx.beginPath();
    ctx.arc(72, 72, 36, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = textPrimary;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(user.displayName || user.username, 130, 58);

  ctx.fillStyle = textMuted;
  ctx.font = '14px sans-serif';
  ctx.fillText(guild.name, 130, 82);

  if (data.isInVoice) {
    ctx.fillStyle = '#2f9e44';
    ctx.font = '13px sans-serif';
    ctx.fillText(`Canli: ${data.currentChannel}`, 130, 104);
  }

  const totalSeconds = (data.stats.total_seconds || 0) + (data.liveSeconds || 0);

  const stats = [
    { label: 'Toplam Sure', value: formatDuration(totalSeconds) },
    { label: 'Oturum Sayisi', value: String(data.stats.total_sessions || 0) },
    { label: 'En Uzun Oturum', value: formatDuration(data.stats.longest_session_seconds || 0) },
    { label: 'Son Giris', value: formatDate(data.stats.last_joined_at) },
  ];

  const boxY = 120;
  const boxW = (width - 64 - 24) / 2;
  const boxH = 72;

  stats.forEach((stat, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 32 + col * (boxW + 12);
    const y = boxY + row * (boxH + 10);

    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(x, y, boxW, boxH, 8);
    ctx.fill();

    ctx.fillStyle = textMuted;
    ctx.font = '12px sans-serif';
    ctx.fillText(stat.label, x + 14, y + 26);

    ctx.fillStyle = textPrimary;
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(stat.value, x + 14, y + 52);
  });

  ctx.fillStyle = textMuted;
  ctx.font = '12px sans-serif';
  ctx.fillText('Son Aktiviteler', 32, 300);

  ctx.strokeStyle = border;
  ctx.beginPath();
  ctx.moveTo(32, 308);
  ctx.lineTo(width - 32, 308);
  ctx.stroke();

  const recentLogs = (data.logs || []).slice(0, 4);
  let logY = 328;

  if (recentLogs.length === 0) {
    ctx.fillStyle = textMuted;
    ctx.font = '13px sans-serif';
    ctx.fillText('Henuz kayit yok', 32, logY);
  } else {
    for (const log of recentLogs) {
      const eventLabels = {
        join: 'Giris',
        leave: 'Cikis',
        move: 'Tasinma',
        mute: 'Susturma',
        unmute: 'Susturma Acildi',
        deafen: 'Sağir',
        undeafen: 'Sağirlik Acildi',
      };
      const label = eventLabels[log.event_type] || log.event_type;
      const time = formatDate(log.created_at);
      const channel = log.channel_name || '-';

      ctx.fillStyle = textPrimary;
      ctx.font = '13px sans-serif';
      ctx.fillText(`${label} - ${channel}`, 32, logY);

      ctx.fillStyle = textMuted;
      ctx.font = '12px sans-serif';
      ctx.fillText(time, width - 32 - ctx.measureText(time).width, logY);

      logY += 22;
    }
  }

  ctx.fillStyle = textMuted;
  ctx.font = '11px sans-serif';
  ctx.fillText('Ses Istatistikleri', 32, height - 28);

  return canvas.toBuffer('image/png');
}

module.exports = { renderStatsCard };
