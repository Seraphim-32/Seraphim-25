'use strict';
// Run after "npm install". Confirms fca-nx loads. Add --login to also check every method.
const { resolveLogin, login, REQUIRED } = require('../src/messenger/adapter');

async function main() {
  resolveLogin();
  console.log('OK: fca-nx loads and exports login');
  if (!process.argv.includes('--login')) return console.log('Run "npm run check -- --login" after adding an account.');
  const config = require('../src/config').load();
  const { Store } = require('../src/core/store');
  const { Accounts } = require('../src/messenger/accounts');
  const session = new Accounts(new Store(config.dataDir), config.sessionSecret).activeSession();
  if (!session) throw new Error('No account saved. Add one in the dashboard first.');
  const api = await login(session.appState);
  const missing = REQUIRED.filter((m) => typeof api[m] !== 'function');
  if (missing.length) throw new Error(`Missing methods: ${missing.join(', ')}`);
  console.log(`OK: all ${REQUIRED.length} methods exist`);
}

main().then(() => process.exit(0), (error) => { console.error('FAIL:', error.message); process.exit(1); });
