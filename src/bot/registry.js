'use strict';
const fs = require('node:fs');
const path = require('node:path');

const ROLES = { MEMBER: 0, GROUP_ADMIN: 1, BOT_ADMIN: 2, DEVELOPER: 3 };

// Every .js file under src/commands is one command.
function loadCommands(dir = path.join(__dirname, '..', 'commands')) {
  const commands = new Map();
  const names = new Map();
  for (const category of fs.readdirSync(dir)) {
    const folder = path.join(dir, category);
    if (!fs.statSync(folder).isDirectory()) continue;
    for (const file of fs.readdirSync(folder).filter((f) => f.endsWith('.js'))) {
      const command = require(path.join(folder, file));
      if (!command.name || typeof command.run !== 'function') throw new Error(`Invalid command: ${file}`);
      for (const key of [command.name, ...(command.aliases || [])]) {
        if (names.has(key)) throw new Error(`Duplicate command name "${key}" in ${file}`);
        names.set(key, command.name);
      }
      commands.set(command.name, { role: ROLES.MEMBER, cooldown: 3, ...command, category });
    }
  }
  return { commands, find: (key) => commands.get(names.get(key)) };
}

module.exports = { loadCommands, ROLES };
