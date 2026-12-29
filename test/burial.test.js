'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/core/store');
const burial = require('../src/bot/burial');
const { createRouter } = require('../src/bot/router');

const logger = { warn() {}, error() {} };
const wait = () => new Promise((r) => setTimeout(r, 60));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bur-'));

test('burial: موافقة، منع تكرار، مغادرة، وحفظ دائم', async () => {
  const dir = tmp();
  const store = new Store(dir);
  const config = { prefix: '.', developerIds: [], adminIds: ['900000'], ai: {} };
  const router = createRouter({ config, store, logger, sendGapMs: 0, defaultDelayMs: 0, defaultAdminsOnly: false });
  const added = [];
  const sent = [];
  const api = {
    getCurrentUserID: () => '1',
    sendMessage: (msg, t, done) => { sent.push(msg.body); done(null); },
    addUserToGroup: (id, t, done) => { added.push(id); done(null); },
  };
  let n = 0;
  const say = async (body, senderID, isGroup = true) => {
    api.getThreadInfo = (t, done) => done(null, { adminIDs: [] });
    router.handle({ type: 'message', body, senderID, threadID: isGroup ? '5' : senderID, messageID: `b${++n}`, isGroup }, api);
    await wait();
  };
  const leave = async (left, author = left) => {
    router.handle({ type: 'event', threadID: '5', author, messageID: `e${++n}`, logMessageType: 'log:unsubscribe', logMessageData: { leftParticipantFbId: left } }, api);
    await wait();
  };

  await say('.burial 111111', '222222');
  assert.deepEqual(burial.entries(store, '5'), []);
  await say('.burial 111111', '900000');
  await say('.burial 111111', '900000');
  assert.match(sent.at(-1), /مسبقاً/);

  await leave('333333');
  assert.deepEqual(added, [], 'لا إضافة دون موافقة');

  await say('.burial confirm', '111111', false);
  await leave('444444');
  assert.deepEqual(added, ['111111']);
  assert.deepEqual(new Store(dir).data.burial['5'], { 111111: true });

  await leave('111111');
  assert.deepEqual(burial.entries(store, '5'), [], 'من يغادر يخرج من القائمة');
  assert.deepEqual(added, ['111111']);
});

test('burial: معالجة الحدث لا تنتظر الشبكة', () => {
  const store = new Store(tmp());
  for (let i = 0; i < burial.MAX_PER_GROUP; i++) {
    burial.add(store, '7', `10000${i}`);
    burial.confirm(store, `10000${i}`);
  }
  assert.equal(burial.add(store, '7', '999999'), 'full');
  const api = { addUserToGroup: () => new Promise(() => {}) };
  const realTimeout = global.setTimeout;
  global.setTimeout = (fn, ms) => realTimeout(fn, ms).unref();
  const start = process.hrtime.bigint();
  const pending = burial.onLeave({ api, store, logger, threadID: '7', leftID: '555555' });
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  global.setTimeout = realTimeout;
  assert.equal(pending.length, burial.MAX_PER_GROUP);
  console.log(`BURIAL_MS=${ms.toFixed(3)}`);
});
