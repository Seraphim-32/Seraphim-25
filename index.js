'use strict';
// بعض الاستضافات تقدم Node.js قديماً فقط: نشغل الملف بالنسخة التي ثبتها npm
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 12)) {
  const bin = require('node:path').join(__dirname, 'node_modules', '.bin', 'node');
  if (!require('node:fs').existsSync(bin)) {
    console.error('Node.js ' + process.version + ' قديم، ولم تثبت النسخة 22. نفذ npm install ثم أعد التشغيل.');
    process.exit(1);
  }
  const runtime = require('node:child_process').spawn(bin, [__filename, ...process.argv.slice(2)], { stdio: 'inherit' });
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => runtime.kill(signal));
  runtime.on('error', (error) => { console.error(error.message); process.exit(1); });
  runtime.on('exit', (code) => process.exit(code ?? 1));
  return;
}

// Supervisor: runs the bot as a child process and restarts it after a crash.
const { fork } = require('node:child_process');
const path = require('node:path');

require('./src/config').loadEnv();
const MEMORY_MB = Number(process.env.MAX_MEMORY_MB) || 256;
let child = null;
let stopping = false;
let delay = 2000;

function start() {
  const startedAt = Date.now();
  child = fork(path.join(__dirname, 'src', 'app.js'), [], {
    execArgv: [`--max-old-space-size=${MEMORY_MB}`],
  });
  child.on('exit', (code, signal) => {
    if (stopping) return process.exit(0);
    if (Date.now() - startedAt > 60_000) delay = 2000;
    console.error(`[supervisor] exit code=${code} signal=${signal}; restart in ${delay / 1000}s`);
    setTimeout(start, delay);
    delay = Math.min(delay * 2, 60_000);
  });
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    stopping = true;
    if (child && child.exitCode === null && child.signalCode === null) {
      child.kill(signal);
      setTimeout(() => process.exit(0), 5000).unref();
    } else process.exit(0);
  });
}

start();
