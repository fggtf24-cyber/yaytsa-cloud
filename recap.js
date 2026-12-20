import { authorRecap, loadRecap, recapYear } from './recap-data.js?v=1';

function stories(stats, { T, esc, lang, name, stickerSrc, user, programs, appIcon, avatar, song }) {
  const { year, days, streak, posts, top, discussed, comments, messages, chats, voice, favorite, uses, stickers, following, followers, months, peak } = stats;
  const fmt = n => n.toLocaleString(lang);
  const month = i => new Date(year, i, 1).toLocaleString(lang, { month: 'long' });
  const result = [];
  const art = id => `<div class="yr-art" aria-hidden="true"><img src="${stickerSrc(id)}" alt=""></div>`;
  const line = (label, n) => n ? `<div class="yr-row"><span>${T(label)}</span><b>${fmt(n)}</b></div>` : '';
  const number = n => `<strong data-value="${n}" style="font-size:min(${Math.min(32, 134 / fmt(n).length)}cqw,17cqh)">${fmt(n)}</strong>`;
  const add = (theme, html) => result.push({ theme, html });
  const author = authorRecap(programs, year);
  if (days || followers || author || song) {
    add('cover', `<h2>${T('Твой год')}</h2><strong class="yr-year">${year}</strong>
      <div class="yr-art yr-portrait"><img class="${avatar ? 'has-face' : ''}" src="${avatar || stickerSrc('egg44')}" alt=""></div>
      <b class="yr-name">${esc(name)}</b>`);
  }
  if (!days && !followers && !author) {
    const joined = new Date(user.metadata?.creationTime);
    add('blue', `${art('egg08')}<h2>${T('Тихий год')}</h2>
      <b class="yr-name">${esc(name)}</b>
      ${Number.isFinite(joined.getTime()) ? `<p>${T('На сайте с')} ${joined.toLocaleDateString(lang, { dateStyle: 'long' })}</p>` : ''}
      <p>${T('За {year} год пока нет постов, комментариев, подписок или сообщений. Просмотры не считаем.', { year })}</p>`);
    return result;
  }

  const photo = (post, i = 0) => {
    const cover = appIcon(post.appId);
    return `<img class="yr-photo${cover ? ' yr-logo' : ''}" src="${cover || stickerSrc('egg37')}"
      ${post.images ? `data-photo="${esc(i ? post.id + '_' + i : post.id)}"` : ''} alt="">`;
  };
  const date = post => post.date.toLocaleDateString(lang, { day: 'numeric', month: 'short' });
  function highlight(post, label, theme) {
    add(theme, `<h2>${T(label)}</h2>
      <a class="yr-feature" href="#post/${esc(post.id)}" aria-label="${T('Открыть пост')}">
        ${photo(post)}<span>${date(post)} <b>↗</b></span>
      </a>
      <blockquote>${esc(post.title)}</blockquote>
      <div class="yr-pair"><b><span class="sr">${T('Рейтинг')}</span>↑ ${fmt(post.score)}</b>
        <b><span class="sr">${T('Комментарии')}</span><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M5 18a10 10 0 1 1 5 3l-6 1z"/></svg> ${fmt(post.count)}</b></div>`);
  }

  if (top) highlight(top, 'Пост года', 'night');
  if (stats.photos.length >= 2 || (stats.pictures && !top?.images && !discussed?.images)) {
    const prints = stats.photos.map(({ post, index }, i) => `
      <a href="#post/${esc(post.id)}" style="--i:${i}" aria-label="${esc(post.title)}">${photo(post, index)}
        <span>${date(post)}</span></a>`).join('');
    add('album', `<h2>${T('Год в кадрах')}</h2><div class="yr-prints">${prints}</div>${line('Фото в постах', stats.pictures)}`);
  }
  if (author) {
    const { best, count, releases, total } = author;
    const icons = programs.filter(a => !a.released || new Date(a.released).getFullYear() <= year)
      .sort((a, b) => b.downloads - a.downloads).slice(0, 3)
      .map(a => `<img src="${a.icon}" alt="${esc(a.name)}">`).join('');
    add('ice', `<h2>${T('Твои программы')}</h2><div class="yr-icons">${icons}</div>
      ${line('В каталоге', count)}${line('Новые релизы', releases)}
      ${line('Посты об обновлениях', stats.updates)}
      ${line('Комментарии пользователей', stats.reviews)}`);
    if (best) {
      add('night', `<div class="yr-label">${T('Лидер по скачиваниям')}</div>
        <a class="yr-best" href="#app/${esc(best.id)}"><img src="${best.icon}" alt="${esc(best.name)}"></a>
        <h2 class="yr-app">${esc(best.name)}</h2>${number(best.downloads)}
        <p>${T('Скачивания за всё время')}</p>
        ${count > 1 ? line('Все твои программы', total) : ''}`);
    }
    if (stats.ideas || stats.bugs) {
      add('pink', `${art('egg25')}<h2>${T('Обратная связь')}</h2>
        ${line('Идеи', stats.ideas)}${line('Сообщения о багах', stats.bugs)}`);
    }
  }
  if (days) {
    const chart = months.map((n, i) => `
      <div title="${month(i)} · ${fmt(n)}" aria-label="${month(i)} · ${fmt(n)}" role="img">
        <i style="height:${n / months[peak] * 100}%;--i:${i}" class="${n === months[peak] ? 'peak' : ''}"></i>
        <span aria-hidden="true">${month(i)[0]}</span>
      </div>`).join('');
    add('blue', `${number(days)}<div class="yr-label">${T('Дней с активностью')}</div>
      <div class="yr-chart">${chart}</div>
      <p>${T('Пик активности')}</p><h2 class="yr-month">${month(peak)}</h2>
      ${streak > 1 ? `<p>${T('Самая длинная серия — {n} дн.', { n: fmt(streak) })}</p>` : ''}`);
  }
  if (discussed?.count && discussed.id !== top?.id) highlight(discussed, 'Больше всего обсуждали', 'pink');
  if (posts || comments) {
    add('ice', `${art('egg07')}<h2>${T('Твой голос')}</h2>${line('Посты', posts)}${line('Комментарии', comments)}`);
  }
  if (messages) {
    const bubbles = ['egg04', 'egg36', stickerSrc(favorite) ? favorite : 'egg19']
      .map((id, i) => `<span style="--i:${i}"><img src="${stickerSrc(id)}" alt=""></span>`).join('');
    add('gold', `<div class="yr-bubbles">${bubbles}</div>${number(messages)}<div class="yr-label">${T('Отправлено сообщений')}</div>
      ${line('Чаты', chats)}${line('Голосовые', voice)}`);
  }
  if (stickerSrc(favorite)) {
    add('night', `<h2>${T('Стикер года')}</h2>${art(favorite)}
      ${line('Использований', uses)}${line('Всего стикеров', stickers)}`);
  }
  if (following || followers) {
    add('pink', `<h2>${T('Твой круг')}</h2><div class="yr-circle"><img src="${stickerSrc('egg34')}" alt=""></div>
      ${line('Новые подписчики', followers)}${line('Новые подписки', following)}`);
  }
  // На карточке только итоговые цифры, без названий постов и чатов.
  const metrics = [['Программ в каталоге', author?.count], ['Новые релизы', author?.releases],
    ['Скачивания за всё время', author?.total],
    ['Посты об обновлениях', stats.updates], ['Комментарии к программам', stats.reviews],
    ['Дней с активностью', days], ['Сообщения', messages], ['Посты', posts],
    ['Комментарии', comments], ['Стикеры', stickers], ['Новые подписчики', followers], ['Новые подписки', following]]
    .filter(([, n]) => n).slice(0, 7).map(([label, n]) => [T(label), fmt(n)]);
  const badge = author ? ['Разработчик', 'egg01']
    : stickers && stickers >= messages / 2 && stickers >= comments / 2 ? ['Мастер стикеров', 'egg37']
    : messages && messages >= Math.max(posts, comments) ? ['Душа чата', 'egg46']
    : posts && posts >= comments ? ['Рассказчик', 'egg07']
    : comments ? ['Голос ленты', 'egg04'] : ['Свои люди', 'egg34'];
  result.push({ theme: 'paper', badge: T(badge[0]), src: stickerSrc(badge[1]), metrics,
    html: '<canvas width="1080" height="1350" role="img"></canvas><div class="yr-export"></div>' });
  return result;
}

