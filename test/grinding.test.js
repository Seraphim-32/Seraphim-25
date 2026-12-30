'use strict';
const test = require('node:test');
const assert = require('node:assert');
const grinding = require('../src/commands/admin/grinding');
const activity = require('../src/bot/activity');

const flush = () => new Promise((r) => setImmediate(r));

function setup(t, fail = false) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  grinding._internals.jobs.clear();
  const posted = [];
  const replies = [];
  const api = { sendMessage: (m, tid, done) => { posted.push(m.body); done(fail ? new Error('blocked') : null); } };
  const store = { data: { disabled: [] } };
  const run = (rest, threadID = '5') => grinding.run({
    api, store, rest, args: rest.split(/\s+/), event: { threadID },
    config: { prefix: '.' }, send: (m) => replies.push(m),
  });
  const advance = async (ms, times = 1, human = false) => {
    for (let i = 0; i < times; i++) {
      if (human) activity.notify({ event: { threadID: '5' } });
      t.mock.timers.tick(ms);
      await flush();
    }
  };
  return { run, advance, posted, replies };
}

test('stops by itself after 10 messages', async (t) => {
  const { run, advance, posted } = setup(t);
  await run('مرحبا بالجميع 20ث');
  await advance(20_000, 15, true);
  assert.equal(posted.filter((m) => m === 'مرحبا بالجميع').length, 10);
  assert.equal(posted.length, 11); // مع رسالة الانتهاء
});

test('rejects short intervals and a second run, and off stops it', async (t) => {
  const { run, advance, posted, replies } = setup(t);
  await run('hi 5s');
  assert.match(replies[0], /15 ثانية/);
  await run('hi ٣٠ث');
  await run('bye 30s');
  assert.match(replies[2], /يوجد تكرار/);
  await run('off');
  await advance(30_000, 3);
  assert.equal(posted.length, 0);
});

test('stops after 16 minutes without members', async (t) => {
  const { run, advance, posted } = setup(t);
  await run('hi 10m');
  await advance(10 * 60_000, 4);
  assert.deepEqual(posted, ['hi', '⏹️ توقف GRINDING لغياب التفاعل.']);
});

test('stops at the first send error', async (t) => {
  const { run, advance, posted } = setup(t, true);
  await run('hi 20s');
  await advance(20_000, 5);
  assert.equal(posted.length, 1);
});
