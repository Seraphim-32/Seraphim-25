'use strict';
module.exports = {
  name: 'info',
  aliases: ['معلومات'],
  description: 'معلومات المجموعة',
  usage: 'info',
  groupOnly: true,
  cooldown: 10,
  async run({ api, event, permissions, send }) {
    const t = await permissions.threadInfo(api, event.threadID);
    send(`🏰 ${t.threadName || 'بدون اسم'}\nالأعضاء: ${t.participantIDs?.length ?? '?'}\nالمشرفون: ${t.adminIDs?.length ?? '?'}`);
  },
};
