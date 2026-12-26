'use strict';
const adapter = require('./adapter');

const MIN_DELAY = 5000;
const MAX_DELAY = 5 * 60_000;
// نعيد المحاولة تلقائياً لأخطاء الشبكة فقط عند الدخول
const NETWORK = /ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|socket hang up|timed out|timeout/i;

class Connection {
  constructor({ accounts, logger, onEvent, login = adapter.login }) {
    Object.assign(this, { accounts, logger, onEvent, login });
    this.api = null;
    this.state = 'offline';
    this.since = null;
    this.delay = MIN_DELAY;
    this.generation = 0; // ignores callbacks from older connections
    this.timers = [];
    this.listener = null;
  }

  async start() {
    this.stop();
    const generation = this.generation;
    let session;
    try {
      session = this.accounts.activeSession();
    } catch {
      this.logger.error('تعذر فك تشفير الجلسة. هل تغيّر SESSION_SECRET؟ أضف الحساب من جديد.');
      return;
    }
    if (!session) {
      this.logger.warn('لا يوجد حساب. أضف AppState من لوحة التحكم.');
      return;
    }
    this.state = 'connecting';
    try {
      const api = await this.login(session.appState);
      if (generation !== this.generation) return;
      this.api = api;
      this.listener = api.listenMqtt((error, event) => {
        if (generation !== this.generation) return;
        if (error) return error.type === 'account_inactive' ? this.halt(error.reason) : this.retry(error);
        this.delay = MIN_DELAY;
        this.onEvent(event, api);
      });
      this.state = 'online';
      this.since = Date.now();
      this.logger.info('SERAPHIM متصل');
      this.every(30 * 60_000, () => this.accounts.updateSession(session.id, api.getAppState()));
    } catch (error) {
      if (generation !== this.generation) return;
      if (NETWORK.test(error?.message)) this.retry(error);
      else this.halt(error?.message || error);
    }
  }

  every(ms, task) {
    const timer = setInterval(() => {
      try { task(); } catch (error) { this.logger.warn('مهمة دورية فشلت:', error.message); }
    }, ms);
    timer.unref();
    this.timers.push(timer);
  }

  halt(reason) {
    this.stop();
    this.logger.error(`توقف الاتصال: ${reason}. راجع الحساب ثم أضف AppState جديداً من اللوحة.`);
  }

  retry(error) {
    this.logger.error('انقطع الاتصال:', error?.message || error);
    this.stop();
    const wait = this.delay;
    this.delay = Math.min(this.delay * 2, MAX_DELAY);
    this.state = 'reconnecting';
    this.logger.info(`إعادة المحاولة بعد ${wait / 1000} ثانية`);
    this.timers.push(setTimeout(() => this.start(), wait));
  }

  stop() {
    this.generation++;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    try {
      if (typeof this.listener === 'function') this.listener();
      else this.listener?.stopListening?.();
    } catch (error) {
      this.logger.warn('stopListening:', error.message);
    }
    this.listener = null;
    this.api = null;
    this.since = null;
    this.state = 'offline';
  }

  status() {
    return { state: this.state, uptime: this.since ? Math.floor((Date.now() - this.since) / 1000) : 0 };
  }
}

module.exports = { Connection };
