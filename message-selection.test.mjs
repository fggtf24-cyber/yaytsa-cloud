import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('./social.js', import.meta.url), 'utf8');
const grab = (start, end) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));
const CHAT_MESSAGE_WRITES = true, MSG_ID = /^[A-Za-z0-9_-]{1,128}$/;
const roomElement = { isConnected: true };
const view = { querySelector: () => roomElement };
const T = (text, args = {}) => text.replace(/\{(\w+)\}/g, (_, key) => args[key]);
const timestamp = n => ({ isEqual: other => other?.millis === n, millis: n });
const m = (id, from, text, n, media, parts) => ({ id, from, text, createdAt: timestamp(n), media, parts });
const old = m('old', 'other', 'before', 1);
const mine = m('own', 'me', 'mine', 2);
const media = m('voice', 'me', '', 3, 'voice', 3);
const last = m('last', 'me', 'latest', 4);
let roomId = 'room', uid = 'me', roomGroup = null, roomMsgs = [old, mine, media, last], historyWindow = null;
const visibleRoomMsgs = () => historyWindow || roomMsgs;
const me = () => uid;
const ctx = { db: {}, toast() {} };
const ref = (...keys) => keys.join('/');
const summary = msg => msg?.text;
let messageSelection, confirmingMessageDelete = false, editingMsg = null;
const MAX_MESSAGE_SELECTION = 20;
let confirmation = true, confirmCount = 0, dialog, failure, committed, chat, clipboard;
let onConfirm, onRead, onCommit;
const askDialog = async (translator, options) => { confirmCount++; dialog = options; onConfirm?.(); return confirmation; };
function drawMessageSelection() {}
function drawMsgs() {}
function stopMsgEdit() { editingMsg = null; }
function fail(err) { failure = err; }
const F = () => ({
  async runTransaction(_db, use) {
    const ops = [];
    await use({
      async get(path) { assert.equal(path, 'chats/room'); onRead?.(); return { data: () => chat }; },
      delete(path) { ops.push(['delete', path]); },
      update(path, data) { ops.push(['update', path, data]); },
    });
    onCommit?.();
    committed = ops;
  },
});
const navigator = { clipboard: { async writeText(text) { clipboard = text; } } };
const canDeleteChatMessage = eval(`(${grab('  function canDeleteChatMessage(', '\n  function selectedChatMessages')})`);
const selectedChatMessages = eval(`(${grab('  function selectedChatMessages(', '\n  function drawMessageSelection')})`);
const copyMessageSelection = eval(`(${grab('  function copyMessageSelection(', '\n  const pendingSentMotion')})`);
const deleteChatMessages = eval(`(${grab('  async function deleteChatMessages(', '\n  /* ---------- Модерация')})`);

function reset(ids = ['last', 'voice', 'own']) {
  roomId = 'room'; uid = 'me'; roomElement.isConnected = true; roomGroup = null;
  messageSelection = { room: roomId, uid, ids: new Set(ids) };
  chat = { members: [uid, 'other'], lastAt: last.createdAt, lastFrom: uid };
  confirmation = true; confirmCount = 0; committed = failure = onConfirm = onRead = onCommit = historyWindow = null;
}
reset();
assert.deepEqual(selectedChatMessages().map(m => m.id), ['own', 'voice', 'last']);
copyMessageSelection(); assert.equal(clipboard, 'mine\n\nlatest');
uid = 'other'; assert.deepEqual(selectedChatMessages(), []);
uid = 'me'; roomId = 'another'; assert.deepEqual(selectedChatMessages(), []);

reset(['old', 'own']);
await deleteChatMessages(['old', 'own'], messageSelection);
assert.equal(confirmCount, 0); assert.equal(committed, null);
assert(!canDeleteChatMessage(old));
assert(canDeleteChatMessage(old, 'me', { owner: 'me' }));

reset();
await deleteChatMessages(['last', 'voice', 'own'], messageSelection);
assert.equal(confirmCount, 1); assert.equal(dialog.danger, true); assert.match(dialog.text, /3/);
assert.deepEqual(committed, [
  ['delete', 'chats/room/msgs/own'],
  ['delete', 'chats/room/msgs/voice'],
  ['delete', 'chats/room/media/voice'],
  ['delete', 'chats/room/media/voice_1'],
  ['delete', 'chats/room/media/voice_2'],
  ['delete', 'chats/room/msgs/last'],
  ['update', 'chats/room', { lastText: 'Сообщение удалено' }],
]);
assert.equal(messageSelection, null);
assert.equal(confirmingMessageDelete, false);

reset(['old']);
roomGroup = { group: true, owner: 'me' };
Object.assign(chat, roomGroup);
await deleteChatMessages(['old'], messageSelection);
assert.deepEqual(committed, [['delete', 'chats/room/msgs/old']]);

reset();
confirmation = false;
await deleteChatMessages(['own'], messageSelection);
assert.equal(committed, null); assert.equal(messageSelection.ids.size, 3);

for (const change of [() => { uid = 'other'; }, () => { roomId = 'other-room'; }, () => { roomElement.isConnected = false; }]) {
  reset();
  onConfirm = change;
  await deleteChatMessages(['own'], messageSelection);
  assert.equal(committed, null);
}

reset();
onRead = () => { chat.members = ['other']; };
await deleteChatMessages(['own'], messageSelection);
assert.equal(committed, null); assert(failure); assert.equal(messageSelection.ids.size, 3);

reset();
onCommit = () => { throw Error('commit failed'); };
await deleteChatMessages(['own'], messageSelection);
assert(failure); assert.equal(messageSelection.ids.size, 3);

reset();
chat.lastAt = timestamp(10);
await deleteChatMessages(['last'], messageSelection);
assert.deepEqual(committed, [['delete', 'chats/room/msgs/last']]);

reset();
historyWindow = [old, mine];
await deleteChatMessages(['last'], messageSelection);
assert.equal(confirmCount, 0);
await deleteChatMessages(['own'], messageSelection);
assert.deepEqual(historyWindow.map(m => m.id), ['old']);
console.log('ok');
