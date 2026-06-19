const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { formatDate } = require('../format');

async function renderGuardLogCard(guild, data) {
  const width = 620;
  const height = 280;
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');

  const bg = '#1a1b1e';
  const surface = '#25262b';
  const border = '#373a40';
  const textPrimary = '#e9ecef';
  const textMuted = '#909296';
  const danger = '#c92a2a';
  const warn = '#e67700';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = surface;
  ctx.beginPath();
  ctx.roundRect(12, 12, width - 24, height - 24, 10);
  ctx.fill();

  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(12, 12, width - 24, height - 24, 10);
  ctx.stroke();

  const isSevere = data.punishmentType === 'ban' || data.punishmentType === 'severe';
  ctx.fillStyle = isSevere ? danger : warn;
  ctx.fillRect(12, 12, 4, height - 24);

  ctx.fillStyle = textPrimary;
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('Guard Kaydi', 32, 48);

  ctx.fillStyle = textMuted;
  ctx.font = '13px sans-serif';
  ctx.fillText(guild.name, 32, 70);

  const rows = [
    { label: 'Islem', value: data.actionLabel || data.actionType },
    { label: 'Yapan', value: `<@${data.executorId}>` },
    { label: 'Ceza', value: data.punishmentDetail || data.punishmentType },
    { label: 'Tarih', value: formatDate(new Date().toISOString()) },
  ];

  let y = 100;
  for (const row of rows) {
    ctx.fillStyle = textMuted;
    ctx.font = '12px sans-serif';
    ctx.fillText(row.label, 32, y);

    ctx.fillStyle = textPrimary;
    ctx.font = '14px sans-serif';
    const displayValue = row.value.replace(/<@(\d+)>/g, (_, id) => `@${id}`);
    ctx.fillText(displayValue, 140, y);
    y += 32;
  }

  if (data.wasWhitelisted) {
    ctx.fillStyle = textMuted;
    ctx.font = '12px sans-serif';
    ctx.fillText('Guard listesinde - islem yapilmadi', 32, height - 36);
  }

  return canvas.toBuffer('image/png');
}

module.exports = { renderGuardLogCard };
