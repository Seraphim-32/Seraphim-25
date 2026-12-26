'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { Store } = require('../src/core/store');
const { createPermissions } = require('../src/bot/permissions');
const { createDashboard } = require('../src/dashboard/server');
const { ROLES } = require('../src/bot/registry');

test('إضافة وحذف مشرف من اللوحة يغير صلاحيته', async () => {
  const store = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'adm-')));
  const config = { developerIds: [], adminIds: [], dashboardUser: 'u', dashboardPassword: 'a-long-password' };
  const server = createDashboard({ config, store, logger: { warn() {} } });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const post = (url, body, cookie = '') => fetch(base + url, { method: 'POST', headers: { 'X-Seraphim': '1', cookie }, body: JSON.stringify(body) });
  try {
    const login = await post('/api/login', { user: 'u', password: 'a-long-password' });
    const cookie = login.headers.get('set-cookie').split(';')[0];
    const permissions = createPermissions(config, store);
    assert.equal((await post('/api/action', { action: 'admin.add', data: { id: 'abc' } }, cookie)).status, 400);
    assert.equal((await post('/api/action', { action: 'admin.add', data: { id: '12345678' } }, cookie)).status, 200);
    assert.equal(await permissions.roleOf(null, '12345678', '5', false), ROLES.BOT_ADMIN);
    await post('/api/action', { action: 'admin.remove', data: { id: '12345678' } }, cookie);
    assert.equal(await permissions.roleOf(null, '12345678', '5', false), ROLES.MEMBER);
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
