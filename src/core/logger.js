'use strict';
const fs = require('node:fs');
const path = require('node:path');

const MAX_BYTES = 1024 * 1024;
const MAX_MEMORY_ENTRIES = 200;

function createLogger(dir, { silent = false } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, 'seraphim.log');
  const entries = [];

  function write(level, ...parts) {
    const message = parts
      .map((p) => (p instanceof Error ? p.stack : typeof p === 'string' ? p : JSON.stringify(p)))
      .join(' ')
      .slice(0, 2000);
    const entry = { time: new Date().toISOString(), level, message };
    entries.push(entry);
    if (entries.length > MAX_MEMORY_ENTRIES) entries.shift();
    if (!silent) console.log(`${entry.time} [${level}] ${message}`);
    try {
      if (fs.existsSync(file) && fs.statSync(file).size > MAX_BYTES) fs.renameSync(file, `${file}.1`);
      fs.appendFileSync(file, `${entry.time} [${level}] ${message}\n`);
    } catch (error) {
      console.error('log write failed:', error.message);
    }
  }

  return {
    info: (...a) => write('INFO', ...a),
    warn: (...a) => write('WARN', ...a),
    error: (...a) => write('ERROR', ...a),
    recent: () => entries.slice().reverse(),
  };
}

module.exports = { createLogger };
