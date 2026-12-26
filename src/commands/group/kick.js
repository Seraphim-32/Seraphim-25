'use strict';
const { call } = require('../../messenger/adapter');
const { target } = require('../../bot/target');

module.exports = {
  name: 'kick',
  aliases: ['طرد'],
  description: 'إخراج عضو (بالرد أو الإشارة)',
  usage: 'kick @عضو',
  role: 1,
  groupOnly: true,
  async run(ctx) {
    const { api, event, send, permissions, config, store } = ctx;
    const id = target(ctx);
    if (!id) return send('رد على رسالة العضو أو أشر إليه.');
    const protectedIds = [...config.developerIds, ...config.adminIds, ...store.data.admins, String(api.getCurrentUserID())];
    if (protectedIds.includes(id) || id === event.senderID) return send('لا يمكن إخراج هذا الحساب.');
    await call(api, 'removeUserFromGroup', id, event.threadID);
    permissions.forget(event.threadID);
    send('🚫 تم إخراج العضو.');
  },
};
