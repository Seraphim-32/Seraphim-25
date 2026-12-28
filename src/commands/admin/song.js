'use strict';
// song: مقطع 30 ثانية من واجهات البحث الرسمية لـ iTunes ثم Deezer (بدون مفتاح).
// المقطع يختاره المصدر، وغالباً هو الجزء المعروف من الأغنية.
const { Readable } = require('node:stream');
const { ROLES } = require('../../bot/registry');

const SEARCH_URL = 'https://itunes.apple.com/search';
const DEEZER_URL = 'https://api.deezer.com/search';
const COUNTRIES = ['US', 'FR', 'SA', 'EG']; // متاجر iTunes بالترتيب
const PREVIEW_HOSTS = ['.apple.com', '.dzcdn.net'];
const MAX_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const MAX_QUERY = 100;

async function getJson(url, fetchFn) {
  const response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const body = await response.json();
  if (body.error) throw new Error('search error');
  return body;
}

async function itunes(query, country, fetchFn) {
  const params = new URLSearchParams({ term: query, media: 'music', entity: 'song', limit: '5', country });
  const { results = [] } = await getJson(`${SEARCH_URL}?${params}`, fetchFn);
  const t = results.find((r) => r.previewUrl);
  return t && { title: t.trackName, artist: t.artistName, link: t.trackViewUrl, preview: t.previewUrl, source: 'iTunes' };
}

async function deezer(query, fetchFn) {
  const { data = [] } = await getJson(`${DEEZER_URL}?${new URLSearchParams({ q: query, limit: '5' })}`, fetchFn);
  const t = data.find((r) => r.preview);
  return t && { title: t.title, artist: t.artist?.name, link: t.link, preview: t.preview, source: 'Deezer' };
}

// خطأ في مصدر واحد لا يوقف البحث؛ نرمي خطأ فقط إذا فشلت كل المصادر.
async function search(query, fetchFn) {
  const sources = [...COUNTRIES.map((c) => () => itunes(query, c, fetchFn)), () => deezer(query, fetchFn)];
  let failed = 0;
  for (const source of sources) {
    try {
      const track = await source();
      if (track) return track;
    } catch {
      failed++;
    }
  }
  if (failed === sources.length) throw new Error('كل مصادر البحث فشلت');
  return null;
}

async function download(previewUrl, fetchFn) {
  const url = new URL(previewUrl);
  if (url.protocol !== 'https:' || !PREVIEW_HOSTS.some((h) => url.hostname.endsWith(h))) throw new Error('رابط مقطع غير متوقع');
  const response = await fetchFn(url.href, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`preview: HTTP ${response.status}`);
  if (Number(response.headers.get('content-length')) > MAX_BYTES) throw new Error('المقطع كبير جداً');
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length || buffer.length > MAX_BYTES) throw new Error('حجم المقطع غير صالح');
  return buffer;
}

// fca-nx يقبل Stream فقط، ويأخذ اسم الملف ونوعه من path و contentType. لا نحفظ شيئاً على القرص.
function toAttachment(buffer, source = 'iTunes') {
  const stream = Readable.from(buffer, { objectMode: false });
  // مقاطع Deezer بصيغة mp3 ومقاطع iTunes بصيغة m4a
  stream.path = source === 'Deezer' ? 'song.mp3' : 'song.m4a';
  stream.contentType = source === 'Deezer' ? 'audio/mpeg' : 'audio/mp4';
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
    // كلمة "أغنية" في أول البحث تفسد النتائج
    const query = rest.trim().replace(/^(اغنية|أغنية)\s+/, '').slice(0, MAX_QUERY);
    if (!query) return send(`اكتب اسم الأغنية، مثال:\n${config.prefix}song Blinding Lights`);
    let track, buffer;
    try {
      track = await search(query, fetchFn);
      if (!track) return send('لم أجد هذه الأغنية. جرّب كتابة اسمها مع اسم المغني.');
      buffer = await download(track.preview, fetchFn);
    } catch {
      return send('تعذّر جلب المقطع الآن، حاول بعد قليل.');
    }
    const link = track.link ? `\n${track.link}` : '';
    const credit = track.source === 'iTunes' ? 'provided courtesy of iTunes' : 'via Deezer';
    return send(`🎵 ${track.title} — ${track.artist}\n${credit}${link}`, toAttachment(buffer, track.source));
  },
};

module.exports._internals = { search, download, toAttachment };
