'use strict';
module.exports = {
  name: 'ping',
  description: 'فحص البوت والذاكرة',
  usage: 'ping',
  async run({ send }) {
    const mb = Math.round(process.memoryUsage().rss / 1048576);
    send(`🏓 يعمل\nمدة التشغيل: ${Math.floor(process.uptime() / 60)} دقيقة\nالذاكرة: ${mb} MB`);
  },
};
