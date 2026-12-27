'use strict';
// قائمة الإضافة التلقائية. القاعدة: لا يضاف حساب دون موافقة صاحبه، ومن يغادر لا يعاد.
const { call } = require('../messenger/adapter');

const MAX_PER_GROUP = 10;
const RETRY_GAP_MS = 60_000;
const lastTry = new Map();

// { threadID: { userID: approved } } — محفوظة في data/db.json
const lists = (store) => (store.data.burial ||= {});

function add(store, threadID, id) {
  const list = (lists(store)[threadID] ||= {});
  if (Object.hasOwn(list, id)) return 'duplicate';
  if (Object.keys(list).length >= MAX_PER_GROUP) return 'full';
  list[id] = false;
  store.flush();
  return 'added';
}

function remove(store, threadID, id) {
  const list = lists(store)[threadID];
  if (!list || !Object.hasOwn(list, id)) return false;
  delete list[id];
  if (!Object.keys(list).length) delete lists(store)[threadID];
  store.flush();
  return true;
}

// صاحب الحساب يوافق على كل القوائم التي سجل فيها
function confirm(store, id) {
  const found = Object.values(lists(store)).filter((list) => Object.hasOwn(list, id));
  for (const list of found) list[id] = true;
  if (found.length) store.flush();
  return found.length;
}

function withdraw(store, id) {
  return Object.keys(lists(store)).filter((threadID) => remove(store, threadID, id)).length;
}

const entries = (store, threadID) => Object.entries(lists(store)[threadID] || {});

// لا ينتظر الشبكة: يختار الحسابات ويطلق طلبات الإضافة ثم يعود فوراً
function onLeave({ api, store, logger, threadID, leftID, now = Date.now() }) {
  if (!leftID) return [];
  remove(store, threadID, leftID);
  const targets = entries(store, threadID)
    .filter(([id, approved]) => approved && now - (lastTry.get(`${threadID}:${id}`) || 0) >= RETRY_GAP_MS)
    .map(([id]) => id);
  return targets.map((id) => {
    lastTry.set(`${threadID}:${id}`, now);
    if (lastTry.size > 2000) lastTry.delete(lastTry.keys().next().value);
    return call(api, 'addUserToGroup', id, threadID)
      .catch((error) => logger.warn(`burial: تعذرت إضافة ${id}: ${error.message}`));
  });
}

module.exports = { add, remove, confirm, withdraw, entries, onLeave, MAX_PER_GROUP };
