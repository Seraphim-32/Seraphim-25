'use strict';
const { RateLimiter } = require('../core/queue');
const { ROLES } = require('./registry');
const { call } = require('../messenger/adapter');

const LINK = /(https?:\/\/|www\.|m\.me\/|fb\.me\/|t\.me\/|chat\.whatsapp\.com)/i;
const MAX_WARNINGS = 3;

function createProtection({ store, permissions }) {
  const flood = new RateLimiter(7, 10_000);
  const notice = new RateLimiter(1, 15_000);

  // Returns the warning count, and removes the member at the limit.
  async function warn(api, threadID, userID, reason, send) {
    const thread = store.thread(threadID);
    const count = (thread.warnings[userID] || 0) + 1;
    thread.warnings[userID] = count;
    store.save();
    if (count < MAX_WARNINGS) {
      await send(`⚠️ تحذير ${count}/${MAX_WARNINGS}: ${reason}`);
      return count;
    }
    try {
      await call(api, 'removeUserFromGroup', userID, threadID);
      delete thread.warnings[userID];
      store.save();
      await send(`🚫 تم إخراج العضو بعد ${MAX_WARNINGS} تحذيرات.`);
    } catch {
      await send('تعذر إخراج العضو. اجعل البوت مشرفاً في المجموعة.');
    }
    return count;
  }

  // True means the message was blocked and must not be processed further.
  async function inspect(api, event, send) {
    if (!event.isGroup) return false;
    const { threadID, senderID } = event;
    const thread = store.thread(threadID);
    const spam = thread.antiSpam && !flood.allow(`${threadID}:${senderID}`);
    const link = thread.antiLink && LINK.test(event.body || '');
    if (!spam && !link) return false;
    if ((await permissions.roleOf(api, senderID, threadID, true)) > ROLES.MEMBER) return false;
    if (notice.allow(`${threadID}:${senderID}`)) {
      await warn(api, threadID, senderID, spam ? 'إرسال رسائل متكررة' : 'الروابط ممنوعة', send);
    }
    return true;
  }

  return { inspect, warn };
}

module.exports = { createProtection, LINK };
