'use strict';
const fs = require('node:fs');
const path = require('node:path');

const IMAGE = path.join(__dirname, '..', '..', '..', 'assets', 'ping.jpg');

function formatUptime(totalSeconds) {
  let seconds = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(seconds / 86400);
  seconds %= 86400;
  const hours = Math.floor(seconds / 3600);
  seconds %= 3600;
  const minutes = Math.floor(seconds / 60);
  seconds %= 60;

  const parts = [];
  if (days) parts.push(`${days} ${days === 1 ? 'day' : 'days'}`);
  if (hours) parts.push(`${hours} ${hours === 1 ? 'hour' : 'hours'}`);
  if (minutes) parts.push(`${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`);
  if (seconds || parts.length === 0) parts.push(`${seconds} ${seconds === 1 ? 'second' : 'seconds'}`);
  return parts.join(', ');
}

module.exports = {
  name: 'ping',
  description: 'Check connection, uptime, and memory usage',
  usage: 'ping',
  async run({ event, send }) {
    const receivedAt = Number(event.timestamp);
    const latency = Number.isFinite(receivedAt) && receivedAt > 0
      ? Math.max(0, Date.now() - receivedAt)
      : 0;
    const uptime = formatUptime(process.uptime());
    const mb = Math.round(process.memoryUsage().rss / 1048576);

    const image = fs.existsSync(IMAGE) ? fs.createReadStream(IMAGE) : undefined;
    await send(
      `╭─── ⚜︎ SERAPHIM SYSTEM
│
│ ✦ Pong! Connection is stable.
│
│ ⚡ Latency : ${latency} ms
│ ⏱ Uptime : ${uptime}
│ 🌐 Status : ONLINE
│ 💾 Memory : ${mb} MB
│
╰─── Developed by DOSK`,
      image
    );
  },
};
