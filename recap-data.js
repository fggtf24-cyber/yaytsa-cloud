// Время и границы года — местные, как у дат в ленте. Номер дня не зависит от перехода на летнее время.
export function recapYear(now = new Date(), joined) {
  const firstJanuary = new Date(joined).getFullYear() === now.getFullYear();
  return now.getFullYear() - (now.getMonth() === 0 && !firstJanuary ? 1 : 0);
}

function newYear(year) {
  return {
    year, months: Array(12).fill(0), days: new Set(), chats: new Set(), stickers: new Map(),
    posts: 0, comments: 0, messages: 0, following: 0, followers: 0, voice: 0,
    top: null, discussed: null, pictures: 0, albums: [], circle: new Set(),
    reviews: 0, ideas: 0, bugs: 0, updates: 0,
  };
}

// Рейтинг и число комментариев актуальны на момент просмотра, год определяем по дате публикации.
const byScore = (a, b) => b.score - a.score || b.count - a.count || a.date - b.date;
const byComments = (a, b) => b.count - a.count || byScore(a, b);

export function record(years, kind, fields, id = '') {
  const date = new Date(fields.createdAt?.timestampValue);
  if (!Number.isFinite(date.getTime()) || fields.deleted?.booleanValue) return;
  const year = date.getFullYear();
  if (!years.has(year)) years.set(year, newYear(year));
  const stats = years.get(year);
  stats[kind]++;
  const peer = kind === 'followers' ? fields.from : kind === 'following' ? fields.to : null;
  if (peer?.stringValue && !peer.stringValue.includes('/') && stats.circle.size < 6) stats.circle.add(peer.stringValue);
  // Входящие события не делают день активным для автора.
  if (['followers', 'reviews', 'ideas', 'bugs'].includes(kind)) return;
  stats.months[date.getMonth()]++;
  stats.days.add(Date.UTC(year, date.getMonth(), date.getDate()) / 86400000);
  if (kind === 'posts') {
    if (fields.update?.booleanValue) stats.updates++;
    const post = {
      id, date, title: fields.title?.stringValue, appId: fields.appId?.stringValue,
      count: Number(fields.commentCount?.integerValue || 0), score: Number(fields.score?.integerValue || 0),
      images: fields.imageRatio ? Math.min(20, Math.max(1, Number(fields.images?.integerValue || 1))) : 0,
    };
    if (!stats.top || byScore(post, stats.top) < 0) stats.top = post;
    if (!stats.discussed || byComments(post, stats.discussed) < 0) stats.discussed = post;
    if (post.images) {
      stats.pictures += post.images;
      stats.albums = [...stats.albums, post].sort(byScore).slice(0, 4);
    }
  }
  if (kind === 'messages') {
    stats.chats.add(id);
    if (fields.media?.stringValue === 'voice') stats.voice++;
  }
  const sticker = fields.sticker?.stringValue;
  if (sticker) stats.stickers.set(sticker, (stats.stickers.get(sticker) || 0) + 1);
}

export function summarize(stats) {
  let prev, run = 0, streak = 0;
  for (const day of [...stats.days].sort((a, b) => a - b)) {
    run = day === prev + 1 ? run + 1 : 1;
    streak = Math.max(run, streak);
    prev = day;
  }
  const [favorite, uses] = [...stats.stickers].sort(([a, x], [b, y]) => y - x || a.localeCompare(b))[0] || [];
  // Сначала обложки разных постов, потом остальные фотографии из альбомов.
  const photos = [];
  for (let i = 0; i < 4 && photos.length < Math.min(4, stats.pictures); i++) {
    for (const post of stats.albums) {
      if (i < post.images && photos.length < 4) photos.push({ post, index: i });
    }
  }
  return {
    ...stats, days: stats.days.size, chats: stats.chats.size, streak, favorite, uses, photos, circle: [...stats.circle],
    peak: stats.months.indexOf(Math.max(...stats.months)),
    stickers: [...stats.stickers.values()].reduce((a, b) => a + b, 0),
  };
}