// Показываем ровно ту карточку, которую пользователь сможет сохранить.
async function drawCard(canvas, slide, name, year) {
  const egg = new Image();
  egg.src = slide.src;
  await Promise.all([egg.decode().catch(() => {}), document.fonts.ready]);
  if (!canvas.isConnected) return;
  const c = canvas.getContext('2d');
  const ink = '#0c1422', blue = '#1063c8';
  function label(text, x, y, size, color = ink, align = 'left', max = 940) {
    c.fillStyle = color;
    c.font = `800 ${size}px Onest, system-ui, sans-serif`;
    c.textAlign = align;
    c.fillText(text, x, y, max);
  }
  c.fillStyle = '#f2f6fc';
  c.fillRect(0, 0, 1080, 1350);
  const sky = c.createLinearGradient(0, 0, 1080, 520);
  sky.addColorStop(0, '#080e18');
  sky.addColorStop(.31, '#163967');
  sky.addColorStop(.68, '#1473e6');
  sky.addColorStop(1, '#101927');
  c.fillStyle = sky;
  c.fillRect(0, 0, 1080, 545);
  label('Яйца Cloud', 65, 87, 48, 'white');
  label(String(year), 1010, 88, 52, '#ffd166', 'right');
  c.strokeStyle = '#ffffffab';
  c.lineWidth = 6;
  for (let i = 0; i < 7; i++) {
    c.beginPath();
    c.ellipse(540, 232, 93 + 16 * i, 110 + 18 * i, i * .16, 0, Math.PI * 2);
    c.stroke();
  }
  if (egg.naturalWidth) c.drawImage(egg, 406, 117, 268, 268);
  label(slide.badge, 540, 516, 94, 'white', 'center');
  const chars = Array.from(name);
  label(chars.length > 24 ? chars.slice(0, 23).join('') + '…' : name, 540, 635, 56, blue, 'center');
  const h = Math.min(150, 632 / slide.metrics.length);
  const start = 993 - h * slide.metrics.length / 2;
  slide.metrics.forEach(([key, value], i) => {
    const y = start + i * h;
    c.fillStyle = ink;
    c.fillRect(64, y, 952, 3);
    label(key, 65, y + h / 2 + 17, 47, ink, 'left', 650);
    label(value, 1015, y + h / 2 + 20, 57, blue, 'right', 265);
  });
  c.fillStyle = ink;
  c.fillRect(64, start + h * slide.metrics.length, 952, 3);
}

