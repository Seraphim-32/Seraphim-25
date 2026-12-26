'use strict';
// The only file that knows about FCA-NX. If the library's interface differs, fix it here.
const REQUIRED = [
  'setOptions', 'listenMqtt', 'sendMessage', 'getCurrentUserID', 'getAppState',
  'getThreadInfo', 'getUserInfo', 'removeUserFromGroup', 'addUserToGroup',
  'setTitle', 'changeNickname', 'unsendMessage',
];

function resolveLogin() {
  const lib = require('fca-nx');
  const login = typeof lib === 'function' ? lib : lib.login || lib.default;
  if (typeof login !== 'function') throw new Error('fca-nx does not export a login function');
  return login;
}

// Works with both callback-style and promise-style functions.
function call(api, method, ...args) {
  return new Promise((resolve, reject) => {
    if (typeof api[method] !== 'function') return reject(new Error(`FCA-NX has no method: ${method}`));
    const timer = setTimeout(() => reject(new Error(`${method} timed out`)), 20_000);
    const done = (error, result) => {
      clearTimeout(timer);
      if (error) reject(error instanceof Error ? error : new Error(JSON.stringify(error)));
      else resolve(result);
    };
    try {
      const returned = api[method](...args, done);
      if (returned && typeof returned.then === 'function') returned.then((r) => done(null, r), done);
    } catch (error) {
      done(error);
    }
  });
}

function login(appState, loginFn = resolveLogin()) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('login timed out')), 90_000);
    const done = (error, api) => {
      clearTimeout(timer);
      if (error) return reject(error instanceof Error ? error : new Error(JSON.stringify(error)));
      try {
        api.setOptions({ listenEvents: true, selfListen: false });
        resolve(api);
      } catch (e) {
        reject(e);
      }
    };
    try {
      const returned = loginFn({ appState }, done);
      if (returned && typeof returned.then === 'function') returned.then((api) => api && done(null, api), done);
    } catch (error) {
      done(error);
    }
  });
}

module.exports = { login, call, resolveLogin, REQUIRED };
