'use strict';
// song: مقطع 30 ثانية من iTunes Search API الرسمي (بدون مفتاح).
// المقطع تختاره Apple، وغالباً هو الجزء المعروف من الأغنية.
const { Readable } = require('node:stream');
const { ROLES } = require('../../bot/registry');

const SEARCH_URL = 'https://itunes.apple.com/search';
const COUNTRIES = ['US', 'FR']; // متجر ثانٍ إذا لم توجد الأغنية في الأول
const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const MAX_QUERY = 100;

async function search(query, fetchFn) {
  for (const country of COUNTRIES) {
    const url = `${SEARCH_URL}?${new URLSearchParams({ term: query, media: 'music', entity: 'song', limit: '5', country })}`;
    const response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!response.ok) throw new Error(`iTunes search: HTTP ${response.status}`);
    const { results = [] } = await response.json();
    const track = results.find((r) => r.previewUrl);
    if (track) return track;
  }
  return null;
}

async function download(previewUrl, fetchFn) {
  const url = new URL(previewUrl);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.apple.com')) throw new Error('رابط مقطع غير متوقع');
  const response = await fetchFn(url.href, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`preview: HTTP ${response.status}`);
  if (Number(response.headers.get('content-length')) > MAX_BYTES) throw new Error('المقطع كبير جداً');
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length || buffer.length > MAX_BYTES) throw new Error('حجم المقطع غير صالح');
  return buffer;
}

// fca-nx يقبل Stream فقط، ويأخذ اسم الملف ونوعه من path و contentType. لا نحفظ شيئاً على القرص.
function toAttachment(buffer) {
  const stream = Readable.from(buffer, { objectMode: false });
  stream.path = 'song.m4a';
  stream.contentType = 'audio/mp4';
  return stream;
}

module.exports = {
  name: 'song',
  aliases: ['اغنية', 'أغنية'],
  description: 'مقطع 30 ثانية من أغنية',
  usage: 'song [اسم الأغنية أو المغني]',
  role: ROLES.BOT_ADMIN,
  cooldown: 10,
  async run({ rest, send, config, fetchFn = fetch }) {
    const query = rest.trim().slice(0, MAX_QUERY);
    if (!query) return send(`اكتب اسم الأغنية، مثال:\n${config.prefix}song Blinding Lights`);
    let track, buffer;
    try {
      track = await search(query, fetchFn);
      if (!track) return send('لم أجد هذه الأغنية. جرّب كتابة اسمها مع اسم المغني.');
      buffer = await download(track.previewUrl, fetchFn);
    } catch {
      return send('تعذّر جلب المقطع الآن، حاول بعد قليل.');
    }
    const link = track.trackViewUrl ? `\n${track.trackViewUrl}` : '';
    return send(`🎵 ${track.trackName} — ${track.artistName}\nprovided courtesy of iTunes${link}`, toAttachment(buffer));
  },
};

module.exports._internals = { search, download, toAttachment };
