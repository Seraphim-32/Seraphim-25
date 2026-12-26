'use strict';
const test = require('node:test');
const assert = require('node:assert');
const unsend = require('../src/commands/group/unsend');
const { Connection } = require('../src/messenger/connection');

const logger = { info() {}, warn() {}, error() {} };
const accounts = { activeSession: () => ({ id: '1', appState: [] }), updateSession() {} };

test('unsend يمرر معرف المحادثة', async () => {
  let args;
  const api = { getCurrentUserID: () => '1', unsendMessage: (...a) => { args = a; a.at(-1)(null); } };
  await unsend.run({ api, event: { threadID: '5', messageReply: { senderID: '1', messageID: 'm' } }, send() {} });
  assert.deepStrictEqual(args.slice(0, 2), ['m', '5']);
});

test('رفض الحساب يوقف الاتصال دون إعادة محاولة', async () => {
  let emit;
  const api = { listenMqtt: (cb) => { emit = cb; return { stopListening() {} }; } };
  const c = new Connection({ accounts, logger, onEvent() {}, login: async () => api });
  await c.start();
  emit({ type: 'account_inactive', reason: 'login_blocked' });
  assert.strictEqual(c.state, 'offline');
  assert.strictEqual(c.timers.length, 0);
});

test('خطأ الشبكة فقط يعيد المحاولة', async () => {
  const make = (message) => new Connection({ accounts, logger, onEvent() {}, login: async () => { throw new Error(message); } });
  const net = make('ENOTFOUND');
  await net.start();
  assert.strictEqual(net.state, 'reconnecting');
  net.stop();
  const blocked = make('checkpoint');
  await blocked.start();
  assert.strictEqual(blocked.state, 'offline');
});
