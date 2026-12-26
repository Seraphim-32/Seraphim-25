'use strict';
const PRESETS = { فوري: 0, fast: 0, سريع: 500, عادي: 1500, normal: 1500, بطيء: 3000, slow: 3000 };
const MAX_SECONDS = 10;

module.exports = {
  name: 'speed',
  aliases: ['سرعة'],
  description: 'التحكم بسرعة رد البوت',
  usage: 'speed [فوري | سريع | عادي | بطيء | 0-10 ثوان]',
  role: 2,
  async run({ args, store, send }) {
    const value = (args[0] || '').toLowerCase();
    if (!value) {
      const now = store.data.replyDelayMs ?? 1500;
      return send(`⏱️ تأخير الرد الحالي: ${now / 1000} ثانية\nالخيارات: فوري، سريع، عادي، بطيء، أو عدد من 0 إلى ${MAX_SECONDS}`);
    }
    const seconds = Number(value);
    const ms = Object.hasOwn(PRESETS, value) ? PRESETS[value] : Math.round(seconds * 1000);
    if (!(ms >= 0 && ms <= MAX_SECONDS * 1000)) return send(`قيمة غير صالحة. اختر من 0 إلى ${MAX_SECONDS} ثوان.`);
    store.data.replyDelayMs = ms;
    store.save();
    send(ms ? `✅ سيظهر "يكتب..." لمدة ${ms / 1000} ثانية قبل الرد.` : '✅ الرد فوري دون مؤشر الكتابة.');
  },
};
