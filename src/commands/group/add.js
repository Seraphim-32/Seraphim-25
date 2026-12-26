'use strict';
const { call } = require('../../messenger/adapter');

module.exports = {
  name: 'add',
  aliases: ['اضافة'],
  description: 'إضافة عضو بمعرّفه',
  usage: 'add 1000xxxxxxxxxx',
  role: 1,
  groupOnly: true,
  async run({ api, event, args, send }) {
    if (!/^\d{6,}$/.test(args[0] || '')) return send('أرسل معرّف العضو الرقمي.');
    await call(api, 'addUserToGroup', args[0], event.threadID);
    send('✅ تم طلب إضافة العضو.');
  },
};
