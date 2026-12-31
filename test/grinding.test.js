'use strict';
const test = require('node:test');
const assert = require('node:assert');
const grinding = require('../src/commands/admin/grinding');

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
  const advance = async (ms, times = 1) => {
    for (let i = 0; i < times; i++) {
      t.mock.timers.tick(ms);
      await flush();
    }
  };
  return { run, advance, posted, replies };
}

test('keeps sending with no message limit until off', async (t) => {
  const { run, advance, posted } = setup(t);
  await run('مرحبا بالجميع 20ث');
  await advance(20_000, 40); // أكثر بكثير من 10 رسائل ومن 16 دقيقة بلا تفاعل
  assert.equal(posted.length, 40);
  assert.ok(posted.every((m) => m === 'مرحبا بالجميع'));
  await run('off');
  await advance(20_000, 5);
  assert.equal(posted.length, 40);
});

test('is available to every rank and status reports the count', async (t) => {
  const { run, advance, replies } = setup(t);
  assert.equal(grinding.role, undefined);
  await run('hi 30s');
  await advance(30_000, 3);
  await run('status');
  assert.match(replies.at(-1), /أُرسلت: 3/);
  await run('off');
  assert.match(replies.at(-1), /أُرسلت 3 رسالة/);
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

test('stops at the first send error', async (t) => {
  const { run, advance, posted } = setup(t, true);
  await run('hi 20s');
  await advance(20_000, 5);
  assert.equal(posted.length, 1);
});
