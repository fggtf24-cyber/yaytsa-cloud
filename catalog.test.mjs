import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';

const src = readFileSync(new URL('./app.js', import.meta.url), 'utf8');
const range = (start, end) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));
const seed = range('const APPS = [', '// Стартовый список');
const render = range('const catalogAddons =', '// Значки списка на странице программы');
const cats = range('const CATS = ', '\nconst catsOf') + '\n' + src.match(/^const catsOf = .+$/m)[0];
const fixture = new Function('cat', 'officialSort', 'communitySort', 'appCat', 'query', `
  ${seed}
  const PROJECTS_TAB = 'projects', COMMUNITY_TAB = 'community', AUTHORS_TAB = 'authors';
  const apps = [
    ...APPS,
    { id: 'database-app', name: 'DB App', cat: 'Видео' },
    { id: 'database-utility', name: 'DB Utility', cat: ['Видео', 'Утилиты'] },
    { id: 'community-utility', name: 'Community Utility', community: true, cat: 'Утилиты', added: '2026-01-03' },
    { id: 'community-video', name: 'Community App', community: true, cat: 'Видео', added: '2026-01-02' },
  ];
  const projects = [{ id: 'project', name: 'Project' }];
  const downloads = { 'yaytsegate-118': 100, 'fig2ae': 50, 'voicetype': 30 };
  const likes = { 'community-video': 3 };
  const search = { value: query };
  const view = {};
  const nm = a => a.name, tr = (a, field) => a[field], T = s => s, esc = s => s;
  const authorName = () => '', addedAt = a => Date.parse(a.added) || 0;
  const newYearBadge = () => '', plural = () => '', promo = () => ' CARD:promo ';
  const realAdmin = false, isAdmin = false;
  const card = a => ' CARD:' + a.id + ' ', projectCard = card, authorsList = () => '';
  ${cats}
  ${render}
  renderApps();
  return [...view.innerHTML.matchAll(/CARD:([a-z0-9-]+)/g)].map(m => m[1]);`);
const cards = (section = 'all', order = 'default', filter = 'all', query = '') =>
  fixture(section, order, order, filter, query);

test('Recommended: standalone apps first, stable order within each tier, promotion unchanged', () => {
  assert.deepEqual(cards(), [
    'promo', 'smooth-cursor', 'voicetype', 'yaitserez', 'prompter', 'sfx-library', 'database-app',
    'yaytsegate-118', 'yaytsegate', 'yaytsechist', 'fig2ae',
    'keyflip', 'yaytsa-timer', 'forma', 'clean-voice', 'database-utility',
  ]);
});

test('Recommendation order composes with existing type and text filters', () => {
  assert.deepEqual(cards('all', 'default', 'Видео', 'db'), ['database-app', 'database-utility']);
  assert.deepEqual(cards('all', 'default', 'Утилиты'), [
    'yaytsegate-118', 'yaytsegate', 'yaytsechist', 'keyflip', 'yaytsa-timer', 'forma', 'database-utility',
  ]);
});

test('Other sorts and sections preserve their previous order', () => {
  assert.deepEqual(cards('all', 'new').slice(0, 3), ['promo', 'keyflip', 'yaytsegate-118']);
  assert.deepEqual(cards('all', 'dl').slice(0, 4), ['promo', 'yaytsegate-118', 'fig2ae', 'voicetype']);
  assert.deepEqual(cards('community', 'new'), ['community-utility', 'community-video']);
  assert.deepEqual(cards('community', 'top'), ['community-video', 'community-utility']);
  assert.deepEqual(cards('projects'), ['project']);
});

test('keyflip has separate Windows and macOS downloads with safe links', () => {
  const app = new Function(seed + "\nreturn APPS.find(a => a.id === 'keyflip');")();
  const helpers = ['safeUrl', 'download', 'macFileButton'].map(name =>
    src.split('\n').find(line => line.startsWith('const ' + name + ' = '))).join('\n');
  const buttons = new Function('a', 'const desktop = false, esc = s => s, T = s => s, nm = a => a.name;\n' +
    helpers + '\nreturn [download(a), macFileButton(a)];');
  const [win, mac] = buttons(app);
  assert.match(win, /keyflip-setup\.exe"/);
  assert.match(mac, /keyflip\.dmg"/);
  assert.equal(buttons({...app, macFile: 'javascript:void(0)'})[1], '');
});
