'use strict';
const { randomInt } = require('node:crypto');
const games = new Map();

module.exports = {
  name: 'guess',
  aliases: ['خمن'],
  description: 'خمّن الرقم من 1 إلى 100 (7 محاولات)',
  usage: 'guess رقم',
  cooldown: 1,
  async run({ event, args, store, send }) {
    const n = Number(args[0]);
    if (!Number.isInteger(n) || n < 1 || n > 100) return send('أرسل رقماً من 1 إلى 100.');
    const key = `${event.threadID}:${event.senderID}`;
    const game = games.get(key) || { secret: randomInt(1, 101), tries: 0 };
    game.tries++;
    games.set(key, game);
    if (games.size > 1000) games.delete(games.keys().next().value);
    if (n === game.secret) {
      games.delete(key);
      store.user(event.senderID).points += 3;
      store.save();
      return send(`🎯 صحيح في ${game.tries} محاولات! +3`);
    }
    if (game.tries >= 7) {
      games.delete(key);
      return send(`انتهت المحاولات. الرقم كان ${game.secret}.`);
    }
    send(`${n < game.secret ? '⬆️ أكبر' : '⬇️ أصغر'} — بقي ${7 - game.tries}`);
  },
};
