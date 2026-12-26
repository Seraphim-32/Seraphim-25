'use strict';

// الملف الوحيد الذي يلمس fca-nx. الدوال المستعملة راجعتها في كود الإصدار 8.0.0:
// login و listenMqtt و sendMessage و getAppState و enableAutoSaveAppState
const fs = require('node:fs');

const LOGIN_OPTIONS = Object.freeze({
  selfListen: false,
  listenEvents: false,
  autoReconnect: true,
  autoMarkRead: false,
  online: false,
});
const NETWORK_ERRORS = /ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|socket hang up|timeout/i;

function readAppState({ appStatePath, env }) {
  const fromFile = fs.existsSync(appStatePath);
  const raw = fromFile ? fs.readFileSync(appStatePath, 'utf8') : env.APPSTATE;
  if (!raw) throw new Error(`لا توجد جلسة: ضع ملف ${appStatePath} أو متغير APPSTATE`);
  let state;
  try {
    state = JSON.parse(raw);
  } catch {
    // لا نطبع محتوى الملف أبداً لأنه يحوي الكوكيز
    throw new Error('appstate ليس JSON صالحاً');
  }
  if (!Array.isArray(state) || !state.length) throw new Error('appstate يجب أن يكون مصفوفة كوكيز');
  return state;
}

function normalize(event) {
  if (event?.type !== 'message' && event?.type !== 'message_reply') return null;
  const { messageID, threadID, senderID, body, isGroup } = event;
  if (!threadID || !senderID || typeof body !== 'string') return null;
  return { messageID, threadID: String(threadID), senderID: String(senderID), body, isGroup: !!isGroup };
}

function createFcaTransport({
  logger,
  appStatePath,
  env = process.env,
  login = (...args) => require('fca-nx').login(...args),
  retryDelays = [5000, 30000, 120000],
  typingMs = 1500,
}) {
  let api = null;
  let listener = null;
  let disableAutoSave = null;

  async function connect(appState) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await login({ appState }, { ...LOGIN_OPTIONS });
      } catch (error) {
        const message = error?.message ?? error?.error ?? String(error);
        // نعيد المحاولة لأخطاء الشبكة فقط: تكرار الدخول المرفوض يعرض الحساب للحظر
        if (attempt >= retryDelays.length || !NETWORK_ERRORS.test(message)) throw new Error(message);
        logger.warn(`خطأ شبكة، إعادة المحاولة بعد ${retryDelays[attempt] / 1000}ث`);
        await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
      }
    }
  }

  // مؤشر "يكتب..." كمالي: فشله لا يمنع إرسال الرد
  function typing(on, threadID) {
    if (typeof api.sendTypingIndicatorV2 !== 'function') return;
    try {
      Promise.resolve(api.sendTypingIndicatorV2(on, threadID)).catch(() => {});
    } catch (error) {
      logger.warn('تعذر إظهار مؤشر الكتابة:', error.message);
    }
  }

  async function stop() {
    disableAutoSave?.();
    disableAutoSave = null;
    const current = listener;
    listener = null;
    if (current) await new Promise((resolve) => current.stopListening(resolve));
  }

  return {
    async start(onMessage, onFatal = () => {}) {
      api = await connect(readAppState({ appStatePath, env }));
      disableAutoSave = api.enableAutoSaveAppState({ filePath: appStatePath });
      listener = api.listenMqtt((error, event) => {
        if (error) {
          // fca-nx تمرر حالة الجلسة في معامل الخطأ
          logger.error('الاستماع:', error.type ?? '', error.reason ?? '', error.error ?? error.message ?? '');
          if (error.type === 'account_inactive') onFatal(error.reason);
          return;
        }
        const message = normalize(event);
        if (message) onMessage(message);
      });
    },
    async send(threadID, text) {
      if (!api) throw new Error('لم يتم تسجيل الدخول بعد');
      // دون callback حتى يرجع Promise
      typing(true, threadID);
      try {
        await new Promise((resolve) => setTimeout(resolve, typingMs));
        await api.sendMessage(text, threadID);
      } finally {
        typing(false, threadID);
      }
    },
    stop,
  };
}

module.exports = { createFcaTransport, normalize, readAppState };
