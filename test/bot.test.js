'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/core/store');
const { createLogger } = require('../src/core/logger');
const { KeyedQueue } = require('../src/core/queue');
const { Accounts } = require('../src/messenger/accounts');
const { Connection } = require('../src/messenger/connection');
const { login, REQUIRED } = require('../src/messenger/adapter');
const { createRouter, SIGNATURE } = require('../src/bot/router');
const { createDashboard } = require('../src/dashboard/server');

const temp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'seraphim-'));
const wait = (ms = 40) => new Promise((r) => setTimeout(r, ms));
const config = { prefix: '.', developer: 'DOSK', developerIds: ['900000'], adminIds: [], ai: {}, dashboardUser: 'DOSK', dashboardPassword: 'a-long-password' };

// A stand-in for the FCA api object, used only by these tests.
function fakeApi() {
  const calls = [];
  const api = { calls, sent: () => calls.filter((c) => c[0] === 'sendMessage').map((c) => c[1].body) };
  for (const name of REQUIRED) {
    api[name] = (...args) => {
      const done = args.find((a) => typeof a === 'function');
      calls.push([name, ...args.filter((a) => typeof a !== 'function')]);
      done?.(null, name === 'getThreadInfo' ? { adminIDs: [{ id: '111111' }], participantIDs: [], threadName: 'x' } : {});
    };
  }
  api.getCurrentUserID = () => '1';
  return api;
}

function setup() {
  const dir = temp();
  const store = new Store(dir);
  const logger = createLogger(dir, { silent: true });
  const router = createRouter({ config, store, logger, sendGapMs: 0, defaultDelayMs: 0, defaultAdminsOnly: false });
  return { store, logger, router, api: fakeApi() };
}

let n = 0;
const message = (body, extra = {}) => ({ type: 'message', body, senderID: '222222', threadID: '5', messageID: `m${++n}`, isGroup: true, mentions: {}, ...extra });

test('commands load and reply with the signature', async () => {
  const { router, api } = setup();
  router.handle(message('.ping'), api);
  await wait();
  assert.equal(api.sent().length, 1);
  assert.ok(api.sent()[0].endsWith(SIGNATURE));
});

test('the same message is processed once', async () => {
  const { router, api } = setup();
  const event = message('.id');
  router.handle(event, api);
  router.handle(event, api);
  await wait();
  assert.equal(api.sent().length, 1);
});

test('members cannot kick, group admins can', async () => {
  const { router, api } = setup();
  router.handle(message('.kick 333333'), api);
  await wait();
  assert.ok(!api.calls.some((c) => c[0] === 'removeUserFromGroup'));
  router.handle(message('.kick 333333', { senderID: '111111' }), api);
  await wait();
  assert.ok(api.calls.some((c) => c[0] === 'removeUserFromGroup' && c[1] === '333333'));
});

test('every command runs without an internal error', async () => {
  const { router, api, logger } = setup();
  for (const command of router.registry.commands.values()) {
    router.handle(message(`.${command.name}`, { senderID: '900000' }), api);
  }
  await wait(200);
  assert.deepEqual(logger.recent().filter((l) => l.level === 'ERROR'), []);
});

test('anti-link removes a member after three warnings', async () => {
  const { router, api, store } = setup();
  store.thread('5').antiLink = true;
  const realNow = Date.now;
  let offset = 0;
  Date.now = () => realNow() + offset;
  try {
    for (let i = 0; i < 3; i++) {
      offset += 20_000;
      router.handle(message('https://example.com'), api);
      await wait();
    }
  } finally {
    Date.now = realNow;
  }
  assert.ok(api.calls.some((c) => c[0] === 'removeUserFromGroup'));
});

test('auto reply works', async () => {
  const { router, api } = setup();
  router.autoReply.add('Hello', 'welcome');
  router.handle(message('  hello '), api);
  await wait();
  assert.ok(api.sent()[0].startsWith('welcome'));
});

test('queue keeps order per key and survives a failing task', async () => {
  const seen = [];
  const errors = [];
  const queue = new KeyedQueue({ onError: (e) => errors.push(e.message) });
  queue.push('a', async () => { await wait(20); seen.push(1); });
  queue.push('a', () => { throw new Error('boom'); });
  queue.push('a', () => seen.push(2));
  await wait(80);
  assert.deepEqual(seen, [1, 2]);
  assert.deepEqual(errors, ['boom']);
});

test('sessions are encrypted on disk', () => {
  const store = new Store(temp());
  const accounts = new Accounts(store, 's'.repeat(32));
  accounts.add('main', [{ key: 'c_user', value: 'TOP-SECRET-VALUE' }]);
  assert.ok(!fs.readFileSync(store.file, 'utf8').includes('TOP-SECRET-VALUE'));
  assert.equal(accounts.activeSession().appState[0].value, 'TOP-SECRET-VALUE');
  assert.throws(() => accounts.add('bad', { email: 'x' }));
});

test('login passes the appState and connection recovers from errors', async () => {
  const api = fakeApi();
  assert.equal(await login([{ key: 'a', value: 'b' }], (cred, done) => done(null, api)), api);
  let listener;
  api.listenMqtt = (cb) => { listener = cb; return () => {}; };
  const accounts = { activeSession: () => ({ id: '1', appState: [] }), updateSession() {} };
  const connection = new Connection({ accounts, logger: createLogger(temp(), { silent: true }), onEvent() {}, login: async () => api });
  await connection.start();
  assert.equal(connection.state, 'online');
  listener(new Error('mqtt closed'));
  assert.equal(connection.state, 'reconnecting');
  connection.stop();
});

test('dashboard requires login and the custom header', async () => {
  const { store, logger, router } = setup();
  const accounts = new Accounts(store, 's'.repeat(32));
  const connection = { state: 'offline', status: () => ({ state: 'offline', uptime: 0 }), start() {}, stop() {} };
  const server = createDashboard({ config, store, logger, accounts, connection, router });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (url, body, headers = { 'X-Seraphim': '1' }) => fetch(base + url, { method: 'POST', headers, body: JSON.stringify(body) });
  try {
    assert.equal((await fetch(`${base}/api/overview`)).status, 401);
    assert.equal((await post('/api/login', {}, {})).status, 403);
    assert.equal((await post('/api/login', { user: 'DOSK', password: 'wrong' })).status, 401);
    const ok = await post('/api/login', { user: 'DOSK', password: config.dashboardPassword });
    const cookie = ok.headers.get('set-cookie').split(';')[0];
    const overview = await fetch(`${base}/api/overview`, { headers: { cookie } });
    assert.equal(overview.status, 200);
    assert.ok((await overview.json()).commands.length > 15);
    assert.equal((await fetch(`${base}/../.env`)).status, 401);
    for (const file of ['/', '/style.css', '/app.js', '/angel.png', '/health']) {
      assert.equal((await fetch(base + file)).status, 200, file);
    }
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
