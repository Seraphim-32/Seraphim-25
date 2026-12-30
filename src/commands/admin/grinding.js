'use strict';
// رسالة مجدولة بحدود ثابتة: 10 رسائل كحد أقصى، فاصل 15 ثانية على الأقل،
// وتتوقف عند أول خطأ إرسال أو بعد 16 دقيقة دون تفاعل. لا تُستأنف بعد إعادة التشغيل.
const { call } = require('../../messenger/adapter');
const { ROLES } = require('../../bot/registry');
const activity = require('../../bot/activity');

const MAX_MESSAGES = 10;
const MIN_MS = 15_000;
const MAX_MS = 24 * 60 * 60 * 1000;
const INACTIVITY_MS = 16 * 60 * 1000;
const MAX_TEXT = 2000;
const MINUTE_UNITS = ['د', 'دقيقه', 'دقائق', 'm', 'min'];

const jobs = new Map(); // threadID -> { timer, sent, lastHuman }

const normalize = (value) => String(value || '')
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/[أإآ]/g, 'ا')
  .toLowerCase()
  .trim();

function stop(threadID) {
  const job = jobs.get(threadID);
  if (!job) return false;
  clearTimeout(job.timer);
  jobs.delete(threadID);
  return true;
}

activity.on(({ event }) => {
  const job = jobs.get(event.threadID);
  if (job) job.lastHuman = Date.now();
});

function start(api, store, threadID, text, intervalMs) {
  const job = { sent: 0, lastHuman: Date.now() };
  jobs.set(threadID, job);
  const say = (body) => call(api, 'sendMessage', { body }, threadID);
  const end = (notice) => {
    stop(threadID);
    say(notice).catch(() => {});
  };

  const tick = async () => {
    if (jobs.get(threadID) !== job) return;
    if (store.data.disabled.includes('grinding')) return stop(threadID);
    if (Date.now() - job.lastHuman >= INACTIVITY_MS) return end('⏹️ توقف GRINDING لغياب التفاعل.');
    try {
      await say(text);
    } catch {
      return stop(threadID); // أي قيد أو خطأ في الإرسال يوقف التكرار
    }
    if (jobs.get(threadID) !== job) return; // أُوقف أثناء الإرسال
    if (++job.sent >= MAX_MESSAGES) return end(`✅ انتهى GRINDING بعد ${MAX_MESSAGES} رسائل.`);
    job.timer = setTimeout(tick, intervalMs);
  };
  job.timer = setTimeout(tick, intervalMs);
}

module.exports = {
  name: 'grinding',
  aliases: ['grind', 'قريندينغ'],
  description: `رسالة مجدولة، بحد أقصى ${MAX_MESSAGES} مرات`,
  usage: 'grinding الرسالة 20ث | 1د | off',
  role: ROLES.BOT_ADMIN,
  groupOnly: true,
  async run({ api, event, args, rest, store, send, config }) {
    const threadID = event.threadID;
    if (args.length === 1 && ['off', 'ايقاف', 'وقف'].includes(normalize(args[0]))) {
      return send(stop(threadID) ? '🛑 تم إيقاف GRINDING في هذه المجموعة.' : 'ℹ️ لا يوجد تكرار يعمل حالياً.');
    }

    const token = args[args.length - 1] || '';
    const match = normalize(token).match(/^(\d+)(ث|ثانيه|ثواني|د|دقيقه|دقائق|s|sec|m|min)$/);
    if (!match) {
      const p = config.prefix;
      return send(
        `طريقة الاستخدام:\n${p}grinding اهلا بالجميع 20ث\n${p}grinding صباح الخير 1د\n\n` +
        `للإيقاف: ${p}grinding off\nالفاصل من 15 ثانية إلى 24 ساعة، وبحد أقصى ${MAX_MESSAGES} رسائل.`
      );
    }

    const text = rest.slice(0, -token.length).trim().slice(0, MAX_TEXT);
    if (!text) return send(`❗ اكتب الرسالة قبل الوقت، مثال: ${config.prefix}grinding اهلا 20ث`);
    const intervalMs = Number(match[1]) * (MINUTE_UNITS.includes(match[2]) ? 60_000 : 1000);
    if (intervalMs < MIN_MS || intervalMs > MAX_MS) return send('⏱️ الفاصل يجب أن يكون بين 15 ثانية و24 ساعة.');
    if (jobs.has(threadID)) return send(`⚠️ يوجد تكرار يعمل بالفعل. أرسل ${config.prefix}grinding off أولاً.`);

    start(api, store, threadID, text, intervalMs);
    return send(
      `✅ تم تشغيل GRINDING.\n💬 الرسالة: ${text}\n⏱️ الفاصل: ${token}\n` +
      `🔒 بحد أقصى ${MAX_MESSAGES} رسائل\n🛑 للإيقاف: ${config.prefix}grinding off`
    );
  },
};

module.exports._internals = { jobs };
