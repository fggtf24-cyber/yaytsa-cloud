import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('./social.js', import.meta.url), 'utf8');
const range = (start, end) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));
const section = range('  const SORTS =', '  /* ---------- Пост и ветка');
const routeSource = range('  function route([name, a, b])', '  function render(r)');
const makePosts = (start, size) => Array.from({ length: size }, (_, i) => ({
  id: 'p' + (start + i), data: () => ({ uid: 'user1', createdAt: 10000 - start - i }),
}));
const marker = (name, value) => ({ name, value });
const tick = () => new Promise(resolve => setImmediate(resolve));
function fixture() {
  let html = '';
  const next = {
    isConnected: false, inserted: [],
    addEventListener(_type, fn) { this.click = fn; },
    insertAdjacentHTML(where, markup) { assert.equal(where, 'beforebegin'); this.inserted.push(markup); },
    remove() { this.isConnected = false; },
  };
  const views = {
    querySelector: key => key === '[data-feed-next]' && next.isConnected ? next : null,
    get innerHTML() { return html; }, set innerHTML(s) { html = s; next.isConnected = s.includes('data-feed-next'); },
  };
  const calls = [], queue = [], old = [], profiles = [], observers = [], toasts = [];
  class Observer {
    constructor(run, opts) { this.run = run; this.opts = opts; observers.push(this); }
    observe(e) { this.target = e; }
    unobserve(e) { if (this.target === e) this.target = null; }
    disconnect() { this.target = null; this.disconnected = true; }
    intersect() { this.run([{ isIntersecting: true }]); }
  }
  const f = {
    orderBy: (...args) => marker('orderBy', args), startAfter: x => marker('startAfter', x),
    limit: n => marker('limit', n), query: (...args) => args,
    getDocs(query) { calls.push(query); return Promise.resolve(queue.shift()).then(docs => ({ docs })); },
  };
  const deps = {
    T: x => x, document: {}, F: () => f, col: x => x, rows: s => s.docs.map(d => ({ id: d.id, ...d.data() })),
    recentPosts: n => { old.push(n); return []; }, postCard: p => '<article>' + p.id + '</article>',
    chunked: arr => arr.join(''), loadPeople: async uids => profiles.push(uids), notReady: () => false,
    moreQueue: new Map(), page: (body, aside) => body + aside, view: views, ICON: { plus: '+' },
    ctx: { user: null, toast: x => toasts.push(x) }, ms: x => x, me: () => '', handle: () => '',
    following: new Set(), isMutual: () => false, IntersectionObserver: Observer, console: { error() {} },
  };
  const layout = Function(...Object.keys(deps), 'let seq = 0;' + section + routeSource +
    "return { renderFeed, route, cancel(){seq++; stopFeedPaging()} };")(...Object.values(deps));
  return { ...layout, next, views, queue, calls, old, profiles, observers, toasts };
}

test('bare feed loads 25, then near-end observer appends a cursor page without replacing earlier cards', async () => {
  const x = fixture(), first = makePosts(0, 25);
  x.queue.push(first, makePosts(24, 4));
  assert.equal(x.route(['feed']).sort, 'new');
  await x.renderFeed(x.route(['feed']).sort);
  assert.deepEqual(x.calls, [['posts', marker('orderBy', ['createdAt', 'desc']), marker('limit', 25)]]);
  assert.match(x.views.innerHTML, /href="#feed" aria-current="page"/);
  assert.equal((x.views.innerHTML.match(/<article>/g) || []).length, 25);
  assert.equal(x.observers[0].opts.rootMargin, '400px');
  x.observers[0].intersect(); x.observers[0].intersect();
  await tick();
  assert.equal(x.calls.length, 2);
  assert.deepEqual(x.calls[1], ['posts', marker('orderBy', ['createdAt', 'desc']), marker('startAfter', first.at(-1)), marker('limit', 25)]);
  assert.deepEqual(x.next.inserted, ['<article>p25</article><article>p26</article><article>p27</article>']);
  assert.equal((x.views.innerHTML.match(/<article>/g) || []).length, 25);
  assert.equal(x.next.isConnected, false);
  assert.equal(x.observers[0].disconnected, true);
});

test('explicit popular, best and following keep the previous list source; first short page ends cleanly', async () => {
  const x = fixture();
  for (const sort of ['hot', 'top', 'following']) {
    assert.equal(x.route(['feed', sort]).sort, sort);
    await x.renderFeed(sort);
  }
  assert.equal(x.old.length, 3);
  assert.equal(x.calls.length, 0);
  x.queue.push(makePosts(0, 6));
  await x.renderFeed('new');
  assert.equal(x.next.isConnected, false);
});

test('navigation cancels an in-flight batch; failure waits for a manual retry', async () => {
  const x = fixture();
  let resolve;
  x.queue.push(makePosts(0, 25), new Promise(r => { resolve = r; }));
  await x.renderFeed('new');
  x.observers[0].intersect();
  x.cancel();
  resolve(makePosts(25, 2));
  await tick();
  assert.deepEqual(x.next.inserted, []);
  assert.equal(x.observers[0].disconnected, true);

  x.queue.push(makePosts(0, 25), { then(_ok, fail) { fail(new Error('offline')); } }, makePosts(25, 2));
  await x.renderFeed('new');
  x.observers[1].intersect();
  await tick();
  assert.equal(x.observers[1].target, null);
  assert.equal(x.next.disabled, false);
  assert.deepEqual(x.toasts, ['Лента сейчас недоступна.']);
  await x.next.click();
  assert.equal(x.next.inserted.length, 1);
});
