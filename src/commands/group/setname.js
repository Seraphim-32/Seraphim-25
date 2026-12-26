'use strict';
const { call } = require('../../messenger/adapter');

module.exports = {
  name: 'setname',
  aliases: ['اسم'],
  description: 'تغيير اسم المجموعة',
  usage: 'setname الاسم الجديد',
  role: 1,
  groupOnly: true,
  async run({ api, event, rest, store, send }) {
    if (!rest) return send('اكتب الاسم الجديد.');
    const thread = store.thread(event.threadID);
    if (thread.lockName) thread.lockName = rest;
    store.save();
    await call(api, 'setTitle', rest, event.threadID);
    send('✅ تم تغيير الاسم.');
  },
};
