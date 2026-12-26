'use strict';
const normalize = (text) => String(text).trim().toLowerCase().replace(/\s+/g, ' ');

function createAutoReply(store) {
  return {
    list: () => store.data.replies,
    add(trigger, response) {
      const key = normalize(trigger || '');
      const value = String(response || '').trim();
      if (!key || !value) throw new Error('الكلمة والرد مطلوبان');
      if (key.length > 200 || value.length > 1000) throw new Error('النص طويل جداً');
      const found = store.data.replies.find((r) => r.trigger === key);
      if (found) found.response = value;
      else if (store.data.replies.length >= 200) throw new Error('بلغت الحد الأقصى (200)');
      else store.data.replies.push({ trigger: key, response: value });
      store.save();
    },
    remove(trigger) {
      const before = store.data.replies.length;
      store.data.replies = store.data.replies.filter((r) => r.trigger !== normalize(trigger || ''));
      store.save();
      return before !== store.data.replies.length;
    },
    match: (text) => store.data.replies.find((r) => r.trigger === normalize(text))?.response,
  };
}

module.exports = { createAutoReply };
