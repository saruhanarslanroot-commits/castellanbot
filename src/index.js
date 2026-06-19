const { Client, GatewayIntentBits, Partials } = require('discord.js');
const config = require('./config');
const { loadCommands } = require('./handlers/commandHandler');
const { loadEvents } = require('./handlers/eventHandler');
const VoiceTracker = require('./services/voiceTracker');
const GuardService = require('./services/guardService');
const ActivityTracker = require('./services/activityTracker');
const AntiAdvertisement = require('./services/antiAdvertisement');
const BotStatusReporter = require('./services/botStatusReporter');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildVoiceStates,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildModeration,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions,
  ],
  partials: [Partials.GuildMember, Partials.User, Partials.Message, Partials.Reaction],
});

client.config = config;

async function main() {
  client.voiceTracker = new VoiceTracker(client);
  client.guardService = new GuardService(client);
  client.activityTracker = new ActivityTracker(client);
  client.antiAdvertisement = new AntiAdvertisement(client);
  client.statusReporter = new BotStatusReporter(client);

  await loadCommands(client);
  loadEvents(client);

  await client.login(config.token);
}

process.on('unhandledRejection', (err) => {
  console.error('[UNHANDLED]', err);
  if (client.statusReporter) {
    client.statusReporter.incrementError();
  }
});

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT]', err);
  if (client.statusReporter) {
    client.statusReporter.incrementError();
  }
});

process.on('warning', (warning) => {
  if (client.statusReporter) {
    client.statusReporter.incrementWarning();
  }
});

process.on('SIGINT', () => {
  console.log('[BOT] Kapatma sinyali alindi, servisler durduruluyor...');
  client.presenceRotator?.stop();
  client.voiceTracker?.stop();
  client.activityTracker?.stop();
  client.statusReporter?.stop();
  client.destroy();
  process.exit(0);
});

main().catch((err) => {
  console.error('[STARTUP]', err);
  process.exit(1);
});
