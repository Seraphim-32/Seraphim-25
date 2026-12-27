'use strict';
const burial = require('../../bot/burial');
const { ROLES } = require('../../bot/registry');

module.exports = {
  name: 'burial',
  description: 'قائمة الإضافة التلقائية عند مغادرة عضو',
  usage: 'burial ID | remove ID | list | confirm | stop',
  async run({ event, args, role, store, send, config }) {
    const [action = '', value = ''] = args.map((a) => a.toLowerCase());
    const me = event.senderID;

    // متاحان لصاحب الحساب نفسه، حتى في الخاص
    if (action === 'confirm') {
      return send(burial.confirm(store, me) ? '✅ تمت موافقتك على الإضافة التلقائية.' : 'حسابك غير مسجل في أي قائمة.');
    }
    if (action === 'stop') {
      return send(burial.withdraw(store, me) ? '✅ حُذف حسابك من كل القوائم.' : 'حسابك غير مسجل في أي قائمة.');
    }

    if (role < ROLES.BOT_ADMIN) return send('⛔ لا تملك صلاحية هذا الأمر.');
    if (!event.isGroup) return send('هذا الأمر للمجموعات فقط.');

    if (action === 'list') {
      const rows = burial.entries(store, event.threadID).map(([id, ok]) => `${ok ? '✅' : '⏳ بانتظار الموافقة'} ${id}`);
      return send(rows.length ? rows.join('\n') : 'القائمة فارغة.');
    }
    if (action === 'remove') {
      return send(burial.remove(store, event.threadID, value) ? '✅ تم الحذف.' : 'هذا المعرّف غير موجود في القائمة.');
    }
    if (!/^\d{6,20}$/.test(action)) return send(`الاستعمال: ${config.prefix}${this.usage}`);

    const result = burial.add(store, event.threadID, action);
    if (result === 'duplicate') return send('هذا الحساب موجود مسبقاً.');
    if (result === 'full') return send(`القائمة ممتلئة (${burial.MAX_PER_GROUP}).`);
    // المشرف الذي يسجل حسابه بنفسه موافق ضمناً
    if (action === me) {
      burial.confirm(store, me);
      return send('✅ تمت إضافة حسابك.');
    }
    send(`✅ تمت الإضافة، بانتظار الموافقة.\nيرسل صاحب الحساب للبوت: ${config.prefix}burial confirm`);
  },
};
