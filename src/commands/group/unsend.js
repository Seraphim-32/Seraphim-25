'use strict';
const { call } = require('../../messenger/adapter');

module.exports = {
  name: 'unsend',
  aliases: ['حذف'],
  description: 'حذف رسالة للبوت (بالرد عليها)',
  usage: 'unsend',
  role: 1,
  async run({ api, event, send }) {
    const reply = event.messageReply;
    if (!reply || String(reply.senderID) !== String(api.getCurrentUserID())) return send('رد على رسالة أرسلها البوت.');
    await call(api, 'unsendMessage', reply.messageID, event.threadID);
  },
};
