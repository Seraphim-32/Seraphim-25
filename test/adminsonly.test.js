'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/core/store');
const { createRouter } = require('../src/bot/router');
const { REQUIRED } = require('../src/messenger/adapter');

const wait = () => new Promise((r) => setTimeout(r, 40));

function setup() {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'only-')));
  const config = { prefix: '⚜', developerIds: ['900000'], adminIds: [], ai: {} };
  const router = createRouter({ config, store, logger: { warn() {}, error() {}, info() {} }, sendGapMs: 0, defaultDelayMs: 0 });
  const sent = [];
  const api = {};
  for (const name of REQUIRED) api[name] = (...a) => {
    if (name === 'sendMessage') sent.push(a[0].body);
    a.find((x) => typeof x === 'function')?.(null, { adminIDs: [{ id: '111111' }] });
  };
  api.getCurrentUserID = () => '1';
  let n = 0;
  const say = async (senderID, body) => {
    router.handle({ type: 'message', body, senderID, threadID: '5', messageID: `m${++n}`, isGroup: true, mentions: {} }, api);
    await wait();
  };
  return { store, sent, say };
}

test('non-admins are ignored silently, including group admins', async () => {
  const { say, sent, store } = setup();
  for (const body of ['⚜ping', '/seraphim go', '⚜nothing', 'السلام عليكم', 'http://x.com']) await say('222222', body);
  await say('111111', '⚜ping');
  for (let i = 0; i < 12; i++) await say('222222', 'spam');
  assert.equal(sent.length, 0);
  assert.deepEqual(store.thread('5').warnings, {});
});

test('/seraphim go and stop work for an admin, open lets members in', async () => {
  const { say, sent, store } = setup();
  store.thread('5').welcome = false;
  await say('900000', '/Seraphim go');
  assert.equal(store.thread('5').welcome, true);
  assert.equal(sent.length, 1);
  await say('900000', '/seraphim stop');
  assert.equal(store.thread('5').welcome, false);
  await say('900000', '/seraphim open');
  await say('222222', '⚜ping');
  assert.equal(sent.length, 4);
});

test('the account owner can still confirm burial', async () => {
  const { say, sent } = setup();
  await say('222222', '⚜burial confirm');
  assert.equal(sent.length, 1);
});
