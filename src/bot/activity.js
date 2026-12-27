'use strict';
// نقطة واحدة يُبلَّغ منها عن كل رسالة بشرية، حتى تراقبها أوامر مثل grinding.
const listeners = new Set();

function on(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify(payload) {
  for (const fn of listeners) {
    try { fn(payload); } catch { /* مستمع واحد لا يوقف البقية */ }
  }
}

module.exports = { on, notify };
