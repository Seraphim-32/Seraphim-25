'use strict';
const LABELS = { general: '🔹 عام', group: '🔷 المجموعة', protection: '🔺 الحماية', games: '🎮 الألعاب', ai: '🧠 الذكاء', admin: '👑 الإدارة' };

module.exports = {
  name: 'help',
  aliases: ['اوامر', 'menu'],
  description: 'قائمة الأوامر أو شرح أمر',
  usage: 'help [اسم الأمر]',
  async run({ args, registry, store, config, send, role }) {
    const p = config.prefix;
    if (args[0]) {
      const c = registry.find(args[0].toLowerCase());
      if (!c) return send('لا يوجد أمر بهذا الاسم.');
      return send(`⚜️ ${c.name}\n${c.description}\nالاستخدام: ${p}${c.usage}`);
    }
    const groups = {};
    for (const c of registry.commands.values()) {
      if (c.role > role || store.data.disabled.includes(c.name)) continue;
      (groups[c.category] ||= []).push(`${p}${c.name} — ${c.description}`);
    }
    const body = Object.entries(groups).map(([k, v]) => `${LABELS[k] || k}\n${v.join('\n')}`).join('\n\n');
    send(`⚜️ SERAPHIM ⚜️\n\n${body}\n\nللتفاصيل: ${p}help اسم_الأمر`);
  },
};
