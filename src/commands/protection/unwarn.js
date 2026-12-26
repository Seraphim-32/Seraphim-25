'use strict';
const { target } = require('../../bot/target');

module.exports = {
  name: 'unwarn',
  description: 'مسح تحذيرات عضو',
  usage: 'unwarn @عضو',
  role: 1,
  groupOnly: true,
  async run(ctx) {
    const id = target(ctx);
    if (!id) return ctx.send('رد على رسالة العضو أو أشر إليه.');
    delete ctx.store.thread(ctx.event.threadID).warnings[id];
    ctx.store.save();
    ctx.send('✅ تم مسح التحذيرات.');
  },
};
