'use strict';
const { call } = require('../../messenger/adapter');

module.exports = {
  name: 'nick',
  aliases: ['كنية'],
  description: 'تغيير كنية (بالرد على العضو)',
  usage: 'nick الكنية',
  role: 1,
  groupOnly: true,
  async run({ api, event, rest, send }) {
    const id = event.messageReply?.senderID;
    if (!id || !rest) return send('رد على رسالة العضو واكتب الكنية.');
    await call(api, 'changeNickname', rest, event.threadID, String(id));
    send('✅ تم تغيير الكنية.');
  },
};
