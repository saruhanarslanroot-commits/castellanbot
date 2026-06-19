require('dotenv').config();

const config = {
  token: process.env.DISCORD_TOKEN,
  clientId: process.env.DISCORD_CLIENT_ID,
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseKey: process.env.SUPABASE_KEY,
  supabaseServiceKey: process.env.SUPABASE_SERVICE_KEY,
  botOwnerId: process.env.BOT_OWNER_ID || '578816597054193664',
  guardAdminIds: (process.env.GUARD_ADMIN_IDS || '578816597054193664,1313475119716368485')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean),
};

const required = ['token', 'clientId', 'supabaseUrl', 'supabaseKey'];
for (const key of required) {
  if (!config[key]) {
    console.error(`[CONFIG] Eksik ortam degiskeni: ${key.toUpperCase()}`);
    process.exit(1);
  }
}

module.exports = config;