// Контуры повторяют яйцо из знака Яйца Cloud.
function rings() {
  return `<svg class="yr-rings" viewBox="-160 -160 320 320" aria-hidden="true">
    ${Array.from({ length: 10 }, (_, i) => `<path style="--i:${i}" transform="rotate(${i * 6}) scale(${.38 + i * .108})"
      d="M0 -132C-54 -132 -108 -43 -108 24C-108 88 -60 130 0 130S108 88 108 24C108 -43 54 -132 0 -132Z"/>`).join('')}
  </svg>`;
}

function soundtrack(dialog, { song, T }, signal) {
  const button = dialog.querySelector('.yr-song');
  if (!song) return () => {};
  const audio = new Audio();
  audio.loop = true;
  audio.volume = song.volume;
  button.hidden = false;
  button.querySelector('span').textContent = song.title;
  if (song.cover) {
    const cover = new Image(28, 28);
    cover.alt = '';
    cover.src = song.cover;
    button.prepend(cover);
  }
  let url, enabled = song.volume > 0, running = false, failed = false;
  function sync() {
    button.setAttribute('aria-label', T(enabled ? 'Выключить звук' : 'Включить звук') + ' · ' + song.title);
    button.classList.toggle('muted', !enabled);
    button.classList.toggle('playing', !audio.paused);
  }
  function update() {
    if (!running || !enabled || !dialog.open || document.hidden) audio.pause();
    else if (url && audio.paused) audio.play().catch(error => {
      if (error.name !== 'AbortError') { enabled = false; sync(); }
    });
    sync();
  }
  function unavailable() {
    if (signal.aborted) return;
    failed = true;
    button.disabled = true;
    button.querySelector('span').textContent = T('Не получилось воспроизвести песню.');
    enabled = false;
    sync();
  }
  audio.onplay = audio.onpause = sync;
  audio.onerror = unavailable;
  button.onclick = () => {
    enabled = !enabled;
    if (enabled && !audio.volume) audio.volume = .65;
    update();
  };
  sync();
  song.load().then(blob => {
    if (!dialog.open || signal.aborted) return;
    audio.src = url = URL.createObjectURL(blob);
    update();
  }).catch(unavailable);
  signal.addEventListener('abort', () => {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    if (url) URL.revokeObjectURL(url);
  }, { once: true });
  return play => { running = play && !failed; update(); };
}