export function authorRecap(programs, year) {
  const apps = programs.filter(a => !a.released || new Date(a.released).getFullYear() <= year);
  if (!apps.length) return null;
  const ranked = apps.filter(a => a.downloads > 0).sort((a, b) => b.downloads - a.downloads || a.id.localeCompare(b.id));
  return {
    releases: apps.filter(a => a.released && new Date(a.released).getFullYear() === year).length,
    count: apps.length, best: ranked[0], total: ranked.reduce((n, a) => n + a.downloads, 0),
  };
}

// REST проекция оставляет за пределами ответа тексты сообщений, фото, файлы и цитаты.
// Один фильтр по владельцу без составных индексов. За один проход собираем все годы.
export async function loadRecap({ user, projectId, signal, programs = [], selected = recapYear(new Date(), user.metadata?.creationTime) }) {
  const years = new Map();
  const token = await user.getIdToken();
  const root = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
  async function read(collectionId, fieldPath, keys, consume, parent = '', value = user.uid) {
    const structuredQuery = {
      from: [{ collectionId }],
      select: { fields: keys.map(fieldPath => ({ fieldPath })) },
      where: { fieldFilter: {
        field: { fieldPath }, op: fieldPath === 'members' ? 'ARRAY_CONTAINS' : 'EQUAL',
        value: { stringValue: value },
      } },
      orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
      limit: 500,
    };
    for (;;) {
      const res = await fetch(root + parent + ':runQuery', {
        method: 'POST', signal, headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ structuredQuery }),
      });
      if (!res.ok) throw new Error('Recap: ' + res.status);
      const rows = await res.json();
      let n = 0, last;
      for (const row of rows) {
        if (row.error) throw new Error('Recap: ' + row.error.status);
        if (!row.document) continue;
        last = row.document.name;
        consume(row.document.fields || {}, last);
        n++;
      }
      if (n < structuredQuery.limit) return;
      structuredQuery.startAt = { values: [{ referenceValue: last }], before: false };
    }
  }

  const activity = (collection, owner, kind, ...extra) =>
    read(collection, owner, ['createdAt', ...extra], fields => record(years, kind, fields));
  async function pool(queue, fn) {
    async function worker() {
      while (queue.length) await fn(queue.pop());
    }
    await Promise.all(Array.from({ length: Math.min(4, queue.length) }, worker));
  }
  async function messages() {
    const rooms = [];
    await read('chats', 'members', ['__name__'], (_, name) => rooms.push(name.split('/').pop()));
    await pool(rooms, id => read('msgs', 'from', ['createdAt', 'sticker', 'media'],
      fields => record(years, 'messages', fields, id), '/chats/' + encodeURIComponent(id)));
  }
  const owned = new Map(programs.map(app => [app.id, app]));
  for (const app of programs) {
    if (!app.released) continue;
    const year = new Date(app.released).getFullYear();
    if (!years.has(year)) years.set(year, newYear(year));
  }
  await Promise.all([
    read('posts', 'uid', ['createdAt', 'title', 'commentCount', 'score', 'imageRatio', 'images', 'appId', 'update'], (fields, path) => {
      if (!owned.has(fields.appId?.stringValue)) delete fields.update;
      record(years, 'posts', fields, path.split('/').pop());
    }),
    pool([...programs], app => read('comments', 'appId', ['createdAt', 'uid'], fields => {
      if (!app.team.includes(fields.uid?.stringValue)) record(years, 'reviews', fields);
    }, '', app.id)),
    programs.some(app => app.primary) && read('messages', 'to', ['createdAt', 'appId', 'type', 'from'], fields => {
      if (!owned.get(fields.appId?.stringValue)?.primary || fields.from?.stringValue === user.uid) return;
      if (fields.type?.stringValue === 'idea') record(years, 'ideas', fields);
      if (fields.type?.stringValue === 'bug') record(years, 'bugs', fields);
    }),
    activity('tcomments', 'uid', 'comments', 'deleted', 'sticker'),
    activity('comments', 'uid', 'comments'),
    activity('follows', 'from', 'following', 'to'),
    activity('follows', 'to', 'followers', 'from'),
    messages(),
  ]);
  if (!years.has(selected)) years.set(selected, newYear(selected));
  return new Map([...years].map(([year, stats]) => [year, summarize(stats)]));
}
