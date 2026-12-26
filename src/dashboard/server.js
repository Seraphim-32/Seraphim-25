'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { RateLimiter } = require('../core/queue');

const PUBLIC = path.join(__dirname, '..', '..', 'public');
const FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css'],
  '/app.js': ['app.js', 'text/javascript'],
  '/angel.png': ['angel.png', 'image/png'],
};
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Cache-Control': 'no-store',
};
const SESSION_MS = 8 * 60 * 60 * 1000;
const digest = (v) => crypto.createHash('sha256').update(String(v)).digest();
const equal = (a, b) => crypto.timingSafeEqual(digest(a), digest(b));

function createDashboard({ config, store, logger, accounts, connection, router }) {
  const sessions = new Map();
  const attempts = new RateLimiter(5, 10 * 60_000);

  function reply(res, status, body, headers = {}) {
    res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', ...headers });
    res.end(JSON.stringify(body));
  }

  async function readJson(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 200_000) throw new Error('الطلب كبير جداً');
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
  }

  const token = (req) => /(?:^|;\s*)sid=([a-f0-9]{64})/.exec(req.headers.cookie || '')?.[1];
  const loggedIn = (req) => (sessions.get(token(req)) || 0) > Date.now();
  const cookie = (value, age) =>
    `sid=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${age}${config.secureCookie ? '; Secure' : ''}`;

  function overview() {
    const threads = Object.keys(store.data.threads);
    return {
      ...connection.status(),
      processUptime: Math.floor(process.uptime()),
      memory: Math.round(process.memoryUsage().rss / 1048576),
      groups: threads.length,
      users: Object.keys(store.data.users).length,
      developer: { name: config.developer, prefix: config.prefix, ids: config.developerIds, admins: config.adminIds.length + store.data.admins.length, ai: Boolean(config.ai.key) },
      commands: [...router.registry.commands.values()].map((c) => ({
        name: c.name, category: c.category, description: c.description, enabled: !store.data.disabled.includes(c.name),
      })),
      admins: store.data.admins,
      replies: router.autoReply.list(),
      accounts: accounts.list(),
      logs: logger.recent().slice(0, 80),
    };
  }

  const actions = {
    'command.toggle': ({ name }) => {
      if (!router.registry.commands.has(name) || name === 'help') throw new Error('أمر غير قابل للتعديل');
      const list = store.data.disabled;
      const index = list.indexOf(name);
      if (index >= 0) list.splice(index, 1);
      else list.push(name);
      store.save();
    },
    'admin.add': ({ id }) => {
      const value = String(id || '').trim();
      if (!/^\d{5,20}$/.test(value)) throw new Error('المعرّف يجب أن يكون أرقاماً فقط');
      if (!store.data.admins.includes(value)) store.data.admins.push(value);
      store.flush();
    },
    'admin.remove': ({ id }) => {
      store.data.admins = store.data.admins.filter((a) => a !== id);
      store.flush();
    },
    'reply.add': ({ trigger, response }) => router.autoReply.add(trigger, response),
    'reply.remove': ({ trigger }) => router.autoReply.remove(trigger),
    'account.add': async ({ label, appState }) => {
      accounts.add(label, JSON.parse(appState));
      if (connection.state === 'offline') connection.start();
    },
    'account.activate': ({ id }) => { accounts.activate(id); connection.start(); },
    'account.remove': ({ id }) => {
      const wasActive = accounts.list().some((a) => a.id === id && a.active);
      accounts.remove(id);
      if (wasActive) connection.start();
    },
    'bot.restart': () => { connection.start(); },
    'bot.stop': () => connection.stop(),
  };

  async function handle(req, res) {
    const url = req.url.split('?')[0];
    if (req.method === 'GET' && url === '/health') return reply(res, 200, { ok: true, state: connection.state });
    if (req.method === 'GET' && Object.hasOwn(FILES, url)) {
      const [file, type] = FILES[url];
      res.writeHead(200, { ...HEADERS, 'Content-Type': type });
      return res.end(fs.readFileSync(path.join(PUBLIC, file)));
    }
    // Custom header: a cross-site form cannot send it.
    if (req.method === 'POST' && req.headers['x-seraphim'] !== '1') return reply(res, 403, { error: 'forbidden' });

    if (req.method === 'POST' && url === '/api/login') {
      if (!attempts.allow(req.socket.remoteAddress)) return reply(res, 429, { error: 'محاولات كثيرة. انتظر 10 دقائق.' });
      const { user, password } = await readJson(req);
      const ok = equal(user, config.dashboardUser) & equal(password, config.dashboardPassword);
      if (!ok) {
        logger.warn('محاولة دخول فاشلة للوحة التحكم');
        return reply(res, 401, { error: 'بيانات الدخول غير صحيحة' });
      }
      for (const [key, expires] of sessions) if (expires < Date.now()) sessions.delete(key);
      const sid = crypto.randomBytes(32).toString('hex');
      sessions.set(sid, Date.now() + SESSION_MS);
      return reply(res, 200, { ok: true }, { 'Set-Cookie': cookie(sid, SESSION_MS / 1000) });
    }

    if (!loggedIn(req)) return reply(res, 401, { error: 'سجّل الدخول' });
    if (req.method === 'GET' && url === '/api/overview') return reply(res, 200, overview());
    if (req.method === 'POST' && url === '/api/logout') {
      sessions.delete(token(req));
      return reply(res, 200, { ok: true }, { 'Set-Cookie': cookie('', 0) });
    }
    if (req.method === 'POST' && url === '/api/action') {
      const { action, data = {} } = await readJson(req);
      if (!Object.hasOwn(actions, action)) return reply(res, 404, { error: 'إجراء غير معروف' });
      try {
        await actions[action](data);
      } catch (error) {
        // A JSON parse error message can quote the pasted session, so replace it.
        return reply(res, 400, { error: error instanceof SyntaxError ? 'JSON غير صالح' : error.message });
      }
      return reply(res, 200, { ok: true });
    }
    reply(res, 404, { error: 'not found' });
  }

  const server = http.createServer((req, res) => {
    handle(req, res).catch((error) => {
      logger.warn('dashboard:', error.name);
      if (!res.headersSent) reply(res, 400, { error: 'طلب غير صالح' });
    });
  });
  server.requestTimeout = 15_000;
  return server;
}

module.exports = { createDashboard };
