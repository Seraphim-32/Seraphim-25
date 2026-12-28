'use strict';
const test = require('node:test');
const assert = require('node:assert');
const song = require('../src/commands/admin/song');
const { ROLES, loadCommands } = require('../src/bot/registry');

const track = { trackName: 'T', artistName: 'A', trackViewUrl: 'https://music.apple.com/x', previewUrl: 'https://audio-ssl.itunes.apple.com/p.m4a' };
const json = (results) => ({ ok: true, json: async () => ({ results }) });
const audio = { ok: true, headers: new Map(), arrayBuffer: async () => Uint8Array.from([1, 2, 3]).buffer };

function run(rest, fetchFn) {
  const sent = [];
  return song.run({ rest, config: { prefix: '.' }, send: (...a) => sent.push(a), fetchFn }).then(() => sent);
}

test('song is registered for bot admins only', () => {
  assert.equal(loadCommands().find('اغنية').role, ROLES.BOT_ADMIN);
});

test('sends the preview as an audio stream', async () => {
  const [[text, file]] = await run('أغنية تجربة', async (url) => (url.includes('/search?') ? json([track]) : audio));
  assert.match(text, /T — A/);
  assert.equal(file.path, 'song.m4a');
  const chunks = [];
  for await (const c of file) chunks.push(c);
  assert.deepEqual([...Buffer.concat(chunks)], [1, 2, 3]);
});

test('tries all sources, then says not found', async () => {
  const urls = [];
  const [[text, file]] = await run('x', async (url) => (urls.push(url), json([])));
  assert.equal(urls.length, 5);
  assert.match(text, /لم أجد/);
  assert.equal(file, undefined);
});

test('empty query, network error and foreign preview host are handled', async () => {
  assert.match((await run('  ', null))[0][0], /اكتب اسم/);
  assert.match((await run('x', async () => { throw new Error('offline'); }))[0][0], /تعذّر/);
  const bad = { ...track, previewUrl: 'https://example.com/p.m4a' };
  assert.match((await run('x', async () => json([bad])))[0][0], /تعذّر/);
});

test('falls back to Deezer when iTunes has nothing or fails', async () => {
  const hit = { title: 'D', artist: { name: 'B' }, link: 'https://www.deezer.com/track/1', preview: 'https://cdnt-preview.dzcdn.net/p.mp3' };
  const [[text, file]] = await run('اغنية x', async (url) => {
    if (url.includes('itunes.apple.com/search')) throw new Error('down');
    if (url.includes('api.deezer.com')) return { ok: true, json: async () => ({ data: [hit] }) };
    return audio;
  });
  assert.match(text, /D — B\nvia Deezer/);
  assert.equal(file.path, 'song.mp3');
});
