const { readdirSync } = require('fs');
const { join } = require('path');
const { REST, Routes } = require('discord.js');
const config = require('../config');

async function loadCommands(client) {
  client.commands = new Map();
  const commandsPath = join(__dirname, '..', 'commands');
  const files = readdirSync(commandsPath).filter((f) => f.endsWith('.js'));

  for (const file of files) {
    const command = require(join(commandsPath, file));
    if (command.data && command.execute) {
      client.commands.set(command.data.name, command);
    }
  }
}

async function registerCommands(client) {
  const commands = [...client.commands.values()].map((cmd) => cmd.data.toJSON());
  const rest = new REST({ version: '10' }).setToken(config.token);

  try {
    console.log(`[COMMANDS] ${commands.length} slash komut kaydediliyor...`);
    await rest.put(Routes.applicationCommands(config.clientId), { body: commands });
    console.log('[COMMANDS] Slash komutlar basariyla yenilendi.');
  } catch (error) {
    console.error('[COMMANDS] Komut kayit hatasi:', error);
  }
}

module.exports = { loadCommands, registerCommands };
