'use strict';
const { target } = require('../../bot/target');
const { ROLES } = require('../../bot/registry');

module.exports = {
  name: 'warn',
  aliases: ['تحذير'],
  description: 'تحذير عضو، والطرد بعد 3',
  usage: 'warn @عضو السبب',
  role: 1,
  groupOnly: true,
  async run(ctx) {
    const { api, event, rest, permissions, protection, send } = ctx;
    const id = target(ctx);
    if (!id) return send('رد على رسالة العضو أو أشر إليه.');
    if (id === String(api.getCurrentUserID()) || (await permissions.roleOf(api, id, event.threadID, true)) > ROLES.MEMBER) {
      return send('لا يمكن تحذير مشرف.');
    }
    await protection.warn(api, event.threadID, id, rest || 'مخالفة القوانين', send);
  },
};