export async function showRecap(options) {
  const { T, name, signal, android, user, cache } = options;
  const dialog = document.createElement('dialog');
  dialog.className = 'yr';
  dialog.dataset.color = 'cover';
  dialog.setAttribute('aria-label', T('Итоги года'));
  dialog.innerHTML = `
    <div class="yr-progress" aria-hidden="true"></div>
    <header><img src="assets/favicon.svg" width="27" height="27" alt=""><b>Яйца Cloud</b>
      <span class="yr-date"></span><select hidden aria-label="${T('Год')}"></select>
      <button type="button" class="yr-pause" hidden></button>
      <button type="button" class="yr-close" aria-label="${T('Закрыть')}">×</button></header>
    <section aria-live="polite" aria-atomic="true"></section>
    <footer>
      <button type="button" class="yr-back" aria-label="${T('Назад')}">←</button>
      <button type="button" class="yr-song" hidden><i aria-hidden="true"></i><span></span></button>
      <button type="button" class="yr-next"></button>
    </footer>`;
  const find = sel => dialog.querySelector(sel);
  const main = find('section'), back = find('.yr-back'), next = find('.yr-next'), select = find('select');
  const controller = new AbortController();
  const close = () => dialog.close();
  signal.addEventListener('abort', close, { once: true });
  const closed = new Promise(resolve => dialog.addEventListener('close', () => {
    controller.abort();
    progress?.cancel();
    signal.removeEventListener('abort', close);
    dialog.remove();
    resolve();
  }, { once: true }));
  let years, year = recapYear(new Date(), user.metadata?.creationTime), slides, index, state;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pause = find('.yr-pause');
  let progress, paused = false, music;
  function playback() {
    const active = !paused && !document.hidden && dialog.open;
    dialog.classList.toggle('is-paused', !active);
    pause.setAttribute('aria-label', T(paused ? 'Продолжить' : 'Пауза'));
    pause.innerHTML = paused ? '▶' : '<i></i>';
    if (progress) active ? progress.play() : progress.pause();
    music(active && index > 0);
  }
  pause.onclick = () => { paused = !paused; playback(); };
  document.addEventListener('visibilitychange', playback, { signal: controller.signal });
  window.addEventListener('pagehide', close, { signal: controller.signal });

  const images = new Map();
  function showPhoto(img) {
    const id = img.dataset.photo;
    if (!images.has(id)) images.set(id, options.loadImage(id).catch(() => ''));
    images.get(id).then(src => {
      if (!src || !img.isConnected) return;
      img.src = src;
      img.classList.add('loaded');
    });
  }
  function paint(i) {
    if (!slides[i]) return;
    progress?.cancel();
    progress = null;
    index = i;
    const slide = slides[i], last = i === slides.length - 1;
    const auto = i > 0 && !last && !reduced;
    dialog.dataset.color = slide.theme;
    find('.yr-progress').innerHTML = slides.map((_, n) =>
      `<i class="${n <= i ? 'seen' : ''}"><b></b></i>`).join('');
    main.innerHTML = `<div class="yr-page">${slide.html}</div>`;
    main.scrollTop = 0;
    main.querySelectorAll('.yr-art, .yr-best').forEach(el => el.insertAdjacentHTML('afterbegin', rings()));
    const circle = find('.yr-circle');
    if (circle) {
      const peers = years.get(year).circle;
      options.loadPeople(peers).then(() => {
        if (!circle.isConnected) return;
        peers.forEach((uid, n) => circle.insertAdjacentHTML('beforeend',
          `<span style="--angle:${n * 360 / peers.length}deg">${options.ava(uid, 58)}</span>`));
      }).catch(console.error);
    }
    main.querySelectorAll('[data-photo]').forEach(showPhoto);
    const value = find('[data-value]');
    if (value && !reduced) {
      const start = performance.now(), n = Number(value.dataset.value);
      function tick(now) {
        if (!value.isConnected) return;
        const k = Math.min(1, Math.max(0, (now - start) / 720));
        value.textContent = Math.round(n * (1 - (1 - k) ** 3)).toLocaleString(options.lang);
        if (k < 1) requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    }
    back.disabled = i === 0;
    back.hidden = i === 0;
    next.setAttribute('aria-label', T(slides.length === 1 ? 'Закрыть' : last ? 'Сначала' : i ? 'Дальше' : 'Смотреть'));
    next.textContent = slides.length === 1 ? T('Закрыть') : last ? '↺' : i ? '→' : T('Смотреть') + ' →';
    pause.hidden = !i || (!auto && !options.song);
    if (!i) paused = false;
    if (auto) {
      progress = dialog.querySelectorAll('.yr-progress b')[i].animate(
        [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 7200, fill: 'both' });
      progress.onfinish = () => { if (!paused && dialog.open && index === i) paint(i + 1); };
    }
    playback();
    if (slide.metrics) exportCard(slide).catch(console.error);
  }
  async function exportCard(slide) {
    const canvas = find('canvas'), tools = find('.yr-export');
    const text = [`Яйца Cloud · ${year} · ${name}`, slide.badge, ...slide.metrics.map(row => row.join(' — '))].join('\n');
    canvas.setAttribute('aria-label', text);
    const copy = document.createElement('button');
    copy.textContent = T('Копировать текст');
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(text); copy.textContent = T('Скопировано'); }
      catch {
        const input = document.createElement('textarea');
        input.readOnly = true;
        input.value = text;
        tools.replaceChildren(input);
        input.select();
      }
    };
    tools.append(copy);
    await drawCard(canvas, slide, name, year);
    if (!canvas.isConnected || android) return;
    const save = document.createElement('a');
    save.textContent = T('Скачать PNG');
    save.download = `yaytsa-${year}.png`;
    save.href = canvas.toDataURL('image/png');
    tools.prepend(save);
  }
  function choose(y) {
    year = y;
    slides = stories(years.get(y), options);
    paint(0);
  }
  async function load() {
    state = 'loading';
    main.textContent = T('Собираем итоги…');
    next.disabled = back.disabled = true;
    next.textContent = T('Загрузка…');
    const request = new AbortController();
    const cancel = () => request.abort();
    controller.signal.addEventListener('abort', cancel);
    const timeout = setTimeout(cancel, 45000);
    try {
      // Повторный просмотр за пять минут не перечитывает Firestore. Кэш живёт только в текущем сеансе.
      years = cache.expires > Date.now() && cache.years.has(year)
        ? cache.years : await loadRecap({ ...options, signal: request.signal, selected: year });
      if (!dialog.open) return;
      if (cache.years !== years) Object.assign(cache, { years, expires: Date.now() + 300000 });
      select.hidden = years.size < 2;
      find('.yr-date').textContent = select.hidden ? year : '';
      select.innerHTML = [...years.keys()].sort((a, b) => b - a).map(y => `<option>${y}</option>`).join('');
      select.value = String(year);
      choose(year);
      state = 'ready';
    } catch (error) {
      cancel();
      if (!dialog.open) return;
      console.error(error);
      state = 'error';
      main.textContent = T('Не удалось загрузить итоги года.');
      next.textContent = T('Попробовать снова');
    } finally {
      clearTimeout(timeout);
      controller.signal.removeEventListener('abort', cancel);
      next.disabled = false;
    }
  }
  find('.yr-close').onclick = close;
  select.onchange = () => choose(Number(select.value));
  back.onclick = () => paint(index - 1);
  next.onclick = () => {
    if (state === 'error') return load();
    if (slides.length === 1) return close();
    paint((index + 1) % slides.length);
  };
  dialog.onclick = e => {
    if (e.target.closest('a[href^="#"]')) return close();
    if (main.contains(e.target) && !e.target.closest('a, button, .yr-export, canvas') && state === 'ready') {
      const rect = main.getBoundingClientRect();
      if (e.clientX < rect.left + rect.width * .32 && index > 0) paint(index - 1);
      else if (index < slides.length - 1) paint(index + 1);
    }
    if (e.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) close();
  };
  dialog.onkeydown = e => {
    if (state !== 'ready' || e.target === select || e.target.tagName === 'TEXTAREA') return;
    if (e.code === 'Space' && !pause.hidden && e.target === dialog) { e.preventDefault(); pause.click(); }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      paint(index + (e.key === 'ArrowRight' ? 1 : -1));
    }
  };
  let touch;
  main.ontouchstart = e => { touch = e.touches.length === 1 && !e.target.closest('.yr-export') ? e.touches[0] : null; };
  main.ontouchend = e => {
    if (!touch || state !== 'ready') return;
    const dx = e.changedTouches[0].clientX - touch.clientX, dy = e.changedTouches[0].clientY - touch.clientY;
    if (Math.abs(dx) > Math.max(45, Math.abs(dy) * 1.5)) paint(index + (dx > 0 ? -1 : 1));
    touch = null;
  };
  document.body.append(dialog);
  dialog.showModal();
  options.onOpen?.();
  options.pauseMedia();
  music = soundtrack(dialog, options, controller.signal);
  load();
  return closed;
}
