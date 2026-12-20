// Проверки подсказок в чатах и клавиатуры композеров: node composer.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('./social.js', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const grab = (start, end) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));
const known = new Map([
  ['self', { username: 'black52' }],
  ['a', { username: 'alice', name: 'Алиса Фокс' }],
  ['b', { username: 'bob', name: 'Боб' }],
  ['other', { username: 'outsider' }],
]);
const handle = uid => known.get(uid)?.username;
const shownName = uid => known.get(uid)?.name || handle(uid);
const me = () => 'self';
let roomId = 'room', roomGroup = { members: ['self', 'b', 'a', 'unknown', 'b'] }, roomPeer;
const chatMentionPeople = eval(`(${grab('  function chatMentionPeople(', '\n  let suggest = null')})`);
const names = q => chatMentionPeople(q).map(f => f.name);
assert.deepEqual(names(''), ['alice', 'bob']);
assert.deepEqual(names('ali'), ['alice']);
assert.deepEqual(names('фо'), ['alice']);
assert.deepEqual(names('out'), []);
roomGroup = null; roomPeer = 'b';
assert.deepEqual(names(''), ['bob']);
roomPeer = me();
assert.deepEqual(names(''), []);
roomId = null;
assert.deepEqual(names(''), []);

let handler, messageSelection = null, roomSearch = null, suggest = null, picked = 0, closed = 0, submits = 0, changes = 0;
const view = { addEventListener(_type, fn) { handler = fn; } };
const pickSuggest = () => { picked++; };
const closeSuggest = () => { closed++; suggest = null; };
const drawSuggest = () => {};
eval(grab("  view.addEventListener('keydown', e => {\n    if (e.key === 'Escape' && messageSelection", '\n  const readIfActive ='));
const field = selector => ({
  value: 'abc', selectionStart: 2, selectionEnd: 2, maxLength: 4,
  form: { requestSubmit() { submits++; } },
  matches(selectors) { return selectors.split(', ').includes(selector); },
  dispatchEvent(event) { assert.equal(event.type, 'input'); assert(event.bubbles); changes++; },
  setRangeText(text, start, end) { this.value = this.value.slice(0, start) + text + this.value.slice(end); },
});
const press = (target, key = 'Enter', mods = {}) => {
  let prevented = false;
  handler({ target, key, preventDefault() { prevented = true; }, ...mods });
  return prevented;
};
for (const selector of ['.r-chat-form textarea', '.r-task-comment textarea', '[data-s-form=comment] textarea', '[data-s-form=edit-comment] textarea']) {
  const box = field(selector);
  const old = submits, oldChanges = changes;
  assert(!press(box, 'Enter', { isComposing: true }));
  assert(!press(box, 'Enter', { keyCode: 229 }));
  assert(!press(box, 'Enter', { shiftKey: true })); // native textarea newline
  assert(press(box, 'Enter', { ctrlKey: true }));
  assert.equal(box.value, 'ab\nc');
  assert.equal(changes, oldChanges + 1);
  assert(press(box, 'Enter', { metaKey: true })); // maxlength blocks another newline
  assert.equal(box.value, 'ab\nc');
  assert.equal(submits, old);
  assert(press(box));
  assert.equal(submits, old + 1);
}

const chat = field('.r-chat-form textarea');
suggest = { input: chat, items: [{}, {}], active: 0 };
assert(press(chat, 'ArrowDown'));
assert.equal(suggest.active, 1);
assert(!press(chat, 'Enter', { isComposing: true }));
assert.equal(picked, 0);
assert(press(chat));
assert.equal(picked, 1);
assert(press(chat, 'Enter', { ctrlKey: true }));
assert.equal(chat.value, 'ab\nc');
assert.equal(picked, 1);
assert(press(chat, 'Escape'));
assert.equal(closed, 1);
const post = field('[data-s-form=edit-post] textarea');
const old = submits;
assert(!press(post));
assert(press(post, 'Enter', { ctrlKey: true }));
assert.equal(submits, old + 1);
console.log('ok');
