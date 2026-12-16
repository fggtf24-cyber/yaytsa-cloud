// Проверка жизненного цикла статуса группы: node group-presence.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const src = readFileSync(new URL('./social.js', import.meta.url), 'utf8');
const beat = 120000;
let now = 500000, route = { group: 'g' }, focused = true, timer;
const events = {};
const subscriptions = [];
const defaultEl = {};
const badges = new Map(['me','u1','u2'].map(uid => [uid,{hidden:true}]));
const dialog = { dataset:{group:'g'}, querySelectorAll:() => [...badges].map(([uid,badge]) => ({dataset:{infoMember:uid},querySelector:()=>badge})) };
const status = { parentElement: { querySelector: () => defaultEl } };
const document = { hidden: false, addEventListener: (event, fn) => { events[event] = fn; } };
const vm = {
  BEAT: beat, Date: class extends Date { static now() { return now; } }, document,
  here: () => focused && !document.hidden, ctx: { route: () => route, lang: 'ru' }, me: () => 'me', inSavedChat: () => false,
  addEventListener: (event, fn) => { events[event] = fn; },
  ms: t => t || 0, isOnline: (at, _, away) => !away && now - (at || 0) < 2 * beat,
  ago: at => String(at), shownName: uid => uid,
  T: (k, vars = {}) => k.replace(/\{(\w+)\}/g, (_, name) => vars[name]),
  view: { querySelector: selector => selector === '.r-chat-info[open]' ? dialog : status }, console: { error() {} },
  clearTimeout() {}, setTimeout: fn => { timer = fn; },
  col: (...p) => p, ref: (...p) => p,
  F: () => ({
    documentId: () => 'id', where: (...p) => p, query: (...p) => ({ p }),
    onSnapshot(query, options, callback, error) {
      const entry = query.p ? { query, callback, error } : { path: query, callback: options, error: callback };
      subscriptions.push(entry);
      return () => { entry.stopped = true; };
    },
  }),
  roomId: 'g', roomPeer: null, replyTo: null,
  roomGroup: { id: 'g', members: ['me', ...Array.from({ length: 49 }, (_, i) => `u${i}`)] },
};
const from = src.indexOf('  let liveRoom = ');
const to = src.indexOf('  // Своя отметка «печатаю»', from);
assert(from >= 0 && to > from);
const live = runInNewContext(`${src.slice(from, to)}\n({ openRoomLive, closeRoomLive, watchGroupPresence })`, vm);

const docs = (entries = [], fromCache = false) => ({ metadata: { fromCache }, docs: entries.map((data, i) => ({ id: `u${i + 1}`, data: () => data })) });
live.openRoomLive();
const [typing, batch1, batch2] = subscriptions;
assert.equal(subscriptions.length, 3);
assert.equal(batch1.query.p[1][2].length, 30);
assert.equal(batch2.query.p[1][2].length, 19);
assert(!batch1.query.p[1][2].includes('me'));
assert.equal(batch1.query.p.length, 2); // только uid, без составного индекса
batch1.callback(docs([{ at: now - 1 }, { at: now, away: true }, { at: 1 }]));
batch2.callback(docs([], true));
assert(status.hidden); // ждать ответа сервера от всех частей
batch2.callback(docs());
assert.equal(status.textContent, '2 в сети 50 участников');
live.openRoomLive();
assert.equal(subscriptions.length, 3); // перерисовка/новые сообщения не переподключают запросы

const typingChange = type => ({ docChanges: () => [{ type, doc: { id: 'u1', data: () => ({ at: now }) } }] });
typing.callback(typingChange('added'));
assert.equal(status.textContent, 'u1 печатает…');
assert.deepEqual([...badges.values()].map(b => b.hidden), [false, false, true]);
typing.callback(typingChange('removed'));
assert.equal(status.textContent, '2 в сети 50 участников');
now += 2 * beat;
timer(); // истечение отметки без Firestore
assert.equal(status.textContent, '1 в сети 50 участников');
assert.deepEqual([...badges.values()].map(b => b.hidden), [false, true, true]);
typing.error(new Error('typing denied'));
assert.equal(status.textContent, '1 в сети 50 участников');
assert(!batch1.stopped && !batch2.stopped);
focused = false;
events.blur();
assert.equal(status.textContent, '0 в сети 50 участников');

document.hidden = true;
events.visibilitychange();
assert(batch1.stopped && batch2.stopped);
assert(!typing.stopped);
document.hidden = false;
events.visibilitychange();
assert.equal(subscriptions.length, 5);
subscriptions[3].error(new Error('offline'));
assert(status.hidden);
assert(subscriptions[3].stopped && subscriptions[4].stopped);

// При обновлении состава подписка читает только новый состав.
vm.roomGroup = { id: 'g', members: ['me', 'else'] };
live.watchGroupPresence();
assert.equal(subscriptions.length, 6);
subscriptions[5].callback(docs([{ at: now - 2 * beat }, { at: now, away: true }]));
assert.equal(status.textContent, '0 в сети 2 участника');
route = {};
live.watchGroupPresence();
assert(subscriptions[5].stopped);
live.closeRoomLive();
assert(typing.stopped);
console.log('ok: group presence');
