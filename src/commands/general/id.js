'use strict';
module.exports = {
  name: 'id',
  aliases: ['ايدي'],
  description: 'معرّفك ومعرّف المحادثة',
  usage: 'id',
  async run({ event, send }) {
    send(`معرّفك: ${event.senderID}\nالمحادثة: ${event.threadID}`);
  },
};
