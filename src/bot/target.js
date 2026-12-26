'use strict';
// The member a command points at: replied-to message, mention, or numeric id.
function target({ event, args }) {
  if (event.messageReply?.senderID) return String(event.messageReply.senderID);
  const mentioned = Object.keys(event.mentions || {})[0];
  if (mentioned) return mentioned;
  return args.find((a) => /^\d{6,}$/.test(a)) || null;
}

module.exports = { target };
