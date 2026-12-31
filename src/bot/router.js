'use strict';
const { KeyedQueue, RateLimiter } = require('../core/queue');
const { call } = require('../messenger/adapter');
const { loadCommands, ROLES } = require('./registry');
const { createPermissions } = require('./permissions');
const { createProtection } = require('./protection');
const { createAutoReply } = require('./autoreply');
const { handleGroupEvent } = require('./groupEvents');
const { createCommandTease } = require('./command-tease');
const activity = require('./activity');

const SIGNATURE = '\n\n🪽 ─ SERAPHIM ─';
const SEEN_MAX = 2000;

function createRouter({ config, store, logger, sendGapMs = 600, defaultDelayMs = 3000, defaultAdminsOnly = true }) {
  const registry = loadCommands();
  const permissions = createPermissions(config, store);
  const protection = createProtection({ store, permissions });
  const autoReply = createAutoReply(store);
  const commandTease = createCommandTease(config.root);
  const cooldowns = new Map();
  const seen = new Set();
  const userLimit = new RateLimiter(8, 20_000);
  const onError = (e) => logger.error(e);
  const inbox = new KeyedQueue({ concurrency: 6, onError });
  const outbox = new KeyedQueue({ concurrency: 1, maxPending: 200, onError });

  function typing(api, on, threadID) {
    try {
      api.sendTypingIndicatorV2?.(on, threadID)?.catch?.((e) => logger.warn('typing:', e.message));
    } catch (error) {
      logger.warn('typing:', error.message);
    }
  }

  async function sendTo(api, threadID, text, replyTo, attachment) {
    const delay = store.data.replyDelayMs ?? defaultDelayMs;
    if (delay > 0) {
      typing(api, true, threadID);
      await new Promise((r) => setTimeout(r, delay));
      typing(api, false, threadID);
    }
    const queued = outbox.push('send', async () => {
      const message = { body: `${text || ''}${SIGNATURE}` };
      if (attachment) message.attachment = attachment;
      const args = [message, threadID];
      try {
        if (replyTo) {
          await new Promise((resolve, reject) => {
            api.sendMessage(...args, (e) => (e ? reject(e) : resolve()), replyTo);
          });
        } else await call(api, 'sendMessage', ...args);
      } catch (error) {
        if (attachment) logger.error('تعذر إرسال صورة Command Tease:', error);
        throw error;
      } finally {
        await new Promise((r) => setTimeout(r, sendGapMs));
      }
    });
    if (!queued) logger.warn('طابور الإرسال ممتلئ');
  }

  async function getSenderName(api, senderID) {
    try {
      const info = await call(api, 'getUserInfo', senderID);
      const profile = info?.[String(senderID)] || info?.[senderID] || info;
      const name = profile?.name || [profile?.firstName, profile?.lastName].filter(Boolean).join(' ');
      if (name) return String(name).replace(/[\r\n\t]/g, ' ').trim().slice(0, 24);
    } catch (error) {
      logger.warn('تعذر جلب اسم صاحب الأمر:', error.message);
    }
    return String(senderID).slice(0, 24);
  }

  async function interceptCommand(api, event, body, send) {
    const isDeveloper = config.developerIds.includes(String(event.senderID));
    const control = body.match(/^(?:[./!#-]?seraphim)\s+(off|on)$/i);
    if (control && isDeveloper) {
      store.data.commandTeaseEnabled = control[1].toLowerCase() === 'on';
      store.save();
      send(store.data.commandTeaseEnabled
        ? 'تم تفعيل نظام Command Tease.'
        : 'تم إيقاف نظام Command Tease. عادت الأوامر للعمل حسب الصلاحيات.');
      return true;
    }

    const isCommand = body.startsWith(config.prefix) && body.length > config.prefix.length;
    if (!isCommand || isDeveloper || store.data.commandTeaseEnabled === false) return false;
    if (!userLimit.allow(event.senderID)) return true;

    try {
      const name = await getSenderName(api, event.senderID);
      const image = await commandTease.render(name);
      send('', image);
    } catch (error) {
      logger.error('Command Tease:', error);
      send('تعذر تجهيز صورة الرد حالياً.');
    }
    return true;
  }

  async function runCommand(api, event, send) {
    const text = event.body.slice(config.prefix.length).trim();
    const [name = '', ...args] = text.split(/\s+/);
    const command = registry.find(name.toLowerCase());
    if (!command) return send(`أمر غير معروف. اكتب ${config.prefix}help`);
    if (store.data.disabled.includes(command.name)) return send('هذا الأمر معطّل حالياً.');
    if (command.groupOnly && !event.isGroup) return send('هذا الأمر للمجموعات فقط.');
    const role = await permissions.roleOf(api, event.senderID, event.threadID, event.isGroup);
    if (role < command.role) return send(`⛔ لا تملك صلاحية هذا الأمر.\nمعرّفك: ${event.senderID} | رتبتك: ${role} | المطلوب: ${command.role} | مطوّرون مسجّلون: ${config.developerIds.length}`);
    const key = `${command.name}:${event.senderID}`;
    if (role < ROLES.BOT_ADMIN && Date.now() < (cooldowns.get(key) || 0)) return;
    cooldowns.set(key, Date.now() + command.cooldown * 1000);
    if (cooldowns.size > 5000) cooldowns.delete(cooldowns.keys().next().value);
    try {
      await command.run({
        api, event, args, role, send, config, store, registry, permissions, protection, autoReply,
        rest: text.slice(name.length).trim(),
      });
    } catch (error) {
      logger.error(`الأمر ${command.name}:`, error);
      send('حدث خطأ أثناء تنفيذ الأمر. تم تسجيله.');
    }
  }

  async function process_(api, event) {
    const send = (message, attachment) => sendTo(api, event.threadID, message, event.messageID, attachment);
    if (event.type === 'event') {
      permissions.forget(event.threadID);
      return handleGroupEvent({ api, event, store, send: (m) => sendTo(api, event.threadID, m), logger });
    }
    activity.notify({ api, event, store });
    store.user(event.senderID).messages++;
    if (event.isGroup) store.thread(event.threadID);
    store.save();
    let body = (event.body || '').trim();
    if (/^\/seraphim(\s|$)/i.test(body)) body = config.prefix + body.slice(1);
    if (!body) return;
    event.body = body;

    // This developer-only switch and interceptor run before admins-only filtering.
    if (await interceptCommand(api, event, body, send)) return;

    if (store.data.adminsOnly ?? defaultAdminsOnly) {
      const command = body.startsWith(config.prefix) ? body.slice(config.prefix.length).trim() : '';
      const consent = /^burial\s+(confirm|stop)$/i.test(command);
      if (!consent && (await permissions.roleOf(api, event.senderID, event.threadID, false)) < ROLES.BOT_ADMIN) return;
    } else if (await protection.inspect(api, event, send)) return;

    if (body.startsWith(config.prefix) && body.length > config.prefix.length) {
      if (!userLimit.allow(event.senderID)) return;
      return runCommand(api, event, send);
    }
    if (event.isGroup && !store.thread(event.threadID).autoReply) return;
    const reply = autoReply.match(body);
    if (reply && userLimit.allow(event.senderID)) send(reply);
  }

  function handle(event, api) {
    if (!event || !['message', 'message_reply', 'event'].includes(event.type)) return;
    if (!event.threadID) return;
    const author = String(event.senderID || event.author || '');
    if (author === String(api.getCurrentUserID())) return;
    if (event.messageID) {
      const id = `${event.type}:${event.messageID}`;
      if (seen.has(id)) return;
      seen.add(id);
      if (seen.size > SEEN_MAX) seen.delete(seen.values().next().value);
    }
    const normalized = { ...event, threadID: String(event.threadID), senderID: author };
    if (!inbox.push(normalized.threadID, () => process_(api, normalized))) logger.warn('طابور الاستقبال ممتلئ');
  }

  return { handle, registry, autoReply, queues: { inbox, outbox } };
}

module.exports = { createRouter, SIGNATURE };
