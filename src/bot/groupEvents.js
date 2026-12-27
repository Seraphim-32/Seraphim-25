'use strict';
const { call } = require('../messenger/adapter');
const burial = require('./burial');

async function handleGroupEvent({ api, event, store, send, logger }) {
  const thread = store.thread(event.threadID);
  const data = event.logMessageData || {};
  const me = String(api.getCurrentUserID());

  switch (event.logMessageType) {
    case 'log:subscribe': {
      const added = data.addedParticipants || [];
      if (added.some((p) => String(p.userFbId) === me)) {
        return send('🪽 وصل SERAPHIM. اكتب help مسبوقاً بالبادئة لعرض الأوامر.');
      }
      if (thread.welcome && added.length) {
        return send(`✨ أهلاً بـ ${added.map((p) => p.fullName).filter(Boolean).join('، ') || 'العضو الجديد'}`);
      }
      return;
    }
    case 'log:unsubscribe':
      if (String(data.leftParticipantFbId) !== me) {
        burial.onLeave({ api, store, logger, threadID: event.threadID, leftID: String(data.leftParticipantFbId || '') });
      }
      if (thread.welcome && String(data.leftParticipantFbId) !== me) return send('🕊️ غادرنا أحد الأعضاء.');
      return;
    case 'log:thread-name':
      // The bot's own restore is skipped by the router, so this cannot loop.
      if (thread.lockName && data.name !== thread.lockName) {
        try {
          await call(api, 'setTitle', thread.lockName, event.threadID);
          return send('🔒 اسم المجموعة مقفل، تمت استعادته.');
        } catch (error) {
          logger.warn('setTitle:', error.message);
        }
      }
  }
}

module.exports = { handleGroupEvent };
