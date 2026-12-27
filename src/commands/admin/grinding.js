'use strict';
/**
 * SERAPHIM — /grinding — رسائل تلقائية مع نظام مراقبة ذكي
 * ✦ يتوقف مؤقتاً بعد 3 رسائل متتالية بدون رد بشري
 * ✦ يستأنف عند أول رسالة بشرية في المجموعة
 * ✦ يرسل رسالة وداع ويغادر بعد 16 دقيقة من الصمت
 */
const { call } = require('../../messenger/adapter');
const { ROLES } = require('../../bot/registry');
const activity = require('../../bot/activity');

const FAREWELL = 'فارقق 15 دقيقة في ¦ حہٰۣۧﹻۨ؍ۛتہٰۣۧشہٰٛ۬ﹻۨ؍ۛ🗞ﹻٰۛونہٰٛ۬يمہٰۣٱڪ ¦';
const DEFAULT_MESSAGE = '🌸 مرحباً!';
const MIN_SECONDS = 10;       // حد أدنى للأمان: أقل من ذلك يزيد خطر تقييد الحساب
const MAX_SECONDS = 3600;
const MAX_CONSECUTIVE = 3;
const SILENCE_MS = 16 * 60 * 1000;
const MAX_FAILS = 5;
const MAX_TEXT = 2000;

const timers = new Map();   // threadID -> Timeout
const state = new Map();    // threadID -> { consecutive, paused, lastHumanTs, fails }
let restored = false;

const rand = (a, b) => a + Math.random() * (b - a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const data = (store) => (store.data.grinding ||= {});

function stateOf(tid) {
  if (!state.has(tid)) state.set(tid, { consecutive: 0, paused: false, lastHumanTs: Date.now(), fails: 0 });
  return state.get(tid);
}

function stop(tid) {
  clearTimeout(timers.get(tid));
  timers.delete(tid);
}

function deactivate(store, tid) {
  stop(tid);
  state.delete(tid);
  const row = data(store)[tid];
  if (row) { row.active = false; store.save(); }
}

function schedule(api, store, tid) {
  stop(tid);
  const row = data(store)[tid];
  if (!row?.active || !row.message) return;
  if (stateOf(tid).paused) return;
  const ms = Math.round(rand(row.minSeconds, row.maxSeconds) * 1000);
  timers.set(tid, setTimeout(() => tick(api, store, tid).catch(() => {}), ms));
}

async function tick(api, store, tid) {
  timers.delete(tid);
  const row = data(store)[tid];
  if (!row?.active) return;
  const st = stateOf(tid);

  // 16 دقيقة بدون رد بشري: وداع ثم مغادرة
  if (Date.now() - st.lastHumanTs > SILENCE_MS) {
    try { await call(api, 'sendMessage', { body: FAREWELL }, tid); } catch { /* تجاهل */ }
    await sleep(2000);
    try { await call(api, 'removeUserFromGroup', String(api.getCurrentUserID()), tid); } catch { /* تجاهل */ }
    deactivate(store, tid);
    return;
  }

  // 3 رسائل متتالية بدون رد: توقف مؤقت حتى تصل رسالة بشرية
  if (st.consecutive >= MAX_CONSECUTIVE) { st.paused = true; return; }

  try {
    await call(api, 'sendMessage', { body: row.message }, tid);
    st.consecutive++;
    st.fails = 0;
  } catch {
    // إن كان البوت خارج المجموعة أو محظوراً فلا فائدة من التكرار للأبد
    if (++st.fails >= MAX_FAILS) return deactivate(store, tid);
  }
  schedule(api, store, tid);
}

function restoreAll(api, store) {
  if (restored) return;
  restored = true;
  for (const [tid, row] of Object.entries(data(store))) {
    if (row.active && row.message) {
      stateOf(tid);
      schedule(api, store, tid);
    }
  }
}

// كل رسالة بشرية تصفّر العدّاد وتستأنف الإرسال إن كان متوقفاً
activity.on(({ api, event, store }) => {
  restoreAll(api, store);
  const st = state.get(event.threadID);
  if (!st) return;
  st.consecutive = 0;
  st.lastHumanTs = Date.now();
  if (st.paused) {
    st.paused = false;
    schedule(api, store, event.threadID);
  }
});

// يفصل الرقمين الأخيرين (الحدّين) عن نص الرسالة مع الحفاظ على الأسطر
function parse(rest) {
  let text = rest.replace(/^on\b\s*/i, '');
  const nums = [];
  for (let i = 0; i < 2; i++) {
    const m = text.match(/(?:^|\s)(\d{1,5})\s*$/);
    if (!m) break;
    nums.unshift(parseInt(m[1], 10));
    text = text.slice(0, m.index).trimEnd();
  }
  return { text: text.trim(), nums };
}

module.exports = {
  name: 'grinding',
  aliases: ['grind'],
  description: 'رسائل تلقائية ذكية مع نظام مراقبة',
  usage: 'grinding [رسالة] [min] [max] | off | status',
  role: ROLES.BOT_ADMIN,
  groupOnly: true,
  async run({ api, event, args, rest, store, send }) {
    const tid = event.threadID;
    restoreAll(api, store);
    const sub = (args[0] || '').toLowerCase();
    const row = data(store)[tid];

    if (!sub || sub === 'status') {
      if (!row?.active) return send('💤 Grinding غير مفعّل في هذه المجموعة.');
      const st = stateOf(tid);
      return send(
        `🕊 Grinding — ${st.paused ? '⏸ متوقف مؤقتاً (ينتظر رداً)' : '▶️ نشط'}\n` +
        `📝 الرسالة: ${row.message}\n` +
        `⏱ كل: ${row.minSeconds}–${row.maxSeconds} ثانية\n` +
        `🔢 رسائل متتالية: ${st.consecutive}/${MAX_CONSECUTIVE}`
      );
    }

    if (sub === 'off' || sub === 'stop') {
      deactivate(store, tid);
      return send('✅ تم إيقاف Grinding.');
    }

    const { text, nums } = parse(rest);
    const message = (text || row?.message || DEFAULT_MESSAGE).slice(0, MAX_TEXT);
    const clamp = (n) => Math.min(MAX_SECONDS, Math.max(MIN_SECONDS, n));
    const minSeconds = clamp(nums[0] || 60);
    const maxSeconds = Math.max(clamp(nums[1] || minSeconds), minSeconds);

    data(store)[tid] = { active: true, message, minSeconds, maxSeconds };
    store.save();
    state.set(tid, { consecutive: 0, paused: false, lastHumanTs: Date.now(), fails: 0 });
    schedule(api, store, tid);

    const clamped = (nums[0] && nums[0] < MIN_SECONDS) || (nums[1] && nums[1] < MIN_SECONDS);
    send(
      `✅ تم تفعيل Grinding\n` +
      `📝 "${message}"\n` +
      `⏱ كل ${minSeconds}–${maxSeconds} ثانية` +
      `${clamped ? ` (الحد الأدنى ${MIN_SECONDS} ثوانٍ)` : ''}\n` +
      `🧠 يتوقف بعد ${MAX_CONSECUTIVE} رسائل بدون رد\n` +
      `⚠️ يغادر بعد 16 دقيقة صمت`
    );
  },
};

// للاختبارات فقط
module.exports._internals = { timers, state, parse, tick, schedule, FAREWELL };
