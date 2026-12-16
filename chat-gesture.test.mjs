import assert from 'node:assert/strict';
import test from 'node:test';
import { bindSwipeReply } from './social.js';

function setup({ mine = false, excluded = false, reduced = false } = {}) {
  const scope = new EventTarget();
  const replies = [], animations = [];
  let menu = false, offset = null, badge = null;
  const row = {
    isConnected: true, dataset: { mid: 'm1' },
    classList: { contains: cls => mine && cls === 'mine' },
    append(node) { badge = node; },
  };
  const bubble = {
    isConnected: true, closest: () => row,
    style: { set translate(value) { offset = value; }, removeProperty() { offset = null; } },
    animate(...args) { animations.push(args); },
  };
  const target = { closest: sel => sel === '.r-bubble' ? bubble : excluded ? target : null };
  globalThis.matchMedia = () => ({ matches: reduced });
  globalThis.getSelection = () => null;
  globalThis.document = {
    createElement() {
      return {
        setAttribute() {},
        classList: { toggle(_, ready) { badge.ready = ready; } },
        remove() { badge = null; },
      };
    },
  };
  bindSwipeReply(scope, id => replies.push(id), () => menu);
  function event(type, x = 0, y = 0, at = 0, other = {}) {
    const ev = new Event(type);
    const props = { target, pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: x, clientY: y, timeStamp: at, ...other };
    for (const [key, value] of Object.entries(props)) Object.defineProperty(ev, key, { value });
    scope.dispatchEvent(ev);
  }
  return { event, replies, animations, offset: () => offset, ready: () => badge?.ready, openMenu: () => { menu = true; } };
}

test('replies only on release in the requested direction', () => {
  for (const mine of [false, true]) {
    const g = setup({ mine });
    const sign = mine ? 1 : -1;
    g.event('pointerdown');
    g.event('pointermove', sign * 70, 1, 120);
    assert.equal(g.offset(), `${sign * 60}px`);
    assert.equal(g.ready(), true);
    assert.deepEqual(g.replies, []);
    g.event('pointerup');
    assert.deepEqual(g.replies, ['m1']);
    assert.equal(g.offset(), null);
    assert.equal(g.animations.length, 1);
  }
});

test('wrong-way, short or vertical swipes do not trigger reply', () => {
  for (const [x, y] of [[70, 2], [-38, 0], [-9, 60]]) {
    const g = setup();
    g.event('pointerdown');
    g.event('pointermove', x, y, 80);
    g.event('pointerup');
    assert.deepEqual(g.replies, []);
    assert.equal(g.offset(), null);
  }
});

test('interactive content, long press, pointer cancellation and mouse are undisturbed', () => {
  for (const mode of ['excluded', 'hold', 'menu', 'cancel', 'multi', 'mouse']) {
    const g = setup({ excluded: mode === 'excluded' });
    g.event('pointerdown', 0, 0, 0, mode === 'mouse' ? { pointerType: 'mouse' } : {});
    if (mode === 'menu') g.openMenu();
    g.event('pointermove', -65, 2, mode === 'hold' ? 470 : 90);
    if (mode === 'cancel') g.event('pointercancel');
    if (mode === 'multi') g.event('pointerdown', 0, 0, 100, { pointerId: 2, isPrimary: false });
    g.event('pointerup');
    assert.deepEqual(g.replies, [], mode);
    assert.equal(g.offset(), null, mode);
  }
});

test('reduced motion retains reply without translation or snap-back', () => {
  const g = setup({ reduced: true });
  g.event('pointerdown');
  g.event('pointermove', -60, 0, 90);
  assert.equal(g.ready(), true);
  assert.equal(g.offset(), null);
  g.event('pointerup');
  assert.deepEqual(g.replies, ['m1']);
  assert.equal(g.animations.length, 0);
});
