'use strict';
const { randomInt } = require('node:crypto');
const MOVES = ['حجرة', 'ورقة', 'مقص'];

module.exports = {
  name: 'rps',
  aliases: ['لعبة'],
  description: 'حجرة ورقة مقص',
  usage: 'rps حجرة|ورقة|مقص',
  cooldown: 5,
  async run({ event, args, store, send }) {
    const mine = MOVES.indexOf(args[0]);
    if (mine < 0) return send(`اختر: ${MOVES.join(' / ')}`);
    const bot = randomInt(3);
    const result = (mine - bot + 3) % 3; // 0 draw, 1 win, 2 loss
    if (result === 1) store.user(event.senderID).points++;
    store.save();
    send(`اختياري: ${MOVES[bot]}\n${['تعادل 🤝', 'فزت! +1 🏆', 'خسرت 😈'][result]}`);
  },
};
