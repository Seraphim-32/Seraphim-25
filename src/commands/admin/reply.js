'use strict';
module.exports = {
  name: 'reply',
  aliases: ['رد'],
  description: 'إدارة الرد التلقائي',
  usage: 'reply add الكلمة | الرد   ·   reply del الكلمة   ·   reply list',
  role: 2,
  async run({ args, rest, autoReply, send }) {
    const action = args[0];
    const value = rest.slice((action || '').length).trim();
    if (action === 'list') {
      return send(autoReply.list().map((r) => `• ${r.trigger}`).join('\n').slice(0, 1800) || 'لا توجد ردود.');
    }
    if (action === 'del') return send(autoReply.remove(value) ? '✅ حُذف.' : 'غير موجود.');
    const [trigger, ...response] = value.split('|');
    if (action !== 'add' || !response.length) return send('مثال: reply add مرحبا | أهلاً بك');
    autoReply.add(trigger, response.join('|'));
    send('✅ حُفظ الرد.');
  },
};
