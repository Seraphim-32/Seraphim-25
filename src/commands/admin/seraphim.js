'use strict';
const { ROLES } = require('../../bot/registry');

const ACTIVITIES = [
  '🎯 تحدي: اكتب اسم دولة تبدأ بآخر حرف من اسمك.',
  '❓ سؤال للجميع: ما أجمل مدينة زرتها؟',
  '🤔 لو خيروك: السفر إلى الماضي أم إلى المستقبل؟',
  '🧩 لغز: له أسنان ولا يعض، ما هو؟',
  '🎵 شاركونا أغنية لا تملون من سماعها.',
  '🍽️ ما هي أكلتك المفضلة؟',
  '⚡ أسرع واحد: اكتبوا ثلاث فواكه تبدأ بحرف الميم.',
  '📚 أعطونا حكمة أو مثلاً تحبونه.',
  '⚽ من هو أفضل لاعب في نظرك ولماذا؟',
  '😄 احكوا موقفاً طريفاً وقع لكم.',
];

module.exports = {
  name: 'seraphim',
  description: 'تشغيل الفعاليات، ووضع المشرفين فقط',
  usage: 'seraphim go | stop | open | close',
  role: ROLES.BOT_ADMIN,
  cooldown: 3,
  async run({ event, args, store, send, config }) {
    const action = (args[0] || '').toLowerCase();

    if (action === 'open' || action === 'close') {
      store.data.adminsOnly = action === 'close';
      store.save();
      return send(action === 'close' ? '🔒 البوت يرد على المشرفين فقط.' : '🔓 البوت يرد على الجميع.');
    }
    if (action !== 'go' && action !== 'stop') return send(`الاستعمال: ${config.prefix}${this.usage}`);
    if (!event.isGroup) return send('هذا الأمر للمجموعات فقط.');

    // welcome يتحكم برسالتي الترحيب والمغادرة
    store.thread(event.threadID).welcome = action === 'go';
    store.save();
    if (action === 'stop') return send('⏹️ توقفت الفعاليات ورسائل الترحيب والمغادرة.');
    return send(ACTIVITIES[Math.floor(Math.random() * ACTIVITIES.length)]);
  },
};
