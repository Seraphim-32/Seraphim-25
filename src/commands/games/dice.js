'use strict';
const { randomInt } = require('node:crypto');

module.exports = {
  name: 'dice',
  aliases: ['نرد'],
  description: 'ارمِ النرد (6 تمنحك نقطة)',
  usage: 'dice',
  cooldown: 10,
  async run({ event, store, send }) {
    const n = randomInt(1, 7);
    if (n === 6) store.user(event.senderID).points++;
    store.save();
    send(`🎲 ${n}${n === 6 ? ' — ربحت نقطة!' : ''}`);
  },
};
