'use strict';
const { ROLES } = require('./registry');
const { call } = require('../messenger/adapter');

const CACHE_MS = 60_000;

function createPermissions(config, store) {
  const cache = new Map();

  async function threadInfo(api, threadID) {
    const hit = cache.get(threadID);
    if (hit && Date.now() - hit.at < CACHE_MS) return hit.info;
    const info = await call(api, 'getThreadInfo', threadID);
    cache.set(threadID, { at: Date.now(), info });
    if (cache.size > 500) cache.delete(cache.keys().next().value);
    return info;
  }

  async function roleOf(api, userID, threadID, isGroup) {
    if (config.developerIds.includes(String(userID))) return ROLES.DEVELOPER;
    if (config.adminIds.includes(String(userID)) || store.data.admins.includes(userID)) return ROLES.BOT_ADMIN;
    if (!isGroup) return ROLES.MEMBER;
    const info = await threadInfo(api, threadID);
    const admins = (info?.adminIDs || []).map((a) => String(a?.id ?? a));
    return admins.includes(userID) ? ROLES.GROUP_ADMIN : ROLES.MEMBER;
  }

  return { roleOf, threadInfo, forget: (threadID) => cache.delete(threadID) };
}

module.exports = { createPermissions };
