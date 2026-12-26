'use strict';
// Sessions (AppState) are stored encrypted with AES-256-GCM. Passwords are never stored.
const crypto = require('node:crypto');

class Accounts {
  constructor(store, secret) {
    this.store = store;
    this.key = crypto.scryptSync(secret, 'seraphim-sessions', 32);
  }

  encrypt(value) {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.key, iv);
    const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
    return [iv, cipher.getAuthTag(), body].map((b) => b.toString('base64')).join('.');
  }

  decrypt(text) {
    const [iv, tag, body] = text.split('.').map((p) => Buffer.from(p, 'base64'));
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.key, iv);
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(body), decipher.final()]).toString('utf8'));
  }

  list() {
    const { accounts, activeAccount } = this.store.data;
    return accounts.map(({ id, label, added }) => ({ id, label, added, active: id === activeAccount }));
  }

  add(label, appState) {
    const valid = Array.isArray(appState) && appState.length > 0 &&
      appState.every((c) => c && typeof (c.key || c.name) === 'string' && typeof c.value === 'string');
    if (!valid) throw new Error('AppState يجب أن يكون مصفوفة cookies بصيغة JSON');
    const account = {
      id: crypto.randomUUID(),
      label: String(label || 'account').slice(0, 40),
      added: new Date().toISOString(),
      session: this.encrypt(appState),
    };
    this.store.data.accounts.push(account);
    this.store.data.activeAccount ||= account.id;
    this.store.flush();
    return account.id;
  }

  activate(id) {
    if (!this.store.data.accounts.some((a) => a.id === id)) throw new Error('الحساب غير موجود');
    this.store.data.activeAccount = id;
    this.store.flush();
  }

  remove(id) {
    const data = this.store.data;
    data.accounts = data.accounts.filter((a) => a.id !== id);
    if (data.activeAccount === id) data.activeAccount = data.accounts[0]?.id || null;
    this.store.flush();
  }

  activeSession() {
    const account = this.store.data.accounts.find((a) => a.id === this.store.data.activeAccount);
    return account ? { id: account.id, appState: this.decrypt(account.session) } : null;
  }

  updateSession(id, appState) {
    const account = this.store.data.accounts.find((a) => a.id === id);
    if (!account) return;
    account.session = this.encrypt(appState);
    this.store.save();
  }
}

module.exports = { Accounts };
