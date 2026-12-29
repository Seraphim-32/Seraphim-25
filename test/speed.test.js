'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/core/store');
const { createRouter } = require('../src/bot/router');

const config = { prefix: '.', developerIds: [], adminIds: ['900000'], ai: {} };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('speed: للمشرف فقط، ويظهر يكتب قبل الرد', async () => {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'spd-')));
  const router = createRouter({ config, store, logger: { warn() {}, error() {} }, sendGapMs: 0, defaultDelayMs: 0, defaultAdminsOnly: false });
  const log = [];
  const api = {
    getCurrentUserID: () => '1',
    sendMessage: (msg, threadID, done) => { log.push('send'); done(null); },
    sendTypingIndicatorV2: async (on) => { log.push(`typing:${on}`); },
  };
  let n = 0;
  const say = async (body, senderID) => {
    router.handle({ type: 'message', body, senderID, threadID: '5', messageID: `s${++n}`, isGroup: false }, api);
    await wait(120);
  };

  await say('.speed 0.05', '222222');
  assert.equal(store.data.replyDelayMs, undefined);
  await say('.speed 99', '900000');
  assert.equal(store.data.replyDelayMs, undefined);

  await say('.speed 0.05', '900000');
  assert.equal(store.data.replyDelayMs, 50);
  assert.deepEqual(log.slice(-3), ['typing:true', 'typing:false', 'send']);

  log.length = 0;
  await say('.speed فوري', '900000');
  assert.deepEqual(log, ['send']);
});
