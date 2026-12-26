'use strict';
const { call } = require('../../messenger/adapter');

module.exports = {
  name: 'top',
  aliases: ['الترتيب'],
  description: 'ترتيب اللاعبين بالنقاط',
  usage: 'top',
  cooldown: 15,
  async run({ api, store, send }) {
    const best = Object.entries(store.data.users)
      .filter(([, u]) => u.points > 0)
      .sort((a, b) => b[1].points - a[1].points)
      .slice(0, 5);
    if (!best.length) return send('لا توجد نقاط بعد.');
    const info = await call(api, 'getUserInfo', best.map(([id]) => id)).catch(() => ({}));
    send('🏆 المتصدرون\n' + best.map(([id, u], i) => `${i + 1}. ${info?.[id]?.name || id} — ${u.points}`).join('\n'));
  },
};
