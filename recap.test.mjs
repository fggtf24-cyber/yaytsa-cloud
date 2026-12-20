// node --test recap.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { authorRecap, loadRecap, recapYear, record, summarize } from './recap-data.js';
import { stickerSrc } from './social.js';
import { recapSeason } from './newyear.js';

test('плашка и профиль доступны с декабря по 2 января включительно по местному времени', () => {
  assert.equal(recapSeason(new Date(2026, 10, 30, 23, 59, 59)), null);
  assert.equal(recapSeason(new Date(2026, 11, 1)), 2026);
  assert.equal(recapSeason(new Date(2027, 0, 2, 23, 59, 59)), 2026);
  assert.equal(recapSeason(new Date(2027, 0, 3)), null);
  assert.equal(recapSeason(new Date(2027, 11, 1)), 2027);
});

const date = (year, month, day, extra = {}) => ({
  createdAt: { timestampValue: new Date(year, month - 1, day, 12).toISOString() }, ...extra,
});
const str = stringValue => ({ stringValue });

test('победители по рейтингу и обсуждению, отбор обложек и кадров альбома', () => {
  const years = new Map();
  function post(id, score, count, images) {
    record(years, 'posts', date(2026, 11, 5, {
      score: { integerValue: score }, commentCount: { integerValue: count },
      ...(images ? { imageRatio: { doubleValue: 1 }, images: { integerValue: images } } : {}),
    }), id);
  }
  post('no-photo', 5, 65, 0);
  post('album', 21, 33, 5);
  post('photo', 21, 2, 1);
  const s = summarize(years.get(2026));
  assert.equal(s.top.id, 'album');
  assert.equal(s.discussed.id, 'no-photo');
  assert.equal(s.pictures, 6);
  assert.deepEqual(s.photos.map(p => [p.post.id, p.index]), [['album',0], ['photo',0], ['album',1], ['album',2]]);
});

test('все 51 стикер имеют отдельную векторную иконку, старые и неизвестные ID', async () => {
  const seen = new Set();
  for (let n = 1; n <= 51; n++) {
    const id = 'egg' + String(n).padStart(2, '0');
    const url = stickerSrc(id);
    assert.equal(stickerSrc(id), url);
    const svg = await (await fetch(url)).text();
    assert.match(svg, /^<svg/);
    assert.doesNotMatch(svg, /undefined|<script|<image/);
    seen.add(svg);
  }
  assert.equal(seen.size, 51);
  assert.equal(stickerSrc('happy'), 'assets/stickers/happy.svg');
  assert.equal(stickerSrc('egg52'), '');
});

test('в январе показываем прошлый год, кроме только что зарегистрированных', () => {
  assert.equal(recapYear(new Date(2027, 0, 3)), 2026);
  assert.equal(recapYear(new Date(2027, 0, 3), new Date(2027, 0, 1)), 2027);
  assert.equal(recapYear(new Date(2027, 1, 1)), 2027);
});

test('местная граница года, серия через високосный день, входящие и удалённые записи', () => {
  const years = new Map();
  record(years, 'messages', { createdAt: { timestampValue: new Date(2024, 0, 1, 0, 1).toISOString() } }, 'room');
  record(years, 'messages', date(2023, 12, 31), 'room');
  record(years, 'followers', date(2024, 2, 27));
  record(years, 'comments', date(2024, 2, 28, { sticker: str('egg01') }));
  record(years, 'messages', date(2024, 2, 29, { sticker: str('egg01') }), 'room');
  record(years, 'messages', date(2024, 2, 29, { media: str('voice') }), 'group');
  record(years, 'posts', date(2024, 3, 1, { title: str('top'), commentCount: { integerValue: '8' } }));
  record(years, 'posts', date(2024, 3, 1, { commentCount: { integerValue: '2' } }));
  record(years, 'comments', date(2024, 3, 2, { deleted: { booleanValue: true } }));
  record(years, 'comments', {});
  const s = summarize(years.get(2024));
  assert.deepEqual([s.days, s.streak, s.peak, s.comments, s.messages, s.chats, s.voice], [4, 3, 1, 1, 3, 2, 1]);
  assert.deepEqual([s.favorite, s.uses, s.followers, s.top.title], ['egg01', 2, 1, 'top']);
  assert.equal(years.get(2023).messages, 1);
});

const programs = [
  { id: 'mine', primary: true, team: ['me', 'dev'], released: +new Date(2026, 9), downloads: 100 },
  { id: 'shared', primary: false, team: ['dev', 'me'], released: +new Date(2025, 6), downloads: 240 },
];

test('учитываются соавторство и год релиза, у автора может не быть постов', () => {
  assert.equal(authorRecap(programs, 2024), null);
  assert.equal(authorRecap(programs, 2025).count, 1);
  assert.deepEqual(authorRecap(programs, 2026), { releases: 1, count: 2, total: 340, best: programs[1] });
  assert.equal(authorRecap([], 2026), null);
});

test('запросы ограничены владельцем, метаданными и доступными чатами, читаются все страницы', async t => {
  let pages = 0;
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const { structuredQuery: q } = JSON.parse(opts.body);
    const filter = q.where.fieldFilter;
    const collection = q.from[0].collectionId;
    const owner = filter.value.stringValue;
    const fields = q.select.fields.map(f => f.fieldPath);
    assert.ok(!fields.some(k => ['body', 'image', 'text', 'fromEmail', 'reply', 'lastText'].includes(k)));
    if (filter.field.fieldPath !== 'appId') assert.equal(owner, 'me');
    const row = (extra, name = 'doc') => ({ document: { name, fields: date(2026, 3, 8, extra) } });
    const data = [];
    if (collection === 'posts') {
      for (const id of ['mine', 'shared', 'other']) data.push(row({ appId: str(id), update: { booleanValue: true } }));
    }
    if (collection === 'comments' && owner === 'mine') {
      for (const id of ['me', 'dev', 'reader']) data.push(row({ uid: str(id) }));
    }
    if (collection === 'messages') {
      for (const id of ['mine', 'shared']) data.push(row({ appId: str(id), type: str('idea'), from: str('reader') }));
    }
    if (collection === 'chats') {
      assert.equal(filter.op, 'ARRAY_CONTAINS');
      data.push(row({}, 'chats/room'));
    }
    if (collection === 'msgs') {
      assert.ok(url.endsWith('/chats/room:runQuery'));
      assert.equal(filter.field.fieldPath, 'from');
      assert.deepEqual(fields, ['createdAt', 'sticker', 'media']);
      if (++pages === 1) for (let i = 1; i <= 500; i++) data.push(row({}, String(i)));
      else {
        assert.deepEqual(q.startAt, { values: [{ referenceValue: '500' }], before: false });
        data.push(row({}));
      }
    }
    return { ok: true, json: async () => data };
  });
  const result = await loadRecap({ user: { uid: 'me', getIdToken: async () => 'test' }, projectId: 'demo', programs, selected: 2027 });
  const s = result.get(2026);
  assert.deepEqual([s.messages, s.updates, s.reviews, s.ideas, s.days], [501, 2, 1, 1, 1]);
  assert.equal(result.get(2027).days, 0);
  assert.equal(result.get(2025).posts, 0);
});
