'use strict';
const fs = require('node:fs');
const path = require('node:path');

const DEFAULTS = () => ({
  threads: {},
  users: {},
  replies: [],
  disabled: [],
  admins: [],
  accounts: [],
  activeAccount: null,
});

class Store {
  constructor(dir) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'db.json');
    this.timer = null;
    let saved = {};
    if (fs.existsSync(this.file)) {
      try {
        saved = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      } catch {
        fs.renameSync(this.file, `${this.file}.corrupt-${Date.now()}`);
      }
    }
    this.data = { ...DEFAULTS(), ...saved };
  }

  thread(id) {
    this.data.threads[id] ||= {
      antiLink: false,
      antiSpam: true,
      welcome: true,
      lockName: null,
      autoReply: true,
      warnings: {},
    };
    return this.data.threads[id];
  }

  user(id) {
    this.data.users[id] ||= { points: 0, messages: 0 };
    return this.data.users[id];
  }

  // Debounced, so a burst of messages causes one disk write.
  save() {
    if (this.timer) return;
    this.timer = setTimeout(() => this.flush(), 1000);
    this.timer.unref();
  }

  // Write to a temp file then rename, so a crash cannot leave half a file.
  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
}

module.exports = { Store };
