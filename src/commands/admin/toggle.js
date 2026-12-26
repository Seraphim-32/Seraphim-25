'use strict';
module.exports = {
  name: 'toggle',
  description: 'تعطيل أو تفعيل أمر',
  usage: 'toggle اسم_الأمر',
  role: 3,
  async run({ args, registry, store, send }) {
    const command = registry.find((args[0] || '').toLowerCase());
    if (!command || ['help', 'toggle'].includes(command.name)) return send('اختر أمراً قابلاً للتعطيل.');
    const list = store.data.disabled;
    const index = list.indexOf(command.name);
    if (index >= 0) list.splice(index, 1);
    else list.push(command.name);
    store.save();
    send(`${command.name}: ${index >= 0 ? 'مفعّل' : 'معطّل'}`);
  },
};
