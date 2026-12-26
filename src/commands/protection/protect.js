'use strict';
const FEATURES = { links: 'antiLink', spam: 'antiSpam', welcome: 'welcome', autoreply: 'autoReply' };

module.exports = {
  name: 'protect',
  aliases: ['حماية'],
  description: 'تشغيل أو إيقاف الحماية والترحيب',
  usage: 'protect links|spam|welcome|autoreply|name on|off',
  role: 1,
  groupOnly: true,
  async run({ api, event, args, store, permissions, send }) {
    const thread = store.thread(event.threadID);
    const [feature, value] = args.map((a) => a.toLowerCase());
    if (!['on', 'off'].includes(value) || (feature !== 'name' && !Object.hasOwn(FEATURES, feature))) {
      const lines = Object.entries(FEATURES).map(([k, v]) => `${k}: ${thread[v] ? 'on' : 'off'}`);
      return send(`🛡️ الحالة\n${lines.join('\n')}\nname: ${thread.lockName ? 'on' : 'off'}`);
    }
    if (feature === 'name') {
      permissions.forget(event.threadID);
      const info = value === 'on' ? await permissions.threadInfo(api, event.threadID) : null;
      if (value === 'on' && !info.threadName) return send('ضع اسماً للمجموعة أولاً.');
      thread.lockName = info?.threadName || null;
    } else thread[FEATURES[feature]] = value === 'on';
    store.save();
    send(`🛡️ ${feature}: ${value}`);
  },
};
