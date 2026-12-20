import { SONG_MAX, SONG_UPLOAD_MAX, SONG_CHUNK, SONG_SLOTS, songPartCount, songTitle, mp3Header, validSong } from './profile-song.js?v=1';
// Соцчасть: профили с @именем, посты с ветками комментариев, голоса, подписки, личные чаты.
// Сервера нет: всё пишет браузер, а честность записей проверяют правила в firestore.rules.
import { openImage as viewImages } from './viewer.js?v=3';
import { decodeVoiceWave, validWave, wavePath } from './voice-wave.js?v=2';
import { eggIcon } from './egg-icons.js?v=1';

const USERNAME_RE = /^[a-z0-9_]{1,20}$/;
// Картинки хранятся строкой в базе. Показываем только такие, SVG и прочее сюда не пройдёт.
const DATA_IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
// Соцсети в профиле: [id, подпись, сайты]. Значок лежит в assets/net/<id>.svg.
const NETS = [
  ['youtube', 'YouTube', ['youtube.com', 'youtu.be']],
  ['tiktok', 'TikTok', ['tiktok.com']],
  ['instagram', 'Instagram', ['instagram.com']],
  ['telegram', 'Telegram', ['t.me', 'telegram.me']],
  ['discord', 'Discord', ['discord.gg', 'discord.com']],
  ['twitch', 'Twitch', ['twitch.tv']],
  ['github', 'GitHub', ['github.com']],
  ['x', 'X', ['x.com', 'twitter.com']],
  ['vk', 'VK', ['vk.com', 'vk.ru']],
  ['soundcloud', 'SoundCloud', ['soundcloud.com']],
];

// Ссылку пишет посетитель: пускаем только https на сайт этой соцсети.
function cleanLink(hosts, raw) {
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    url.protocol = 'https:';
    const host = url.hostname.toLowerCase();
    return hosts.some(h => host === h || host.endsWith(`.${h}`)) ? url.href : '';
  } catch {
    return '';
  }
}

const EMOJI = '😀 😂 🤣 😅 😊 😍 🥰 😘 😎 🤩 🤔 😏 🙄 😭 🥲 😡 🤯 😱 🤡 💀 👀 👍 👎 👏 🙏 🤝 💪 🫡 ❤️ 🔥 ✨ 🎉 💯 🚀 🥚 🐣 🍳 🐔 🍆 💩'.split(' ');

// Стикеры с яйцами: файлы лежат в assets/stickers, в базе хранится только id.
// В выборе пак egg01..egg51 (.webp); старые .svg остаются, чтобы показывались уже отправленные.
const STICKERS = Array.from({ length: 51 }, (_, i) => `egg${String(i + 1).padStart(2, '0')}`);
const OLD_STICKERS = ['happy', 'laugh', 'love', 'cool', 'wink', 'party', 'think', 'shock', 'cry', 'angry', 'sleepy', 'dead'];
// Яйца Prime: цвета ника (те же, что у яиц-аватарок) и рамки аватарки. id совпадают со списками в firestore.rules.
const NAME_COLORS = [['blue', '#6FA8FF'], ['orange', '#FFB347'], ['violet', '#A58BFF'], ['pink', '#FF6F91'], ['mint', '#6BE3B4'], ['sky', '#5ED0F0'], ['coral', '#FF8A5B'], ['gold', '#FFC531'], ['rainbow', '']];
// Рамки аватарки: «Скорлупа» и по одной под каждый стиль профиля.
const FRAMES = ['shell', 'win95', 'aero', 'glass', 'terminal', 'y2k', 'neon', 'pixel', 'town'];
const HEX = /^#[0-9a-fA-F]{6}$/;
// Стили профиля (Prime): страница профиля целиком в стиле. Стиль важнее темы (цвет + узор).
const SKINS = [['win95', 'Windows 95'], ['aero', 'Frutiger Aero'], ['glass', 'Liquid Glass'], ['terminal', 'Терминал'], ['y2k', 'Y2K'], ['neon', 'Неон'], ['pixel', 'Пиксели'], ['town', 'Подводный городок']];
// Цвета темы профиля: приглушённые, чтобы текст на них читался и в тёмной, и в светлой теме.
const THEME_COLORS = ['#7a3b52', '#2f5d8a', '#5b4a9e', '#2e7d6b', '#8a5a2b', '#9e3b3b', '#3d6e2f', '#4a4f5c'];
export const stickerSrc = id => (STICKERS.includes(id) ? eggIcon(id) : OLD_STICKERS.includes(id) ? `assets/stickers/${id}.svg` : '');

// Соцсеть узнаём по самой ссылке.
const netOf = raw => NETS.find(([, , hosts]) => cleanLink(hosts, raw));
const netIcon = raw => `assets/net/${netOf(raw)?.[0] || 'link'}.svg`;

// Название программы в хэштеге: без пробелов, чтобы тег был одним словом.
const appTag = name => name.replace(/\s+/g, '');
const TAG_RE = /(^|[\s(])#([\p{L}\p{N}_-]{1,60})/gu;
const EGG_COLORS = ['#6FA8FF', '#FFB347', '#A58BFF', '#FF6F91', '#6BE3B4', '#5ED0F0', '#FF8A5B', '#FFC531'];

const ICON = {
  reply: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v4"/></svg>',
  copy: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>',
  clock: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  smile: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1.8 2 5.2 2 7 0M9 9.5h.01M15 9.5h.01"/></svg>',
  check: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  ul: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M10 6h10M10 12h10M10 18h10"/><circle cx="5" cy="6" r="1" fill="currentColor"/><circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="5" cy="18" r="1" fill="currentColor"/></svg>',
  ol: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 6h10M10 12h10M10 18h10M4 4.5l1.5-1V8M3.8 14.2c.3-.7 2.2-1 2.2.3 0 1-2.2 1.8-2.2 2.9H6"/></svg>',
  hr: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 12h18M8 6h8M8 18h8" opacity=".45"/><path d="M3 12h18"/></svg>',
  up: '<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.8 2.8 10.6h4.6v6.6h5.2v-6.6h4.6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  down: '<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 17.2 2.8 9.4h4.6V2.8h5.2v6.6h4.6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  comment: '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M10 3c4.4 0 7.5 2.9 7.5 6.5S14.4 16 10 16c-1 0-2-.1-2.9-.4L3 17.2l1.2-3.4C3 12.7 2.5 11.2 2.5 9.5 2.5 5.9 5.6 3 10 3z" stroke-linejoin="round"/></svg>',
  share: '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M12 4l5 5-5 5M17 9H9c-3 0-5 2-5 5v2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  dots: '<svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><circle cx="4" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="16" cy="10" r="1.6"/></svg>',
  back: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  plus: '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M10 4v12M4 10h12" stroke-linecap="round"/></svg>',
  minus: '<svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 10h12" stroke-linecap="round"/></svg>',
  send: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 12l16-8-6 16-2.5-6.5z" stroke-linejoin="round"/></svg>',
  chat: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" stroke-linejoin="round"/></svg>',
  image: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5"/><path d="M21 16l-5-5-8 8" stroke-linejoin="round"/></svg>',
  video: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/></svg>',
  smile: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 14c1 1.5 2.3 2.2 4 2.2s3-.7 4-2.2M9 9.5v.5M15 9.5v.5"/></svg>',
  sticker: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h14a1 1 0 0 1 1 1v9l-6 6H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M14 20v-5a1 1 0 0 1 1-1h5"/></svg>',
  tick: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 13l5 5L19 7"/></svg>',
  ticks: '<svg width="20" height="16" viewBox="0 0 30 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13l5 5L18 7"/><path d="M14 17l1 1L25 7"/></svg>',
  mic: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  play: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>',
  pause: '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>',
  edit: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z" stroke-linejoin="round"/></svg>',
  bell: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4" stroke-linecap="round"/></svg>',
  muted: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4M4 4l16 16" stroke-linecap="round"/></svg>',
  trash: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 7h16M10 7V4h4v3M6 7l1 13h10l1-13" stroke-linejoin="round"/></svg>',
  egg: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 3.25c-3.52 0-7 5.94-7 10.1a7 7 0 1 0 14 0c0-4.16-3.48-10.1-7-10.1Z" stroke-linejoin="round"/></svg>',
  bookmark: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z" stroke-linejoin="round"/></svg>',
  folder: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/></svg>',
  tasks: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8 12 2.5 2.5L16 9"/></svg>',
  clip: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m9 13 6-6a2 2 0 0 1 3 3l-8 8a4 4 0 0 1-6-6l9-9"/></svg>',
  file: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h8l4 4v14H6zM14 3v5h5"/></svg>',
  right: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
};

const TASK_CHUNK = 700 * 1024;
const TASK_FILE_MAX = 3 * 1024 * 1024;

const CHAT_TEXT_LIMIT = 2000;
const PRIME_CHAT_TEXT_LIMIT = 8000;

export function chatComposer(T, emoji = '', stickers = '', canSchedule = true) {
  const tool = (label, icon) => `<button type="button" class="r-iconbtn" aria-label="${T(label)}">${icon}</button>`;
  return `<form class="r-chat-form" data-s-form="chat">
    ${emoji || tool('Эмодзи', ICON.smile)}
    ${stickers || tool('Стикеры', ICON.sticker)}
    <label class="r-iconbtn r-chat-photo" title="${T('Отправить фото')}">${ICON.image}<span class="sr">${T('Отправить фото')}</span>
      <input class="sr" type="file" accept="image/*,.heic,.heif" data-chat-photo></label>
    <span class="r-chat-staged" hidden></span>
    <textarea name="text" rows="1" maxlength="${PRIME_CHAT_TEXT_LIMIT}" aria-label="${T('Сообщение')}" placeholder="${T('Сообщение')}"></textarea>
    <span class="r-rec"><i></i><b data-rec-time>0:00</b><button type="button" class="link linkbtn" data-rec-cancel>${T('Отмена')}</button></span>
    <button type="button" class="r-iconbtn r-mic" data-rec-start title="${T('Записать голосовое')}" aria-label="${T('Записать голосовое')}">${ICON.mic}</button>
    ${canSchedule ? `<button type="button" class="r-iconbtn r-later" data-s-later title="${T('Отправить позже')}" aria-label="${T('Отправить позже')}">${ICON.clock}</button>` : ''}
    <button class="r-send" aria-label="${T('Отправить')}">${ICON.send}</button>
  </form>`;
}

export function chatTasksButton(T) {
  return `<button type="button" class="r-iconbtn r-tasks-toggle" aria-label="${T('Задачи чата')}" title="${T('Задачи чата')}" aria-controls="chat-tasks" aria-expanded="false">${ICON.tasks}</button>`;
}

export function chatReceipt(T, read) {
  return `<span class="r-ticks${read ? ' read' : ''}" role="img" aria-label="${T(read ? 'Прочитано' : 'Отправлено')}">${read ? ICON.ticks : ICON.tick}</span>`;
}

function chatMenuItem(icon, label, attrs, danger = false) {
  return `<button type="button" role="menuitem" class="r-ctx-item${danger ? ' danger' : ''}" ${attrs}>${icon}<span>${label}</span></button>`;
}

function placeTaskMenu(menu, at) {
  const anchor = at.getBoundingClientRect?.();
  const x = anchor ? anchor.left : at.x;
  const y = anchor ? anchor.bottom : at.y;
  menu.style.left = `${Math.min(innerWidth - menu.offsetWidth - 8, Math.max(8, x))}px`;
  menu.style.top = `${y + menu.offsetHeight + 8 > innerHeight ? Math.max(8, y - menu.offsetHeight) : y}px`;
  menu.querySelector('button')?.focus({ preventScroll: true });
}
function placeChatMenu(menu, at, focus = true) {
  if (menu.id !== 'react-pick') return placeTaskMenu(menu, at);
  const anchor = at.getBoundingClientRect?.();
  const x = anchor ? anchor.left : at.x;
  const y = anchor ? anchor.bottom : at.y;
  const viewport = window.visualViewport;
  const left = (viewport?.offsetLeft || 0) + 8;
  const top = (viewport?.offsetTop || 0) + 8;
  const right = left + (viewport?.width || innerWidth) - 16;
  const bottom = top + (viewport?.height || innerHeight) - 16;
  menu.style.maxWidth = `${Math.max(1, Math.min(380, right - left))}px`;
  menu.style.maxHeight = `${Math.max(1, bottom - top)}px`;
  menu.classList.toggle('is-scrollable', menu.scrollHeight > menu.clientHeight);
  const maxLeft = Math.max(left, right - menu.offsetWidth);
  const maxTop = Math.max(top, bottom - menu.offsetHeight);
  menu.style.left = `${Math.min(maxLeft, Math.max(left, x))}px`;
  const above = (anchor?.top ?? y) - menu.offsetHeight;
  const preferred = y + menu.offsetHeight <= bottom || above < top ? y : above;
  menu.style.top = `${Math.min(maxTop, Math.max(top, preferred))}px`;
  if (focus) menu.querySelector('button')?.focus({ preventScroll: true });
}

function bindChatContextMenu(scope, findItem, open, ignoreMouse = () => false, allowTouch = true) {
  let hold;
  const cancel = () => clearTimeout(hold);
  scope.addEventListener('contextmenu', event => {
    const item = findItem(event.target);
    if (!item || ignoreMouse(event.target) || getSelection()?.toString()) return;
    event.preventDefault();
    cancel();
    open(item, { x: event.clientX, y: event.clientY });
  });
  scope.addEventListener('touchstart', event => {
    const item = findItem(event.target);
    cancel();
    if (!allowTouch || !item || event.touches.length !== 1) return;
    const { clientX: x, clientY: y } = event.touches[0];
    hold = setTimeout(() => {
      if (!item.isConnected) return;
      navigator.vibrate?.(10);
      open(item, { x, y });
    }, 450);
  }, { passive: true });
  for (const type of ['touchend', 'touchmove', 'touchcancel']) {
    scope.addEventListener(type, cancel, { passive: true });
  }
}

// A gesture starts only on message content, not links, quote/reaction controls, or media.
export function bindSwipeReply(scope, reply, menuOpen) {
  let drag;
  const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finish = (event, released = false) => {
    if (!drag || (event && drag.id !== event.pointerId)) return;
    const { row, bubble, arrow, sign, distance, active, target } = drag;
    drag = null;
    arrow?.remove();
    if (active && distance && bubble.isConnected) {
      bubble.style.removeProperty('translate');
      if (!reducedMotion()) bubble.animate?.([{ translate: `${distance * sign}px` }, { translate: '0px' }], { duration: 135, easing: 'ease-out' });
    }
    if (released && active && distance >= 48 && row.isConnected) reply(target);
  };
  scope.addEventListener('pointerdown', event => {
    if (event.pointerType !== 'touch') return;
    if (drag) return finish();
    if (!event.isPrimary || menuOpen() || getSelection()?.toString()) return;
    if (event.target.closest('a, button, input, textarea, .r-media, .r-voice, img, video, audio')) return;
    const bubble = event.target.closest('.r-bubble');
    const row = bubble?.closest('.r-msg[data-mid]');
    if (!row) return;
    drag = {
      id: event.pointerId, row, bubble, target: row.dataset.mid,
      sign: row.classList.contains('mine') ? 1 : -1,
      x: event.clientX, y: event.clientY, at: event.timeStamp, distance: 0,
    };
  });
  scope.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return;
    const { row, bubble, x, y, at, sign } = drag;
    if (!row.isConnected || menuOpen()) return finish(event);
    const dx = (event.clientX - x) * sign;
    const dy = Math.abs(event.clientY - y);
    if (!drag.active) {
      if (event.timeStamp - at >= 450 || dy >= 10 && dy * 1.4 >= Math.abs(dx) || dx <= -10) return finish(event);
      if (dx < 12 || dx < dy * 1.4) return;
      drag.active = true;
      const arrow = drag.arrow = document.createElement('span');
      arrow.className = 'r-swipe-reply';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.innerHTML = ICON.reply;
      row.append(arrow);
    }
    drag.distance = Math.max(0, Math.min(60, dx));
    if (!reducedMotion()) bubble.style.translate = `${drag.distance * sign}px`;
    drag.arrow.classList.toggle('ready', drag.distance >= 48);
  });
  scope.addEventListener('pointerup', event => finish(event, true));
  scope.addEventListener('pointercancel', event => finish(event));
  scope.addEventListener('lostpointercapture', event => finish(event));
}

export function chatTasksPanel(T, canAdd = true, commentLimit = CHAT_TEXT_LIMIT) {
  return `<aside class="r-tasks" id="chat-tasks" aria-labelledby="chat-tasks-title">
    <div class="r-tasks-overview">
    <header class="r-tasks-head">
      <button type="button" class="r-iconbtn r-tasks-back" aria-label="${T('Назад к переписке')}">${ICON.back}</button>
      <button type="button" class="r-iconbtn r-proj-back" aria-label="${T('К проектам')}" title="${T('К проектам')}">${ICON.back}</button>
      <span class="r-tasks-icon">${ICON.tasks}</span>
      <div class="r-tasks-title">
        <small>${T('Задачи чата')}</small>
        <h2 id="chat-tasks-title">${T('Задачи чата')}</h2>
      </div>
    </header>
    ${canAdd ? `<form class="r-tasks-form">
      <input name="task" type="text" maxlength="240" required autocomplete="off">
      <button type="submit" class="r-iconbtn">${ICON.plus}</button>
    </form>` : ''}
    <div class="r-tasks-progress" hidden><i></i></div>
    <p class="r-tasks-status" role="status"></p>
    <div class="r-tasks-body">
      <ul class="r-proj-list"></ul>
      <ul class="r-tasks-list"></ul>
      <details class="r-tasks-archive" hidden>
        <summary>${ICON.right}<span></span><b></b></summary>
        <ul></ul>
      </details>
    </div>
    </div>
    <section class="r-task-detail" aria-labelledby="chat-task-name" hidden>
      <header class="r-tasks-head">
        <button type="button" class="r-iconbtn r-task-back" aria-label="${T('К списку задач')}">${ICON.back}</button>
        <span class="r-task-crumb">${T('Задачи чата')}</span>
      </header>
      <div class="r-task-content">
        <h3 id="chat-task-name"></h3>
        <button type="button" class="link linkbtn r-task-source" hidden>${T('К исходному сообщению')}</button>
        <div class="r-task-section">
          <div class="r-task-section-head">
            <h4>${T('Вложения')}</h4>
            ${canAdd ? `<button type="button" class="r-iconbtn r-task-attach" aria-label="${T('Прикрепить файлы')}" title="${T('Прикрепить файлы')}">${ICON.clip}</button>
            <input type="file" multiple hidden>` : ''}
          </div>
          <ul class="r-task-files"></ul>
        </div>
        <div class="r-task-section">
          <h4>${T('Комментарии')}</h4>
          <ol class="r-task-comments"></ol>
        </div>
      </div>
      <p class="r-task-feedback" role="status" hidden></p>
      ${canAdd ? `<form class="r-task-comment">
        <div class="r-task-editing" hidden>
          <span>${T('Редактирование комментария')}</span>
          <button type="button" class="link linkbtn">${T('Отмена')}</button>
        </div>
        <textarea name="comment" rows="1" maxlength="${commentLimit}" required aria-label="${T('Комментарий к задаче')}" placeholder="${T('Написать комментарий…')}"></textarea>
        <button type="submit" class="r-send" aria-label="${T('Отправить комментарий')}">${ICON.send}</button>
      </form>` : ''}
    </section>
  </aside>`;
}

const taskRank = task => task.rank || `${String(task.createdAt?.toMillis?.() || 0).padStart(15, "0")}:${task.id}`;
const compareTaskRank = (a, b) => {
  const left = taskRank(a), right = taskRank(b);
  return left < right ? -1 : left > right ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
};
const taskActor = task => task.done && task.doneBy && task.doneAt?.toMillis?.() === task.doneByAt?.toMillis?.() ? task.doneBy : null;

export function bindChatTasks(chat, { T, add, addProject, moveTask, swapTasks, reorderTasks, renameProject, setProjectFinished, toggle, fail, subscribe, comment, editComment, deleteComment, attach, download, identify, uid, jumpToSource, commentLimit = () => CHAT_TEXT_LIMIT }) {
  const panel = chat.querySelector('.r-tasks');
  const opener = chat.querySelector('.r-tasks-toggle');
  const back = panel.querySelector('.r-tasks-back');
  const projectBack = panel.querySelector('.r-proj-back');
  const title = panel.querySelector('#chat-tasks-title');
  const form = panel.querySelector('.r-tasks-form');
  const formInput = form?.elements.task;
  const formButton = form?.querySelector('button');
  const list = panel.querySelector('.r-tasks-list');
  const projectList = panel.querySelector('.r-proj-list');
  const archive = panel.querySelector('.r-tasks-archive');
  const archiveList = archive.querySelector('ul');
  const progress = panel.querySelector('.r-tasks-progress');
  const crumb = panel.querySelector('.r-task-crumb');
  const status = panel.querySelector('.r-tasks-status');
  const overview = panel.querySelector('.r-tasks-overview');
  const detail = panel.querySelector('.r-task-detail');
  const detailBack = detail.querySelector('.r-task-back');
  const taskName = detail.querySelector('h3');
  const sourceButton = detail.querySelector('.r-task-source');
  const content = detail.querySelector('.r-task-content');
  const files = detail.querySelector('.r-task-files');
  const comments = detail.querySelector('.r-task-comments');
  const commentForm = detail.querySelector('.r-task-comment');
  const commentInput = commentForm?.elements.comment;
  const commentSubmit = commentForm?.querySelector('[type=submit]');
  const editingBar = commentForm?.querySelector('.r-task-editing');
  const pick = detail.querySelector('[type=file]');
  const attachBtn = detail.querySelector('.r-task-attach');
  const feedback = detail.querySelector('.r-task-feedback');
  let items = [];
  let pendingOrder = null;
  let disposedTasks = false;
  const clearPendingOrder = () => {
    clearTimeout(pendingOrder?.timer);
    pendingOrder = null;
  };
  const orderState = (order, tasks) => {
    const byId = new Map(tasks.map(t => [t.id, t]));
    let before = true, after = true;
    for (const [id, ranks] of order.ranks) {
      const t = byId.get(id);
      if (!t || t.done || (t.project || '') !== order.project) return 'changed';
      const rank = taskRank(t);
      before &&= rank === ranks.before;
      after &&= rank === ranks.after;
    }
    return after ? 'after' : before ? 'before' : 'changed';
  };
  let projects = [];
  let projectsLoaded = false;
  let tasksMessage = '';
  let current = null;          // null — список проектов, id проекта или '' — задачи без проекта
  let pending = null;          // ссылка на задачу и, при наличии, комментарий
  let active = null;
  let editing = null;
  let stopEntries;
  let dismissActions;
  let actionsFor;
  const report = text => { feedback.textContent = text; feedback.hidden = !text; };
  const growComment = () => {
    if (!commentInput?.getClientRects().length || CSS.supports('field-sizing', 'content')) return;
    commentInput.style.blockSize = '0px';
    commentInput.style.blockSize = `${commentInput.scrollHeight}px`;
  };
  commentInput?.addEventListener('input', growComment);
  const observer = commentInput && new ResizeObserver(growComment);
  observer?.observe(detail);
  const setEditing = entry => {
    if (!commentInput) return;
    const draft = editing?.draft ?? commentInput.value;
    editing = entry ? { id: entry.id, draft } : null;
    editingBar.hidden = !editing;
    commentInput.value = entry?.text ?? draft;
    commentSubmit.innerHTML = editing ? ICON.check : ICON.send;
    commentSubmit.setAttribute('aria-label', T(editing ? 'Сохранить комментарий' : 'Отправить комментарий'));
    growComment();
  };
  const commentError = error => {
    console.error(error);
    if (error?.code === 'permission-denied') return T('Нет доступа к комментариям этой задачи.');
    if (['unavailable', 'deadline-exceeded'].includes(error?.code)) return T('Связь с сервером прервалась. Попробуйте ещё раз.');
    return T('Не удалось сохранить комментарий. Текст остался в поле.');
  };
  const showActions = (row, at, title, fill) => {
    if (actionsFor === row) return;
    dismissActions?.();
    const popup = document.createElement('div');
    popup.className = 'r-react-pick r-task-context';
    popup.setAttribute('role', 'menu');
    popup.setAttribute('aria-label', title);
    fill(popup);
    const controller = new AbortController();
    const { signal } = controller;
    dismissActions = restore => {
      controller.abort();
      popup.remove();
      actionsFor = null;
      dismissActions = null;
      if (restore) row.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', event => {
      if (!popup.contains(event.target)) dismissActions?.();
    }, { signal });
    document.addEventListener('scroll', e => { if (!popup.contains(e.target)) dismissActions?.(); }, { capture: true, signal });
    window.addEventListener('resize', () => dismissActions?.(), { signal });
    popup.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        event.preventDefault();
        dismissActions?.(true);
        return;
      }
      if (event.key === 'Tab') {
        dismissActions?.(true);
        return;
      }
      if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return;
      event.preventDefault();
      const buttons = Array.from(popup.querySelectorAll('button'));
      const step = event.key === 'ArrowDown' ? 1 : -1;
      const next = buttons.at((buttons.indexOf(document.activeElement) + step) % buttons.length);
      next.focus({ preventScroll: true });
      next.scrollIntoView({ block: 'nearest' });
    });
    actionsFor = row;
    document.body.append(popup);
    placeChatMenu(popup, at);
  };
  const openActions = (entry, row, at = row) => showActions(row, at, T('Действия с комментарием'), popup => {
    popup.innerHTML = `<div class="r-ctx">
      ${commentForm ? chatMenuItem(ICON.edit, T('Изменить'), 'data-edit') : ''}
      ${chatMenuItem(ICON.trash, T('Удалить'), 'data-remove', true)}
    </div>`;
    popup.querySelector('[data-edit]')?.addEventListener('click', () => {
      dismissActions?.();
      if (commentInput.readOnly) return;
      setEditing(entry);
      commentInput.focus();
    });
    popup.querySelector('[data-remove]').onclick = async () => {
      dismissActions?.(true);
      if (commentInput?.readOnly) return;
      const session = active;
      const ok = await askDialog(T, { title: T('Удалить комментарий?'), ok: 'Удалить', danger: true });
      if (!ok || active !== session) return;
      try {
        await deleteComment(entry.id);
        if (editing?.id === entry.id && active === session) setEditing(null);
      } catch (error) {
        if (active === session) report(error?.code === 'permission-denied'
          ? T('Нет доступа к комментариям этой задачи.') : T('Не удалось удалить комментарий.'));
      }
    };
  });

  // Все три меню используют одинаковые отступы, позиционирование и управление с клавиатуры.
  const bindActions = (row, button, open, allowTouch = true) => {
    button.setAttribute('aria-haspopup', 'menu');
    button.setAttribute('aria-keyshortcuts', 'Shift+F10 ContextMenu');
    bindChatContextMenu(row, () => button, (_, at) => open(at), () => row.dataset.dragging === 'true', allowTouch);
    row.addEventListener('keydown', event => {
      if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
      event.preventDefault();
      open(button);
    });
    row.addEventListener('touchend', event => {
      if (actionsFor === button && event.cancelable) event.preventDefault();
    }, { passive: false });
    row.addEventListener('click', event => {
      if (actionsFor === button) { event.preventDefault(); event.stopPropagation(); }
    }, true);
  };
  const actionItem = (popup, icon, label, run) => {
    const menu = popup.querySelector('.r-ctx') || popup.appendChild(document.createElement('div'));
    menu.className = 'r-ctx';
    menu.insertAdjacentHTML('beforeend', chatMenuItem(icon, '', ''));
    const button = menu.lastElementChild;
    button.querySelector('span').textContent = label;
    button.onclick = async () => {
      dismissActions?.(true);
      try { await run(); } catch (error) { fail(error); }
    };
  };
  const projectInput = async (value = '') => {
    const name = await askDialog(T, {
      title: T(value ? 'Переименовать проект' : 'Новый проект'), input: true, value,
      placeholder: T('Название проекта'), maxLength: 80, ok: value ? 'Сохранить' : 'Создать проект',
    });
    return panel.isConnected && name?.trim();
  };
  const taskActions = (button, task, at) => {
    const title = T(task.project ? 'Перенести в проект' : 'Добавить в проект');
    showActions(button, at, title, popup => {
      if (swapTasks && !task.done && !pendingOrder) {
        const open = items.filter(t => (t.project || '') === (task.project || '') && !t.done).sort(compareTaskRank);
        const i = open.findIndex(t => t.id === task.id);
        for (const [step, icon, key] of [[-1, ICON.up, 'Переместить выше'], [1, ICON.down, 'Переместить ниже']]) {
          const neighbour = i >= 0 && open[i + step];
          if (neighbour) actionItem(popup, icon, T(key), () => swapTasks(task, neighbour));
        }
      }
      actionItem(popup, ICON.folder, title, () => showActions(button, at, T('Выберите проект'), picker => {
        for (const project of projects) {
          if (project.id === task.project) continue;
          actionItem(picker, ICON.folder, project.name, () => moveTask(task.id, project.id));
        }
        actionItem(picker, ICON.plus, T('Новый проект'), async () => {
          const name = await projectInput();
          if (name) await moveTask(task.id, null, name);
        });
      }));
      if (task.project) actionItem(popup, ICON.back, T('Убрать из проекта'), () => moveTask(task.id, null));
    });
  };
  const closeDetail = () => {
    dismissActions?.();
    const previous = active;
    active = null;
    stopEntries?.();
    stopEntries = null;
    detail.hidden = true;
    overview.hidden = false;
    editing = null;
    panel.querySelector(`button[data-task="${CSS.escape(previous?.id || '')}"]`)?.focus({ preventScroll: true });
  };
  const paintEntries = (entries, error, follow = false) => {
    dismissActions?.();
    const nearEnd = follow && content.scrollHeight - content.scrollTop - content.clientHeight < 40;
    const note = text => {
      const row = document.createElement('li');
      row.className = 'r-task-empty';
      row.textContent = text;
      return row;
    };
    const fileRows = [];
    const commentRows = [];
    for (const entry of entries) {
      const row = document.createElement('li');
      if (entry.kind === 'file') {
        row.innerHTML = `<button type="button" class="r-task-file">${ICON.file}<span></span><small></small></button>`;
        const button = row.firstElementChild;
        const size = entry.size >= 1048576 ? `${(entry.size / 1048576).toFixed(1)} ${T('МБ')}` : `${Math.ceil(entry.size / 1024)} ${T('КБ')}`;
        button.querySelector('span').textContent = entry.name;
        button.querySelector('small').textContent = size;
        button.title = entry.name;
        button.onclick = async () => {
          button.disabled = true;
          try { await download(entry); } catch (e) { fail(e); }
          finally { button.disabled = false; }
        };
        fileRows.push(row);
      } else {
        row.dataset.entry = entry.id;
        const who = identify(entry.from);
        row.innerHTML = '<header><b></b><time></time></header><p></p>';
        row.querySelector('b').textContent = who;
        const time = entry.createdAt?.toDate?.() || entry.date;
        if (time) {
          row.querySelector('time').dateTime = time.toISOString();
          row.querySelector('time').textContent = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'short', timeStyle: 'short' }).format(time);
        }
        if (entry.editedAt) row.querySelector('time').textContent += ` · ${T('изменено')}`;
        // Простая разметка без HTML. В редактор передаём исходный текст.
        const body = row.querySelector('p');
        let offset = 0;
        for (const match of entry.text.matchAll(/\*\*([^*\n]+)\*\*|`([^`\n]+)`/g)) {
          const part = document.createElement(match[1] ? 'strong' : 'code');
          part.textContent = match[1] || match[2];
          body.append(entry.text.slice(offset, match.index), part);
          offset = match.index + match[0].length;
        }
        body.append(entry.text.slice(offset));
        if (entry.from === uid) {
          row.tabIndex = 0;
          row.setAttribute('aria-haspopup', 'menu');
          row.setAttribute('aria-keyshortcuts', 'Shift+F10 ContextMenu');
          bindChatContextMenu(row, () => row, (_, at) => openActions(entry, row, at));
          row.addEventListener('keydown', event => {
            if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10')) return;
            event.preventDefault();
            openActions(entry, row);
          });
        }
        commentRows.push(row);
      }
    }
    files.replaceChildren(...(fileRows.length ? fileRows : [note(error || T('Вложений пока нет.'))]));
    comments.replaceChildren(...(commentRows.length ? commentRows : [note(error || T('Комментариев пока нет.'))]));
    if (nearEnd) content.scrollTop = content.scrollHeight;
  };
  const openDetail = (task, commentId) => {
    const session = active = { id: task.id };
    taskName.textContent = task.text;
    if (sourceButton) {
      sourceButton.hidden = !task.sourceMessageId || !jumpToSource;
      sourceButton.onclick = sourceButton.hidden ? null : () => {
        show(false);
        jumpToSource(task.sourceMessageId);
      };
    }
    crumb.textContent = projectName(task.project || '');
    overview.hidden = true;
    detail.hidden = false;
    report('');
    if (commentForm) {
      commentForm.reset();
      editing = null;
      setEditing(null);
      commentInput.readOnly = commentSubmit.disabled = false;
      attachBtn.disabled = false;
    }
    paintEntries([], T('Загрузка…'));
    content.scrollTop = 0;
    detailBack.focus();
    let loaded = false;
    stopEntries = subscribe(task.id, (entries, error) => {
      if (active !== session) return;
      paintEntries(entries, error, loaded);
      if (commentId) {
        const target = comments.querySelector(`[data-entry="${CSS.escape(commentId)}"]`);
        if (target) {
          target.classList.add('r-task-target');
          target.scrollIntoView({ block: 'nearest' });
          commentId = null;
        }
      }
      loaded = !error;
    });
  };
  const submitDetail = async (control, action, field, onError = fail) => {
    const session = active;
    if (!session) return;
    control.disabled = true;
    if (field) field.readOnly = true;
    report('');
    try { await action(session.id); }
    catch (error) { if (active === session) onError(error); }
    finally {
      if (active === session) {
        control.disabled = false;
        if (field) field.readOnly = false;
      }
    }
  };
  detailBack.addEventListener('click', closeDetail);
  editingBar?.querySelector('button').addEventListener('click', () => {
    if (commentInput.readOnly) return;
    setEditing(null);
    commentInput.focus();
  });
  commentInput?.addEventListener('focus', () => { commentInput.maxLength = commentLimit(); });
  commentForm?.addEventListener('submit', event => {
    event.preventDefault();
    const text = commentInput.value.trim();
    if (!text || commentInput.readOnly) return;
    const limit = commentLimit();
    commentInput.maxLength = limit;
    if (text.length > limit) return report(T('Комментарий к задаче: максимум {n} символов.', { n: limit }));
    const session = active;
    const edit = editing;
    submitDetail(commentSubmit, async id => {
      if (edit) await editComment(edit.id, text);
      else await comment(id, text);
      if (active !== session) return;
      if (edit) setEditing(null);
      else {
        commentInput.value = '';
        growComment();
        content.scrollTop = content.scrollHeight;
      }
    }, commentInput, error => report(commentError(error)));
  });
  attachBtn?.addEventListener('click', () => pick.click());
  pick?.addEventListener('change', () => {
    const chosen = Array.from(pick.files);
    pick.value = '';
    if (!chosen.length) return;
    if (chosen.some(file => !file.size || file.size > TASK_FILE_MAX)) {
      report(T('Размер файла должен быть от 1 байта до 3 МБ.'));
      return;
    }
    submitDetail(attachBtn, async id => {
      report(T('Загружаем файлы…'));
      const session = active;
      try { for (const file of chosen) await attach(id, file); }
      finally { if (active === session) report(''); }
    });
  });
  const show = open => {
    chat.classList.toggle('tasks-open', open);
    opener.setAttribute('aria-expanded', String(open));
    (open ? (current === null ? back : projectBack) : opener).focus();
  };
  opener.addEventListener('click', () => show(true));
  back.addEventListener('click', () => show(false));
  const projectName = id => id ? projects.find(p => p.id === id)?.name || T('Проект') : T('Без проекта');
  // Цвет значка проекта — от названия, чтобы у каждого проекта был свой и не менялся.
  const hue = text => Array.from(text).reduce((sum, ch) => (sum * 31 + ch.codePointAt(0)) % 360, 7);
  const setView = next => {
    current = next;
    archive.open = false;
    draw();
    const body = panel.querySelector('.r-tasks-body');
    body.scrollTop = 0;
    if (next === null) panel.querySelector(`[data-project="${CSS.escape(lastProject || '')}"]`)?.focus({ preventScroll: true });
    else projectBack.focus({ preventScroll: true });
  };
  let lastProject = null;
  projectBack.addEventListener('click', () => { lastProject = current; setView(null); });
  panel.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.target.closest('.r-ctx')) return;
    if (active) { event.preventDefault(); closeDetail(); }
    else if (current !== null) { event.preventDefault(); lastProject = current; setView(null); }
    else if (back.getClientRects().length) { event.preventDefault(); show(false); }
  });
  form?.addEventListener('submit', async event => {
    event.preventDefault();
    const text = formInput.value.trim();
    if (!text || formInput.readOnly) return;
    const into = current;
    formInput.readOnly = formButton.disabled = true;
    try {
      if (into === null) {
        const id = await addProject(text);
        formInput.value = '';
        if (current === null) setView(id);
      } else {
        await add(text, into);
        formInput.value = '';
      }
    } catch (error) {
      fail(error);
    } finally {
      formInput.readOnly = formButton.disabled = false;
      formInput.focus({ preventScroll: true });
    }
  });
  const taskRow = task => {
    const row = document.createElement('li');
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    const mark = document.createElement('span');
    const details = document.createElement('button');
    checkbox.type = 'checkbox';
    checkbox.value = task.id;
    checkbox.checked = task.done;
    checkbox.disabled = !form;
    checkbox.setAttribute('aria-label', task.text);
    mark.className = 'r-task-mark';
    mark.setAttribute('aria-hidden', 'true');
    mark.innerHTML = ICON.check;
    label.append(checkbox, mark);
    details.type = 'button';
    details.className = 'r-task-open';
    details.dataset.task = task.id;
    details.setAttribute('aria-label', T('Открыть задачу: {name}', { name: task.text }));
    details.title = T('Комментарии и вложения');
    details.innerHTML = `<span><span class="r-task-text"></span><small class="r-task-done-by" hidden></small></span>${ICON.right}`;
    details.querySelector('.r-task-text').textContent = task.text;
    const who = taskActor(task);
    if (who) {
      const by = details.querySelector('.r-task-done-by');
      by.textContent = T('Выполнил(а): {name}', { name: identify(who) });
      by.hidden = false;
    }
    details.onclick = () => openDetail(task);
    const draggable = !!form && !!reorderTasks && !task.done;
    if (form && moveTask) bindActions(row, details, at => taskActions(details, task, at), !draggable);
    row.append(label, details);
    if (draggable) {
      row.dataset.reorderTask = task.id;
      details.firstElementChild.classList.add('r-task-drag-area');
    }
    return row;
  };
  // Тап открывает задачу; движение за её текст начинает перетаскивание без таймера.
  let drag = null;
  let suppressDragClick = false;
  const scrollBody = panel.querySelector('.r-tasks-body');
  const currentTasks = () => items.filter(t => (t.project || '') === current && !t.done).sort(compareTaskRank);
  const markDrop = y => {
    const rows = drag.rows;
    const peers = rows.filter(r => r !== drag.row);
    const next = peers.find(r => y < r.getBoundingClientRect().top + r.getBoundingClientRect().height / 2);
    const target = next || peers.at(-1);
    const where = next ? 'before' : 'after';
    if (drag.target && (drag.target !== target || drag.where !== where)) delete drag.target.dataset.drop;
    drag.target = target;
    drag.where = where;
    if (target) target.dataset.drop = where;
    drag.to = next ? peers.indexOf(next) : peers.length;
    drag.proxy.style.top = `${Math.round(y - drag.offset)}px`;
  };
  const dragFrame = () => {
    if (!drag?.proxy) return;
    const rect = scrollBody.getBoundingClientRect();
    const edge = 36;
    const diff = drag.y < rect.top + edge ? -10 : drag.y > rect.bottom - edge ? 10 : 0;
    if (diff) {
      const was = scrollBody.scrollTop;
      scrollBody.scrollTop += diff;
      if (scrollBody.scrollTop !== was) markDrop(drag.y);
    }
    drag.frame = requestAnimationFrame(dragFrame);
  };
  const activateDrag = () => {
    const d = drag;
    if (!d || !d.row.isConnected) return;
    dismissActions?.();
    const rect = d.row.getBoundingClientRect();
    d.offset = d.startY - rect.top;
    d.proxy = document.createElement('div');
    d.proxy.className = 'r-task-drag-proxy';
    d.proxy.textContent = d.task.text;
    d.proxy.setAttribute('aria-hidden', 'true');
    Object.assign(d.proxy.style, { width: `${rect.width}px`, left: `${rect.left}px` });
    document.body.append(d.proxy);
    d.row.dataset.dragging = 'true';
    panel.classList.add('task-dragging');
    navigator.vibrate?.(10);
    markDrop(d.y);
    d.frame = requestAnimationFrame(dragFrame);
  };
  const startDrag = (target, x, y, id) => {
    if (drag || pendingOrder || !target.closest('.r-task-drag-area') || !reorderTasks) return;
    const row = target.closest('[data-reorder-task]');
    const tasks = currentTasks();
    const rows = [...list.querySelectorAll('[data-reorder-task]')];
    const from = tasks.findIndex(t => t.id === row?.dataset.reorderTask);
    if (from < 0 || tasks.length < 2 || rows.length !== tasks.length) return;
    drag = { row, rows, tasks, task: tasks[from], project: current, from, to: from, startX:x, startY:y, y, id };
  };
  const finishDrag = (drop = false) => {
    const d = drag;
    if (!d) return;
    drag = null;
    if (!d.proxy) return;
    cancelAnimationFrame(d.frame);
    delete d.row.dataset.dragging;
    if (d.target) delete d.target.dataset.drop;
    d.proxy.remove();
    panel.classList.remove('task-dragging');
    suppressDragClick = true;
    if (!drop || current !== d.project || d.from === d.to) return;
    // Только затронутый диапазон, одной транзакцией. Переменный порядок читается ещё раз внутри неё.
    const lo = Math.min(d.from, d.to), hi = Math.max(d.from, d.to);
    const range = d.tasks.slice(lo, hi + 1);
    const reordered = [...range];
    reordered.splice(d.to - lo, 0, reordered.splice(d.from - lo, 1)[0]);
    const beforeRanks = new Map(range.map(t => [t.id, taskRank(t)]));
    const order = { project: d.project, confirmed: false, ranks: new Map(reordered.map((t, i) => [
      t.id, { before: beforeRanks.get(t.id), after: taskRank(range[i]) },
    ])) };
    pendingOrder = order;
    // Только визуально: двигаем тот же DOM-узел до завершения транзакции.
    const peers = d.rows.filter(row => row !== d.row);
    list.insertBefore(d.row, peers[d.to] || null);
    void (async () => {
      try {
        const saved = await reorderTasks(range, reordered);
        if (disposedTasks || pendingOrder !== order) return;
        if (saved === false) { clearPendingOrder(); draw(); return; }
        order.confirmed = true;
        if (orderState(order, items) !== 'before') { clearPendingOrder(); return; }
        // Обычно серверный снимок приходит сразу после транзакции. Не держим жест заблокированным,
        // если подписка оборвалась и подтверждение порядка так и не пришло.
        order.timer = setTimeout(() => {
          if (pendingOrder === order) { clearPendingOrder(); draw(); }
        }, 4000);
      } catch (error) {
        if (disposedTasks || pendingOrder !== order) return;
        clearPendingOrder();
        draw();
        fail(error);
      }
    })();
  };
  const trackDrag = (event, x, y) => {
    if (!drag) return;
    if (!drag.proxy) {
      if (Math.hypot(x - drag.startX, y - drag.startY) < 4) return;
      drag.y = y;
      activateDrag();
      if (!drag.proxy) return;
    }
    if (event.cancelable) event.preventDefault();
    drag.y = y;
    markDrop(y);
  };
  const dragEvents = new AbortController();
  const dragOpts = { signal: dragEvents.signal };
  list.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary) return;
    suppressDragClick = false;
    startDrag(e.target, e.clientX, e.clientY, e.pointerId);
  }, dragOpts);
  document.addEventListener('pointermove', e => {
    if (drag?.id === e.pointerId) trackDrag(e, e.clientX, e.clientY);
  }, { ...dragOpts, passive: false });
  document.addEventListener('pointerup', e => {
    if (drag?.id === e.pointerId) {
      if (drag.proxy) markDrop(e.clientY);
      finishDrag(true);
    }
  }, dragOpts);
  document.addEventListener('pointercancel', e => {
    if (drag?.id === e.pointerId) finishDrag();
  }, dragOpts);
  list.addEventListener('click', e => {
    if (suppressDragClick && e.detail > 0) {
      suppressDragClick = false;
      e.preventDefault();
      e.stopPropagation();
    }
  }, { ...dragOpts, capture: true });
  list.addEventListener('contextmenu', e => {
    if (drag?.proxy || (drag && e.pointerType === 'touch')) { e.preventDefault(); e.stopPropagation(); }
  }, { ...dragOpts, capture: true });
  window.addEventListener('blur', () => finishDrag(), dragOpts);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && drag) { e.preventDefault(); e.stopPropagation(); finishDrag(); }
  }, { ...dragOpts, capture:true });
  const projectRow = (project, tasks) => {
    const done = tasks.filter(task => task.done).length;
    const row = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'r-proj';
    button.dataset.project = project.id;
    button.style.setProperty('--h', hue(project.name));
    button.innerHTML = `<span class="r-proj-badge" aria-hidden="true"></span>
      <span class="r-proj-main"><b></b><small></small><span class="r-proj-bar" aria-hidden="true"><i></i></span></span>${ICON.right}`;
    button.querySelector('.r-proj-badge').textContent = Array.from(project.name.trim())[0]?.toUpperCase() || '#';
    button.querySelector('b').textContent = project.name;
    const left = tasks.length - done;
    button.querySelector('small').textContent = !tasks.length ? T('Задач пока нет')
      : left ? T('Готово {done} из {total}', { done, total: tasks.length }) : T('Все задачи выполнены');
    button.querySelector('.r-proj-bar i').style.width = `${tasks.length ? Math.round(done / tasks.length * 100) : 0}%`;
    button.onclick = () => setView(project.id);
    if (form && project.id && renameProject) {
      bindActions(row, button, at => showActions(button, at, T('Проект'), popup => {
        actionItem(popup, ICON.edit, T('Переименовать проект'), async () => {
          const name = await projectInput(project.name);
          if (name && name !== project.name) await renameProject(project.id, name);
        });
        if (setProjectFinished) {
          const finished = project.finished === true;
          actionItem(popup, finished ? ICON.back : ICON.check,
            T(finished ? 'Вернуть в работу' : 'Завершить проект'),
            () => setProjectFinished(project.id, !finished));
        }
      }));
    }
    row.append(button);
    return row;
  };
  const draw = () => {
    finishDrag();
    if (actionsFor && overview.contains(actionsFor)) dismissActions?.();
    const focused = panel.querySelector('.r-tasks-body')?.contains(document.activeElement) ? document.activeElement : null;
    const byProject = new Map();
    const projectIds = new Set(projects.map(p => p.id));
    for (const task of items) {
      const key = task.project && (!projectsLoaded || projectIds.has(task.project)) ? task.project : '';
      if (!byProject.has(key)) byProject.set(key, []);
      byProject.get(key).push(task);
      if (active?.id === task.id) {
        crumb.textContent = projectName(key);
        current = key;
      }
    }
    // После переноса последней задачи не превращаем набранный текст в название проекта.
    if (current === '' && !byProject.has('') && !tasksMessage && !active && !formInput?.value) current = null;
    const inProject = current !== null;
    panel.style.setProperty('--project-hue', hue(projectName(current)));
    panel.classList.toggle('in-project', inProject);
    title.textContent = inProject ? projectName(current) : T('Задачи чата');
    if (formInput) {
      const label = T(inProject ? 'Новая задача' : 'Новый проект');
      formInput.placeholder = label;
      formInput.setAttribute('aria-label', label);
      formInput.maxLength = inProject ? 240 : 80;
      formButton.setAttribute('aria-label', T(inProject ? 'Добавить задачу' : 'Создать проект'));
      formButton.title = formButton.getAttribute('aria-label');
    }
    if (!inProject) {
      // У старых проектов нет поля finished. Они активны до ручного завершения.
      const cards = [...projects];
      if (byProject.get('')?.length) cards.unshift({ id: '', name: T('Без проекта') });
      const finished = cards.filter(p => p.finished === true);
      const open = cards.filter(p => p.finished !== true);
      projectList.replaceChildren(...open.map(p => projectRow(p, byProject.get(p.id) || [])));
      list.replaceChildren();
      archiveList.className = 'r-proj-list';
      archiveList.replaceChildren(...finished.map(p => projectRow(p, byProject.get(p.id) || [])));
      archive.hidden = !finished.length;
      archive.querySelector('summary span').textContent = T('Завершённые проекты');
      archive.querySelector('summary b').textContent = finished.length;
      progress.hidden = true;
      status.textContent = tasksMessage || (cards.length ? ''
        : form ? T('Проектов пока нет. Создайте первый — например, «Сайт» или «Переезд».') : T('Проектов пока нет.'));
    } else {
      const tasks = byProject.get(current) || [];
      const order = pendingOrder;
      const optimistic = order?.project === current && orderState(order, items) === 'before';
      const todo = tasks.filter(task => !task.done).map(task => optimistic && order.ranks.has(task.id)
        ? { ...task, rank: order.ranks.get(task.id).after } : task).sort(compareTaskRank);
      // Архив: последние выполненные сверху.
      const done = tasks.filter(task => task.done).sort((a, b) => (b.doneAt?.toMillis?.() || 0) - (a.doneAt?.toMillis?.() || 0));
      projectList.replaceChildren();
      list.replaceChildren(...todo.map(taskRow));
      archiveList.className = 'r-tasks-list';
      archiveList.replaceChildren(...done.map(taskRow));
      archive.hidden = !done.length;
      archive.querySelector('summary span').textContent = T('Архив');
      archive.querySelector('summary b').textContent = done.length;
      progress.hidden = !tasks.length;
      progress.querySelector('i').style.width = `${tasks.length ? Math.round(done.length / tasks.length * 100) : 0}%`;
      status.textContent = tasksMessage || (!tasks.length ? T('Задач пока нет.')
        : todo.length ? T('Готово: {done} из {total}', { done: done.length, total: tasks.length })
        : T('Все задачи выполнены — они в архиве.'));
    }
    if (focused?.isConnected === false) {
      panel.querySelector(`[value="${CSS.escape(focused.value || '')}"], [data-task="${CSS.escape(focused.dataset?.task || '')}"], [data-project="${CSS.escape(focused.dataset?.project ?? '-')}"]`)?.focus({ preventScroll: true });
    }
    if (active && !items.some(task => task.id === active.id)) closeDetail();
    if (pending) {
      const task = items.find(item => item.id === pending.id);
      if (task) {
        const { commentId } = pending;
        pending = null;
        if (current !== (task.project || '')) setView(task.project || '');
        archive.open = task.done;
        openDetail(task, commentId);
      }
    }
  };
  const paint = (tasks, message) => {
    // Подтверждение серверного времени создания не должно закрывать открытое меню.
    if (tasksMessage === (message || '') && items.length === tasks.length && tasks.every((task, i) => {
      const prev = items[i];
      return task.id === prev.id && task.text === prev.text && task.project === prev.project
        && task.done === prev.done && task.doneAt?.toMillis?.() === prev.doneAt?.toMillis?.()
        && task.rank === prev.rank && taskActor(task) === taskActor(prev);
    })) return;
    items = tasks;
    tasksMessage = message || '';
    if (pendingOrder?.confirmed && orderState(pendingOrder, items) !== 'before') clearPendingOrder();
    draw();
  };
  const paintProjects = list => {
    if (projectsLoaded && list.length === projects.length && list.every((p, i) =>
      p.id === projects[i].id && p.name === projects[i].name && p.finished === projects[i].finished)) return;
    projects = list;
    projectsLoaded = true;
    draw();
  };
  // Отметили — задача секунду остаётся на месте с галочкой, потом уезжает в архив.
  const onToggle = async event => {
    const checkbox = event.target;
    if (checkbox.type !== 'checkbox') return;
    const row = checkbox.closest('li');
    row.classList.toggle('r-task-leaving', checkbox.checked);
    if (checkbox.checked && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      await new Promise(resolve => setTimeout(resolve, 450));
      if (!checkbox.checked) return;
    }
    try {
      await toggle(checkbox.value, checkbox.checked);
    } catch (error) {
      draw();
      fail(error);
    }
  };
  list.addEventListener('change', onToggle);
  archiveList.addEventListener('change', onToggle);
  draw();
  return {
    paint,
    paintProjects,
    projectOptions: () => projects.filter(p => !p.finished),
    openTask: (id, commentId) => { pending = { id, commentId }; show(true); draw(); },
    dispose: () => { disposedTasks = true; clearPendingOrder(); finishDrag(); dragEvents.abort(); dismissActions?.(); observer?.disconnect(); stopEntries?.(); active = null; },
  };
}

export function setupSocial(ctx) {
  const { T, esc, view } = ctx;
  onHeic = () => ctx.toast(T('Обрабатываем фото с iPhone, это займёт несколько секунд…'));
  const F = () => ctx.fs;
  const ref = (...path) => F().doc(ctx.db, ...path);
  const col = (...path) => F().collection(ctx.db, ...path);
  const rows = snap => snap.docs.map(d => ({ id: d.id, ...d.data() }));
  const ms = ts => ts?.toMillis?.() || 0;
  const me = () => ctx.user?.uid;

  let pub = null;              // мой публичный профиль или null, пока не выбрано @имя
  const people = new Map();    // uid -> профиль, null — профиля нет
  const nameToUid = new Map();
  const postTitles = new Map();
  let myVotes = new Map();     // 'p_<id>' / 'c_<id>' -> -1 | 0 | 1
  let following = new Set();   // на кого подписан я
  let followers = new Set();   // кто подписан на меня
  let chats = [];
  const checkedChatPreviews = new Map(), legacyPreviewChecks = new Set();
  let stopChats = null;
  let stopMsgs = null;
  let roomTasks = null;
  let openTaskLink = null;     // «t.<задача>» или «c.<комментарий>» из ссылки уведомления
  let roomId = null;           // открытый чат
  let roomPeer = null;
  let roomGroup = null;        // открытая группа
  let chatQuery = '';          // поиск в списке чатов
  let chatUnreadOnly = false;  // фильтр по уже загруженным чатам
  let chatPeople = [];         // люди по этому поиску, с кем ещё нет чата
  let roomMsgs = [];
  let chatListReady = false, latestStart = null, latestCount = 0, pendingMsg = '', messageJump = null;
  let historyWindow = null, roomSearch = null;
  const visibleRoomMsgs = () => historyWindow || roomMsgs;
  const MSG_ID = /^[A-Za-z0-9_-]{1,128}$/;
  const ROOM_SEARCH_PAGE = 50;
  const CHAT_WINDOW = 300;
  // Для этих операций запись проверяют правила Firestore.
  const CHAT_MESSAGE_WRITES = true;
  let editingMsg = null;       // id своего сообщения, которое правим в строке ввода
  let thread = null;           // открытый пост: { post, comments, focus }
  let commentSort = 'best';
  let shownProfile = null;     // uid открытого профиля
  let seq = 0;                 // защита от устаревших асинхронных отрисовок
  const shownComments = new Map(); // комментарии на открытой странице профиля

  /* ---------- Люди ---------- */

  function remember(uid, p) {
    people.set(uid, p ? { ...p, uid } : null);
    if (p?.username) nameToUid.set(p.username, uid);
  }

  const pendingProfiles = new Map();
  function readProfile(uid) {
    if (!pendingProfiles.has(uid)) {
      const request = F().getDoc(ref('profiles', uid))
        .then(d => remember(uid, d.exists() ? d.data() : null))
        .finally(() => pendingProfiles.delete(uid));
      pendingProfiles.set(uid, request);
    }
    return pendingProfiles.get(uid);
  }

  async function loadPeople(uids) {
    const missing = [...new Set(uids)].filter(u => u && !people.has(u));
    await Promise.all(missing.map(async uid => {
      try {
        await readProfile(uid);
      } catch (e) {
        console.error(e); // При следующем открытии повторим запрос.
      }
    }));
  }

  async function uidByName(name) {
    if (nameToUid.has(name)) return nameToUid.get(name);
    const d = await F().getDoc(ref('usernames', name));
    const uid = d.exists() ? d.data().uid : null;
    if (uid) nameToUid.set(name, uid);
    return uid;
  }

  const handle = uid => people.get(uid)?.username || '';
  const shownName = uid => people.get(uid)?.name || (handle(uid) ? handle(uid) : T('Пользователь'));
  const profileHref = uid => (handle(uid) ? `#u/${esc(handle(uid))}` : `#uid/${esc(uid)}`);
  const userLabel = uid => esc(handle(uid) ? `@${handle(uid)}` : shownName(uid));
  const isMutual = uid => following.has(uid) && followers.has(uid);
  const color = uid => EGG_COLORS[[...String(uid)].reduce((n, c) => n + c.charCodeAt(0), 0) % EGG_COLORS.length];

  function photoOf(uid) {
    const p = people.get(uid)?.photo || '';
    return /^(https:\/\/|data:image\/(png|jpeg|webp);base64,)/.test(p) ? esc(p) : '';
  }

  // Картинки в базе — строки data: по 100–800 КБ. Вставлять их в разметку десятки раз (аватарка автора в каждом посте)
  // дорого: мегабайты текста, а при прокрутке браузер разбирает их заново — интерфейс подёргивается.
  // Один раз превращаем строку в blob: и дальше вставляем короткую ссылку на него.
  const blobs = new Map();
  function blobSrc(url) {
    if (!url || !url.startsWith('data:')) return url;
    let b = blobs.get(url);
    if (!b) {
      try {
        const comma = url.indexOf(',');
        const bin = atob(url.slice(comma + 1));
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        b = URL.createObjectURL(new Blob([bytes], { type: url.slice(5, comma).split(';')[0] }));
      } catch { b = url; }
      blobs.set(url, b);
    }
    return b;
  }
  function ava(uid, size = 32) {
    const src = blobSrc(photoOf(uid));
    const letter = esc((shownName(uid).replace(/^@/, '')[0] || '?').toUpperCase());
    const frame = premOf(uid) && FRAMES.includes(people.get(uid)?.frame) ? ` f-${people.get(uid).frame}` : '';
    return `<span class="r-ava${frame}" style="--s:${size}px;--c:${color(uid)}" aria-hidden="true">${src ? `<img src="${src}" alt="" referrerpolicy="no-referrer">` : letter}</span>`;
  }

  /* ---------- Премиум ---------- */

  // profiles/<uid>.premium = { until: Timestamp | null (навсегда) }. Ставит только админ, правила это проверяют.
  // Оформление показываем, только пока прем действует: после конца оно просто пропадает.
  function premOf(uid) {
    const p = people.get(uid)?.premium;
    if (!p) return null;
    const until = p.until ? ms(p.until) : null;
    return until === null || until > Date.now() ? { until } : null;
  }
  // Статус: id стикера с яйцом или своё эмодзи (до 24 символов, только через esc).
  function statusHtml(uid) {
    const st = premOf(uid) ? String(people.get(uid)?.status || '') : '';
    if (!st) return '';
    const src = stickerSrc(st);
    return src ? `<img class="r-status" src="${src}" alt="" title="${T('Статус')}">` : `<span class="r-status" title="${T('Статус')}">${esc(st)}</span>`;
  }
  // Имя с цветом ника и статусом. text уже экранирован. Цвет — из палитры или свой (#RRGGBB, проверен здесь и в правилах).
  function deco(uid, text) {
    const c = premOf(uid) ? String(people.get(uid)?.nameColor || '') : '';
    const named = NAME_COLORS.some(([id]) => id === c) ? `<span class="r-nm n-${c}">${text}</span>`
      : HEX.test(c) ? `<span class="r-nm" style="color:${c}">${text}</span>` : text;
    const st = statusHtml(uid);
    return st ? `<span class="r-deco">${named}${st}</span>` : named;
  }
  const isPrem = () => !!premOf(me());
  const textLimit = () => (isPrem() ? PRIME_CHAT_TEXT_LIMIT : CHAT_TEXT_LIMIT);
  const chatLimitNotice = n => upsell(T('Сообщение без Prime — до 2000 символов, у вас {n}. С Prime — до 8000.', { n }));
  // Фото: без према до 1280 px, с премом HD до 2560 px. Документ в базе — до 1 МиБ, поэтому строка до 780 КБ.
  let photoNoted = false;
  const photoOpts = () => (isPrem() ? { max: 2560, limit: 780000 } : {
    shrunk: () => { if (!photoNoted) { photoNoted = true; upsell(T('Фото сжато до 1280 px. С Prime фото уходят в HD — до 2560 px.')); } },
  });

  // Плашка «С Prime больше»: внизу экрана, с кнопкой на витрину. Премиуму не показываем.
  function upsell(text) {
    if (isPrem()) return ctx.toast(text);
    document.getElementById('up-bar')?.remove();
    const bar = document.createElement('div');
    bar.id = 'up-bar';
    bar.className = 'prem-bar up-bar';
    bar.setAttribute('role', 'status');
    bar.innerHTML = `
      <span class="prem-bar-egg" aria-hidden="true"><img src="${stickerSrc('egg07')}" alt=""></span>
      <span class="prem-bar-text"><b>${T('Нужно больше? Есть Prime')}</b><small>${esc(text)}</small></span>
      <a class="btn primary" href="#premium" data-up-x>${T('Подробнее')}</a>
      <button type="button" class="prem-bar-x" data-up-x aria-label="${T('Закрыть')}">✕</button>`;
    bar.addEventListener('click', e => { if (e.target.closest('[data-up-x]')) bar.remove(); });
    document.body.append(bar);
    clearTimeout(upsell.timer);
    upsell.timer = setTimeout(() => bar.remove(), 12000);
  }
  const nm = uid => deco(uid, esc(shownName(uid)));
  // У админов значка нет: рядом и так «Админ», а прем у них по умолчанию.
  // Тема профиля (Prime): страница в цвет человека и узор из эмодзи кольцами вокруг шапки, как в Telegram.
  // Эмодзи серые и смешаны с фоном (soft-light), дальние кольца мельче и бледнее — узор тон в тон, а не наклейки.
  const THEME_ICONS = ['🦇', '⭐', '❤️', '🌸', '🔥', '👻', '🎧', '🎮', '🍕', '🌙', '⚡', '🍀', '💎', '🥚', '✨'];
  const skinOf = uid => (premOf(uid) && SKINS.some(([id]) => id === people.get(uid)?.skin) ? people.get(uid).skin : '');
  // Фон стиля и украшения: пузыри Aero, пятна света Glass, блёстки Y2K, сетка неона, облака пикселей. Позиции детерминированы по номеру.
  const glassTint = p => HEX.test(p?.theme || '') ? p.theme : '#4a5fa8';
  function skinLayer(uid) {
    const s = skinOf(uid);
    if (!s) return '';
    const r = (i, k) => ((i * 9301 + k * 49297) % 233280) / 233280;
    const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
    const fx = {
      aero: many(14, i => `<i style="--x:${Math.round(r(i, 1) * 100)}%;--d:${Math.round(18 + r(i, 2) * 46)}px;--t:${Math.round(14 + r(i, 3) * 16)}s;--dl:-${Math.round(r(i, 4) * 30)}s"></i>`),
      glass: '<i></i><i></i><i></i>',
      y2k: many(12, i => `<i style="left:${Math.round(r(i, 5) * 96)}%;top:${Math.round(r(i, 6) * 90)}%;--d:${Math.round(10 + r(i, 7) * 14)}px;--dl:-${(r(i, 8) * 3).toFixed(1)}s"></i>`),
      neon: '<i class="sun"></i><i class="grid"></i>',
      pixel: many(4, i => `<i style="top:${8 + i * 19}%;--t:${40 + i * 13}s;--dl:-${i * 11}s"></i>`),
      // Подводный городок: сцена улицы — картинкой в CSS, поверх неба плывут цветы-облака (крупный синий размыт, как вдали) и поднимаются пузыри
      town: [[34, 6, 96, 'p'], [46, 1, 240, 'b', 4], [41, 30, 64, 'g'], [68, 15, 120, 'p'], [79, 3, 84, 'g', 1], [56, 24, 70, 'b'], [62, 34, 50, 'g']]
        .map(([x, y, d, c, bl], i) => `<i class="fl ${c}" style="left:${x}%;top:${y}%;--d:${d}px;--t:${18 + i * 3}s;--dl:-${i * 4}s${bl ? `;filter:blur(${bl}px)` : ''}"></i>`).join('')
        + many(22, i => `<i class="bub" style="--x:${Math.round(r(i, 12) * 100)}%;--d:${Math.round(5 + r(i, 13) * 12)}px;--t:${Math.round(7 + r(i, 14) * 9)}s;--dl:-${Math.round(r(i, 15) * 16)}s"></i>`),
    }[s] || '';
    // Liquid Glass — в одном цвете: свой цвет темы профиля или спокойный синий.
    const th = s === 'glass' ? ` style="--th:${glassTint(people.get(uid))}"` : '';
    return `<div class="r-skin" data-skin="${s}"${th} aria-hidden="true"><div class="r-skin-fx">${fx}</div></div>`;
  }
  // Украшения стиля прибиты к окну, но только над областью страницы (не над боковым меню).
  // Границу ставим по координатам #view, а не обрезкой clip-path: обрезка по предку у fixed-слоя
  // заставляет браузер перерисовывать его при каждой прокрутке — отсюда подёргивание.
  function placeSkin() {
    // Цвет Liquid Glass нужен и кнопкам голосов, поэтому кладём его на всю страницу, а не только на фон.
    const th = view.querySelector(':scope > .r-skin')?.style.getPropertyValue('--th');
    if (th) view.style.setProperty('--th', th); else view.style.removeProperty('--th');
    if (!view.querySelector(':scope > .r-skin .r-skin-fx')) return;
    view.style.setProperty('--skin-left', `${Math.round(view.getBoundingClientRect().left)}px`);
  }
  addEventListener('resize', placeSkin);
  const themeOf = uid => (premOf(uid) && !skinOf(uid) && HEX.test(people.get(uid)?.theme || '') ? people.get(uid) : null);
  // Слой цвета под всей страницей профиля: сверху насыщеннее, книзу почти фон.
  const themeLayer = uid => (themeOf(uid) ? `<div class="r-theme" style="--th:${themeOf(uid).theme}" aria-hidden="true"></div>` : '');
  // Узор в шапке (если нет своей обложки): кольца вокруг аватарки, как в Telegram, дальние мельче и бледнее.
  // В превью настроек аватарка по центру, узор там же, но мельче.
  function themeDots(uid, mini = false) {
    const icon = String(themeOf(uid)?.pattern || '').slice(0, 16);
    if (!icon) return '';
    const [cx, cy, k] = mini ? ['50%', '50% - 8px', 0.55] : ['78px', '100% + 6px', 1];
    let dots = '';
    for (let r = 1; r <= 6; r++) {
      const n = 6 + r * 5;
      for (let i = 0; i < n; i++) {
        const a = ((i + (r % 2) / 2) / n) * 2 * Math.PI;
        dots += `<i style="left:calc(${cx} + ${Math.round(Math.cos(a) * (30 + r * 82) * k)}px);top:calc(${cy} + ${Math.round(Math.sin(a) * (30 + r * 58) * k)}px);font-size:${Math.round((31 - r * 2.5) * k)}px;opacity:${(0.4 - r * 0.045).toFixed(2)}">${esc(icon)}</i>`;
      }
    }
    return `<span class="r-theme-dots" aria-hidden="true">${dots}</span>`;
  }
  // Яйцо Prime у ника — только если нет статуса: статус встаёт на его место, как в Telegram.
  const premTag = uid => (premOf(uid) && !isAdminUid(uid) && !statusHtml(uid) ? ` <span class="r-prem-egg" role="img" aria-label="Prime" title="${premOf(uid).until ? T('Prime до {date}', { date: day(premOf(uid).until) }) : T('Prime навсегда')}"></span>` : '');

  // Шапка профиля: своя картинка поверх цвета логотипа.
  function bannerStyle(uid) {
    const b = people.get(uid)?.banner || '';
    return `--c:${color(uid)}${DATA_IMAGE.test(b) ? `;background-image:url('${blobSrc(b)}')` : ''}`;
  }

  function netLinks(uid) {
    const links = people.get(uid)?.links || {};
    const html = NETS.map(([id, label, hosts]) => {
      const url = typeof links[id] === 'string' ? cleanLink(hosts, links[id]) : '';
      return url ? `<a class="r-net" href="${esc(url)}" target="_blank" rel="noopener nofollow ugc" aria-label="${label}" title="${label}"><img src="assets/net/${id}.svg" alt="" width="18" height="18"></a>` : '';
    }).join('');
    return html ? `<div class="r-nets">${html}</div>` : '';
  }

  /* ---------- Мелочи ---------- */

  function ago(ts) {
    const t = ms(ts);
    if (!t) return T('только что');
    const s = Math.max(0, (Date.now() - t) / 1000);
    const units = [[31536000, 'г.', 'y'], [2592000, 'мес.', 'mo'], [86400, 'дн.', 'd'], [3600, 'ч', 'h'], [60, 'мин', 'min']];
    for (const [sec, ru, en] of units) {
      if (s >= sec) {
        const n = Math.floor(s / sec);
        return ctx.lang === 'en' ? `${n} ${en} ago` : `${n} ${ru} назад`;
      }
    }
    return T('только что');
  }
  const fullDate = ts => (ms(ts) ? new Date(ms(ts)).toLocaleString(ctx.lang === 'en' ? 'en-GB' : 'ru-RU', { dateStyle: 'long', timeStyle: 'short' }) : '');
  const day = ts => (ms(ts) ? new Date(ms(ts)).toLocaleDateString(ctx.lang === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  const fmt = n => (Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k` : String(n));
  const time = ts => `<time datetime="${ms(ts) ? new Date(ms(ts)).toISOString() : ''}" title="${esc(fullDate(ts))}">${ago(ts)}</time>`;

  const appByTag = tag => ctx.apps.find(a => [a.name, a.nameEn].some(n => n && appTag(n).toLowerCase() === tag.toLowerCase()));

  // Текст пишут посетители: сначала esc, потом ссылки (только http/https), упоминания @имя и хэштеги программ.
  const rich = s => esc(s)
    .replace(/https?:\/\/[^\s<]+[^\s<.,:;"')\]!?]/g, u => `<a class="r-link" href="${u}" target="_blank" rel="noopener nofollow ugc">${u}</a>`)
    // Телефон часто пишет @Neba с большой буквы: имена без учёта регистра.
    .replace(/(^|[\s(])@([a-z0-9_]{1,20})\b/gi, (_, pre, raw) => {
      const n = raw.toLowerCase();
      return n === 'everyone' || n === 'devs' ? `${pre}<b class="r-all">@${n}</b>` : `${pre}<a class="r-link" href="#u/${n}">@${raw}</a>`;
    })
    .replace(TAG_RE, (m, pre, tag) => {
      const app = appByTag(tag);
      return app ? `${pre}<a class="r-link" href="#app/${esc(app.id)}">#${tag}</a>` : m;
    });

  // Как в Notion: строки «- текст» и «1. текст» — списки, строка «---» — черта между частями. Остальное как есть.
  function richBlocks(s) {
    const out = [];
    let text = [];
    let list = null;
    const flushText = () => {
      while (text.length && !text[0].trim()) text.shift(); // отступы у списков и черты дают поля, пустые строки рядом лишние
      while (text.length && !text.at(-1).trim()) text.pop();
      if (text.length) out.push(rich(text.join('\n')));
      text = [];
    };
    const flushList = () => {
      if (list) out.push(`<${list.tag} class="r-list-${list.tag}"${list.start > 1 ? ` start="${list.start}"` : ''}>${list.items.map(i => `<li>${rich(i)}</li>`).join('')}</${list.tag}>`);
      list = null;
    };
    for (const line of s.split('\n')) {
      const ul = /^\s*[-*•]\s+(.*)$/.exec(line);
      const ol = !ul && /^\s*(\d{1,4})[.)]\s+(.*)$/.exec(line);
      if (ul || ol) {
        flushText();
        const tag = ul ? 'ul' : 'ol';
        if (list?.tag !== tag) { flushList(); list = { tag, start: ol ? +ol[1] : 1, items: [] }; }
        list.items.push(ul ? ul[1] : ol[2]);
        continue;
      }
      flushList();
      if (/^\s*(-{3,}|\*{3,}|_{3,}|—{2,})\s*$/.test(line)) { flushText(); out.push('<hr class="r-hr">'); } else text.push(line);
    }
    flushText();
    flushList();
    return out.join('');
  }

  // Enter в пункте списка начинает следующий пункт, Enter в пустом пункте выходит из списка.
  function continueList(t) {
    if (t.selectionStart !== t.selectionEnd) return false;
    const start = t.value.lastIndexOf('\n', t.selectionStart - 1) + 1;
    const m = /^(\s*)(?:([-*•])|(\d{1,4})([.)]))\s+(.*)$/.exec(t.value.slice(start, t.selectionStart));
    if (!m) return false;
    if (!m[5].trim()) t.setRangeText('', start, t.selectionStart, 'end');
    else t.setRangeText(`\n${m[1]}${m[2] || `${+m[3] + 1}${m[4]}`} `, t.selectionStart, t.selectionStart, 'end');
    t.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  }

  // Кнопки «Список», «Нумерация», «Черта» в посте: на телефоне про «- » и «1. » никто не догадается.
  function insertFormat(btn) {
    const t = btn.closest('form').querySelector('textarea');
    const start = t.value.lastIndexOf('\n', t.selectionStart - 1) + 1;
    const kind = btn.dataset.fmt;
    if (kind === 'hr') {
      const pre = t.selectionStart > start ? '\n' : '';
      t.setRangeText(`${pre}---\n`, t.selectionStart, t.selectionEnd, 'end');
    } else {
      const prev = /^\s*(\d{1,4})[.)]\s/.exec(t.value.slice(t.value.lastIndexOf('\n', start - 2) + 1, start));
      const mark = kind === 'ul' ? '- ' : `${prev && start ? +prev[1] + 1 : 1}. `;
      if (!t.value.slice(start).startsWith(mark)) t.setRangeText(mark, start, start, 'preserve');
    }
    t.focus();
    t.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // Строка каретки в textarea: копия поля с текстом до каретки. Подсказка @ встаёт под эту строку,
  // а не под всё поле: на телефоне низ длинного поля спрятан под клавиатурой.
  function caretBottom(t) {
    const cs = getComputedStyle(t);
    const div = document.createElement('div');
    for (const p of ['boxSizing', 'width', 'padding', 'borderWidth', 'font', 'lineHeight', 'letterSpacing', 'wordSpacing', 'tabSize']) div.style[p] = cs[p];
    Object.assign(div.style, { position: 'absolute', visibility: 'hidden', top: '0', left: '-9999px', borderStyle: 'solid', whiteSpace: 'pre-wrap', overflowWrap: 'break-word' });
    div.textContent = t.value.slice(0, t.selectionStart);
    const mark = div.appendChild(document.createElement('span'));
    mark.textContent = '​';
    document.body.append(div);
    const y = mark.offsetTop + mark.offsetHeight - t.scrollTop;
    div.remove();
    return Math.min(Math.max(y, 0), t.offsetHeight);
  }

  // Пост разработчика про свою программу помечен значком. Синим выделяется только «обновление программы» —
  // автор сам ставит галочку, иначе каждый его пост о программе горел бы синим.
  const isDevPost = p => {
    const app = p.appId && ctx.apps.find(a => a.id === p.appId);
    return !!app && [app.authorUid, ...(app.coauthors || [])].includes(p.uid);
  };
  const isUpdatePost = p => p.update === true && isDevPost(p);
  const devBadge = p => (isDevPost(p) ? `<span class="r-devbadge">${ICON.check}${T(isUpdatePost(p) ? 'Обновление программы' : 'От разработчика')}</span>` : '');

  // Черновики лежат в этом браузере (посты ещё и в базе, см. watchDrafts): недописанное не пропадёт, если уйти со страницы.
  const draftKey = k => `draft:${me()}:${k}`;
  const getDraft = k => { try { return JSON.parse(localStorage.getItem(draftKey(k))); } catch { return null; } };
  const setDraft = (k, v) => {
    try { if (v) localStorage.setItem(draftKey(k), JSON.stringify(v)); else localStorage.removeItem(draftKey(k)); } catch { /* приватный режим */ }
  };
  // ponytail: фото в черновик поста не кладём — они большие, localStorage переполнится.
  // Подсказка и карточка указывают на конкретную программу. У разных программ теги могут совпадать.
  function postApp(form) {
    if (form.tagAppId) return ctx.apps.find(a => a.id === form.tagAppId);
    const tag = form.elements.tag.value.trim().replace(/^#/, '');
    return tag ? appByTag(appTag(tag)) : null;
  }

  function syncUpdateCheck(form) {
    const box = form.querySelector('.r-update-check');
    if (!box) return;
    const app = postApp(form);
    if (app && form.tagAppId) form.elements.tag.value = appTag(ctx.nm(app));
    box.hidden = !isDevPost({ appId: app?.id, uid: me() });
    if (box.hidden && (!form.tagAppId || app)) form.elements.update.checked = false;
  }
  const postDrafts = () => getDraft('posts') || [];
  const pendingDrafts = () => getDraft('postChanges') || [];
  let draftSync = null;

  function applyDraftChanges(posts, changes) {
    const byId = new Map(posts.map(d => [d.id, d]));
    for (const { id, data, create } of changes) {
      if (!data) byId.delete(id);
      else if (create || byId.has(id)) byId.set(id, data);
    }
    return [...byId.values()].sort((a, b) => b.at - a.at).slice(0, 50);
  }

  function showDrafts(posts) {
    setDraft('posts', posts.length ? posts : null);
    if (view.querySelector('.r-drafts')) renderDrafts();
    else {
      const nav = view.querySelector('.r-submit-tabs');
      if (nav) nav.outerHTML = submitTabs(false);
    }
  }

  function putPostDraft(id, data, create = false) {
    if (!id || !me()) return;
    const pending = pendingDrafts();
    const previous = pending.find(change => change.id === id);
    const change = {
      id, revision: crypto.randomUUID(), create: !!data && (create || previous?.create === true),
      data: data ? { ...data, id, at: Date.now() } : null,
    };
    setDraft('postChanges', [...pending.filter(item => item.id !== id), change]);
    showDrafts(applyDraftChanges(postDrafts(), [change]));
    pushDrafts(data ? 1500 : 0);
  }

  function pushDrafts(delay = 1500) {
    const state = draftSync;
    if (!state || state.uid !== me() || state.writing || !navigator.onLine) return;
    clearTimeout(state.timer);
    state.timer = setTimeout(async () => {
      if (draftSync !== state || state.uid !== me()) return;
      const pending = pendingDrafts();
      if (!pending.length) return;
      const sent = new Map(pending.map(change => [change.id, change]));
      const before = state.cloud;
      state.writing = true;
      let failed;
      try {
        const doc = ref('drafts', state.uid);
        const saved = await F().runTransaction(ctx.db, async tx => {
          const current = (await tx.get(doc)).data()?.posts || [];
          const next = applyDraftChanges(current, pending);
          if (JSON.stringify(next) !== JSON.stringify(current)) tx.set(doc, { posts: next });
          return next;
        });
        if (draftSync !== state || state.uid !== me()) return;
        const remaining = pendingDrafts().filter(change => sent.get(change.id)?.revision !== change.revision)
          .map(change => sent.get(change.id)?.create && saved.some(d => d.id === change.id)
            ? { ...change, create: false } : change);
        setDraft('postChanges', remaining.length ? remaining : null);
        if (state.cloud === before) state.cloud = saved;
        showDrafts(applyDraftChanges(state.cloud, remaining));
      } catch (e) {
        failed = e;
        console.error(e);
      } finally {
        state.writing = false;
        if (draftSync === state && state.uid === me() && pendingDrafts().length) {
          if (!failed) pushDrafts();
          else if (['unavailable', 'aborted', 'deadline-exceeded'].includes(failed.code)) pushDrafts(5000);
        }
      }
    }, delay);
  }

  addEventListener('online', () => pushDrafts(0));

  function watchDrafts() {
    clearTimeout(draftSync?.timer);
    draftSync?.stop();
    draftSync = null;
    if (!ctx.user) return;
    const state = draftSync = { uid: me(), cloud: null };
    state.stop = F().onSnapshot(ref('drafts', state.uid), { includeMetadataChanges: true }, snap => {
      if (draftSync !== state || me() !== state.uid || snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
      state.cloud = snap.data()?.posts || [];
      let pending = pendingDrafts();
      // Переносим локальные черновики старой версии один раз, после первого ответа сервера.
      if (!getDraft('postChangesMigrated')) {
        const synced = getDraft('postsSync');
        const old = getDraft('post');
        const local = old ? [...postDrafts(), { ...old, id: 'old', at: Date.now() }] : postDrafts();
        for (const data of local) {
          if (pending.some(change => change.id === data.id)) continue;
          const saved = state.cloud.find(d => d.id === data.id);
          const create = !saved && (data.id === 'old' && !!old || !snap.exists() && !synced || !!synced && data.at > synced);
          if (create || saved && data.at > saved.at) pending.push({ id: data.id, data, create, revision: crypto.randomUUID() });
        }
        setDraft('postChanges', pending.length ? pending : null);
        setDraft('postChangesMigrated', true);
        setDraft('post', null);
      }
      showDrafts(applyDraftChanges(state.cloud, pending));
      if (pending.length) pushDrafts();
    }, console.error);
  }

  const postDraftFields = form => ({
    title: form.elements.title.value, body: form.elements.body.value, tag: form.elements.tag.value,
    ...(form.tagAppId ? { appId: form.tagAppId } : {}),
    update: !!form.elements.update?.checked,
  });

  const postComposerKey = r => r?.name === 'submit' && !r.drafts
    ? JSON.stringify([r.appId || '', r.draft || '']) : '';
  const activePostComposer = () => view.querySelector('.r-submit[data-s-form="post"]');
  function preparePostComposer(next) {
    const form = activePostComposer();
    if (!form || form.draftOwner !== me()) return false;
    if (postComposerKey(next) === form.draftRoute) {
      // Обновление каталога или сессии не должно сбрасывать ввод и вложения.
      if (form.dataset.postSaving !== undefined) return true;
      const keep = !!form.postVideo || !!form.querySelector('[name=image]')
        || JSON.stringify(postDraftFields(form)) !== form.draftFields;
      if (keep) syncUpdateCheck(form);
      return keep;
    }
    savePostDraft(form);
    return false;
  }
  addEventListener('pagehide', () => {
    const form = activePostComposer();
    if (form) savePostDraft(form);
  });

  function savePostDraft(form) {
    if (form.draftOwner !== me() || form.postPublished) return;
    const fields = postDraftFields(form);
    const serialized = JSON.stringify(fields);
    if (serialized === form.draftFields) return;
    form.draftFields = serialized;
    const { title, body, tag, update } = fields;
    if (title.trim() || body.trim() || tag.trim() || update) {
      const create = !form.dataset.draftId;
      form.dataset.draftId ||= crypto.randomUUID();
      putPostDraft(form.dataset.draftId, fields, create);
    } else {
      putPostDraft(form.dataset.draftId, null);
      delete form.dataset.draftId;
    }
  }
  const submitTabs = drafts => `
    <nav class="r-tabs r-submit-tabs" aria-label="${T('Создать пост')}">
      <a href="#submit" aria-current="${drafts ? 'false' : 'page'}">${T('Пост')}</a>
      <a href="#submit/drafts" aria-current="${drafts ? 'page' : 'false'}">${T('Черновики')}${postDrafts().length ? ` <b class="r-count">${postDrafts().length}</b>` : ''}</a>
    </nav>`;

  function renderDrafts() {
    const list = postDrafts();
    const main = `
      <h1 class="r-h1">${T('Создать пост')}</h1>
      ${submitTabs(true)}
      <div class="r-drafts">${list.length ? list.map(d => `
        <article class="r-draft">
          <a class="r-draft-open" href="#submit/draft/${esc(d.id)}">
            <b>${esc(d.title.trim() || T('Без заголовка'))}</b>
            ${d.body.trim() ? `<span class="r-draft-body">${esc(d.body.trim().slice(0, 200))}</span>` : ''}
            <small>${d.tag.trim() ? `#${esc(d.tag.trim().replace(/^#/, ''))} · ` : ''}${T('изменён {when}', { when: ago({ toMillis: () => d.at }) })}</small>
          </a>
          <button type="button" class="r-iconbtn" data-s-del-draft="${esc(d.id)}" aria-label="${T('Удалить черновик')}" title="${T('Удалить черновик')}">${ICON.trash || '×'}</button>
        </article>`).join('') : `<p class="empty r-note">${T('Черновиков нет. Недописанный пост сохранится сюда сам.')}</p>`}
      </div>`;
    view.innerHTML = page(main, `
      <section class="r-card">
        <h3 class="r-card-title small">${T('Черновики')}</h3>
        <p class="r-sub">${T('Недописанные посты сохраняются сами, пока вы печатаете. Они хранятся в этом браузере.')}</p>
      </section>`);
  }

  const imageTag = url => (DATA_IMAGE.test(url || '') ? `<img class="c-image" src="${url}" alt="${T('Картинка в комментарии')}" loading="lazy" tabindex="0" role="button">` : '');

  /* ---------- Картинка в комментарии ---------- */

  const emojiBtn = () => `
    <details class="emoji">
      <summary class="r-iconbtn" title="${T('Эмодзи')}" aria-label="${T('Эмодзи')}">${ICON.smile}</summary>
      <div class="pop emoji-panel">${EMOJI.map(e => `<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div>
    </details>`;

  const stickerBtn = () => `
    <details class="emoji">
      <summary class="r-iconbtn" title="${T('Стикеры')}" aria-label="${T('Стикеры')}">${ICON.sticker}</summary>
      <div class="pop emoji-panel sticker-panel">${STICKERS.map(id => `<button type="button" data-sticker="${id}" aria-label="${T('Стикер')}"><img src="${stickerSrc(id)}" alt="" loading="lazy"></button>`).join('')}</div>
    </details>`;

  // Сообщение только из эмодзи показываем крупно, как в Телеграме: чем их меньше, тем крупнее (до 3 штук).
  const EMOJI_RE = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator})/u;
  const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  function emojiOnly(text) {
    const parts = [...graphemes.segment(text.replace(/\s+/g, ''))].map(x => x.segment);
    return parts.length <= 3 && parts.length && parts.every(x => EMOJI_RE.test(x)) ? parts.length : 0;
  }
  const stickerTag = id => (stickerSrc(id) ? `<img class="c-sticker" src="${stickerSrc(id)}" alt="${T('Стикер')}">` : '');

  // Стикер уходит сразу по нажатию, как в мессенджерах.
  function sendSticker(btn) {
    const form = btn.closest('form');
    btn.closest('details').open = false;
    if (form.dataset.sForm === 'chat') sendChat(form, { sticker: btn.dataset.sticker });
    else addComment(form, btn.dataset.sticker);
  }

  // Эмодзи идёт в то поле формы, где стоял курсор последним: в заголовок поста или в текст.
  function insertEmoji(btn) {
    const form = btn.closest('form');
    const input = form.emojiField?.isConnected ? form.emojiField : form.querySelector('textarea');
    input.setRangeText(btn.dataset.emoji, input.selectionStart, input.selectionEnd, 'end');
    btn.closest('details').open = false;
    input.focus();
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const MAX_IMAGES = 20; // фото в одном посте: столько показываем; загрузить без према можно 10, с премом 20
  const VIDEO_LIMIT = 3 * 1024 * 1024;
  const VIDEO_CHUNK = 700 * 1024;
  const videoTypes = { mp4: 'video/mp4', webm: 'video/webm' };
  const imgLimit = () => (isPrem() ? 20 : 10);
  const attachBar = (stickers = false, multi = false) => `
    <div class="attach"${multi ? ' data-multi' : ''}>
      ${emojiBtn()}
      ${stickers ? stickerBtn() : ''}
      ${multi ? [['ul', 'Список'], ['ol', 'Нумерованный список'], ['hr', 'Черта между частями']].map(([k, l]) => `<button type="button" class="r-iconbtn" data-fmt="${k}" title="${T(l)}" aria-label="${T(l)}">${ICON[k]}</button>`).join('') : ''}
      <label class="r-iconbtn" title="${T('Добавить картинку или гифку')}">${ICON.image}<span class="sr">${T('Добавить картинку или гифку')}</span>
        <input class="sr" type="file" accept="image/png,image/jpeg,image/webp,image/gif,image/heic,image/heif,.heic,.heif" data-attach${multi ? ' multiple' : ''}></label>
      ${multi ? `<label class="r-iconbtn" title="${T('Добавить видео (MP4 или WebM, до 3 МБ)')}">${ICON.video}<span class="sr">${T('Добавить видео (MP4 или WebM, до 3 МБ)')}</span>
        <input class="sr" type="file" accept="video/mp4,video/webm,.mp4,.webm" data-post-video-file></label>
        <span class="attach-list"></span><span class="attach-video" hidden></span>` : `<input type="hidden" name="image">${attachItem()}`}
    </div>`;
  // Превью прикреплённой картинки. В посте их несколько, у каждой своё поле image.
  const attachItem = (url = '') => `
      <span class="attach-preview"${url ? '' : ' hidden'}>${url ? `<input type="hidden" name="image" value="${url}">` : ''}<img alt="${T('Открыть картинку')}" tabindex="0" role="button"${url ? ` src="${url}"` : ''}><button type="button" data-attach-clear aria-label="${T('Убрать картинку')}">×</button></span>`;

  function clearAttach(form) {
    const box = form.querySelector('.attach');
    if (!box) return;
    if (box.dataset.multi !== undefined) { box.querySelector('.attach-list').innerHTML = ''; return; }
    box.querySelector('[name=image]').value = '';
    box.querySelector('.attach-preview').hidden = true;
  }

  async function attach(input, file) {
    const files = file ? [].concat(file) : [...input.files];
    input.value = ''; // чтобы тот же файл можно было выбрать снова
    if (!files.length) return;
    const box = input.closest('.attach');
    if (box.dataset.multi !== undefined) {
      const list = box.querySelector('.attach-list');
      const room = imgLimit() - list.children.length;
      if (files.length > room) {
        if (isPrem()) ctx.toast(T('В посте можно до {n} фото.', { n: imgLimit() }));
        else upsell(T('Без Prime в посте до 10 фото. С Prime — до 20.'));
      }
      for (const f of files.slice(0, Math.max(room, 0))) {
        try { list.insertAdjacentHTML('beforeend', attachItem(await fileToImage(f, photoOpts()))); }
        catch (e) { attachFailed(e); }
      }
      return;
    }
    try {
      const url = await fileToImage(files[0], photoOpts());
      box.querySelector('[name=image]').value = url;
      box.querySelector('.attach-preview img').src = url;
      box.querySelector('.attach-preview').hidden = false;
    } catch (e) { attachFailed(e); }
  }

  function attachFailed(e) {
    console.error(e);
    ctx.toast(T(e.message === 'big-gif' ? 'Гифка слишком большая: можно до 580 КБ.' : 'Не получилось открыть эту картинку. Попробуйте JPG или PNG.'));
  }

  function showVideoAttachment(form, name) {
    const item = form.querySelector('.attach-video');
    item.hidden = !name;
    item.innerHTML = name ? `${ICON.video}<span>${esc(name)}</span><button type="button" class="r-iconbtn" data-post-video-clear aria-label="${T('Убрать видео')}">×</button>` : '';
  }

  function selectPostVideo(input) {
    const file = input.files[0];
    input.value = '';
    if (!file || input.form.dataset.postSaving !== undefined) return;
    const extension = file.name.split('.').pop().toLowerCase();
    const type = Object.values(videoTypes).includes(file.type) ? file.type
      : Object.hasOwn(videoTypes, extension) && videoTypes[extension];
    if (!type) return ctx.toast(T('Выберите видео в формате MP4 или WebM.'));
    if (!file.size || file.size > VIDEO_LIMIT) return ctx.toast(T('Видео должно быть размером до 3 МБ.'));
    input.form.postVideo = { file, type };
    showVideoAttachment(input.form, file.name);
  }

  const videoChunkRef = (postId, version, i) => ref('posts', postId, 'videos', version, 'chunks', String(i));
  const videoBatchFits = (video, images) => !video ||
    video.file.size + images.reduce((total, image) => total + image.length, 0) <= 8 * 1024 * 1024;

  async function writePostVideo(batch, postId, { file, type }) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const id = F().doc(col('posts')).id;
    const parts = Math.ceil(bytes.length / VIDEO_CHUNK);
    for (let i = 0; i < parts; i++) {
      batch.set(videoChunkRef(postId, id, i), {
        data: F().Bytes.fromUint8Array(bytes.subarray(i * VIDEO_CHUNK, (i + 1) * VIDEO_CHUNK)),
      });
    }
    return { id, type, size: bytes.length, parts };
  }

  function deletePostVideo(batch, postId, video) {
    for (let i = 0; i < video.parts; i++) batch.delete(videoChunkRef(postId, video.id, i));
  }

  function fail(e) {
    console.error(e);
    ctx.toast(T(e?.code === 'permission-denied' ? 'Нет прав на это действие. Возможно, правила базы ещё не обновлены.' : 'Не получилось. Попробуйте ещё раз.'));
  }

  function needAccount() {
    if (!ctx.user) { location.hash = 'account'; return true; }
    if (!pub) {
      ctx.toast(T('Сначала выберите @имя в профиле.'));
      location.hash = 'account';
      return true;
    }
    return false;
  }

  const page = (main, aside = '') => `
    <div class="r-page">
      <div class="r-main">${main}</div>
      ${aside ? `<aside class="r-aside">${aside}</aside>` : ''}
    </div>`;
  const note = html => { view.innerHTML = page(`<p class="empty r-note">${html}</p>`); };
  function notReady() {
    if (ctx.authState === 'failed') { note(T('Сервис сейчас недоступен. Обновите страницу позже.')); return true; }
    if (!F() || ctx.authState === 'loading') { note(T('Загрузка…')); return true; }
    return false;
  }

  /* ---------- Голоса ---------- */

  function voteBox(kind, id, score) {
    const key = `${kind}_${id}`;
    const v = myVotes.get(key) || 0;
    return `
      <div class="r-vote${v > 0 ? ' up' : v < 0 ? ' down' : ''}" data-vote-box="${esc(key)}" data-base="${(score || 0) - v}">
        <button type="button" class="r-arrow" data-vote="${kind}" data-id="${esc(id)}" data-dir="1" aria-pressed="${v > 0}" aria-label="${T('Голос за')}">${ICON.up}</button>
        <span class="r-score">${fmt(score || 0)}</span>
        <button type="button" class="r-arrow" data-vote="${kind}" data-id="${esc(id)}" data-dir="-1" aria-pressed="${v < 0}" aria-label="${T('Голос против')}">${ICON.down}</button>
      </div>`;
  }

  function paintVotes(key, updateScore = true) {
    const v = myVotes.get(key) || 0;
    document.querySelectorAll(`[data-vote-box="${CSS.escape(key)}"]`).forEach(box => {
      box.classList.toggle('up', v > 0);
      box.classList.toggle('down', v < 0);
      if (updateScore) box.querySelector('.r-score').textContent = fmt(+box.dataset.base + v);
      box.querySelectorAll('[data-dir]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.dir === v)));
    });
  }

  // Счёт в открытой карточке уже может включать голос с другого устройства.
  // Обновляем стрелки сразу, а итог берём из документа, не прибавляя голос повторно.
  async function syncVoteScore(kind, id, votes) {
    const key = `${kind}_${id}`;
    const selector = `[data-vote-box="${CSS.escape(key)}"]`;
    const v = votes.get(key) || 0;
    if (kind === 'p') recent = null;
    if (kind !== 'a' && !document.querySelector(selector)) return;
    const source = { p: 'posts', c: 'tcomments', a: 'applikes' }[kind];
    if (!source) return;
    const d = await F().getDoc(ref(source, id));
    if (votes !== myVotes || (votes.get(key) || 0) !== v || !d.exists()) return;
    const score = (kind === 'a' ? d.data().n : d.data().score) || 0;
    if (kind === 'a') ctx.setAppLikes(id, score);
    if (kind === 'p' && thread?.post.id === id) thread.post.score = score;
    if (kind === 'c') {
      const comment = thread?.comments.find(c => c.id === id);
      if (comment) comment.score = score;
      if (shownComments.has(id)) shownComments.get(id).score = score;
    }
    document.querySelectorAll(selector).forEach(box => { box.dataset.base = score - v; });
    paintVotes(key);
  }

  let stopVotes;
  function watchVotes(uid) {
    const votes = myVotes;
    return new Promise(resolve => {
      const query = F().query(col('votes'), F().where('uid', '==', uid));
      let stopped = false, initial = true, retry, unsubscribe;
      const listen = () => {
        unsubscribe = F().onSnapshot(query, { includeMetadataChanges: true }, snap => {
          if (stopped || votes !== myVotes) return;
          for (const change of snap.docChanges({ includeMetadataChanges: true })) {
            const { kind, target, v } = change.doc.data();
            const key = `${kind}_${target}`;
            const next = change.type === 'removed' ? 0 : v;
            const before = votes.get(key) || 0;
            if (before === next || change.doc.metadata.hasPendingWrites) continue;
            votes.set(key, next);
            const visible = document.querySelector('[data-vote-box="' + CSS.escape(key) + '"]');
            if (!visible && (initial || kind !== 'a')) {
              if (kind === 'p') recent = null;
              continue;
            }
            paintVotes(key, false);
            syncVoteScore(kind, target, votes).catch(console.error);
          }
          initial = false;
          resolve();
        }, e => {
          console.error(e);
          resolve();
          if (!stopped && e.code !== 'permission-denied') retry = setTimeout(listen, 5000);
        });
      };
      listen();
      stopVotes = () => { stopped = true; clearTimeout(retry); unsubscribe?.(); resolve(); };
    });
  }

  async function vote(btn) {
    if (!ctx.user) { location.hash = 'account'; return; }
    const { vote: kind, id } = btn.dataset;
    const dir = +btn.dataset.dir;
    const key = `${kind}_${id}`;
    const votes = myVotes;
    const before = votes.get(key) || 0;
    const after = before === dir ? 0 : dir;
    myVotes.set(key, after);
    paintVotes(key);
    try {
      const batch = F().writeBatch(ctx.db);
      batch.set(ref('votes', `${key}_${me()}`), { uid: me(), kind, target: id, v: after });
      // Счёт программы (a) лежит отдельно: каталог правит один админ.
      if (kind === 'a') batch.set(ref('applikes', id), { n: F().increment(after - before) }, { merge: true });
      else batch.update(ref(kind === 'p' ? 'posts' : 'tcomments', id), { score: F().increment(after - before) });
      await batch.commit();
      if (votes !== myVotes) return;
      if (kind === 'p') recent = null;
      if (kind === 'a') ctx.onAppLike?.(id, after - before);
      const item = kind === 'p' ? thread?.post?.id === id && thread.post : thread?.comments.find(c => c.id === id);
      if (item) item.score = (item.score || 0) + after - before;
    } catch (e) {
      if (votes !== myVotes) return;
      if (votes.get(key) === after) votes.set(key, before);
      paintVotes(key);
      fail(e);
    }
  }

  /* ---------- Подписки ---------- */

  function followBtn(uid, extra = '', showIncoming = true) {
    if (uid === me()) return '';
    const mine = following.has(uid);
    const theirs = followers.has(uid);
    const label = mine && theirs && showIncoming ? 'Подписан(а) на вас' : mine ? 'Вы подписаны' : theirs ? 'Подписаться в ответ' : 'Подписаться';
    return `<button type="button" class="r-pill ${mine ? 'ghost' : 'primary'} ${extra}" data-s-follow="${esc(uid)}" aria-pressed="${mine}">${T(label)}</button>`;
  }

  async function toggleFollow(uid) {
    if (needAccount()) return;
    const id = `${me()}_${uid}`;
    try {
      if (following.has(uid)) {
        await F().deleteDoc(ref('follows', id));
        following.delete(uid);
      } else {
        await F().setDoc(ref('follows', id), { from: me(), to: uid, createdAt: F().serverTimestamp() });
        following.add(uid);
        ctx.notify('follow', '', uid, '', '');
      }
      if (ctx.route().name === 'u' && shownProfile === uid) ctx.render();
      else document.querySelectorAll(`[data-s-follow="${CSS.escape(uid)}"]`).forEach(b => { b.outerHTML = followBtn(uid, [...b.classList].includes('wide') ? 'wide' : ''); });
    } catch (e) { fail(e); }
  }

  /* ---------- Карточки постов ---------- */


  // Хэштег программы стоит под текстом поста отдельной меткой.
  function tagChip(appId) {
    const app = appId && ctx.apps.find(a => a.id === appId);
    return app ? `<a class="r-tagchip" href="#app/${esc(app.id)}">#${esc(appTag(ctx.nm(app)))}</a>` : '';
  }

  const shareBtn = href => `<button type="button" class="r-pill" data-s-share="${esc(href)}">${ICON.share}<span>${T('Поделиться')}</span></button>`;

  // Картинка поста. Место под неё занято сразу, поэтому лента не прыгает, когда файл догрузится.
  // Несколько фото — лента, которая листается стрелками или свайпом; все кадры в пропорциях первого.
  const postVideo = p => p.video ? `<div class="r-post-video">
    <button type="button" class="r-pill" data-play-post-video="${esc(p.id)}" data-version="${esc(p.video.id)}" data-type="${esc(p.video.type)}" data-parts="${+p.video.parts}">${ICON.video}<span>${T('Загрузить видео')}</span></button>
  </div>` : '';

  const postVideoPlayers = new Map();
  async function playPostVideo(button) {
    const { playPostVideo: postId, version, type, parts } = button.dataset;
    if (button.disabled || !Object.values(videoTypes).includes(type) || !/^[1-5]$/.test(parts)) return;
    const label = button.querySelector('span');
    button.disabled = true;
    label.textContent = T('Видео загружается…');
    try {
      const docs = await Promise.all(Array.from({ length: +parts }, (_, i) => F().getDoc(videoChunkRef(postId, version, i))));
      const chunks = docs.map(d => d.data()?.data?.toUint8Array());
      if (chunks.some(c => !c?.length)) throw new Error('Missing post video chunk');
      if (!button.isConnected) return;
      const video = document.createElement('video');
      video.controls = true;
      video.playsInline = true;
      video.setAttribute('aria-label', T('Видео в посте'));
      const url = URL.createObjectURL(new Blob(chunks, { type }));
      postVideoPlayers.set(video, url);
      video.addEventListener('error', () => {
        if (video.isConnected) video.replaceWith(button);
        button.disabled = false;
        label.textContent = T('Не удалось воспроизвести видео');
      }, { once: true });
      video.src = url;
      button.replaceWith(video);
      video.focus();
    } catch (e) {
      console.error(e);
      button.disabled = false;
      label.textContent = T('Повторить загрузку видео');
    }
  }

  const postPictures = p => {
    if (!p.imageRatio) return '';
    const n = Math.min(MAX_IMAGES, Math.max(1, p.images || 1));
    const box = i => `<div class="r-media" data-media="${esc(i ? `${p.id}_${i}` : p.id)}" style="aspect-ratio:${Math.min(3, Math.max(0.4, +p.imageRatio || 1))}"></div>`;
    if (n === 1) return box(0);
    return `
      <div class="r-gallery">
        <div class="r-gallery-track">${Array.from({ length: n }, (_, i) => box(i)).join('')}</div>
        <button type="button" class="r-gallery-step prev" data-gallery-step="-1" aria-label="${T('Предыдущее фото')}" hidden>${ICON.back}</button>
        <button type="button" class="r-gallery-step next" data-gallery-step="1" aria-label="${T('Следующее фото')}">${ICON.back}</button>
        <span class="r-gallery-count">1/${n}</span>
      </div>`;
  };
  const postMedia = p => postPictures(p) + postVideo(p);
  // Номер кадра и стрелки по краям обновляются, когда ленту листают любым способом.
  view.addEventListener('scroll', e => {
    const track = e.target;
    if (!track.classList?.contains('r-gallery-track')) return;
    const n = track.children.length;
    const i = Math.round(track.scrollLeft / track.clientWidth);
    const g = track.parentElement;
    g.querySelector('.r-gallery-count').textContent = `${i + 1}/${n}`;
    g.querySelector('.prev').hidden = i === 0;
    g.querySelector('.next').hidden = i >= n - 1;
  }, true);

  // Файлы постов и личных сообщений, уже скачанные за этот визит.
  const mediaFiles = new Map();
  const mediaKey = box => `${box.dataset.chat || 'post'}/${box.dataset.media}`;

  async function loadChatFile(chat, id, parts = 1) {
    const key = `${chat}/${id}`;
    if (!mediaFiles.has(key)) {
      const ids = Array.from({ length: parts }, (_, i) => (i ? `${id}_${i}` : id));
      const docs = await Promise.all(ids.map(x => F().getDoc(ref('chats', chat, 'media', x)).catch(() => null)));
      mediaFiles.set(key, docs.map(d => d?.data()?.data || '').join(''));
    }
    return mediaFiles.get(key);
  }

  const decoded = new Set();
  // Лента и просмотрщик могут запросить один кадр одновременно.
  const loadingMedia = new WeakMap();
  function fillMedia(box) {
    const ready = box.querySelector('.r-media-img');
    if (ready) return ready;
    if (!loadingMedia.has(box)) {
      loadingMedia.set(box, renderMedia(box).finally(() => loadingMedia.delete(box)));
    }
    return loadingMedia.get(box);
  }

  async function renderMedia(box) {
    const { media: id, chat } = box.dataset;
    const key = mediaKey(box);
    let url = mediaFiles.get(key);
    if (chat) url = await loadChatFile(chat, id);
    else if (!url) url = (await F().getDoc(ref('postimages', id)).catch(() => null))?.data()?.image;
    if (!DATA_IMAGE.test(url || '')) return;
    if (!chat) mediaFiles.set(key, url);
    // Раскодируем заранее и вне основного потока, вставляем уже готовую картинку — без рывка при прокрутке.
    // Уже раскодированное (переписка перерисовывается часто) вставляем сразу, иначе фото мигнёт.
    url = blobSrc(url);
    if (!decoded.has(url)) {
      const pre = new Image();
      pre.src = url;
      await pre.decode().catch(() => {});
      if (!chat && !pre.naturalWidth) { mediaFiles.delete(key); return; }
      decoded.add(url);
    }
    box.innerHTML = `<img class="r-media-bg" src="${url}" alt="" decoding="async"><img class="r-media-img" src="${url}" decoding="async" alt="${T(chat ? 'Фото в сообщении' : 'Картинка в посте')}" tabindex="0" role="button">`;
    return box.querySelector('.r-media-img');
  }

  // В галерее листаем снимки одного поста. Для остальных изображений сохраняем прежний порядок.
  const VIEWABLE = '.c-image, .attach-preview img, .r-media-img, .r-pava .r-ava img';
  function openImage(source) {
    const track = source.closest('.r-gallery-track');
    if (track) {
      // Кадры одного поста в исходном порядке, даже если на экране пока только первый.
      const photos = [...track.children].map(box => box.querySelector('.r-media-img') || (() => fillMedia(box)));
      return viewImages(photos, source, T);
    }
    const avatar = !!source.closest('.r-pava');
    const list = avatar ? [source] : [...view.querySelectorAll(VIEWABLE)].filter(img => img.src && img.offsetParent !== null && !img.closest('.r-pava'));
    if (!list.includes(source)) list.unshift(source);
    viewImages(list, source, T, { avatar });
  }
  const viewable = el => el.closest(VIEWABLE);
  view.addEventListener('keydown', e => {
    if (e.key === 'Enter' && viewable(e.target)) { e.preventDefault(); openImage(e.target); }
  });

  // Качаем картинку, только когда карточка подъезжает к экрану.
  const mediaSeen = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    mediaSeen.unobserve(e.target);
    fillMedia(e.target);
  }), { rootMargin: '600px' });
  // Длинные списки (лента, профиль) рисуем порциями: сначала PAGE карточек, остальные — когда метка
  // в конце списка подъезжает к экрану. Данные уже скачаны, экономим вёрстку и отрисовку сотни карточек сразу.
  const PAGE = 25;
  const moreQueue = new Map();
  let moreSeq = 0;
  function chunked(items) {
    if (items.length <= PAGE) return items.join('');
    const id = String(++moreSeq);
    moreQueue.set(id, items.slice(PAGE));
    return `${items.slice(0, PAGE).join('')}<div class="r-more" data-more="${id}" aria-hidden="true"></div>`;
  }
  const moreSeen = new IntersectionObserver(entries => entries.forEach(e => {
    if (!e.isIntersecting) return;
    moreSeen.unobserve(e.target);
    const rest = moreQueue.get(e.target.dataset.more);
    moreQueue.delete(e.target.dataset.more);
    if (rest && e.target.isConnected) e.target.outerHTML = chunked(rest);
  }), { rootMargin: '1500px' });

  new MutationObserver(() => {
    for (const [video, url] of postVideoPlayers) {
      if (video.isConnected) continue;
      URL.revokeObjectURL(url);
      postVideoPlayers.delete(video);
    }
    view.querySelectorAll('[data-more]:not([data-watched])').forEach(el => { el.dataset.watched = ''; moreSeen.observe(el); });
    view.querySelectorAll('.r-media:not([data-watched])').forEach(box => {
      box.dataset.watched = '';
      // Переписка перерисовывается часто: уже скачанное показываем сразу, чтобы фото не мигало.
      if (mediaFiles.has(mediaKey(box))) fillMedia(box);
      else mediaSeen.observe(box);
    });
  }).observe(view, { childList: true, subtree: true });

  // Имя сверху, @логин под ним.
  const names = uid => `<span class="r-names"><b>${nm(uid)}</b>${handle(uid) ? `<small>@${esc(handle(uid))}</small>` : ''}</span>`;

  const postCard = (p, { author = true } = {}) => `
    <article class="r-post${isUpdatePost(p) ? ' dev' : ''}" data-href="#post/${esc(p.id)}">
      ${devBadge(p)}
      <div class="r-meta">
        ${author ? `<a class="r-who" href="${profileHref(p.uid)}">${ava(p.uid, 32)}${names(p.uid)}</a><span class="r-dot">•</span>` : ''}
        ${time(p.createdAt)}
      </div>
      <h2 class="r-title"><a href="#post/${esc(p.id)}">${esc(p.title)}</a></h2>
      ${p.body ? `<div class="r-preview">${esc(p.body)}</div>` : ''}
      ${postMedia(p)}
      ${tagChip(p.appId)}
      <div class="r-actions">
        ${voteBox('p', p.id, p.score)}
        <a class="r-pill" href="#post/${esc(p.id)}" aria-label="${T('Комментарии: {n}', { n: p.commentCount || 0 })}">${ICON.comment}<span>${fmt(p.commentCount || 0)}</span></a>
        ${shareBtn(`#post/${p.id}`)}
      </div>
    </article>`;

  /* ---------- Лента ---------- */

  const SORTS = [['hot', 'Популярное'], ['new', 'Новое'], ['top', 'Лучшее'], ['following', 'Подписки']];

  // Формула «горячего» как у Reddit: голоса по логарифму плюс свежесть. Подписки поднимаются выше, взаимные ещё выше.
  function hot(p) {
    const s = p.score || 0;
    const t = (ms(p.createdAt) || Date.now()) / 1000;
    const boost = isMutual(p.uid) ? 1.5 : following.has(p.uid) ? 1 : 0;
    return Math.sign(s) * Math.log10(Math.max(Math.abs(s), 1)) + Math.log10(1 + (p.commentCount || 0)) * 0.5 + t / 45000 + boost;
  }

  const FEED_PAGE_SIZE = 25;
  let feedPaging = null;

  function stopFeedPaging() {
    feedPaging?.observer.disconnect();
    feedPaging = null;
  }

  async function fetchNewFeedPage(cursor = null) {
    const f = F();
    const constraints = [f.orderBy('createdAt', 'desc')];
    if (cursor) constraints.push(f.startAfter(cursor));
    constraints.push(f.limit(FEED_PAGE_SIZE));
    const snapshot = await f.getDocs(f.query(col('posts'), ...constraints));
    return {
      posts: rows(snapshot),
      cursor: snapshot.docs.length === FEED_PAGE_SIZE ? snapshot.docs.at(-1) : null,
    };
  }

  function watchNewFeedPage(page, my) {
    const next = view.querySelector('[data-feed-next]');
    if (!next || !page.cursor) return;
    const state = { cursor: page.cursor, ids: new Set(page.posts.map(p => p.id)), busy: false, observer: null };
    const active = () => feedPaging === state && my === seq && next.isConnected;
    const load = async () => {
      if (!active() || state.busy || !state.cursor) return;
      state.busy = true;
      state.observer.unobserve(next);
      next.disabled = true;
      next.textContent = T('Загрузка…');
      let failed = false;
      try {
        const page = await fetchNewFeedPage(state.cursor);
        if (!active()) return;
        const fresh = page.posts.filter(p => !state.ids.has(p.id));
        await loadPeople(fresh.map(p => p.uid));
        if (!active()) return;
        // Не перерисовываем уже загруженные карточки: видео и позиция скролла остаются на месте.
        next.insertAdjacentHTML('beforebegin', fresh.map(p => postCard(p)).join(''));
        fresh.forEach(p => state.ids.add(p.id));
        state.cursor = page.cursor;
        if (!state.cursor) { next.remove(); stopFeedPaging(); }
      } catch (e) {
        console.error(e);
        failed = true;
        if (active()) ctx.toast(T('Лента сейчас недоступна.'));
      } finally {
        if (active()) {
          state.busy = false;
          next.disabled = false;
          next.textContent = T('Показать ещё');
          // При ошибке ждём нажатия, не повторяем запрос по кругу на видимом конце ленты.
          if (!failed) state.observer.observe(next);
        }
      }
    };
    state.observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) void load();
    }, { rootMargin: '400px' });
    feedPaging = state;
    next.addEventListener('click', load);
    state.observer.observe(next);
  }

  async function renderFeed(sort) {
    stopFeedPaging();
    if (notReady()) return;
    const my = ++seq;
    document.title = `${T('Лента')} — ${T('Яйца Cloud')}`;
    // При смене сортировки старый список стоит на месте, пока не придёт новый: страница не прыгает.
    const bar = view.querySelector('.r-feedbar .r-sorts'); // только лента: такие же кнопки есть в «Сообществе»
    if (bar) bar.querySelectorAll('.r-sort').forEach(a => a.setAttribute('aria-current', a.getAttribute('href') === feedSortHref(sort) ? 'page' : 'false'));
    else view.innerHTML = feedShell(sort, `<p class="empty r-note">${T('Загрузка…')}</p>`, '');
    let list, firstPage;
    try {
      if (sort === 'new') {
        firstPage = await fetchNewFeedPage();
        list = firstPage.posts;
      } else {
        // Ранжируем 200 свежих постов как раньше. Только смена сортировки использует снимок.
        list = [...await recentPosts(bar ? 15000 : 0)];
      }
    } catch (e) {
      console.error(e);
      if (my === seq) view.innerHTML = feedShell(sort, `<p class="empty r-note">${T('Лента сейчас недоступна.')}</p>`, '');
      return;
    }
    if (my !== seq) return;
    await loadPeople(list.map(p => p.uid));
    if (my !== seq) return;
    if (sort === 'following') list = list.filter(p => following.has(p.uid));
    const by = { hot: (a, b) => hot(b) - hot(a), new: (a, b) => ms(b.createdAt) - ms(a.createdAt), top: (a, b) => (b.score || 0) - (a.score || 0) };
    list.sort(by[sort] || by.new);

    const empty = sort === 'following'
      ? (ctx.user ? T('Здесь будут посты тех, на кого вы подписаны.') : `<a class="link" href="#account">${T('Войдите')}</a>${T(', чтобы видеть посты подписок.')}`)
      : T('Пока никто ничего не написал. Будьте первым!');

    // Популярные авторы: сумма голосов за их посты в ленте.
    const weight = new Map();
    list.forEach(p => weight.set(p.uid, (weight.get(p.uid) || 0) + (p.score || 0) + (p.commentCount || 0)));
    const top = [...weight].filter(([uid]) => handle(uid) && uid !== me()).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const aside = `
      <section class="r-card">
        <h3 class="r-card-title">${T('Лента')}</h3>
        <p class="r-card-text">${T('Популярные обсуждения со всего сайта. Посты тех, на кого вы подписаны, стоят выше.')}</p>
        <a class="r-pill primary wide" href="#submit">${ICON.plus}<span>${T('Создать пост')}</span></a>
      </section>
      ${top.length ? `
        <section class="r-card">
          <h3 class="r-card-title small">${T('Популярные авторы')}</h3>
          <ul class="r-people">${top.map(([uid]) => `
            <li><a class="r-who" href="${profileHref(uid)}">${ava(uid, 32)}<span><b>${nm(uid)}</b><small>@${esc(handle(uid))}</small></span></a>${ctx.user ? followBtn(uid, 'small') : ''}</li>`).join('')}
          </ul>
        </section>` : ''}`;
    moreQueue.clear(); // недорисованные хвосты прошлых списков больше не нужны
    let body;
    if (firstPage && list.length) {
      body = list.map(p => postCard(p)).join('');
      if (firstPage.cursor) body += `<button type="button" class="r-pill ghost" data-feed-next>${T('Показать ещё')}</button>`;
    } else body = list.length ? chunked(list.map(p => postCard(p))) : `<p class="empty r-note">${empty}</p>`;
    view.innerHTML = feedShell(sort, body, aside);
    if (firstPage) watchNewFeedPage(firstPage, my);
  }

  const feedSortHref = sort => sort === 'new' ? '#feed' : `#feed/${sort}`;
  const feedShell = (sort, body, aside) => page(`
    <div class="r-feedbar">
      <div class="r-sorts" role="group" aria-label="${T('Сортировка')}">
        ${SORTS.map(([id, label]) => `<a class="r-sort" href="${feedSortHref(id)}" aria-current="${id === sort ? 'page' : 'false'}">${T(label)}</a>`).join('')}
      </div>
      <a class="r-pill primary r-feed-new" href="#submit">${ICON.plus}<span>${T('Создать пост')}</span></a>
    </div>
    <div class="r-list">${body}</div>`, aside);

  /* ---------- Пост и ветка ---------- */

  async function renderPost(id, focus) {
    if (notReady()) return;
    const my = ++seq;
    if (thread?.post.id !== id) note(T('Загрузка…'));
    let post, comments;
    try {
      const [p, c] = await Promise.all([
        F().getDoc(ref('posts', id)),
        watchComments(id),
      ]);
      if (!p.exists()) { stopComments(); if (my === seq) note(T('Пост не найден или удалён.')); return; }
      post = { id: p.id, ...p.data() };
      comments = c;
    } catch (e) {
      console.error(e);
      stopComments();
      if (my === seq) note(T('Пост сейчас недоступен.'));
      return;
    }
    await loadPeople([post.uid, ...comments.map(c => c.uid)]);
    if (my !== seq) return;
    thread = { post, comments, focus };
    postTitles.set(post.id, post.title);
    drawPost();
  }

  // Комментарии открытого поста — подпиской: первый снимок отдаёт текущие, дальше новые приходят сами.
  let stopThread = null;
  const stopComments = () => { stopThread?.(); stopThread = null; };

  function watchComments(id) {
    stopComments();
    return new Promise((resolve, reject) => {
      let first = true;
      stopThread = F().onSnapshot(F().query(col('tcomments'), F().where('postId', '==', id)), snap => {
        if (first) { first = false; resolve(rows(snap)); }
        else if (!snap.metadata.hasPendingWrites && thread?.post.id === id) liveComments(rows(snap));
      }, e => { if (first) reject(e); else console.error(e); });
    });
  }

  async function liveComments(comments) {
    const t = thread;
    const known = new Set(t.comments.map(c => c.id));
    await loadPeople(comments.map(c => c.uid));
    if (thread !== t) return;
    t.comments = comments;
    t.post.commentCount = Math.max(t.post.commentCount || 0, comments.length);
    const pill = view.querySelector('[data-s-jump]');
    if (pill) {
      pill.lastElementChild.textContent = fmt(t.post.commentCount);
      pill.setAttribute('aria-label', T('Комментарии: {n}', { n: t.post.commentCount }));
    }
    const box = view.querySelector('.r-tree');
    // Открыт ответ, правка или меню — не сбиваем; данные уже свежие, покажем при следующей отрисовке.
    if (!box || box.querySelector('form, details[open]')) return;
    const shut = [...box.querySelectorAll('.r-c.collapsed')].map(el => el.id);
    box.innerHTML = treeHtml();
    shut.forEach(id => document.getElementById(id)?.classList.add('collapsed'));
    comments.forEach(c => known.has(c.id) || document.getElementById(`tc-${c.id}`)?.classList.add('flash'));
  }

  function treeHtml() {
    const { post, comments, focus } = thread;
    return tree(comments, post, focus) || (comments.some(c => !c.deleted) ? '' : `<p class="empty r-note">${T('Комментариев пока нет. Начните обсуждение!')}</p>`);
  }

  function drawPost(keepScroll = false) {
    const { post, focus } = thread;
    const y = scrollY;
    document.title = `${post.title} — ${T('Яйца Cloud')}`;
    const mine = post.uid === me();
    const menu = mine || ctx.isStaff ? `
      <details class="r-menu">
        <summary class="r-iconbtn" aria-label="${T('Ещё')}">${ICON.dots}</summary>
        <div class="r-menu-list">
          ${mine ? `<button type="button" data-s-edit-post>${T('Изменить')}</button>` : ''}
          <button type="button" data-s-del-post>${T('Удалить')}</button>
        </div>
      </details>` : '';
    const sub = handle(post.uid) ? `@${esc(handle(post.uid))}` : '';
    const main = `
      <article class="r-full${isUpdatePost(post) ? ' dev' : ''}">
        <div class="r-full-head">
          <button type="button" class="r-iconbtn r-backbtn" data-s-back aria-label="${T('Назад')}">${ICON.back}</button>
          <a href="${profileHref(post.uid)}">${ava(post.uid, 32)}</a>
          <div class="r-full-who">
            <div class="r-meta"><a class="r-user strong" href="${profileHref(post.uid)}">${nm(post.uid)}</a><span class="r-dot">•</span>${time(post.createdAt)}${post.editedAt ? `<span class="r-dot">•</span><span>${T('изменено')}</span>` : ''}</div>
            ${sub ? `<div class="r-sub">${sub}</div>` : ''}
          </div>
          ${menu}
        </div>
        ${devBadge(post)}
        <h1 class="r-h1">${rich(post.title)}</h1>
        <div class="r-body" id="r-post-body">${post.body ? richBlocks(post.body) : ''}</div>
        ${postMedia(post)}
        ${tagChip(post.appId)}
        <div class="r-actions">
          ${voteBox('p', post.id, post.score)}
          <a class="r-pill" href="#r-comments" data-s-jump aria-label="${T('Комментарии: {n}', { n: post.commentCount || 0 })}">${ICON.comment}<span>${fmt(post.commentCount || 0)}</span></a>
          ${shareBtn(`#post/${post.id}`)}
        </div>
      </article>
      ${composer('')}
      <div class="r-sortline" id="r-comments">
        <label>${T('Сортировка:')}
          <select data-s-sort>
            ${[['best', 'Лучшие'], ['new', 'Новые'], ['old', 'Старые']].map(([v, l]) => `<option value="${v}" ${v === commentSort ? 'selected' : ''}>${T(l)}</option>`).join('')}
          </select>
        </label>
      </div>
      ${focus ? `<div class="r-single">${T('Вы смотрите одну ветку.')} <a class="link" href="#post/${esc(post.id)}">${T('Показать все комментарии')}</a></div>` : ''}
      <div class="r-tree">${treeHtml()}</div>`;
    view.innerHTML = page(main, authorCard(post.uid));
    if (keepScroll) scrollTo(0, y);
    const target = focus && document.getElementById(`tc-${focus}`);
    if (target && !keepScroll) {
      target.scrollIntoView({ block: 'center' });
      target.classList.add('flash');
    }
  }

  function composer(parentId, autofocus = false) {
    if (!ctx.user) return `<a class="r-composer-stub" href="#account">${T('Войдите, чтобы комментировать')}</a>`;
    if (!pub) return `<a class="r-composer-stub" href="#account">${T('Выберите @имя в профиле, чтобы комментировать')}</a>`;
    return `
      <form class="r-composer${parentId ? ' reply open' : ''}" data-s-form="comment" data-parent="${esc(parentId)}">
        <textarea name="text" rows="${parentId ? 3 : 1}" maxlength="5000" data-suggest="@" aria-label="${T(parentId ? 'Ответ' : 'Комментарий')}"
          placeholder="${T(parentId ? 'Напишите ответ' : 'Присоединиться к обсуждению')}" ${autofocus ? 'autofocus' : ''}></textarea>
        <div class="r-composer-bar">
          ${attachBar(true)}
          <button type="button" class="r-pill ghost" data-s-cancel>${T('Отмена')}</button>
          <button class="r-pill primary">${T(parentId ? 'Ответить' : 'Комментировать')}</button>
        </div>
      </form>`;
  }

  const MAX_DEPTH = 7;

  function tree(comments, post, focus) {
    const kids = new Map();
    comments.forEach(c => {
      const k = c.parentId || '';
      if (!kids.has(k)) kids.set(k, []);
      kids.get(k).push(c);
    });
    const at = c => ms(c.createdAt) || Date.now(); // только что отправленный ещё без времени сервера — считаем его самым свежим
    const cmp = {
      // При равных голосах — по порядку написания: иначе серию комментариев одного человека читаешь с конца.
      best: (a, b) => (b.score || 0) - (a.score || 0) || at(a) - at(b),
      new: (a, b) => at(b) - at(a),
      old: (a, b) => at(a) - at(b),
    }[commentSort];
    const count = c => (kids.get(c.id) || []).reduce((n, k) => n + 1 + count(k), 0);

    const item = (c, depth) => {
      const children = [...(kids.get(c.id) || [])].sort(cmp);
      const inner = children.map(k => item(k, depth + 1)).join('');
      if (c.deleted && !inner) return ''; // удалённый лист не показываем, как Reddit
      const mine = c.uid === me();
      const more = depth >= MAX_DEPTH && children.length;
      const menu = !c.deleted && (mine || ctx.isStaff) ? `
        <details class="r-menu">
          <summary class="r-iconbtn small" aria-label="${T('Ещё')}">${ICON.dots}</summary>
          <div class="r-menu-list">
            ${mine ? `<button type="button" data-s-edit-comment="${esc(c.id)}">${T('Изменить')}</button>` : ''}
            <button type="button" data-s-del-comment="${esc(c.id)}">${T('Удалить')}</button>
          </div>
        </details>` : '';
      return `
        <div class="r-c" id="tc-${esc(c.id)}">
          <div class="r-c-gut">
            ${c.deleted ? `<span class="r-ava ghost" style="--s:28px" aria-hidden="true"></span>` : `<a href="${profileHref(c.uid)}" tabindex="-1">${ava(c.uid, 28)}</a>`}
            <button type="button" class="r-c-plus" data-s-collapse aria-label="${T('Развернуть ветку')}">${ICON.plus}</button>
          </div>
          <div class="r-c-head r-meta">
            ${c.deleted ? `<span class="r-muted">${T('[удалено]')}</span>` : `<a class="r-user strong" href="${profileHref(c.uid)}">${deco(c.uid, userLabel(c.uid))}</a>`}
            ${!c.deleted && c.uid === post.uid ? `<span class="r-tag op" title="${T('Автор поста')}">${T('ОП')}</span>` : ''}
            <span class="r-dot">•</span>${time(c.createdAt)}
            ${c.editedAt && !c.deleted ? `<span class="r-dot">•</span><span>${T('изменено')}</span>` : ''}
            <span class="r-c-hidden">${T('(+{n})', { n: count(c) })}</span>
          </div>
          <button type="button" class="r-c-line" data-s-collapse aria-label="${T('Свернуть ветку')}"></button>
          <div class="r-c-content">
            <div class="r-c-body">${c.deleted ? `<p class="r-muted">${T('[комментарий удалён]')}</p>` : richBlocks(c.body)}</div>
            ${c.deleted ? '' : imageTag(c.image) + stickerTag(c.sticker)}
            ${c.deleted ? '' : `
              <div class="r-c-actions">
                ${voteBox('c', c.id, c.score)}
                <button type="button" class="r-pill flat" data-s-reply="${esc(c.id)}">${ICON.comment}<span>${T('Ответить')}</span></button>
                <button type="button" class="r-pill flat" data-s-share="#post/${esc(post.id)}/${esc(c.id)}">${ICON.share}<span>${T('Поделиться')}</span></button>
                ${menu}
              </div>`}
            ${more
              ? `<a class="r-more" href="#post/${esc(post.id)}/${esc(c.id)}">${T('Продолжить ветку')} →</a>`
              : (inner ? `<div class="r-c-kids">${inner}</div>` : '')}
          </div>
        </div>`;
    };
    const roots = focus ? comments.filter(c => c.id === focus) : [...(kids.get('') || [])].sort(cmp);
    return roots.map(c => item(c, 0)).join('');
  }

  async function addComment(form, sticker = '') {
    if (needAccount()) return;
    const text = sticker ? '' : form.elements.text.value.trim();
    const image = sticker ? '' : form.elements.image?.value || '';
    if ((!text && !image && !sticker) || !thread) return;
    const { post } = thread;
    const parentId = form.dataset.parent || '';
    const button = form.querySelector('button:not([type])');
    button.disabled = true;
    try {
      const cRef = F().doc(col('tcomments'));
      const batch = F().writeBatch(ctx.db);
      const data = { postId: post.id, parentId, uid: me(), body: text, score: 1, deleted: false, ...(image ? { image } : {}), ...(sticker ? { sticker } : {}) };
      batch.set(cRef, { ...data, createdAt: F().serverTimestamp() });
      batch.set(ref('votes', `c_${cRef.id}_${me()}`), { uid: me(), kind: 'c', target: cRef.id, v: 1 });
      batch.update(ref('posts', post.id), { commentCount: F().increment(1) });
      await batch.commit();
      const parent = parentId && thread.comments.find(c => c.id === parentId);
      ctx.notify('treply', cRef.id, parent ? parent.uid : post.uid, post.id, text || T(sticker ? '[стикер]' : '[картинка]'));
      notifyMentions(text, post.id, cRef.id, parent ? parent.uid : post.uid);
      myVotes.set(`c_${cRef.id}`, 1);
      thread.comments.push({ id: cRef.id, ...data, createdAt: { toMillis: () => Date.now() } });
      post.commentCount = (post.commentCount || 0) + 1;
      remember(me(), pub);
      drawPost(true);
      document.getElementById(`tc-${cRef.id}`)?.classList.add('flash');
    } catch (e) {
      button.disabled = false;
      fail(e);
    }
  }

  function toggleReply(btn) {
    if (needAccount()) return;
    const content = btn.closest('.r-c-content');
    const open = content.querySelector(':scope > .r-composer');
    if (open) { open.remove(); return; }
    btn.closest('.r-c-actions').insertAdjacentHTML('afterend', composer(btn.dataset.sReply, true));
    content.querySelector(':scope > .r-composer textarea').focus();
  }

  function editForm(kind, id, text, optional = kind === 'post', extra = '') {
    return `
      <form class="r-composer open" data-s-form="edit-${kind}" data-id="${esc(id)}">
        <textarea name="text" rows="5" maxlength="${kind === 'post' ? 10000 : 5000}" ${optional ? '' : 'required'} data-suggest="@" aria-label="${T('Текст')}">${esc(text)}</textarea>
        ${kind === 'post' ? attachBar(false, true) : ''}
        <div class="r-composer-bar">
          ${extra}
          <button type="button" class="r-pill ghost" data-s-cancel-edit>${T('Отмена')}</button>
          <button class="r-pill primary">${T('Сохранить')}</button>
        </div>
      </form>`;
  }

  async function saveEdit(form) {
    const text = form.elements.text.value.trim();
    const kind = form.dataset.sForm === 'edit-post' ? 'post' : 'comment';
    if (form.dataset.loading !== undefined) return ctx.toast(T('Фото ещё загружаются, подождите секунду.'));
    if (form.dataset.postSaving !== undefined) return;
    const button = form.querySelector('button:not([type])');
    form.dataset.postSaving = '';
    button.disabled = true;
    try {
      if (kind === 'post') {
        const { post } = thread;
        if (await savePostEdit(form, text) === false) return;
        if (form.elements.update) post.update = form.elements.update.checked;
      }
      else {
        const c = thread.comments.find(x => x.id === form.dataset.id);
        if (!text && !c.image && !c.sticker) return;
        await F().updateDoc(ref('tcomments', c.id), { body: text, editedAt: F().serverTimestamp() });
        Object.assign(c, { body: text, editedAt: true });
      }
      if (form.isConnected) drawPost(true);
    } catch (e) { fail(e); }
    finally { delete form.dataset.postSaving; button.disabled = false; }
  }

  // Фото поста при правке: меняем только те, что поменялись, лишние стираем.
  const postImageId = (id, i) => (i ? `${id}_${i}` : id);
  async function savePostEdit(form, text) {
    const { post } = thread;
    const box = form.elements.update;
    const flag = box && box.checked !== (post.update === true) ? { update: box.checked || F().deleteField() } : {};
    if (!form.querySelector('.attach')) {
      await F().updateDoc(ref('posts', post.id), { body: text, editedAt: F().serverTimestamp(), ...flag });
      return Object.assign(post, { body: text, editedAt: true });
    }
    const images = [...form.querySelectorAll('[name=image]')].map(i => i.value).filter(Boolean).slice(0, imgLimit());
    const stagedVideo = form.postVideo;
    const had = post.imageRatio ? Math.min(MAX_IMAGES, post.images || 1) : 0;
    const changed = (image, i) => i >= had || mediaFiles.get(`post/${postImageId(post.id, i)}`) !== image;
    if (!videoBatchFits(stagedVideo, images.filter(changed))) {
      ctx.toast(T('Для поста с видео уменьшите общий размер вложений до 8 МБ.'));
      return false;
    }
    const size = images.length && await imageSize(images[0]);
    const ratio = images.length ? +(size.width / size.height).toFixed(3) : 0;
    const batch = F().writeBatch(ctx.db);
    images.forEach((image, i) => {
      const id = postImageId(post.id, i);
      if (changed(image, i)) batch.set(ref('postimages', id), { uid: me(), image });
    });
    for (let i = images.length; i < had; i++) batch.delete(ref('postimages', postImageId(post.id, i)));
    let video = post.video;
    if (stagedVideo !== undefined) {
      if (video) deletePostVideo(batch, post.id, video);
      video = stagedVideo ? await writePostVideo(batch, post.id, stagedVideo) : null;
    }
    batch.update(ref('posts', post.id), {
      body: text, editedAt: F().serverTimestamp(), ...flag,
      imageRatio: ratio || F().deleteField(),
      images: images.length > 1 ? images.length : F().deleteField(),
      ...(stagedVideo !== undefined ? { video: video || F().deleteField() } : {}),
    });
    await batch.commit();
    images.forEach((image, i) => mediaFiles.set(`post/${postImageId(post.id, i)}`, image));
    Object.assign(post, { body: text, editedAt: true, imageRatio: ratio || 0, images: images.length > 1 ? images.length : 0 });
    if (!ratio) delete post.imageRatio;
    if (video) post.video = video;
    else delete post.video;
  }

  // В форму правки подставляем уже загруженные фото поста, а сами кадры под ней прячем.
  async function startPostEdit() {
    const { post } = thread;
    const body = document.getElementById('r-post-body');
    const check = isDevPost(post) ? `<label class="mod-check r-update-check"><input type="checkbox" name="update" ${post.update === true ? 'checked' : ''}><span>${T('Это обновление программы')}</span></label>` : '';
    body.innerHTML = editForm('post', post.id, post.body || '', true, check);
    const input = body.querySelector('textarea');
    input.dispatchEvent(new Event('input', { bubbles: true })); // поле сразу по высоте текста, без тесной прокрутки
    input.focus();
    body.parentElement.querySelectorAll(':scope > .r-media, :scope > .r-gallery, :scope > .r-post-video').forEach(el => {
      el.querySelector('video')?.pause();
      el.hidden = true;
    });
    const list = body.querySelector('.attach-list');
    const form = list.closest('form');
    if (post.video) showVideoAttachment(form, T('Видео в посте'));
    form.dataset.loading = '';
    const n = post.imageRatio ? Math.min(MAX_IMAGES, post.images || 1) : 0;
    const urls = await Promise.all(Array.from({ length: n }, async (_, i) => {
      const key = `post/${postImageId(post.id, i)}`;
      if (!mediaFiles.has(key)) mediaFiles.set(key, (await F().getDoc(ref('postimages', postImageId(post.id, i))).catch(() => null))?.data()?.image || '');
      return mediaFiles.get(key);
    }));
    // Не загрузилось хоть одно фото — правим только текст, иначе при сохранении фото пропали бы.
    if (!urls.every(u => DATA_IMAGE.test(u))) { list.closest('.attach').remove(); delete form.dataset.loading; ctx.toast(T('Не получилось загрузить фото поста, можно изменить только текст.')); return; }
    list.insertAdjacentHTML('afterbegin', urls.map(u => attachItem(u)).join(''));
    delete form.dataset.loading;
  }

  // Стирает текст и картинку, ветка остаётся: на комментарий могли ответить.
  async function eraseComment(c) {
    const clear = { body: '', deleted: true, image: F().deleteField(), sticker: F().deleteField() };
    await F().updateDoc(ref('tcomments', c.id), c.uid === me() ? { ...clear, editedAt: F().serverTimestamp() } : clear);
    Object.assign(c, { body: '', deleted: true, image: '', sticker: '' });
  }


  async function deleteComment(id) {
    const c = thread.comments.find(x => x.id === id);
    if (!c || !await confirmDelete(T('Удалить комментарий?'), c.uid)) return;
    try {
      await eraseComment(c);
      drawPost(true);
    } catch (e) { fail(e); }
  }

  // Удаление со страницы профиля. Если пост уже удалён, ветки нет и комментарий стираем совсем.
  async function deleteProfileComment(id) {
    const c = shownComments.get(id);
    if (!c || !await confirmDelete(T('Удалить комментарий?'), c.uid)) return;
    try {
      if (postTitles.get(c.postId) === '') await F().deleteDoc(ref('tcomments', id));
      else await eraseComment(c);
      ctx.render();
    } catch (e) { fail(e); }
  }

  async function deletePost() {
    const { post, comments } = thread;
    if (!await confirmDelete(T('Удалить пост? Это нельзя отменить.'), post.uid)) return;
    try {
      const batch = F().writeBatch(ctx.db);
      batch.delete(ref('posts', post.id));
      if (post.video) deletePostVideo(batch, post.id, post.video);
      await batch.commit();
      postTitles.set(post.id, '');
      // Комментарии без поста никому не нужны. Что не удалилось сейчас, автор сотрёт из своего профиля.
      await Promise.allSettled([
        ...comments.map(c => F().deleteDoc(ref('tcomments', c.id))),
        ...(ctx.isAdmin ? [F().deleteDoc(ref('broadcasts', post.id))] : []),
        ...(post.imageRatio ? Array.from({ length: post.images || 1 }, (_, i) => F().deleteDoc(ref('postimages', i ? `${post.id}_${i}` : post.id))) : []),
      ]);
      const mine = post.uid === me();
      thread = null;
      location.hash = mine && pub ? `u/${pub.username}` : 'feed';
    } catch (e) { fail(e); }
  }

  function authorCard(uid) {
    const p = people.get(uid);
    if (!p) return '';
    return `
      <section class="r-card r-author">
        <div class="r-banner" style="${bannerStyle(uid)}"></div>
        <div class="r-author-head">
          <a href="${profileHref(uid)}">${ava(uid, 56)}</a>
          <div>
            <a class="r-author-name" href="${profileHref(uid)}">${nm(uid)}</a>
            <div class="r-sub">@${esc(p.username)}</div>
          </div>
        </div>
        ${p.bio ? `<p class="r-card-text">${rich(p.bio)}</p>` : ''}
        ${birthdayLine(p)}
        <div class="r-author-actions">
          ${uid === me() ? `<a class="r-pill ghost wide" href="#account">${T('Изменить профиль')}</a>` : `${followBtn(uid, 'wide')}${writeBtn(uid, p, ' wide')}`}
        </div>
        ${p.createdAt ? `<p class="r-sub">${T('На сайте с {date}', { date: day(p.createdAt) })}</p>` : ''}
      </section>`;
  }

  /* ---------- Кто в сети ---------- */

  // Браузер отмечается раз в 2 минуты, пока вкладка открыта. «В сети» — отметка не старше 4 минут.
  const BEAT = 2 * 60e3;
  // «В сети» — только пока сайт перед глазами: вкладка открыта и окно в фокусе. Свернул окно, переключился
  // на другую программу или вкладку — сразу отмечаемся away, без 4 минут ожидания.
  // ponytail: с двух вкладок или устройств неактивная перебивает активную до её следующей отметки (≤2 мин).
  const here = () => !document.hidden && document.hasFocus();
  let wasHere = null;
  function beat(force = false) {
    if (!ctx.user || (!force && here() === wasHere)) return; // фокус дёргается часто — пишем только смену
    wasHere = here();
    F().setDoc(ref('presence', me()), { at: F().serverTimestamp(), ...(wasHere ? {} : { away: true }) }).catch(console.error);
  }
  setInterval(() => { if (here()) beat(true); }, BEAT);
  document.addEventListener('visibilitychange', () => beat());
  addEventListener('focus', () => beat());
  addEventListener('blur', () => beat());

  const isOnline = (at, isMe, away = false) => isMe || (!away && Date.now() - ms(at) < 2 * BEAT);

  /* ---------- Профиль ---------- */

  const PROFILE_TABS = [['', 'Обзор'], ['posts', 'Посты'], ['comments', 'Комментарии'], ['followers', 'Подписчики'], ['following', 'Подписки']];

  let profileSongPlayer = null, profileSongSaving = false;
  const songOpIcon = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l11-2v13"/><ellipse cx="6" cy="18" rx="3" ry="2"/><ellipse cx="17" cy="16" rx="3" ry="2"/></svg>';
  const songChunk = (uid, part) => ref('profileTracks', uid, 'chunks', String(part));
  async function songBlob(uid, song) {
    const docs = await Promise.all(Array.from({ length: song.parts }, (_, i) => F().getDoc(songChunk(uid, i))));
    const parts = docs.map(d => {
      const row = d.data();
      if (row?.version !== song.version || !row.data?.toUint8Array) throw Error('track changed');
      return row.data.toUint8Array();
    });
    const blob = new Blob(parts, { type: 'audio/mpeg' });
    if (blob.size !== song.bytes) throw Error('track incomplete');
    return blob;
  }
  const androidPlayback = /Android|YaytsaCloudAndroid/i.test(navigator.userAgent);
  if (androidPlayback) document.addEventListener('visibilitychange', () => {
    if (document.hidden) profileSongPlayer?.audio?.pause();
  });
  const stopProfileSong = () => {
    const current = profileSongPlayer;
    profileSongPlayer = null;
    if (!current) return;
    if (current.audio) {
      current.audio.pause();
      current.audio.removeAttribute('src');
      current.audio.load();
    }
    if (current.url) URL.revokeObjectURL(current.url);
    current.context?.close().catch(() => {});

  };
  function profileSongCard(p, uid) {
    const art = p.song?.cover;
    const cover = typeof art === 'string' && art.length <= 18000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(art) ? art : '';
    const own = uid === me(), prime = !!premOf(uid), song = validSong(p.song) ? p.song : null;
    if ((!prime || !song) && !(own && (prime || song))) return '';
    return `
      <section class="r-profile-song" aria-label="${T('Песня профиля')}" data-profile-song-card>
        <div class="r-profile-song-top">
          ${own && song ? `<button type="button" class="r-song-summary" data-s-song-edit aria-haspopup="dialog" aria-label="${T('Изменить песню')}: ${esc(song.title)}">` : '<div class="r-song-summary">'}
            <span class="r-profile-record">${song && cover ? `<img src="${esc(cover)}" alt="" width="32" height="32">` : songOpIcon}</span>
            <span class="r-profile-song-label">
              ${song
                ? `<small>${T('Песня профиля')}</small><b title="${esc(song.title)}">${esc(song.title)}</b>`
                : `<b>${T('Песня профиля')}</b><small>${T('MP3 до 15 МБ')}</small>`}
            </span>
          ${own && song ? '</button>' : '</div>'}
          ${prime && song ? `<button type="button" class="r-profile-song-play" data-s-song-play aria-label="${T('Слушать песню')}">${ICON.play}</button>`
            : own && prime ? `<label class="r-profile-song-play" title="${T('Загрузить MP3')}">${ICON.plus}<input class="sr" type="file" accept=".mp3,audio/mpeg" data-s-song-file aria-label="${T('Загрузить MP3')}"></label>` : ''}
        </div>
        <div data-profile-song-audio hidden></div>
      </section>`;
  }

  function editProfileSong() {
    const uid = me(), song = people.get(uid)?.song;
    if (!uid || shownProfile !== uid || !validSong(song) || view.querySelector('.r-song-manage')) return;
    const dlg = document.createElement('dialog');
    dlg.className = 'r-crop r-song-manage';
    dlg.setAttribute('aria-labelledby', 'profile-song-edit-title');
    dlg.innerHTML = `
      <div class="r-song-dialog-shell">
        <header class="r-song-dialog-head">
          <div><h2 id="profile-song-edit-title">${T('Песня профиля')}</h2>
            <p class="r-song-dialog-title">${esc(song.title)}</p></div>
          <button type="button" class="r-song-close" data-s-song-cancel aria-label="${T('Закрыть')}" autofocus>×</button>
        </header>
        <div class="r-song-dialog-actions">
          ${premOf(uid) ? `
            <label class="r-song-dialog-action">${ICON.file}<span>${T('Заменить MP3')}</span>
              <input class="sr" type="file" accept=".mp3,audio/mpeg" data-s-song-file aria-label="${T('Заменить MP3')}"></label>
            <label class="r-song-dialog-action">${ICON.image}<span>${T('Обновить обложку')}</span>
              <input class="sr" type="file" accept=".mp3,audio/mpeg,image/jpeg,image/png,image/webp" data-s-song-art aria-label="${T('Обновить обложку')}"></label>` : ''}
          <button type="button" class="r-song-dialog-action danger" data-s-song-remove>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3m2 0-.8 13H7.8L7 7m3 4v5m4-5v5"/></svg>
            <span>${T('Удалить песню')}</span></button>
        </div>
      </div>`;
    dlg.addEventListener('close', () => dlg.remove(), { once: true });
    view.append(dlg); dlg.showModal();
  }

  async function refreshProfileSongCover(file) {
    const uid = me(), song = people.get(uid)?.song;
    if (!file || profileSongSaving || !premOf(uid) || !validSong(song)) return;
    if (!file.size || file.size > SONG_UPLOAD_MAX) return ctx.toast(T('Выберите файл не больше 15 МБ.'));
    profileSongSaving = true;
    try {
      const m = await import('./profile-song-cover.js?v=2');
      const cover = await (/\.mp3$/i.test(file.name) ? m.readSongCover(file) : m.readSongCoverImage(file));
      if (!cover) return ctx.toast(T('Не нашли обложку. Выберите исходный MP3 или картинку JPG, PNG или WebP.'));
      if (me() !== uid) return;
      const profile = ref('profiles', uid);
      const next = await F().runTransaction(ctx.db, async tx => {
        const saved = (await tx.get(profile)).data()?.song;
        if (saved?.version !== song.version) return null;
        tx.update(profile, { 'song.cover': cover });
        return { ...saved, cover };
      });
      if (me() !== uid) return;
      if (!next) return ctx.toast(T('Трек изменился. Откройте настройки песни ещё раз.'));
      pub = { ...pub, song: next };
      remember(uid, { ...people.get(uid), song: next });
      if (ctx.route().name === 'u' && shownProfile === uid) {
        const record = profileSongPlayer?.slot.closest('[data-profile-song-card]')?.querySelector('.r-profile-record');
        if (record?.isConnected) {
          const img = document.createElement('img'); img.src = cover; img.alt = ''; img.width = img.height = 32;
          record.replaceChildren(img);
        }
        ctx.render();
      }
      ctx.toast(T('Обложка обновлена.'));
    } catch (e) { fail(e); } finally { profileSongSaving = false; }
  }

  async function saveProfileSong(file) {
    const uid = me();
    if (!file || profileSongSaving || !pub || !premOf(uid)) return;
    const title = songTitle(file.name);
    if (!title || !/\.mp3$/i.test(file.name) || !file.size || file.size > SONG_UPLOAD_MAX
        || !mp3Header(new Uint8Array(await file.slice(0, 3).arrayBuffer().catch(() => new ArrayBuffer(0))))) {
      return ctx.toast(T('Выберите MP3 не больше 15 МБ.'));
    }
    if (profileSongSaving || me() !== uid) return;
    profileSongSaving = true;
    try {
      let track = file;
      if (file.size > SONG_MAX) {
        ctx.toast(T('Сжимаем MP3 на устройстве…'));
        try {
          const { compressProfileSong } = await import('./profile-song-compress.js?v=1');
          track = await compressProfileSong(file);
        } catch {
          return ctx.toast(T('Не получилось сжать MP3. Попробуйте файл до 5 МБ или песню короче 12 минут.'));
        }
      }
      const cover = await import('./profile-song-cover.js?v=2').then(m => m.readSongCover(file)).catch(() => '');
      if (me() !== uid) return;
      const f = F(), batch = f.writeBatch(ctx.db);
      const song = { title, version: crypto.randomUUID().replaceAll('-', ''), bytes: track.size, parts: songPartCount(track.size), ...(cover ? { cover } : {}) };
      for (let i = 0; i < SONG_SLOTS; i++) {
        const part = songChunk(uid, i);
        if (i < song.parts) {
          const bytes = await track.slice(i * SONG_CHUNK, (i + 1) * SONG_CHUNK).arrayBuffer();
          batch.set(part, { version: song.version, data: f.Bytes.fromUint8Array(new Uint8Array(bytes)) });
        } else batch.delete(part);
      }
      if (me() !== uid) return;
      batch.update(ref('profiles', uid), { song });
      await batch.commit();
      if (me() !== uid) return;
      stopProfileSong();
      pub = { ...pub, song }; remember(uid, pub);
      if (ctx.route().name === 'u' && shownProfile === uid) ctx.render();
      ctx.toast(T('Песня добавлена в профиль.'));
    } catch (e) { fail(e); } finally { profileSongSaving = false; }
  }

  async function removeProfileSong() {
    const uid = me();
    if (!uid || profileSongSaving || !validSong(people.get(uid)?.song)) return;
    if (!await askDialog(T, { title: T('Удалить песню из профиля?'), ok: 'Удалить', danger: true })) return;
    if (me() !== uid || profileSongSaving) return;
    profileSongSaving = true;
    try {
      const f = F(), batch = f.writeBatch(ctx.db);
      batch.update(ref('profiles', uid), { song: f.deleteField() });
      for (let i = 0; i < SONG_SLOTS; i++) batch.delete(songChunk(uid, i));
      await batch.commit();
      if (me() !== uid) return;
      stopProfileSong();
      pub = { ...pub }; delete pub.song; remember(uid, pub);
      if (ctx.route().name === 'u' && shownProfile === uid) ctx.render();
    } catch (e) { fail(e); } finally { profileSongSaving = false; }
  }

  const songVolumeKey = 'yc:profile-song-volume';
  function rememberedSongVolume() {
    try {
      const v = localStorage.getItem(songVolumeKey);
      if (v !== null && Number.isFinite(+v)) return Math.max(0, Math.min(1, +v));
    } catch {}
    return .65;
  }

  function wireSongControls(slot, button, current) {
    const { audio } = current;
    slot.innerHTML = `
      <div class="r-song-timeline">
        <time data-song-position>0:00</time>
        <input type="range" min="0" max="0" value="0" step="0.1" data-song-seek aria-label="${T('Позиция воспроизведения')}" disabled>
        <time data-song-duration>0:00</time>
      </div>
      <label class="r-song-volume">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/></svg>
        <span class="sr">${T('Громкость')}</span>
        <input type="range" min="0" max="100" step="1" value="${Math.round(rememberedSongVolume() * 100)}" data-song-volume>
      </label>`;
    slot.append(audio);
    const seek = slot.querySelector('[data-song-seek]'), volume = slot.querySelector('[data-song-volume]');
    const position = slot.querySelector('[data-song-position]'), duration = slot.querySelector('[data-song-duration]');
    const applyVolume = () => {
      const v = +volume.value / 100;
      if (current.gain) current.gain.gain.value = v;
      else audio.volume = v;
      volume.setAttribute('aria-valuetext', volume.value + '%');
    };
    volume.addEventListener('input', applyVolume);
    volume.addEventListener('change', () => { try { localStorage.setItem(songVolumeKey, String(+volume.value / 100)); } catch {} });
    applyVolume();
    seek.addEventListener('input', () => {
      if (Number.isFinite(audio.duration)) audio.currentTime = +seek.value;
    });
    const sync = () => {
      const total = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
      const elapsed = Math.min(total, audio.currentTime || 0);
      seek.disabled = !total;
      seek.max = String(total);
      if (document.activeElement !== seek || !seek.matches(':active')) seek.value = String(elapsed);
      position.textContent = clock(elapsed);
      duration.textContent = clock(total);
      seek.setAttribute('aria-valuetext', `${clock(elapsed)} / ${clock(total)}`);
      button.innerHTML = audio.paused ? ICON.play : ICON.pause;
      button.setAttribute('aria-label', T(audio.paused ? 'Слушать песню' : 'Пауза'));
    };
    for (const event of ['loadedmetadata', 'durationchange', 'timeupdate', 'play', 'pause', 'ended']) audio.addEventListener(event, sync);
    sync();
    slot.hidden = false;
  }

  async function playProfileSong(button) {
    const uid = shownProfile, p = people.get(uid), song = p?.song;
    const card = button.closest('[data-profile-song-card]'), slot = card?.querySelector('[data-profile-song-audio]');
    if (!slot || !validSong(song) || !premOf(uid)) return;
    if (profileSongPlayer?.slot === slot && profileSongPlayer.audio) {
      const a = profileSongPlayer.audio;
      if (a.paused) {
        profileSongPlayer.context?.resume().catch(() => {});
        a.play().catch(() => ctx.toast(T('Не получилось воспроизвести песню.')));
      } else a.pause();
      return;
    }
    if (button.disabled) return;
    stopProfileSong();
    const current = profileSongPlayer = { uid, version: song.version, slot, audio: null, url: '' };
    // В Android отдаём MP3 напрямую медиаплееру WebView. Выход выбирает система.
    const AudioCtx = !androidPlayback && (globalThis.AudioContext || globalThis.webkitAudioContext);
    try {
      current.context = AudioCtx ? new AudioCtx() : null;
      current.context?.resume().catch(() => {}); // Request unlock inside the user's tap.
    } catch {}

    button.disabled = true;
    try {
      const blob = await songBlob(uid, song);
      if (profileSongPlayer !== current || !slot.isConnected || shownProfile !== uid) return;
      current.url = URL.createObjectURL(blob);
      const audio = current.audio = document.createElement('audio');
      audio.hidden = true; audio.preload = 'metadata'; audio.src = current.url;
      audio.setAttribute('aria-label', song.title);
      if (current.context) {
        try {
          const gain = current.context.createGain();
          gain.connect(current.context.destination);
          current.context.createMediaElementSource(audio).connect(gain);
          current.gain = gain;
        } catch { current.context.close().catch(() => {}); current.context = null; }
      }
      audio.addEventListener('error', () => { if (profileSongPlayer === current) ctx.toast(T('Не получилось воспроизвести песню.')); });
      wireSongControls(slot, button, current);
      if (!document.hidden) audio.play().catch(() => {}); // При запрете автозапуска остаётся кнопка.
    } catch (e) {
      if (profileSongPlayer === current) { stopProfileSong(); ctx.toast(T('Не получилось воспроизвести песню.')); }
    } finally { button.disabled = false; }
  }

  async function renderProfile(name, tab) {
    if (notReady()) return;
    const my = ++seq;
    let uid;
    try {
      uid = await uidByName(name);
    } catch (e) {
      console.error(e);
      if (my === seq) note(T('Профили сейчас недоступны.'));
      return;
    }
    if (my !== seq) return;
    if (!uid) return note(T('Пользователь @{name} не найден.', { name: esc(name) }));
    if (profileSongPlayer && profileSongPlayer.uid !== uid) stopProfileSong();
    shownProfile = uid;
    if (!document.querySelector(`.r-profile[data-uid="${CSS.escape(uid)}"]`)) note(T('Загрузка…'));

    let posts, comments, ins, outs, seen;
    try {
      [posts, comments, ins, outs, seen] = await Promise.all([
        F().getDocs(F().query(col('posts'), F().where('uid', '==', uid))).then(rows),
        tab === 'comments' ? F().getDocs(F().query(col('tcomments'), F().where('uid', '==', uid))).then(rows) : [],
        F().getDocs(F().query(col('follows'), F().where('to', '==', uid))).then(s => rows(s).map(f => f.from)),
        F().getDocs(F().query(col('follows'), F().where('from', '==', uid))).then(s => rows(s).map(f => f.to)),
        F().getDoc(ref('presence', uid)).then(d => d.data() || {}, () => ({})),
        readProfile(uid).catch(console.error), // При ошибке останется сохранённый профиль.
        loadRoles([uid], true),
      ]);
    } catch (e) {
      console.error(e);
      if (my === seq) note(T('Профиль сейчас недоступен.'));
      return;
    }
    if (my !== seq) return;
    const lastSeen = seen.at;
    comments = comments.filter(c => !c.deleted);
    shownComments.clear();
    comments.forEach(c => shownComments.set(c.id, c));
    const listed = tab === 'followers' ? ins : tab === 'following' ? outs : [];
    await Promise.all([
      loadPeople(listed),
      Promise.all([...new Set(comments.map(c => c.postId))].filter(id => !postTitles.has(id)).map(async id => {
        try { const d = await F().getDoc(ref('posts', id)); postTitles.set(id, d.exists() ? d.data().title : ''); } catch { postTitles.set(id, ''); }
      })),
    ]);
    if (my !== seq) return;

    const p = people.get(uid);
    if (!p) return note(T('Пользователь @{name} не найден.', { name: esc(name) }));
    const isMe = uid === me();
    document.title = `${p.name || p.username} (@${p.username}) — ${T('Яйца Cloud')}`;

    const byTime = (a, b) => ms(b.createdAt) - ms(a.createdAt);
    const commentCard = c => `
      <article class="r-post r-pcomment" data-href="#post/${esc(c.postId)}/${esc(c.id)}">
        <div class="r-meta">${ICON.comment}<a class="r-ptitle" href="#post/${esc(c.postId)}">${postTitles.get(c.postId) ? esc(postTitles.get(c.postId)) : T('[пост удалён]')}</a></div>
        <div class="r-meta"><span class="r-user strong">${userLabel(uid)}</span><span>${T('ответил(а)')}</span><span class="r-dot">•</span>${time(c.createdAt)}</div>
        <div class="r-preview">${esc(c.body) || T(c.sticker ? '[стикер]' : '[картинка]')}</div>
        <div class="r-actions">
          ${voteBox('c', c.id, c.score)}
          ${postTitles.get(c.postId) ? `<a class="r-pill flat" href="#post/${esc(c.postId)}/${esc(c.id)}">${ICON.comment}<span>${T('Ответить')}</span></a>` : ''}
          ${shareBtn(`#post/${c.postId}/${c.id}`)}
          ${isMe || ctx.isStaff ? `<button type="button" class="r-pill flat" data-s-del-card="${esc(c.id)}">${T('Удалить')}</button>` : ''}
        </div>
      </article>`;
    const personRow = x => `
      <li class="r-person">
        <a class="r-who" href="${profileHref(x)}">${ava(x, 40)}<span><b>${nm(x)}</b>${handle(x) ? `<small>@${esc(handle(x))}</small>` : ''}</span></a>
        ${ctx.user ? followBtn(x, 'small') : ''}
      </li>`;

    let body;
    moreQueue.clear();
    if (!tab || tab === 'posts') body = chunked(posts.sort(byTime).map(x => postCard(x, { author: false })));
    else if (tab === 'comments') body = chunked(comments.sort(byTime).map(commentCard));
    else if (tab) body = listed.length ? `<ul class="r-people big">${listed.map(personRow).join('')}</ul>` : '';
    const emptyText = {
      posts: isMe ? 'У вас пока нет постов.' : 'Постов пока нет.',
      comments: 'Комментариев пока нет.',
      followers: 'Подписчиков пока нет.',
      following: 'Ни на кого не подписан(а).',
    }[tab];

    const stat = (n, label, href) => `<a class="r-stat" href="${href}"><b>${fmt(n)}</b><span>${T(label)}</span></a>`;
    const base = `#u/${esc(p.username)}`;
    const apps = ctx.authorApps(uid);
    const aside = `
      <section class="r-card r-pcard">
        <h2 class="r-card-title"><span class="r-overview-name">${esc(p.name || p.username)}</span><span class="r-overview-about">${T('О себе')}</span></h2>
        ${p.bio ? `<p class="r-card-text">${rich(p.bio)}</p>` : ''}
        ${birthdayLine(p)}
        ${profileSongCard(p, uid)}
        <div class="r-stats">
          ${stat(ins.length, 'Подписчики', `${base}/followers`)}
          ${stat(outs.length, 'Подписки', `${base}/following`)}
          <div class="r-stat"><b>${fmt(posts.length)}</b><span>${T('Посты')}</span></div>
          <div class="r-stat"><b>${esc(day(p.createdAt).replace(/\s+г\.$/u, '') || '—')}</b><span>${T('Дата регистрации')}</span></div>
        </div>
      </section>
      ${apps}`;
    const profileCounts = `<div class="r-phead-counts">
      <a href="${base}/followers">${T('Подписчики')}: <b>${fmt(ins.length)}</b></a>
      <a href="${base}/following">${T('Подписки')}: <b>${fmt(outs.length)}</b></a>
    </div>`;
    const main = `
      <div class="r-profile${isMe ? ' r-own-profile' : ''}" data-uid="${esc(uid)}">
        <div class="r-hero${themeOf(uid) && !DATA_IMAGE.test(p.banner || '') ? ' themed' : ''}" style="${bannerStyle(uid)}">${themeOf(uid) && !DATA_IMAGE.test(p.banner || '') ? themeDots(uid) : ''}${isMe ? `<a class="r-iconbtn r-hero-edit" href="#account" aria-label="${T('Изменить шапку')}">${ICON.edit}</a>` : ''}</div>
        <header class="r-phead">
          <div class="r-pava">
            ${ava(uid, 116)}
            ${isMe ? `<label class="r-pava-edit" title="${T('Изменить аватар')}"><span class="sr">${T('Изменить аватар')}</span>${ICON.edit}<input type="file" class="sr" accept="image/*" data-photo-input></label>` : ''}
            ${isOnline(lastSeen, isMe, seen.away) ? `<span class="r-online" role="img" title="${T('В сети')}" aria-label="${T('В сети')}"></span>` : ''}
          </div>
          <div class="r-phead-text">
            <h1>${deco(uid, esc(p.name || p.username))}${premTag(uid)}${roleTags(uid)}</h1>
            <p class="r-sub"><span>@${esc(p.username)}</span>${isMe ? ctx.profileNav() : ''}${!isOnline(lastSeen, isMe, seen.away) && ms(lastSeen) ? `<span>${T('Был(а) в сети {when}', { when: ago(lastSeen) })}</span>` : ''}${!isMe && followers.has(uid) ? `<span>${T('подписан(а) на вас')}</span>` : ''}</p>
            ${profileCounts}
          </div>
          ${netLinks(uid)}
        </header>
        <div class="r-phead-actions">
          ${isMe
            ? `<a class="r-pill ghost" href="#account">${T('Изменить профиль')}</a>${profileCounts}`
            : `${followBtn(uid, '', false)}${writeBtn(uid, p)}<button type="button" class="r-pill ghost" data-gift="${esc(p.username)}" title="${T('Подарить Prime')}" aria-label="${T('Подарить Prime')}">🎁</button>${modMenu(uid)}`}
        </div>
        ${isMe ? `<button type="button" class="recap-entry" data-recap>
          <img src="${stickerSrc('egg44')}" alt="" width="50" height="50">
          ${T('Итоги года')}<span aria-hidden="true">↗</span>
        </button>` : ''}
        <nav class="r-tabs" aria-label="${T('Разделы профиля')}">
          ${PROFILE_TABS.map(([id, label]) => `<a href="${base}${id ? `/${id}` : ''}" aria-current="${id === tab ? 'page' : 'false'}">${T(label)}</a>`).join('')}
        </nav>
        ${isMe && tab === 'posts' ? `<a class="r-pill ghost r-create" href="#submit">${ICON.plus}<span>${T('Создать пост')}</span></a>` : ''}
        ${tab ? `<div class="r-list">${body || `<p class="empty r-note">${T(emptyText)}</p>`}</div>` : body ? `<div class="r-list r-overview-posts">${body}</div>` : ''}
      </div>`;
    const skin = skinOf(uid);
    const currentSkin = view.querySelector(':scope > .r-skin');
    const preserveSkin = currentSkin && currentSkin.dataset.skin === skin && currentSkin.dataset.uid === uid;
    const player = profileSongPlayer;
    const oldSong = player?.uid === uid && player.version === p.song?.version && premOf(uid)
      ? player.slot.closest('[data-profile-song-card]') : null;
    if (player && !oldSong?.isConnected) stopProfileSong();
    const previousChildren = [...view.children];
    view.insertAdjacentHTML('beforeend', (preserveSkin ? '' : (skinLayer(uid) || themeLayer(uid))) + page(main, aside));
    const newPage = view.lastElementChild;
    const songPlaceholder = newPage.querySelector('[data-profile-song-card]');
    if (oldSong?.isConnected && songPlaceholder) {
      // Same track, same audio element, even while switching profile tabs.
      const wasPlaying = player.audio && !player.audio.paused;
      if (songPlaceholder.parentNode.moveBefore) {
        songPlaceholder.parentNode.moveBefore(oldSong, songPlaceholder);
        songPlaceholder.remove();
      } else {
        songPlaceholder.replaceWith(oldSong);
        if (wasPlaying && player.audio.paused) player.audio.play().catch(() => {});
      }
    }
    for (const child of previousChildren) if (!preserveSkin || child !== currentSkin) child.remove();
    if (preserveSkin && skin === 'glass') currentSkin.style.setProperty('--th', glassTint(p));
    if (!preserveSkin) {
      const nextSkin = view.querySelector(':scope > .r-skin');
      if (nextSkin) nextSkin.dataset.uid = uid;
    }
    placeSkin();
  }

  async function renderUid(uid) {
    if (notReady()) return;
    const my = ++seq;
    await loadPeople([uid]);
    if (my !== seq) return;
    if (handle(uid)) location.replace(`#u/${handle(uid)}`);
    else if (uid === me()) location.replace('#account');
    else note(T('Этот пользователь ещё не создал профиль.'));
  }

  /* ---------- Новый пост ---------- */

  function renderSubmit(appId, drafts = false, openDraft = '') {
    if (drafts && ctx.user && pub) { document.title = `${T('Черновики')} — ${T('Яйца Cloud')}`; return renderDrafts(); }
    const app = ctx.apps.find(a => a.id === appId);
    const dev = ctx.apps.some(a => [a.authorUid, ...(a.coauthors || [])].includes(me()));
    if (notReady()) return;
    document.title = `${T('Создать пост')} — ${T('Яйца Cloud')}`;
    if (!ctx.user) return note(`<a class="link" href="#account">${T('Войдите')}</a>${T(', чтобы создать пост.')}`);
    if (!pub) return note(`${T('Сначала выберите @имя.')} <a class="link" href="#account">${T('Открыть профиль')}</a>`);
    const main = `
      <h1 class="r-h1">${T('Создать пост')}</h1>
      ${submitTabs(false)}
      <form class="r-submit" data-s-form="post">
        <div class="r-field">
          <input name="title" maxlength="300" required autocomplete="off" data-suggest="@" placeholder="${T('Заголовок')}*" aria-label="${T('Заголовок')}">
          <span class="r-counter" data-for="title">0/300</span>
        </div>
        <div class="r-field r-field-body">
          <textarea name="body" rows="9" maxlength="10000" data-suggest="@" placeholder="${T('Текст (необязательно)')}" aria-label="${T('Текст')}"></textarea>
          ${attachBar(false, true)}
        </div>
        <label class="field r-tagfield"><span class="sr">${T('Программа')}</span>
          <span class="r-at"><span aria-hidden="true">#</span><input name="tag" maxlength="60" autocomplete="off" data-suggest="app" placeholder="${T('Программа, необязательно')}" value="${app ? esc(appTag(ctx.nm(app))) : ''}"></span>
        </label>
        <label class="mod-check r-update-check" hidden><input type="checkbox" name="update"><span>${T('Это обновление программы')}</span></label>
        ${ctx.isAdmin ? `<p class="r-hint">${T('@everyone отметит всех: пост придёт в уведомления.')} ${T('@devs — всех авторов и соавторов программ.')}</p>` : ''}
        <div class="r-submit-bar">
          <button type="button" class="r-pill ghost" data-s-back>${T('Отмена')}</button>
          <button type="button" class="r-pill ghost" data-s-later-post>${ICON.clock}<span>${T('Позже')}</span></button>
          <button class="r-pill primary">${T('Опубликовать')}</button>
        </div>
      </form>`;
    const aside = `
      <section class="r-card">
        <h3 class="r-card-title small">${T('Как писать')}</h3>
        <ol class="r-rules">
          <li>${T('Пост появится на вашей странице и в общей ленте.')}</li>
          <li>${T('Укажите программу в поле под текстом — пост будет виден и на её странице.')}</li>
          <li>${T('Упомяните человека через @имя, ссылки станут кликабельными.')}</li>
          <li>${T('Список — строка с «- » или «1. », черта между частями — «---». Или кнопки под текстом.')}</li>
          ${dev ? `<li>${T('Пост о своей программе с её тегом будет отмечен «От разработчика». Галочка «Это обновление программы» выделит его синим.')}</li>` : ''}
          <li>${T('Будьте вежливы. Админы могут удалить грубость.')}</li>
        </ol>
      </section>`;
    view.innerHTML = page(main, `${scheduledPostsCard()}${aside}`);
    const form = view.querySelector('.r-submit');
    form.draftOwner = me();
    form.draftRoute = postComposerKey({ name: 'submit', appId, draft: openDraft });
    const d = openDraft && postDrafts().find(x => x.id === openDraft);
    form.tagAppId = appId || d?.appId || '';
    if (d) {
      form.dataset.draftId = d.id;
      form.elements.title.value = d.title || '';
      form.elements.body.value = d.body || '';
      if (!app) form.elements.tag.value = d.tag || '';
      if (form.elements.update) form.elements.update.checked = !!d.update;
      view.querySelector('.r-counter').textContent = `${form.elements.title.value.length}/300`;
    }
    syncUpdateCheck(form);
    form.draftFields = JSON.stringify(postDraftFields(form));
  }

  async function addPost(form) {
    if (needAccount() || form.dataset.postSaving !== undefined) return;
    const draftOwner = me();
    const { title, body, tag } = Object.fromEntries(new FormData(form));
    const images = [...form.querySelectorAll('[name=image]')].map(i => i.value).filter(Boolean).slice(0, imgLimit());
    if (!title.trim()) return;
    const stagedVideo = form.postVideo;
    if (!videoBatchFits(stagedVideo, images)) return ctx.toast(T('Для поста с видео уменьшите общий размер вложений до 8 МБ.'));
    const text = `${title}\n${body}`;
    const tagName = tag.trim().replace(/^#/, '');
    const tagged = postApp(form);
    if ((tagName || form.tagAppId) && !tagged) return ctx.toast(T('Такой программы нет. Выберите её из списка.'));
    const update = !!form.elements.update?.checked;
    if (update && !isDevPost({ appId: tagged?.id, uid: me() })) return ctx.toast(T('Обновление — только для своей программы. Укажите её тег.'));
    const button = form.querySelector('button:not([type])');
    form.dataset.postSaving = '';
    button.disabled = true;
    try {
      const pRef = F().doc(col('posts'));
      const batch = F().writeBatch(ctx.db);
      const size = images.length && await imageSize(images[0]);
      const video = stagedVideo ? await writePostVideo(batch, pRef.id, stagedVideo) : null;
      batch.set(pRef, {
        uid: me(), title: title.trim(), body: body.trim(), appId: tagged?.id || '', score: 1, commentCount: 0, createdAt: F().serverTimestamp(),
        ...(update ? { update: true } : {}),
        ...(images.length ? { imageRatio: +(size.width / size.height).toFixed(3) } : {}),
        ...(images.length > 1 ? { images: images.length } : {}),
        ...(video ? { video } : {}),
      });
      images.forEach((image, i) => batch.set(ref('postimages', i ? `${pRef.id}_${i}` : pRef.id), { uid: me(), image }));
      batch.set(ref('votes', `p_${pRef.id}_${me()}`), { uid: me(), kind: 'p', target: pRef.id, v: 1 });
      if (ctx.isAdmin && /(^|[\s(])@everyone\b/.test(text)) {
        batch.set(ref('broadcasts', pRef.id), {
          from: me(), fromName: (pub.name || pub.username).slice(0, 80), title: title.trim().slice(0, 120), createdAt: F().serverTimestamp(),
        });
      }
      await batch.commit();
      form.postPublished = true;
      if (me() === draftOwner) putPostDraft(form.dataset.draftId, null);
      notifyMentions(`${title} ${body}`, pRef.id, '');
      myVotes.set(`p_${pRef.id}`, 1);
      if (form.isConnected && me() === draftOwner) location.hash = `post/${pRef.id}`;
    } catch (e) {
      fail(e);
    } finally { delete form.dataset.postSaving; button.disabled = false; }
  }

  // Кого отметили через @имя — тем уведомление «Упоминание от …». skip — кому уже ушло уведомление об ответе.
  // @devs (только у админа) — все авторы и соавторы программ из каталога.
  async function notifyMentions(text, postId, commentId, skip = '') {
    const all = [...new Set([...(text || '').matchAll(/(^|[^a-z0-9_])@([a-z0-9_]{1,20})(?![a-z0-9_])/gi)].map(m => m[2].toLowerCase()))];
    const uids = new Set(ctx.isAdmin && all.includes('devs') ? ctx.apps.flatMap(a => [a.authorUid, ...(a.coauthors || [])]) : []);
    for (const n of all.filter(n => n !== 'everyone' && n !== 'devs').slice(0, 10)) uids.add(await uidByName(n).catch(() => null));
    for (const uid of uids) if (uid && uid !== me() && uid !== skip) ctx.notify('mention', commentId, uid, postId, text.trim());
  }

  /* ---------- Подсказки # и @ ---------- */

  async function findPeople(q) {
    if (!F() || !/^[a-z0-9_]*$/.test(q)) return [];
    // Поиск по началу @имени: id документа в usernames и есть имя.
    const from = q ? [F().startAt(q), F().endAt(`${q}\uf8ff`)] : [];
    const snap = await F().getDocs(F().query(col('usernames'), F().orderBy(F().documentId()), ...from, F().limit(6)));
    const found = snap.docs.map(d => ({ name: d.id, uid: d.data().uid }));
    found.forEach(f => nameToUid.set(f.name, f.uid));
    await loadPeople(found.map(f => f.uid));
    return found;
  }

  const personLine = (uid, name) => `${ava(uid, 28)}<span><b>${nm(uid)}</b><small>@${esc(name)}</small></span>`;

  function chatMentionPeople(q) {
    if (!roomId) return [];
    // Профили уже загружены при открытии переписки. Не ищем по общей базе.
    const members = roomGroup?.members || (roomPeer ? [roomPeer] : []);
    return [...new Set(members)].filter(uid => uid !== me()).map(uid => ({ uid, name: handle(uid) }))
      .filter(({ uid, name }) => name && (name.toLowerCase().startsWith(q) ||
        shownName(uid).toLowerCase().split(/\s+/).some(word => word.startsWith(q))))
      .sort((a, b) => Number(b.name.toLowerCase().startsWith(q)) - Number(a.name.toLowerCase().startsWith(q)) ||
        a.name.localeCompare(b.name))
      .slice(0, 6);
  }

  let suggest = null; // открытый список: { box, input, start, items, active }
  let suggestSeq = 0;

  function closeSuggest() {
    suggestSeq++;
    suggest?.box.remove();
    suggest = null;
  }

  function drawSuggest() {
    suggest.box.innerHTML = suggest.items.map((item, i) => `${item.head ? `<div class="s-head">${esc(item.head)}</div>` : ''}
      <button type="button" class="s-item" role="option" tabindex="-1" data-i="${i}" aria-selected="${i === suggest.active}">${item.html}</button>`).join('');
    const active = suggest.box.querySelector('[aria-selected="true"]');
    if (active) {
      const box = suggest.box;
      if (active.offsetTop < box.scrollTop) box.scrollTop = active.offsetTop;
      else if (active.offsetTop + active.offsetHeight > box.scrollTop + box.clientHeight)
        box.scrollTop = active.offsetTop + active.offsetHeight - box.clientHeight;
    }
  }

  // Ищем слово с # или @ прямо перед курсором.
  async function updateSuggest(input) {
    const room = input.matches('.r-chat-form textarea');
    if (room && (document.activeElement !== input || input.selectionStart !== input.selectionEnd)) return closeSuggest();
    const whole = input.dataset.suggest === 'app';
    const before = input.value.slice(0, input.selectionStart);
    const m = whole ? [null, '#', input.value.trim().replace(/^#/, '')] : before.match(/(?:^|[\s(])([#@])([^\s#@]*)$/);
    if (!m || (!whole && !(room ? m[1] === '@' : input.dataset.suggest.includes(m[1])))) return closeSuggest();
    const [, sign, q] = m;
    const low = q.toLowerCase();
    const my = ++suggestSeq;
    let items;
    if (sign === '#') {
      // Сначала наши программы, потом программы сообщества — под своими заголовками.
      items = ctx.apps.filter(a => `${a.name} ${a.nameEn || ''}`.toLowerCase().includes(low) || appTag(`${a.name} ${a.nameEn || ''}`).toLowerCase().includes(low))
        .sort((a, b) => !!a.community - !!b.community)
        .slice(0, whole ? Infinity : 6) // в поле «Программа» — все, со скроллом: иначе седьмую и дальше не выбрать
        .map((a, i, all) => ({
          head: !i || !!all[i - 1].community !== !!a.community ? T(a.community ? 'Программы сообщества' : 'Наши программы') : '',
          appId: a.id, insert: appTag(ctx.nm(a)), html: `<img src="${ctx.icon(a)}" alt=""><span><b>${esc(ctx.nm(a))}</b><small>#${esc(appTag(ctx.nm(a)))}</small></span>`,
        }));
    } else {
      const found = room ? chatMentionPeople(low) : await findPeople(low).catch(e => { console.error(e); return []; });
      if (my !== suggestSeq) return;
      items = found.map(f => ({ insert: f.name, html: personLine(f.uid, f.name) }));
      if (ctx.isAdmin && input.closest('.r-submit') && 'everyone'.startsWith(low)) {
        items.unshift({ insert: 'everyone', html: `<span><b>@everyone</b><small>${T('Отметить всех')}</small></span>` });
      }
      if (ctx.isAdmin && input.closest('.r-submit, [data-s-form=comment]') && 'devs'.startsWith(low)) {
        items.unshift({ insert: 'devs', html: `<span><b>@devs</b><small>${T('Отметить всех разработчиков')}</small></span>` });
      }
    }
    if (!items.length) return closeSuggest();
    const box = suggest?.box || Object.assign(document.createElement('div'), { className: 'pop suggest' });
    const fresh = !suggest;
    box.classList.toggle('r-chat-suggest', room);
    box.setAttribute('role', 'listbox');
    input.parentElement.append(box);
    box.style.top = !room && input.tagName === 'TEXTAREA' && !input.closest('.r-ask') ? `${input.offsetTop + caretBottom(input) + 4}px` : '';
    suggest = { box, input, whole, room, value: input.value, caret: input.selectionStart, start: before.length - q.length, items, active: 0 };
    drawSuggest();
    if (whole) {
      // Не прокручиваем страницу ради меню. Учитываем клавиатуру и нижнюю навигацию.
      const rect = input.parentElement.getBoundingClientRect();
      const bounds = window.visualViewport;
      const top = Math.max(bounds?.offsetTop || 0, document.querySelector('.top')?.getBoundingClientRect().bottom || 0);
      const rail = document.querySelector('.rail')?.getBoundingClientRect();
      const bottom = Math.min((bounds?.offsetTop || 0) + (bounds?.height || innerHeight),
        rail && rail.width > rail.height ? rail.top : innerHeight);
      const above = rect.top - top - 12, below = bottom - rect.bottom - 12;
      const up = below < Math.min(320, box.scrollHeight) && above > below;
      box.style.top = up ? 'auto' : '';
      box.style.bottom = up ? 'calc(100% + 4px)' : '';
      box.style.maxHeight = Math.max(0, Math.min(320, up ? above : below)) + 'px';
      box.scrollTop = 0;
    } else if (fresh && !room) box.scrollIntoView({ block: 'nearest' });
  }

  function pickSuggest(i) {
    const { input, whole, room, value, caret, start, items } = suggest;
    if (room && (input.value !== value || input.selectionStart !== caret || input.selectionEnd !== caret)) return closeSuggest();
    const head = whole ? items[i].insert : `${input.value.slice(0, start)}${items[i].insert} `;
    let tail = whole ? '' : input.value.slice(input.selectionStart);
    if (room) tail = tail.replace(/^[a-z0-9_]* ?/i, '');
    closeSuggest();
    if (room && input.maxLength >= 0 && head.length + tail.length > input.maxLength) return;
    input.value = head + tail;
    input.setSelectionRange(head.length, head.length);
    input.focus();
    if (!whole) input.dispatchEvent(new Event('input', { bubbles: true })); // обновит счётчик символов
    else if (input.form?.matches('.r-submit')) {
      input.form.tagAppId = items[i].appId;
      syncUpdateCheck(input.form);
    }
  }

  /* ---------- Поиск в шапке ---------- */

  const searchInput = document.getElementById('search');
  const searchPanel = document.getElementById('search-panel');
  let searchSeq = 0;
  let searchTimer = null;
  let recent = null;
  let recentAt = 0;

  // ponytail: посты ищем среди 200 свежих, как в ленте. Для поиска по всей базе нужен сервер.
  let pendingPosts;
  async function recentPosts(maxAge = 60000) {
    if (pendingPosts) return pendingPosts;
    if (recent && maxAge && Date.now() - recentAt < maxAge) return recent;
    pendingPosts = F().getDocs(F().query(col('posts'), F().orderBy('createdAt', 'desc'), F().limit(200)))
      .then(snapshot => {
        recent = rows(snapshot);
        recentAt = Date.now();
        return recent;
      })
      .finally(() => { pendingPosts = null; });
    return pendingPosts;
  }

  function closeSearch() {
    searchSeq++;
    searchPanel.hidden = true;
  }

  async function runSearch() {
    const text = searchInput.value.trim();
    if (!text) return closeSearch();
    const my = ++searchSeq;
    const onlyPeople = text.startsWith('@');
    const q = text.replace(/^@/, '').toLowerCase();
    const apps = onlyPeople ? [] : ctx.apps.filter(a => `${a.name} ${a.nameEn || ''}`.toLowerCase().includes(q)).slice(0, 5);
    const ids = new Set(apps.map(a => a.id));
    const quiet = p => p.catch(e => { console.error(e); return []; });
    const [posts, found] = await Promise.all([
      onlyPeople || !F() ? [] : quiet(recentPosts()),
      quiet(findPeople(q)),
    ]);
    if (my !== searchSeq) return;
    // Сначала посты про найденные программы, потом совпадения в заголовке.
    const hits = posts.filter(p => ids.has(p.appId) || p.title.toLowerCase().includes(q))
      .sort((a, b) => ids.has(b.appId) - ids.has(a.appId)).slice(0, 6);
    const appName = id => { const a = ctx.apps.find(x => x.id === id); return a ? ctx.nm(a) : ''; };
    const block = (title, items) => (items.length ? `<h3 class="s-title">${T(title)}</h3>${items.join('')}` : '');
    searchPanel.innerHTML = [
      block('Программы', apps.map(a => `
        <a class="s-item" href="#app/${esc(a.id)}"><img src="${ctx.icon(a)}" alt=""><span><b>${esc(ctx.nm(a))}</b><small>${T(a.community ? 'Сообщество' : 'Программа')}</small></span></a>`)),
      block('Посты', hits.map(p => `
        <a class="s-item" href="#post/${esc(p.id)}"><span class="s-ico">${ICON.comment}</span><span><b>${esc(p.title)}</b><small>${esc(appName(p.appId) || T('Пост'))} · ${T('Комментарии: {n}', { n: p.commentCount || 0 })}</small></span></a>`)),
      block('Люди', found.map(f => `<a class="s-item" href="#u/${esc(f.name)}">${personLine(f.uid, f.name)}</a>`)),
    ].join('') || `<p class="empty s-empty">${T('Ничего не нашлось.')}</p>`;
    searchPanel.hidden = false;
  }

  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 180);
  });
  searchInput.addEventListener('focus', runSearch);
  searchInput.closest('.search-wrap').addEventListener('keydown', e => {
    const links = [...searchPanel.querySelectorAll('a')];
    const at = links.indexOf(document.activeElement);
    if (e.key === 'Escape') { closeSearch(); searchInput.focus(); }
    else if (e.key === 'Enter' && e.target === searchInput && links[0]) { e.preventDefault(); links[0].click(); }
    else if (e.key === 'ArrowDown' && links.length) { e.preventDefault(); links[Math.min(at + 1, links.length - 1)].focus(); }
    else if (e.key === 'ArrowUp' && links.length) { e.preventDefault(); (at > 0 ? links[at - 1] : searchInput).focus(); }
  });
  searchPanel.addEventListener('click', e => {
    if (!e.target.closest('a')) return;
    closeSearch();
    searchInput.value = '';
  });
  document.addEventListener('click', e => { if (!e.target.closest('.search-wrap')) closeSearch(); });

  /* ---------- Обсуждения на странице программы ---------- */

  async function fillAppThreads(appId) {
    const box = () => {
      const el = document.getElementById('app-threads');
      return el?.dataset.app === appId ? el : null;
    };
    if (!F()) return;
    try {
      const list = rows(await F().getDocs(F().query(col('posts'), F().where('appId', '==', appId)))).sort((a, b) => hot(b) - hot(a));
      await loadPeople(list.map(p => p.uid));
      if (!box()) return;
      box().innerHTML = `
        <a class="r-pill ghost" href="#submit/${esc(appId)}">${ICON.plus}<span>${T('Начать обсуждение')}</span></a>
        <div class="r-list boxed">${list.slice(0, 6).map(p => postCard(p)).join('') || `<p class="empty r-note">${T('Обсуждений пока нет.')}</p>`}</div>`;
    } catch (e) {
      console.error(e);
      if (box()) box().innerHTML = `<p class="empty">${T('Обсуждения сейчас недоступны.')}</p>`;
    }
  }

  /* ---------- Чаты ---------- */

  const savedChatId = uid => `saved~${uid}`;
  const inSavedChat = () => roomId === savedChatId(me());
  const chatId = (a, b) => a === b ? savedChatId(a) : [a, b].sort().join('_');
  const groupAva = (g, size) => `<span class="r-ava" style="--s:${size}px;--c:${color(g.id)}" aria-hidden="true">${DATA_IMAGE.test(g.photo || '') ? `<img src="${g.photo}" alt="">` : esc((g.name[0] || '?').toUpperCase())}</span>`;

  const chatForm = () => pub ? chatComposer(T, emojiBtn(), stickerBtn(), !inSavedChat())
    : `<a class="r-composer-stub" href="#account">${T('Выберите @имя в профиле, чтобы писать сообщения')}</a>`;

  const newGroupForm = () => `
    <form class="r-group-new" data-s-form="group">
      <h2>${T('Новая группа')}</h2>
      <label class="field">${T('Название')}<input name="name" maxlength="60" required autocomplete="off"></label>
      <label class="field">${T('Участники')}
        <input name="people" required autocomplete="off" data-suggest="@" placeholder="@neba @drug">
        <small class="r-hint">${T('Через пробел, начните с @ и выберите человека из списка.')}</small>
      </label>
      <button class="btn primary">${T('Создать группу')}</button>
    </form>`;

  const roomSearchButton = () => `<button type="button" class="r-iconbtn r-room-search-toggle" data-s-room-search
    aria-expanded="false" aria-controls="room-search" aria-label="${T('Поиск в переписке')}" title="${T('Поиск в переписке')}">
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/></svg>
  </button>`;
  const canForwardChatMessages = () => CHAT_MESSAGE_WRITES &&
    typeof CHAT_FORWARD_ENABLED !== 'undefined' && CHAT_FORWARD_ENABLED && typeof openForwardPicker === 'function';
  const messageSelectToolbar = () => `
    <div class="r-msg-select-bar" role="group" aria-label="${T('Действия с выбранными сообщениями')}" hidden>
      <b class="r-msg-selected-count" role="status"></b>
      <div class="r-msg-select-tools">
        <button type="button" class="r-pill ghost small" data-s-selection-copy>${T('Копировать текст')}</button>
        ${canForwardChatMessages() ? `<button type="button" class="r-pill ghost small" data-s-selection-forward>${T('Переслать')}</button>` : ''}
        <button type="button" class="r-pill ghost small r-selection-delete" data-s-selection-delete>${T('Удалить')}</button>
        <button type="button" class="r-pill ghost small" data-s-selection-cancel>${T('Снять выделение')}</button>
      </div>
      <small class="r-msg-select-note" hidden>${T('Можно удалять только свои сообщения, если вы не владелец группы.')}</small>
    </div>`;
  const roomToolsHtml = () => `
    ${messageSelectToolbar()}
    <button type="button" class="r-pill ghost small r-room-latest" data-s-room-latest hidden>${T('К новым сообщениям')}</button>
    <div class="r-room-search" id="room-search" hidden>
      <input type="search" autocomplete="off" maxlength="160" placeholder="${T('Поиск в переписке')}" aria-label="${T('Поиск в переписке')}" data-room-search-query>
      <p class="r-room-search-note" role="status"></p>
      <div class="r-room-search-results"></div>
      <button type="button" class="r-pill ghost small" data-s-room-search-more hidden>${T('Искать в предыдущих 50')}</button>
    </div>`;
  const roomStatusTag = '<small class="r-room-status" data-room-status hidden></small>';
  const groupRoom = g => `
    <header class="r-room-head">
      <a class="r-iconbtn r-room-back" href="#chat" aria-label="${T('Все чаты')}">${ICON.back}</a>
      <button type="button" class="r-room-info-avatar" data-s-room-info aria-label="${T('О чате')}">${groupAva(g, 36)}</button>
      <span class="r-group-who"><button type="button" class="r-room-info-title" data-s-room-info aria-label="${T('О чате')}"><b>${esc(g.name)}</b></button><small data-room-default>${g.members.map(uid => `<a href="${profileHref(uid)}">${userLabel(uid)}</a>`).join(', ')}</small>${roomStatusTag}</span>
      ${roomSearchButton()}
      ${muteBtn()}
      ${chatTasksButton(T)}
      <details class="r-menu r-group-menu">
        <summary class="r-iconbtn" aria-label="${T('Ещё')}">${ICON.dots}</summary>
        <div class="r-menu-list">
          ${g.owner === me() ? `
            <button type="button" data-s-group-name>${T('Изменить название')}</button>
            <label>${T('Изменить фото')}<input id="group-photo" class="sr" type="file" accept="image/*,.heic,.heif"></label>
            <button type="button" data-s-group-add>${T('Добавить людей')}</button>` : ''}
          <button type="button" data-s-group-leave>${T('Выйти из группы')}</button>
          ${g.owner === me() ? `<button type="button" class="r-menu-danger" data-s-group-delete>${T('Удалить группу')}</button>` : ''}
        </div>
      </details>
    </header>
    <div class="r-room-pin" data-room-pin hidden></div>
    ${roomToolsHtml()}
    <div class="r-msgs" id="chat-msgs" aria-live="polite"></div>
    ${chatForm()}`;

  async function createGroup(form) {
    if (needAccount()) return;
    const name = form.elements.name.value.trim();
    if (!name) return;
    try {
      const people = await uidsByNames(form.elements.people.value);
      const members = [...new Set([me(), ...people])];
      if (members.length < 2) return ctx.toast(T('Добавьте хотя бы одного человека.'));
      if (!await checkGroupPeople(members)) return;
      const gRef = F().doc(col('chats'));
      await F().setDoc(gRef, {
        group: true, name, owner: me(), members, lastText: T('Группа создана'), lastFrom: me(), lastAt: F().serverTimestamp(), seen: { [me()]: F().serverTimestamp() },
      });
      location.hash = `group/${gRef.id}`;
    } catch (e) {
      if (e.code === 'username/unknown') ctx.toast(T('Такого @имени нет. Проверьте участников.'));
      else fail(e);
    }
  }

  async function addToGroup() {
    const text = await askDialog(T, { title: T('Добавить людей'), text: T('Напишите @имена через пробел.'), input: true, placeholder: '@neba @drug', suggest: '@', ok: 'Добавить' });
    if (!text?.trim()) return;
    try {
      const uids = await uidsByNames(text);
      if (!await checkGroupPeople(uids)) return;
      await F().updateDoc(ref('chats', roomId), { members: F().arrayUnion(...uids) });
      ctx.render();
    } catch (e) {
      if (e.code === 'username/unknown') ctx.toast(T('Такого @имени нет. Проверьте участников.'));
      else fail(e);
    }
  }

  async function renameGroup() {
    const name = (await askDialog(T, { title: T('Название группы'), input: true, value: roomGroup.name, ok: 'Сохранить' }))?.trim().slice(0, 60);
    if (!name || name === roomGroup.name) return;
    try {
      await F().updateDoc(ref('chats', roomId), { name });
      ctx.render();
    } catch (e) { fail(e); }
  }

  async function setGroupPhoto(input) {
    const file = input.files[0];
    input.value = '';
    if (!file) return;
    try {
      const photo = await cropImage(file, T);
      if (!photo) return;
      await F().updateDoc(ref('chats', roomId), { photo });
      ctx.render();
    } catch (e) { fail(e); }
  }

  async function deleteGroup() {
    if (!await askDialog(T, { title: T('Удалить группу?'), text: T('Переписка удалится у всех участников. Это нельзя отменить.'), ok: 'Удалить', danger: true })) return;
    const id = roomId;
    try {
      closeRoomLive();
      stopMsgs?.();
      stopMsgs = null;
      const msgs = await F().getDocs(col('chats', id, 'msgs'));
      const files = await F().getDocs(col('chats', id, 'media'));
      const typing = await F().getDocs(col('chats', id, 'typing')).catch(() => ({ docs: [] }));
      const tasks = await F().getDocs(col('chats', id, 'tasks'));
      const projects = await F().getDocs(col('chats', id, 'projects'));
      const entries = await F().getDocs(col('chats', id, 'taskEntries'));
      await Promise.all(entries.docs.map(async entry => {
        const parts = entry.data().parts || 0;
        const batch = F().writeBatch(ctx.db);
        for (let part = 0; part < parts; part++) batch.delete(ref('chats', id, 'taskEntries', entry.id, 'chunks', String(part)));
        batch.delete(entry.ref);
        await batch.commit();
      }));
      await Promise.all([...msgs.docs, ...files.docs, ...typing.docs, ...tasks.docs, ...projects.docs].map(d => F().deleteDoc(d.ref)));
      await F().deleteDoc(ref('chats', id));
      location.hash = 'chat';
    } catch (e) {
      fail(e);
      ctx.render();
    }
  }

  async function leaveGroup() {
    if (!await askDialog(T, { title: T('Выйти из группы?'), ok: 'Выйти', danger: true })) return;
    try {
      await F().updateDoc(ref('chats', roomId), { members: F().arrayRemove(me()) });
      location.hash = 'chat';
    } catch (e) { fail(e); }
  }
  const peerOf = c => c.members.find(x => x !== me()) || me();
  const unread = c => c.lastFrom !== me() && ms(c.lastAt) > ms(c.seen?.[me()]);
  const isMuted = c => !!c?.muted?.[me()];
  // Без звука: чат не считается в цифре, не звенит и не шлёт уведомлений на телефон, но остаётся жирным в списке.
  const muteBtn = () => {
    const on = isMuted(chats.find(c => c.id === roomId));
    return `<button type="button" class="r-iconbtn r-mute${on ? ' on' : ''}" data-s-mute aria-pressed="${on}" title="${T(on ? 'Включить звук' : 'Выключить звук')}" aria-label="${T(on ? 'Включить звук' : 'Выключить звук')}">${on ? ICON.muted : ICON.bell}</button>`;
  };
  async function toggleMute() {
    const c = chats.find(x => x.id === roomId);
    if (!c) return ctx.toast(T('Сначала напишите что-нибудь в этот чат.'));
    try {
      await F().updateDoc(ref('chats', c.id), { [`muted.${me()}`]: !isMuted(c) });
    } catch (e) { fail(e); }
  }
  function drawMuteBtn() {
    const old = view.querySelector('.r-mute');
    if (old) old.outerHTML = muteBtn();
  }

  function watchChats() {
    stopChats?.();
    stopChats = null;
    chats = [];
    chatListReady = false;
    checkedChatPreviews.clear();
    legacyPreviewChecks.clear();
    if (!ctx.user) return;
    stopChats = F().onSnapshot(
      F().query(col('chats'), F().where('members', 'array-contains', me())),
      async snap => {
        // estimate: своя отметка «прочитано» ещё летит на сервер, но уже считается, иначе чат выглядел бы непрочитанным.
        chats = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
          .sort((a, b) => (ms(b.lastAt) || Date.now()) - (ms(a.lastAt) || Date.now()));
        await loadPeople(chats.flatMap(c => [peerOf(c), c.lastFrom]).filter(Boolean)); // lastFrom — для имени в уведомлении из группы
        chatListReady = true;
        ctx.drawInboxCount();
        if (ctx.route().name === 'chat') {
          if (roomGroup) {
            roomGroup = chats.find(c => c.id === roomGroup.id) || roomGroup;
            watchGroupPresence();
          }
          if (roomMsgs.length) checkChatPreview(chats.find(c => c.id === roomId), roomMsgs.at(-1));
          drawChatList();
          if (!snap.metadata.hasPendingWrites && !chats.some(c => c.id === roomId)) view.querySelector('.r-chat-info')?.close();
          drawMuteBtn();
          drawMsgs(); // собеседник мог прочитать: обновятся галочки
          // Пока чат не дошёл до базы, читать его сообщения нельзя: подписка сразу оборвалась бы.
          if (roomId && !stopMsgs && !snap.metadata.hasPendingWrites && chats.some(c => c.id === roomId)) openRoomStream();
          if (roomId && liveRoom !== roomId && !snap.metadata.hasPendingWrites && chats.some(c => c.id === roomId)) openRoomLive();
          if (!snap.metadata.hasPendingWrites || chats.some(c => c.id === roomId)) watchRoomTasks(chats.some(c => c.id === roomId));
          rejectUnseenLink();
          markSeen();
        }
      },
      console.error,
    );
  }

  async function renderChat(name, group = '', peerUid = '', task = '', message = '') {
    if (group !== roomGroup?.id) closeGroupPresence();
    editingMsg = null;
    openTaskLink = /^[tc]\.[A-Za-z0-9_-]{1,128}$/.test(task) ? task : null;
    if (notReady()) return;
    document.title = `${T('Чаты')} — ${T('Яйца Cloud')}`;
    if (!ctx.user) return note(`<a class="link" href="#account">${T('Войдите')}</a>${T(', чтобы писать сообщения.')}`);
    const my = ++seq;
    let peer = peerUid || null;
    if (name || peer) {
      if (!peer) try { peer = await uidByName(name); } catch (e) { console.error(e); }
      if (my !== seq) return;
      if (!peer) return note(T('Пользователь @{name} не найден.', { name: esc(name) }));
      await loadPeople([peer]);
      if (my !== seq) return;
    }
    let nextGroup = null;
    if (group && group !== 'new') {
      try {
        const d = await F().getDoc(ref('chats', group));
        if (my !== seq) return;
        if (d.data()?.group && d.data().members?.includes(me())) nextGroup = { id: d.id, ...d.data() };
      } catch (e) { console.error(e); }
      if (!nextGroup) return note(T('Группа не найдена.'));
      await loadPeople(nextGroup.members);
      if (my !== seq) return;
    }
    const nextRoom = nextGroup ? nextGroup.id : peer ? chatId(me(), peer) : null;
    const saved = nextRoom === savedChatId(me());
    if (nextRoom !== roomId) {
      pinRead = null;
      closeRoomLive();
      stopMsgs?.();
      stopMsgs = null;
      roomMsgs = [];
    }
    historyWindow = roomSearch = messageJump = null;
    messageSelection = null;
    pendingMsg = MSG_ID.test(message) ? message : '';
    if (roomId !== nextRoom) { latestStart = null; latestCount = 0; }
    roomId = nextRoom;
    roomPeer = peer;
    roomGroup = nextGroup;
    closeSuggest();
    chatQuery = '';
    chatPeople = [];
    view.innerHTML = `
      <div class="r-chat${peer || group ? ' has-room' : ''}${nextRoom ? ' has-tasks' : ''}">
        <aside class="r-chat-list">
          <div class="r-chat-top">
            <h1>${T('Чаты')}</h1>
            <a class="r-pill ghost" href="#group/new">${ICON.plus}<span>${T('Группа')}</span></a>
          </div>
          <label class="search r-chat-search">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>
            <input id="chat-search" type="search" autocomplete="off" aria-label="${T('Поиск по чатам и людям')}" placeholder="${T('Поиск по чатам и людям')}">
          </label>
          <div class="r-chat-list-tools">
            <button type="button" class="r-pill ghost small r-chat-unread-filter" data-s-chat-unread aria-pressed="${chatUnreadOnly}" aria-controls="chat-items">${T('Непрочитанные')}</button>
            <a class="link r-chat-bugs" href="#inbox">${T('Баги и идеи')} <b class="rail-count" hidden></b></a>
          </div>
          <div id="chat-items"></div>
        </aside>
        <section class="r-room" aria-label="${T('Переписка')}">
          ${group === 'new' ? newGroupForm() : nextGroup ? groupRoom(nextGroup) : peer ? `
            <header class="r-room-head">
              <a class="r-iconbtn r-room-back" href="#chat" aria-label="${T('Все чаты')}">${ICON.back}</a>
              ${saved ? `<span class="r-who"><span class="r-ava" aria-hidden="true">${ICON.egg}</span><span><b>${T('Избранное')}</b><small>${T('Сообщения видны только вам')}</small></span></span>${roomSearchButton()}${chatTasksButton(T)}` : `<button type="button" class="r-who r-room-info-title" data-s-room-info aria-label="${T('О чате')}">${ava(peer, 36)}<span><b>${nm(peer)}</b><small data-room-default>${handle(peer) ? `@${esc(handle(peer))}` : ''}</small>${roomStatusTag}</span></button>
              ${roomSearchButton()}
              ${muteBtn()}
              ${chatTasksButton(T)}`}
            </header>
            ${roomToolsHtml()}
            <div class="r-msgs" id="chat-msgs" aria-live="polite"></div>
            ${saved || allows(peer, 'dm') ? chatForm() : `<p class="r-composer-stub">${T('Этот человек не принимает сообщения от вас.')}</p>`}`
            : `<div class="r-room-empty"><p class="empty">${T('Выберите чат слева или откройте профиль человека и нажмите «Написать».')}</p></div>`}
        </section>
        ${nextRoom ? chatTasksPanel(T, !!pub && (saved || !!nextGroup || allows(peer, 'dm')), textLimit()) : ''}
      </div>`;
    mountRoomTasks(nextRoom, peer);
    drawChatList();
    drawMsgs();
    ctx.drawInboxCount();
    if (roomId && chats.some(c => c.id === roomId)) openRoomStream();
    markSeen();
    if (roomPeer || roomGroup) openRoomLive();
    const input = view.querySelector('.r-chat-form textarea');
    if (input && roomId) {
      input.value = getDraft(`chat:${roomId}`) || '';
      input.dispatchEvent(new Event('input', { bubbles: true })); // подогнать высоту поля
    }
    if (pendingMsg && roomId && stopMsgs && latestCount) openPendingMessage();
    rejectUnseenLink();
    if (!task && !message) input?.focus();
  }

  function closeRoomTasks() {
    roomTasks?.stop?.();
    roomTasks?.dispose();
    roomTasks = null;
  }

  function mountRoomTasks(id, peer) {
    closeRoomTasks();
    if (!id) return;
    const tasks = col('chats', id, 'tasks');
    const projects = col('chats', id, 'projects');
    const entries = col('chats', id, 'taskEntries');
    const uid = me();
    // Остальным участникам — уведомление в колокольчик и на телефон. У кого чат без звука, тем не шлём.
    const notifyMembers = (type, itemId, text) => {
      const chat = chats.find(c => c.id === id);
      if (uid !== me()) return;
      const group = roomGroup?.id === id ? roomGroup : null;
      const members = chat?.members || group?.members || (peer ? [uid, peer] : []);
      for (const member of new Set(members)) {
        if (member && member !== uid && !(chat || group)?.muted?.[member]) ctx.notify(type, itemId, member, id, text);
      }
    };
    // Первая задача или проект в личке создаёт сам чат.
    const create = async (target, data) => {
      if (chats.some(c => c.id === id) || roomGroup) {
        await F().setDoc(target, data);
      } else {
        await F().runTransaction(ctx.db, async tx => {
          const chat = ref('chats', id);
          const snap = await tx.get(chat);
          if (!snap.exists() && peer) tx.set(chat, {
            members: id === savedChatId(uid) ? [uid] : [uid, peer].sort(), lastText: '', lastFrom: uid,
            lastAt: F().serverTimestamp(), seen: { [uid]: F().serverTimestamp() },
          });
          tx.set(target, data);
        });
      }
      if (roomTasks?.id === id && me() === uid) watchRoomTasks(true);
    };
    const addTask = async (text, project, sourceMessageId) => {
      const task = F().doc(tasks);
      await create(task, {
        text, done: false, from: uid, createdAt: F().serverTimestamp(),
        ...(project ? { project } : {}), ...(sourceMessageId ? { sourceMessageId } : {}),
      });
      notifyMembers('task', task.id, text);
      return task.id;
    };
    const { paint, paintProjects, projectOptions, openTask, dispose } = bindChatTasks(view.querySelector('.r-chat'), {
      T, fail, uid, commentLimit: textLimit,
      identify: from => from === uid ? T('Вы') : shownName(from),
      subscribe: (taskId, draw) => {
        let revision = 0;
        const stop = F().onSnapshot(F().query(entries, F().where('taskId', '==', taskId)), async snap => {
          const current = ++revision;
          const list = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
            .sort((a, b) => ms(a.createdAt) - ms(b.createdAt) || a.id.localeCompare(b.id));
          await loadPeople(list.filter(entry => entry.kind === 'comment').map(entry => entry.from));
          if (current === revision) draw(list);
        }, error => {
          revision++;
          console.error(error);
          draw([], T('Не удалось загрузить задачу.'));
        });
        return () => { revision++; stop(); };
      },
      comment: async (taskId, text) => {
        const entry = F().doc(entries);
        await F().setDoc(entry, { kind: 'comment', taskId, text, from: uid, createdAt: F().serverTimestamp() });
        notifyMembers('tcomment', entry.id, text);
      },
      editComment: (entry, text) => F().updateDoc(ref('chats', id, 'taskEntries', entry), { text, editedAt: F().serverTimestamp() }),
      deleteComment: entry => F().deleteDoc(ref('chats', id, 'taskEntries', entry)),
      attach: async (taskId, file) => {
        const entry = F().doc(entries);
        const parts = Math.ceil(file.size / TASK_CHUNK);
        const batch = F().writeBatch(ctx.db);
        batch.set(entry, {
          kind: 'file', taskId, from: uid, createdAt: F().serverTimestamp(),
          name: Array.from(file.name).slice(0, 240).join(''), size: file.size, parts,
        });
        for (let part = 0; part < parts; part++) {
          const bytes = await file.slice(part * TASK_CHUNK, (part + 1) * TASK_CHUNK).arrayBuffer();
          batch.set(ref('chats', id, 'taskEntries', entry.id, 'chunks', String(part)),
            { data: F().Bytes.fromUint8Array(new Uint8Array(bytes)) });
        }
        await batch.commit();
      },
      download: async entry => {
        const parts = await Promise.all(Array.from({ length: entry.parts }, (_, part) =>
          F().getDoc(ref('chats', id, 'taskEntries', entry.id, 'chunks', String(part)))));
        const chunks = parts.map(part => part.data()?.data?.toUint8Array());
        if (chunks.some(chunk => !chunk) || chunks.reduce((size, chunk) => size + chunk.length, 0) !== entry.size) {
          ctx.toast(T('Не удалось скачать вложение.'));
          return;
        }
        const url = URL.createObjectURL(new Blob(chunks, { type: 'application/octet-stream' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = entry.name;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      },
      add: addTask,
      jumpToSource: id => gotoMsg(id),
      setProjectFinished: (project, finished) => F().updateDoc(ref('chats', id, 'projects', project), { finished }),
      renameProject: (project, name) => F().updateDoc(ref('chats', id, 'projects', project), { name }),
      moveTask: async (task, projectId, name) => {
        const batch = F().writeBatch(ctx.db);
        if (name) {
          const project = F().doc(projects);
          batch.set(project, { name, from: uid, createdAt: F().serverTimestamp() });
          projectId = project.id;
        }
        batch.update(ref('chats', id, 'tasks', task), { project: projectId || F().deleteField() });
        await batch.commit();
      },
      swapTasks: async (first, second) => {
        await F().runTransaction(ctx.db, async tx => {
          const aRef = ref('chats', id, 'tasks', first.id);
          const bRef = ref('chats', id, 'tasks', second.id);
          const [aSnap, bSnap] = await Promise.all([tx.get(aRef), tx.get(bRef)]);
          const a = aSnap.data(), b = bSnap.data();
          if (!a || !b || a.done || b.done || (a.project || '') !== (b.project || '')) return;
          const ar = taskRank({ ...a, id: first.id }), br = taskRank({ ...b, id: second.id });
          if (ar === br || ar !== taskRank(first) || br !== taskRank(second)) return;
          tx.update(aRef, { rank: br });
          tx.update(bRef, { rank: ar });
        });
      },
      reorderTasks: async (before, after) => {
        if (before.length > 200) { ctx.toast(T('Переместите задачу меньшим шагом')); return false; }
        const committed = await F().runTransaction(ctx.db, async tx => {
          const refs = before.map(task => ref('chats', id, 'tasks', task.id));
          const current = await Promise.all(refs.map(r => tx.get(r)));
          const ranks = before.map(taskRank);
          if (current.some((snap, i) => {
            const task = snap.data(), old = before[i];
            return !task || task.done || (task.project || '') !== (old.project || '') || taskRank({ ...task, id: old.id }) !== ranks[i];
          })) return false;
          const positions = new Map(after.map((task, i) => [task.id, ranks[i]]));
          before.forEach((task, i) => {
            const rank = positions.get(task.id);
            if (rank !== ranks[i]) tx.update(refs[i], { rank });
          });
          return true;
        });
        if (!committed) ctx.toast(T('Порядок уже изменился. Попробуйте ещё раз.'));
        return committed;
      },
      addProject: async name => {
        const project = F().doc(projects);
        await create(project, { name, from: uid, createdAt: F().serverTimestamp() });
        return project.id;
      },
      toggle: (task, done) => F().updateDoc(ref('chats', id, 'tasks', task), done
        ? { done, doneAt: F().serverTimestamp(), doneBy: uid, doneByAt: F().serverTimestamp() }
        : { done, doneAt: F().deleteField(), doneBy: F().deleteField(), doneByAt: F().deleteField() }),
    });
    roomTasks = { id, tasks, projects, paint, paintProjects, projectOptions, addTask, openTask, dispose, stop: null };
    if (openTaskLink) {
      const link = openTaskLink;
      openTaskLink = null;
      // Из уведомления о комментарии знаем только сам комментарий — задачу берём из него.
      (link.startsWith('c.') ? F().getDoc(ref('chats', id, 'taskEntries', link.slice(2))).then(snap => snap.data()?.taskId)
        : Promise.resolve(link.slice(2)))
        .then(taskId => {
          if (roomTasks?.openTask !== openTask) return;
          if (taskId) openTask(taskId, link.startsWith('c.') ? link.slice(2) : null);
          else ctx.toast(T('Не удалось загрузить задачу.'));
        })
        .catch(console.error);
    }
    watchRoomTasks(!!roomGroup || chats.some(c => c.id === id));
  }

  function watchRoomTasks(exists) {
    const state = roomTasks;
    if (!state) return;
    if (!exists) {
      state.stop?.();
      state.stop = null;
      state.paint([]);
      state.paintProjects([]);
      return;
    }
    if (state.stop) return;
    state.paint([], T('Загружаем задачи…'));
    let taskRevision = 0;
    const stopTasks = F().onSnapshot(F().query(state.tasks, F().orderBy('createdAt')), async snap => {
      const revision = ++taskRevision;
      const tasks = snap.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }));
      await loadPeople(tasks.map(taskActor).filter(Boolean));
      if (state === roomTasks && taskRevision === revision) state.paint(tasks);
    }, error => {
      if (state === roomTasks) {
        state.stop?.();
        state.stop = null;
        state.paint([], T('Не удалось загрузить задачи.'));
      }
      console.error(error);
    });
    const stopProjects = F().onSnapshot(F().query(state.projects, F().orderBy('createdAt')), snap => {
      if (state === roomTasks) state.paintProjects(rows(snap));
    }, error => {
      if (state === roomTasks) state.paintProjects([]);
      console.error(error);
    });
    state.stop = () => { taskRevision++; stopTasks(); stopProjects(); };
  }

  // В уже открытом чате опираемся на фактическое сообщение, если превью хранит его текст,
  // но lastFrom остался от удалённого сообщения.
  const deletedChatPreview = text => text === 'Сообщение удалено' || text === 'Message deleted';

  function chatPreview(chat, latest) {
    const stored = chat.lastText || '';
    const deleted = deletedChatPreview(stored);
    const useLatest = latest?.from && (latest.verifiedPreview || ms(latest.createdAt) >= ms(chat.lastAt)
      || (latest.text && summary(latest) === stored) || deleted);
    const text = useLatest ? summary(latest) : stored;
    const from = useLatest ? latest.from : deleted ? '' : chat.lastFrom;
    const label = text && from ? (from === me() ? T('Вы:') : shownName(from) + ':') : '';
    return { text, label };
  }

  const chatPreviewKey = chat => JSON.stringify([ms(chat.lastAt), chat.lastFrom, chat.lastText]);
  // Только старые превью с подозрительной подписью «Вы», максимум три чата за сеанс.
  const LEGACY_PREVIEW_CUTOFF = Date.parse('2026-12-16T11:00:00Z');
  function shouldCheckLegacyPreview(chat, uid, currentRoom, key, confirmed, attempts) {
    const at = ms(chat.lastAt);
    return attempts.size < 3 && chat.group && chat.id !== currentRoom && chat.lastFrom === uid
      && chat.members?.includes(uid) && at > 0 && at < LEGACY_PREVIEW_CUTOFF
      && !!chat.lastText && !deletedChatPreview(chat.lastText) && !confirmed && !attempts.has(key);
  }

  function checkChatPreview(chat, latest, verifiedPreview = false) {
    if (!chat) return;
    if (!latest || !latest.from) { checkedChatPreviews.delete(chat.id); return; }
    const { from, media, sticker, createdAt } = latest;
    checkedChatPreviews.delete(chat.id);
    checkedChatPreviews.set(chat.id, {
      key: chatPreviewKey(chat), latest: { from, media, sticker, createdAt, verifiedPreview, text: (latest.text || '').slice(0, 200) },
    });
    if (checkedChatPreviews.size > 40) checkedChatPreviews.delete(checkedChatPreviews.keys().next().value);
  }
  function latestForChatPreview(chat) {
    const known = checkedChatPreviews.get(chat.id);
    return chat.id === roomId ? roomMsgs.at(-1) : known?.key === chatPreviewKey(chat) ? known.latest : null;
  }

  function verifyLegacyChatPreviews(list) {
    const uid = me();
    if (!uid || !chatListReady || document.hidden || roomId) return;
    for (const chat of list) {
      const key = chatPreviewKey(chat);
      const attemptKey = chat.id + ':' + key;
      if (!shouldCheckLegacyPreview(chat, uid, roomId, attemptKey, latestForChatPreview(chat), legacyPreviewChecks)) continue;
      legacyPreviewChecks.add(attemptKey);
      F().getDocsFromServer(F().query(col('chats', chat.id, 'msgs'), F().orderBy('createdAt', 'desc'), F().limit(1)))
        .then(async snap => {
          const latest = rows(snap)[0];
          if (!latest || me() !== uid) return;
          await loadPeople([latest.from]);
          const current = chats.find(c => c.id === chat.id);
          if (me() !== uid || !current?.members.includes(uid) || chatPreviewKey(current) !== key) return;
          checkChatPreview(current, latest, true);
          if (ctx.route().name === 'chat') drawChatList();
        }).catch(console.error);
    }
  }

  // The list uses the same presence records and expiry as the profile.
  let chatListPresence = null, chatListPresenceTimer = 0;
  function paintChatListPresence(box = document.getElementById('chat-items')) {
    clearTimeout(chatListPresenceTimer);
    const current = chatListPresence;
    if (!box || !current) return;
    let expires = Infinity;
    for (const dot of box.querySelectorAll('[data-chat-online]')) {
      const row = current.rows.get(dot.dataset.chatOnline);
      const online = !!ms(row?.at) && isOnline(row.at, false, row.away);
      dot.hidden = !online;
      if (online) expires = Math.min(expires, ms(row.at) + 2 * BEAT);
    }
    if (Number.isFinite(expires)) {
      chatListPresenceTimer = setTimeout(paintChatListPresence, Math.max(0, expires - Date.now()) + 50);
    }
  }

  function closeChatListPresence(box = document.getElementById('chat-items')) {
    const current = chatListPresence;
    chatListPresence = null;
    clearTimeout(chatListPresenceTimer);
    current?.stops.forEach(stop => stop());
    for (const dot of box?.querySelectorAll('[data-chat-online]') || []) dot.hidden = true;
  }

  function watchChatListPresence() {
    const box = document.getElementById('chat-items'), actor = me();
    if (!actor || document.hidden || ctx.route().name !== 'chat' || !box?.getClientRects().length) {
      closeChatListPresence(box);
      return;
    }
    const ids = [...new Set(chats.filter(c => !c.group).map(peerOf))].filter(uid => uid && uid !== actor).sort();
    const key = JSON.stringify([actor, ids]);
    if (chatListPresence?.key === key) return paintChatListPresence(box);
    closeChatListPresence(box);
    if (!ids.length) return;
    const current = chatListPresence = { key, stops: [], rows: new Map() };
    for (let offset = 0; offset < ids.length; offset += 30) {
      const batch = ids.slice(offset, offset + 30);
      const query = F().query(col('presence'), F().where(F().documentId(), 'in', batch));
      current.stops.push(F().onSnapshot(query, { includeMetadataChanges: true }, snap => {
        if (chatListPresence !== current || snap.metadata.fromCache) return;
        for (const id of batch) current.rows.delete(id);
        for (const doc of snap.docs) current.rows.set(doc.id, doc.data());
        paintChatListPresence();
      }, error => {
        if (chatListPresence !== current) return;
        for (const id of batch) current.rows.delete(id);
        paintChatListPresence();
        console.error(error);
      }));
    }
  }
  document.addEventListener('visibilitychange', watchChatListPresence);
  matchMedia('(max-width: 760px)').addEventListener('change', watchChatListPresence);

  function chatListAvatar(uid) {
    return `<span class="r-chat-peer-ava">${ava(uid, 40)}<span class="r-online" role="img" title="${T('В сети')}" aria-label="${T('В сети')}" data-chat-online="${esc(uid)}" hidden></span></span>`;
  }

  function drawChatList() {
    const box = document.getElementById('chat-items');
    if (!box) return;
    const found = c => {
      const peer = peerOf(c);
      return !chatQuery || `${c.group ? c.name : `${shownName(peer)} ${handle(peer)}`} ${c.lastText}`.toLowerCase().includes(chatQuery);
    };
    const known = new Set(chats.filter(c => !c.group).map(peerOf));
    const people = (chatUnreadOnly ? [] : chatPeople).filter(p => p.uid !== me() && !known.has(p.uid)).map(p => `
      <a class="r-chat-item" href="#chat/${esc(p.name)}">
        ${ava(p.uid, 40)}
        <span class="r-chat-text">
          <span class="r-chat-line"><b>${nm(p.uid)}</b></span>
          <span class="r-chat-last">@${esc(p.name)}</span>
        </span>
      </a>`).join('');
    const saved = chats.find(c => c.id === savedChatId(me()));
    const savedName = T('Избранное');
    const savedLink = !chatUnreadOnly && (!chatQuery || `${savedName} ${saved?.lastText || ''}`.toLowerCase().includes(chatQuery))
      ? `<a class="r-chat-item${inSavedChat() ? ' active' : ''}" href="#saved">
          <span class="r-ava" style="--s:40px" aria-hidden="true">${ICON.egg}</span>
          <span class="r-chat-text"><span class="r-chat-line"><b>${savedName}</b></span>
            <span class="r-chat-last">${esc(saved?.lastText || T('Сообщения видны только вам'))}</span></span>
        </a>` : '';
    const list = chats.filter(c => c.id !== savedChatId(me()) && (!chatUnreadOnly || unread(c)) && found(c));
    box.innerHTML = (savedLink + list.map(c => {
      const peer = peerOf(c);
      const preview = chatPreview(c, latestForChatPreview(c));
      return `
        <a class="r-chat-item${c.id === roomId ? ' active' : ''}${unread(c) ? ' unread' : ''}${isMuted(c) ? ' muted' : ''}" href="${c.group ? `#group/${esc(c.id)}` : handle(peer) ? `#chat/${esc(handle(peer))}` : `#dm/${esc(peer)}`}">
          ${c.group ? groupAva(c, 40) : chatListAvatar(peer)}
          <span class="r-chat-text">
            <span class="r-chat-line"><b>${c.group ? esc(c.name) : nm(peer)}${isMuted(c) ? `<span class="r-chat-muted" title="${T('Без звука')}">${ICON.muted}</span>` : ''}</b><small>${ms(c.lastAt) ? ago(c.lastAt) : ''}</small></span>
            <span class="r-chat-last">${preview.label ? esc(preview.label) + ' ' : ''}${esc(preview.text)}</span>
          </span>
        </a>`;
    }).join('') + people) || `<p class="empty r-note">${T(chatQuery ? 'Ничего не нашлось.' : chatUnreadOnly ? 'Нет непрочитанных чатов.' : 'Переписок пока нет.')}</p>`;
    watchChatListPresence();
    verifyLegacyChatPreviews(list);
  }

  let chatSearchSeq = 0;
  async function searchChats(text) {
    chatQuery = text.trim().replace(/^@/, '').toLowerCase();
    chatPeople = [];
    drawChatList();
    const my = ++chatSearchSeq;
    if (!chatQuery) return;
    const found = await findPeople(chatQuery).catch(e => { console.error(e); return []; });
    if (my !== chatSearchSeq) return;
    chatPeople = found;
    drawChatList();
  }

  /* ---------- «В сети» и «печатает…» в открытом чате ---------- */

  let liveRoom = null, stopLive = null, peerPresence = null, typingUntil = new Map(), statusTimer = 0, typingSent = 0;
  let groupPresence = null;
  const groupMemberPlural = new Intl.PluralRules('ru');

  function closeGroupPresence() {
    const current = groupPresence;
    groupPresence = null;
    current?.stops.forEach(stop => stop());
  }

  function watchGroupPresence() {
    const group = roomGroup;
    const route = ctx.route();
    if (!group || !group.members.includes(me()) || roomId !== group.id || route.group !== group.id || document.hidden) {
      if (groupPresence) {
        closeGroupPresence();
        drawRoomStatus();
      }
      return;
    }
    const ids = [...new Set(group.members)].filter(uid => uid !== me()).sort();
    const key = JSON.stringify([group.id, ids]);
    if (groupPresence?.key === key) return;
    closeGroupPresence();
    // Читаем только участников открытой группы (до 49 чужих статусов), в два запроса максимум.
    // Фильтруем away и срок свежести на клиенте: составной индекс не нужен.
    const current = groupPresence = { key, stops: [], batches: Array(Math.ceil(ids.length / 30)).fill(null) };
    for (let offset = 0; offset < ids.length; offset += 30) {
      const index = offset / 30;
      const memberIds = F().where(F().documentId(), 'in', ids.slice(offset, offset + 30));
      const query = F().query(col('presence'), memberIds);
      current.stops[index] = F().onSnapshot(query, { includeMetadataChanges: true }, snap => {
        if (groupPresence !== current || current.failed || snap.metadata.fromCache) return;
        current.batches[index] = snap.docs.map(d => ({ uid: d.id, ...d.data() }));
        drawRoomStatus();
      }, error => {
        if (groupPresence !== current || current.failed) return;
        current.failed = true;
        current.stops.forEach(stop => stop());
        drawRoomStatus();
        console.error(error);
      });
    }
    drawRoomStatus();
  }
  document.addEventListener('visibilitychange', watchGroupPresence);
  addEventListener('focus', drawRoomStatus);
  addEventListener('blur', drawRoomStatus);

  function openRoomLive() {
    if (liveRoom === roomId) {
      watchGroupPresence();
      return drawRoomStatus();
    }
    if (roomGroup && groupPresence && roomId === roomGroup.id) stopLive?.();
    else closeRoomLive();
    if (!roomId || inSavedChat()) return;
    const id = liveRoom = roomId;
    const stops = [F().onSnapshot(col('chats', id, 'typing'), snap => {
      snap.docChanges().forEach(ch => {
        if (ch.doc.id === me()) return;
        // Свежесть меряем своими часами по приходу отметки: часы у людей расходятся.
        const stale = ch.type === 'added' && Date.now() - ms(ch.doc.data().at) > 8000;
        if (ch.type === 'removed' || stale) typingUntil.delete(ch.doc.id);
        else typingUntil.set(ch.doc.id, Date.now() + 6000);
      });
      drawRoomStatus();
    }, () => {
      if (liveRoom !== id) return;
      liveRoom = null; // личного чата ещё нет в базе: подпишемся, когда он появится
      typingUntil.clear();
      drawRoomStatus();
    })];
    if (roomPeer) stops.push(F().onSnapshot(ref('presence', roomPeer), d => { peerPresence = d.data() || null; drawRoomStatus(); }, console.error));
    stopLive = () => stops.forEach(stop => stop());
    watchGroupPresence();
  }
  function closeRoomLive() {
    closeGroupPresence();
    replyTo = null;
    stopLive?.();
    clearTimeout(statusTimer);
    stopLive = liveRoom = peerPresence = null;
    typingUntil = new Map();
    typingSent = 0;
  }
  function groupOnlineNow(now = Date.now()) {
    if (!roomGroup || !groupPresence || groupPresence.failed || !groupPresence.batches.every(Boolean)) return null;
    const ids = new Set(here() ? [me()] : []);
    let expires = Infinity;
    for (const batch of groupPresence.batches) for (const seen of batch) {
      if (!seen.uid || !isOnline(seen.at, false, seen.away)) continue;
      ids.add(seen.uid);
      expires = Math.min(expires, ms(seen.at) + 2 * BEAT - now);
    }
    return { ids, expires };
  }
  function drawGroupMemberOnline(online) {
    const dialog = view.querySelector('.r-chat-info[open]');
    if (!dialog || !roomGroup || dialog.dataset.group !== roomGroup.id) return;
    for (const row of dialog.querySelectorAll('[data-info-member]')) {
      const badge = row.querySelector('[data-info-online]');
      const hidden = !online?.ids.has(row.dataset.infoMember);
      if (badge.hidden !== hidden) badge.hidden = hidden;
    }
  }

  function drawRoomStatus() {
    clearTimeout(statusTimer);
    const onlineGroup = groupOnlineNow();
    drawGroupMemberOnline(onlineGroup);
    const box = view.querySelector('[data-room-status]');
    if (!box || (!groupPresence && (!liveRoom || liveRoom !== roomId))) return;
    const now = Date.now();
    const typers = [...typingUntil].filter(([, until]) => until > now).map(([uid]) => uid);
    let text = '', cls = '', presenceExpires = onlineGroup?.expires ?? Infinity;
    if (typers.length) {
      text = roomGroup ? T('{who} печатает…', { who: typers.map(shownName).join(', ') }) : T('печатает…');
      cls = 'typing';
    } else if (roomPeer && ms(peerPresence?.at)) {
      const on = isOnline(peerPresence.at, false, peerPresence.away);
      text = on ? T('в сети') : T('Был(а) в сети {when}', { when: ago(peerPresence.at) });
      cls = on ? 'online' : '';
    } else if (onlineGroup) {
      const online = onlineGroup.ids.size;
      const total = roomGroup.members.length;
      const plural = ctx.lang === 'en' ? total === 1 ? 'one' : 'other' : groupMemberPlural.select(total);
      const members = T(plural === 'one' ? '{count} участник' : plural === 'few' ? '{count} участника' : '{count} участников', { count: total });
      text = T('{online} в сети {members}', { members, online });
    }
    if (box.textContent !== text) box.textContent = text;
    box.className = `r-room-status ${cls}`;
    box.hidden = !text;
    box.parentElement.querySelector('[data-room-default]').hidden = !!text;
    // Перерисовать, когда «печатает» истечёт, и раз в полминуты — для «в сети» и «был(а) N минут назад».
    statusTimer = setTimeout(drawRoomStatus, Math.max(0, Math.min(30e3, presenceExpires, ...typers.map(uid => typingUntil.get(uid) - now))) + 50);
  }
  // Своя отметка «печатаю» — не чаще раза в 4 секунды; пустое поле или отправка её снимают.
  function sendTyping(text) {
    if (!roomId || !ctx.user || inSavedChat()) return;
    if (!text.trim()) {
      if (typingSent) F().deleteDoc(ref('chats', roomId, 'typing', me())).catch(() => {});
      typingSent = 0;
      return;
    }
    if (Date.now() - typingSent < 4000) return;
    typingSent = Date.now();
    F().setDoc(ref('chats', roomId, 'typing', me()), { at: F().serverTimestamp() }).catch(() => {});
  }

  function openRoomStream() {
    const id = roomId;
    stopMsgs = F().onSnapshot(
      F().query(col('chats', id, 'msgs'), F().orderBy('createdAt'), F().limitToLast(CHAT_WINDOW)),
      snap => {
        if (id !== roomId) return;
        const before = roomMsgs.at(-1);
        roomMsgs = rows(snap);
        const after = roomMsgs.at(-1);
        checkChatPreview(chats.find(c => c.id === id), after);
        if (before?.id !== after?.id || before?.from !== after?.from || before?.text !== after?.text) {
          drawChatList();
          if (after?.from && !people.has(after.from)) {
            loadPeople([after.from]).then(() => { if (roomId === id) drawChatList(); });
          }
        }
        latestStart = snap.docs[0] || null;
        latestCount = snap.size;
        if (!historyWindow) drawMsgs();
        if (roomSearch && !roomSearch.paged) drawRoomSearch();
        openPendingMessage();
      },
      e => {
        console.error(e);
        if (id === roomId) stopMsgs = null; // следующее обновление чата откроет подписку заново
      },
    );
  }

  const clock = secs => `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`;

  /* ---------- Голосовые ---------- */

  const AUDIO_DATA = /^data:audio\/(mp4|webm|ogg|mpeg)[^,]*;base64,[A-Za-z0-9+/=]+$/;
  const voiceWaves = new Map(), decodingWaves = new Set();
  let playing = null, voiceRequest = 0;
  const voiceBtn = id => view.querySelector(`[data-voice="${CSS.escape(id)}"]`);
  const waveKey = (room, id) => `${room}/${id}`;
  const voiceProgress = (audio, secs) => Math.min(1, audio.currentTime / (Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : secs || 1));
  const voiceTime = (secs, elapsed = null) => {
    const total = Math.max(0, Math.floor(secs) || 0);
    const label = n => clock(n).padStart(5, '0');
    return elapsed == null ? label(total) : `${label(Math.max(0, Math.min(total, Math.floor(elapsed) || 0)))} / ${label(total)}`;
  };
  const voiceTag = m => {
    const current = playing?.room === roomId && playing.id === m.id ? playing.audio : null;
    const wave = wavePath(validWave(m.wave) ? m.wave : voiceWaves.get(waveKey(roomId, m.id)));
    const part = current ? voiceProgress(current, +m.secs) : 0;
    return `
    <button type="button" class="r-voice" data-voice="${esc(m.id)}" data-secs="${+m.secs || 0}" data-parts="${+m.parts || 1}" aria-label="${T('Голосовое сообщение')}">
      <span class="r-voice-btn">${current && !current.paused ? ICON.pause : ICON.play}</span>
      <svg class="r-voice-wave" viewBox="0 0 144 24" preserveAspectRatio="none" style="--voice-unplayed:${(1 - part) * 100}%" aria-hidden="true">
        <path d="${wave}"/><path class="r-voice-played" d="${wave}"/>
      </svg><span class="r-voice-time">${voiceTime(+m.secs || 0, current?.currentTime)}</span>
    </button>`;
  };

  function drawVoice(id, audio = null) {
    const btn = voiceBtn(id);
    if (!btn) return;
    const secs = +btn.dataset.secs || 0, part = audio ? voiceProgress(audio, secs) : 0;
    btn.querySelector('.r-voice-btn').innerHTML = audio && !audio.paused ? ICON.pause : ICON.play;
    const time = btn.querySelector('.r-voice-time'), label = voiceTime(secs, audio?.currentTime);
    if (time.textContent !== label) time.textContent = label;
    btn.querySelector('.r-voice-wave').style.setProperty('--voice-unplayed', `${(1 - part) * 100}%`);
  }

  async function fillVoiceWave(room, id, url) {
    const key = waveKey(room, id), actor = me();
    if (voiceWaves.has(key) || decodingWaves.has(key)) return;
    decodingWaves.add(key);
    try {
      const wave = await decodeVoiceWave(url);
      if (actor !== me()) return;
      voiceWaves.set(key, wave);
      if (voiceWaves.size > 48) voiceWaves.delete(voiceWaves.keys().next().value);
      if (room === roomId && wave) {
        const path = wavePath(wave);
        voiceBtn(id)?.querySelectorAll('.r-voice-wave path').forEach(p => p.setAttribute('d', path));
      }
    } finally { decodingWaves.delete(key); }
  }

  async function toggleVoice(btn) {
    const id = btn.dataset.voice, room = roomId, actor = me();
    const token = ++voiceRequest, stillHere = () => token === voiceRequest && room === roomId && actor === me();
    const cannotPlay = () => { if (stillHere()) ctx.toast(T('Не получилось воспроизвести запись.')); };
    if (playing?.room === room && playing.id === id) {
      const audio = playing.audio;
      if (audio.paused) audio.play().catch(cannotPlay); else audio.pause();
      drawVoice(id, audio);
      return;
    }
    if (playing) {
      playing.audio.pause();
      if (playing.room === room) drawVoice(playing.id);
      playing = null;
    }
    let url;
    try { url = await loadChatFile(room, id, +btn.dataset.parts || 1); } catch { cannotPlay(); return; }
    if (!stillHere()) return;
    if (!AUDIO_DATA.test(url)) { cannotPlay(); return; }
    const audio = new Audio(url);
    const current = playing = { id, room, audio };
    const update = () => {
      if (playing === current && roomId === room) drawVoice(id, audio);
    };
    audio.ontimeupdate = audio.onplay = audio.onpause = update;
    audio.onended = () => { if (playing === current) { playing = null; if (roomId === room) drawVoice(id); } };
    audio.play().catch(() => { update(); cannotPlay(); });
    if (!validWave(visibleRoomMsgs().find(m => m.id === id)?.wave)) void fillVoiceWave(room, id, url);
  }

  // Запись. Сначала mp4: его понимают и iPhone, и компьютеры. Chrome пишет его только на 96 кбит/с,
  // поэтому 2 минуты не влезают в один документ базы и сохраняются частями.
  const voiceLimit = () => (isPrem() ? 600 : 120); // секунды: 2 минуты, с премом 10
  const VOICE_MAX = 3000000;
  const VOICE_PART = 750000;
  let recorder = null; // { rec, stream, started, timer, send, form }

  function stopTracks(r) {
    clearInterval(r.timer);
    r.stream.getTracks().forEach(t => t.stop());
    r.form.classList.remove('recording');
    recorder = null;
  }

  async function startRecording(form) {
    if (needAccount() || recorder) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return ctx.toast(T('Этот браузер не умеет записывать звук.'));
    let stream;
    try {
      stream = await micStream();
    } catch (e) {
      return ctx.toast(micError(e, T));
    }
    const mimeType = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(t => MediaRecorder.isTypeSupported(t));
    const rec = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 });
    const parts = [];
    const r = { rec, stream, form, send: false, started: Date.now(), room: roomId, owner: me() };
    rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
    rec.onstop = async () => {
      const secs = Math.max(1, Math.round((Date.now() - r.started) / 1000));
      stopTracks(r);
      if (!r.send || !parts.length) return;
      const blob = new Blob(parts, { type: rec.mimeType });
      const data = await new Promise(resolve => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.readAsDataURL(blob);
      });
      if (data.length > VOICE_MAX) return ctx.toast(T('Запись слишком большая.'));
      const wave = await decodeVoiceWave(data);
      if (form.isConnected && r.room === roomId && r.owner === me()) sendChat(form, { media: { kind: 'voice', data, secs, wave } });
    };
    r.timer = setInterval(() => {
      const secs = (Date.now() - r.started) / 1000;
      form.querySelector('[data-rec-time]').textContent = clock(secs);
      if (secs >= voiceLimit()) {
        finishRecording(true);
        if (!isPrem()) upsell(T('Голосовое без Prime — до 2 минут. С Prime — до 10.'));
      }
    }, 250);
    recorder = r;
    form.querySelector('[data-rec-time]').textContent = '0:00';
    form.classList.add('recording');
    rec.start();
  }

  function finishRecording(send) {
    if (!recorder || recorder.rec.state === 'inactive') return;
    recorder.send = send;
    recorder.rec.stop();
  }

  // Фото в чате не уходит сразу, а ждёт над строкой ввода: можно дописать подпись, как в Telegram.
  async function sendChatPhoto(input, file = input.files[0]) {
    const form = input.closest('form');
    input.value = '';
    if (!file) return;
    try {
      const data = await fileToImage(file, photoOpts());
      const { width, height } = await imageSize(data);
      (form.photos ||= []).push({ kind: 'image', data, ratio: +(width / height).toFixed(3) });
      drawStaged(form);
      form.elements.text.focus();
    } catch (e) {
      console.error(e);
      ctx.toast(T(e.message === 'big-gif' ? 'Гифка слишком большая: можно до 580 КБ.' : 'Не получилось открыть эту картинку. Попробуйте JPG или PNG.'));
    }
  }

  let pinRead = null;
  let pinBusy = false;
  function drawRoomPin() {
    const bar = view.querySelector('[data-room-pin]');
    if (!bar) return;
    const id = roomGroup?.pin;
    bar.hidden = !id;
    if (!id) { pinRead = null; bar.replaceChildren(); return; }
    const group = roomGroup.id;
    const live = roomMsgs.find(m => m.id === id);
    if (pinRead?.group !== group || pinRead.id !== id) {
      pinRead = { group, id, message: null, pending: false, loaded: false };
    }
    if (live) {
      pinRead.message = live;
      // Если сообщение выпадет из окна, один раз обновим превью напрямую.
      pinRead.loaded = false;
    } else if (!pinRead.pending && !pinRead.loaded) {
      const current = pinRead;
      current.pending = true;
      const finish = message => {
        if (pinRead !== current || roomGroup?.id !== group || roomGroup.pin !== id) return;
        current.message = message;
        current.pending = false;
        current.loaded = true;
        drawRoomPin();
      };
      F().getDoc(ref('chats', group, 'msgs', id)).then(doc => finish(doc.exists() ? doc.data() : null), () => finish(null));
    }
    const message = live || pinRead.message;
    const preview = message ? summary(message) : T(pinRead.pending ? 'Загрузка…' : 'Сообщение недоступно.');
    const model = JSON.stringify([group, id, preview, roomGroup.owner === me(), pinBusy, ctx.lang]);
    if (bar.dataset.model === model && bar.firstChild) return;
    bar.dataset.model = model;
    bar.innerHTML = `<button class="r-room-pin-jump" type="button" data-s-goto="${esc(id)}">
      <b>${T('Закреплённое сообщение')}</b><span>${esc(preview)}</span>
    </button>${roomGroup.owner === me() ? `<button class="r-iconbtn" type="button" data-s-msg-pin="${esc(id)}" aria-label="${T('Открепить сообщение')}" title="${T('Открепить сообщение')}" ${pinBusy ? 'disabled' : ''}>×</button>` : ''}`;
  }
  async function toggleRoomPin(id) {
    const group = roomGroup;
    const remove = group?.pin === id;
    if (!CHAT_MESSAGE_WRITES || !group || group.owner !== me() || pinBusy || (!remove && !visibleRoomMsgs().some(m => m.id === id))) return;
    pinBusy = true;
    drawRoomPin();
    try {
      await F().updateDoc(ref('chats', group.id), { pin: remove ? F().deleteField() : id });
    } catch (e) { fail(e); }
    finally { pinBusy = false; drawRoomPin(); }
  }

  const MAX_MESSAGE_SELECTION = 20;
  let messageSelection = null;
  let confirmingMessageDelete = false;

  function canDeleteChatMessage(message, uid = me(), group = roomGroup) {
    return !!(CHAT_MESSAGE_WRITES && uid && message && (message.from === uid || group?.owner === uid));
  }

  function selectedChatMessages(state = messageSelection) {
    if (!state || state.room !== roomId || state.uid !== me()) return [];
    // Снимок уже упорядочен по времени: порядок кликов не влияет на копирование.
    return visibleRoomMsgs().filter(m => state.ids.has(m.id) && MSG_ID.test(m.id));
  }

  function drawMessageSelection() {
    const room = view.querySelector('.r-room');
    const bar = room?.querySelector('.r-msg-select-bar');
    if (!bar) return;
    const state = messageSelection;
    const active = !!state && state.room === roomId && state.uid === me();
    room.classList.toggle('r-msg-selecting', active);
    bar.hidden = !active;
    const messages = selectedChatMessages();
    const ids = new Set(messages.map(m => m.id));
    if (active) state.ids = ids;
    bar.querySelector('.r-msg-selected-count').textContent = T('Выбрано: {n}', { n: ids.size });
    const copy = bar.querySelector('[data-s-selection-copy]');
    const del = bar.querySelector('[data-s-selection-delete]');
    const forward = bar.querySelector('[data-s-selection-forward]');
    copy.disabled = !messages.some(m => !!m.text);
    const deletable = messages.every(m => canDeleteChatMessage(m));
    del.disabled = confirmingMessageDelete || !messages.length || !deletable;
    bar.querySelector('.r-msg-select-note').hidden = deletable;
    if (forward) forward.disabled = !messages.length;
    for (const button of room.querySelectorAll('[data-s-msg-check]')) {
      const checked = ids.has(button.dataset.sMsgCheck);
      button.setAttribute('aria-pressed', String(checked));
      button.setAttribute('aria-label', T(checked ? 'Снять выделение сообщения' : 'Выбрать сообщение'));
      button.closest('.r-msg').classList.toggle('r-msg-selected', checked);
    }
  }

  function toggleMessageSelection(id) {
    if (!roomId || !me() || !MSG_ID.test(id) || !visibleRoomMsgs().some(m => m.id === id)) return;
    if (!messageSelection || messageSelection.room !== roomId || messageSelection.uid !== me()) {
      messageSelection = { room: roomId, uid: me(), ids: new Set() };
      getSelection()?.removeAllRanges();
    }
    const ids = messageSelection.ids;
    if (ids.has(id)) ids.delete(id);
    else if (ids.size >= MAX_MESSAGE_SELECTION) return ctx.toast(T('Можно выбрать не больше {n} сообщений.', { n: MAX_MESSAGE_SELECTION }));
    else ids.add(id);
    drawMessageSelection();
  }

  function cancelMessageSelection() {
    messageSelection = null;
    drawMessageSelection();
  }

  function copyMessageSelection() {
    const text = selectedChatMessages().map(m => m.text).filter(Boolean).join('\n\n');
    if (!text) return;
    if (!navigator.clipboard) return ctx.toast(T('Не получилось скопировать.'));
    navigator.clipboard.writeText(text).then(() => ctx.toast(T('Текст скопирован.')), () => ctx.toast(T('Не получилось скопировать.')));
  }

  const pendingSentMotion = new Set();
  function drawMsgs() {
    const sentNow = [];
    drawRoomPin();
    const box = document.getElementById('chat-msgs');
    if (!box) return;
    const stick = box.scrollHeight - box.scrollTop - box.clientHeight < 80;
    // В группе сообщение прочитано, когда его увидел хотя бы один участник.
    const seenMap = chats.find(c => c.id === roomId)?.seen || {};
    const peerSeen = Math.max(0, ...Object.entries(seenMap).filter(([uid]) => uid !== me()).map(([, at]) => ms(at)));
    let html = '';
    let prev = null;
    let lastDay = '';
    const time = new Intl.DateTimeFormat(ctx.lang === 'en' ? 'en-GB' : 'ru-RU', { hour: '2-digit', minute: '2-digit' });
    const big = m => (m.text && !m.media && !m.sticker ? emojiOnly(m.text) : 0);
    for (const m of visibleRoomMsgs()) {
      const t = ms(m.createdAt) || Date.now();
      const d = new Date(t).toDateString();
      if (d !== lastDay) {
        html += `<div class="r-day"><span>${esc(day({ toMillis: () => t }))}</span></div>`;
        lastDay = d;
        prev = null;
      }
      const grouped = prev && prev.from === m.from && t - (ms(prev.createdAt) || Date.now()) < 5 * 60e3;
      if (!historyWindow && pendingSentMotion.delete(`${roomId}/${m.id}`) && m.from === me()) sentNow.push(m.id);
      html += `
        <div class="r-msg${grouped ? ' grouped' : ''}${m.from === me() ? ' mine' : ''}" id="msg-${esc(m.id)}" data-mid="${esc(m.id)}">
          ${grouped ? '<span class="r-msg-gap"></span>' : `<a href="${profileHref(m.from)}" tabindex="-1">${ava(m.from, 32)}</a>`}
          <div class="r-msg-main">
            <span class="r-msg-acts">
              <button type="button" class="r-iconbtn" data-s-react="${esc(m.id)}" title="${T('Действия')}" aria-label="${T('Действия с сообщением')}">⋯</button>
            </span>
            ${roomGroup && !grouped && m.from !== me() ? `<div class="r-meta"><a class="r-user strong" href="${profileHref(m.from)}">${nm(m.from)}</a></div>` : ''}
            <div class="r-bubble${(m.text && !big(m)) || m.media === 'voice' ? '' : ' sticker'}${big(m) ? ` emoji e${big(m)}` : ''}">
              ${replyQuote(m)}
              ${m.forwarded === true ? `<span class="r-forwarded-label">${T('Пересланное сообщение')}</span>` : ''}
              ${m.media === 'image' ? `<div class="r-media" data-media="${esc(m.id)}" data-chat="${esc(roomId)}" style="aspect-ratio:${Math.min(3, Math.max(0.4, +m.ratio || 1))}"></div>` : ''}
              ${m.text ? `<span class="r-msg-text">${rich(m.text)}</span>` : ''}
              ${stickerTag(m.sticker)}
              ${m.media === 'voice' ? voiceTag(m) : ''}
              ${reactionsHtml(m)}
              <span class="r-msg-info">${m.edited ? `${T('изменено')} ` : ''}${time.format(t)}${m.from === me() ? chatReceipt(T, ms(m.createdAt) && ms(m.createdAt) <= peerSeen) : ''}</span>
            </div>
          </div>
          <button type="button" class="r-msg-check" data-s-msg-check="${esc(m.id)}" aria-pressed="false" aria-label="${T('Выбрать сообщение')}">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="m7.5 12 3 3.2 6-6.4"/></svg>
          </button>
        </div>`;
      prev = m;
    }
    box.innerHTML = html || `<div class="r-room-hello">${roomGroup ? groupAva(roomGroup, 64) : ava(roomPeer, 64)}<b>${roomGroup ? esc(roomGroup.name) : nm(roomPeer)}</b><p class="empty">${T('Это начало вашей переписки.')}</p></div>`;
    if (messageSelection) drawMessageSelection();
    if (!historyWindow && (stick || !roomMsgs.length)) box.scrollTop = box.scrollHeight;
    if (sentNow.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const id of sentNow) {
        const bubble = document.getElementById(`msg-${id}`)?.querySelector('.r-bubble');
        bubble?.animate?.([{ opacity: 0.62, transform: 'translateY(7px)' }, { opacity: 1, transform: 'none' }], {
          duration: 170, easing: 'ease-out',
        });
      }
    }
  }

  /* ---------- Отложенные сообщения и посты (Prime) ---------- */

  // Свои запланированные лежат в scheduled/<id>; публикует их сервер, когда подходит время.
  let scheduled = [];
  let stopScheduled = null;
  function watchScheduled() {
    stopScheduled?.();
    scheduled = [];
    if (!ctx.user) return;
    stopScheduled = F().onSnapshot(F().query(col('scheduled'), F().where('uid', '==', me())), snap => {
      scheduled = snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => ms(a.at) - ms(b.at));
      drawScheduled();
    }, console.error);
  }
  const whenText = ts => new Date(ms(ts)).toLocaleString(ctx.lang === 'en' ? 'en-GB' : 'ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const schedRow = s => `<li><span><b>${whenText(s.at)}</b><small>${esc((s.kind === 'post' ? s.title : s.text).slice(0, 120))}</small></span><button type="button" class="link linkbtn" data-s-unschedule="${esc(s.id)}">${T('Отменить')}</button></li>`;
  const scheduledPostsCard = () => {
    const list = scheduled.filter(s => s.kind === 'post');
    return list.length ? `<section class="r-card r-sched-card" id="sched-posts"><h3 class="r-card-title small">⏰ ${T('Запланированные посты')}</h3><ul class="r-sched">${list.map(schedRow).join('')}</ul></section>` : '<div id="sched-posts"></div>';
  };
  function drawScheduled() {
    const posts = document.getElementById('sched-posts');
    if (posts) posts.outerHTML = scheduledPostsCard();
    const form = view.querySelector('.r-chat-form');
    if (!form) return;
    view.querySelector('.r-sched-bar')?.remove();
    const list = scheduled.filter(s => s.kind === 'msg' && s.chatId === roomId);
    if (list.length) form.insertAdjacentHTML('beforebegin', `<details class="r-sched-bar"><summary>⏰ ${T('Запланировано: {n}', { n: list.length })}</summary><ul class="r-sched">${list.map(schedRow).join('')}</ul></details>`);
  }

  // Когда отправить: пара быстрых вариантов и своё время, как «Отправить позже» в Telegram.
  function askWhen() {
    return new Promise(resolve => {
      const pad = n => String(n).padStart(2, '0');
      const local = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
      const hour = new Date(Date.now() + 3600e3);
      const morning = new Date(); morning.setDate(morning.getDate() + 1); morning.setHours(9, 0, 0, 0);
      const evening = new Date(); evening.setHours(20, 0, 0, 0); if (evening < Date.now() + 60e3) evening.setDate(evening.getDate() + 1);
      const dlg = document.createElement('dialog');
      dlg.className = 'r-crop r-ask';
      dlg.innerHTML = `
        <form method="dialog" class="r-crop-box">
          <h2>⏰ ${T('Когда отправить?')}</h2>
          <div class="mod-acts">
            <button type="button" class="btn" data-at="${+hour}">${T('Через час')}</button>
            <button type="button" class="btn" data-at="${+evening}">${T('В 20:00')}</button>
            <button type="button" class="btn" data-at="${+morning}">${T('Завтра в 9:00')}</button>
          </div>
          <label class="field">${T('Или своё время')}<input type="datetime-local" name="at" min="${local(new Date(Date.now() + 60e3))}" max="${local(new Date(Date.now() + 30 * 864e5))}" value="${local(hour)}"></label>
          <div class="r-crop-bar"><button class="btn" value="cancel" formnovalidate>${T('Отмена')}</button><button type="button" class="btn primary" data-own>${T('Запланировать')}</button></div>
        </form>`;
      let at = null;
      dlg.addEventListener('click', e => {
        const b = e.target.closest('[data-at], [data-own]');
        if (!b) return;
        at = b.dataset.at ? new Date(+b.dataset.at) : new Date(dlg.querySelector('[name=at]').value);
        if (Number.isNaN(+at) || at < Date.now() + 30e3) { ctx.toast(T('Выберите время в будущем.')); at = null; return; }
        if (at > Date.now() + 30 * 864e5) { ctx.toast(T('Запланировать можно не дальше чем на 30 дней.')); at = null; return; }
        dlg.close();
      });
      dlg.addEventListener('close', () => { dlg.remove(); resolve(at); });
      view.append(dlg);
      dlg.showModal();
    });
  }

  async function scheduleChat(form) {
    if (needAccount() || !roomId || inSavedChat()) return;
    if (!isPrem()) return upsell(T('Отложенные сообщения — с Prime: напишите сейчас, а уйдёт в нужное время.'));
    const input = form.elements.text;
    const text = input.value.trim();
    if (!text) return ctx.toast(T('Сначала напишите сообщение.'));
    if (text.length > textLimit()) return chatLimitNotice(text.length);
    if (form.photos?.length) return ctx.toast(T('Отложить можно только текст, фото пока нельзя.'));
    if (!chats.some(c => c.id === roomId)) return ctx.toast(T('Сначала отправьте в этот чат хотя бы одно сообщение.'));
    const at = await askWhen();
    if (!at) return;
    try {
      await F().addDoc(col('scheduled'), { uid: me(), kind: 'msg', chatId: roomId, text, at: F().Timestamp.fromDate(at), createdAt: F().serverTimestamp() });
      input.value = ''; setDraft(`chat:${roomId}`, null);
      input.dispatchEvent(new Event('input', { bubbles: true }));
      ctx.toast(T('Сообщение уйдёт {when}.', { when: whenText({ toMillis: () => +at }) }));
    } catch (e) { fail(e); }
  }

  async function schedulePost(form) {
    if (needAccount() || form.dataset.postSaving !== undefined) return;
    const draftOwner = me();
    if (!isPrem()) return upsell(T('Отложенные посты — с Prime: выйдут в ленту в нужное время.'));
    const { title, body, tag } = Object.fromEntries(new FormData(form));
    if (!title.trim()) return ctx.toast(T('Напишите заголовок.'));
    if (form.postVideo) return ctx.toast(T('Пост с видео можно опубликовать сразу.'));
    if (form.querySelector('[name=image]')?.value) return ctx.toast(T('Отложить можно только пост без фото.'));
    const tagName = tag.trim().replace(/^#/, '');
    const tagged = postApp(form);
    if ((tagName || form.tagAppId) && !tagged) return ctx.toast(T('Такой программы нет. Выберите её из списка.'));
    const at = await askWhen();
    if (!at || !form.isConnected || me() !== draftOwner || form.dataset.postSaving !== undefined) return;
    form.dataset.postSaving = '';
    try {
      await F().addDoc(col('scheduled'), { uid: me(), kind: 'post', title: title.trim(), body: body.trim(), appId: tagged?.id || '', at: F().Timestamp.fromDate(at), createdAt: F().serverTimestamp() });
      if (me() === draftOwner) putPostDraft(form.dataset.draftId, null);
      form.reset();
      form.tagAppId = ctx.route().appId || '';
      syncUpdateCheck(form);
      delete form.dataset.draftId;
      form.draftFields = JSON.stringify(postDraftFields(form));
      ctx.toast(T('Пост выйдет {when}.', { when: whenText({ toMillis: () => +at }) }));
    } catch (e) { fail(e); }
    finally { delete form.dataset.postSaving; }
  }

  /* ---------- Реакции на сообщения, как в Telegram ---------- */

  // reactions: { uid: эмодзи или id стикера-яйца }. Одна реакция на человека. Стикеры-яйца — только с Prime.
  const REACTIONS = ['👍', '❤️', '🔥', '😂', '😮', '😢', '🎉', '🥚'];
  const PREM_REACTIONS = STICKERS.slice(0, 16);
  const reactIcon = v => (stickerSrc(v) ? `<img src="${stickerSrc(v)}" alt="">` : esc(v));
  function reactionsHtml(m) {
    const list = Object.entries(m.reactions || {}).filter(([, v]) => typeof v === 'string' && v);
    if (!list.length) return '';
    const unknown = list.map(([u]) => u).filter(u => !people.has(u));
    if (unknown.length) loadPeople(unknown).then(drawMsgs);
    const groups = new Map();
    for (const [uid, v] of list) groups.set(v, [...(groups.get(v) || []), uid]);
    return `<div class="r-reacts">${[...groups].map(([v, uids]) => `
      <button type="button" class="r-react${uids.includes(me()) ? ' on' : ''}" data-s-react-pick="${esc(v)}" data-mid="${esc(m.id)}"
        title="${esc(uids.map(u => shownName(u)).join(', '))}" aria-pressed="${uids.includes(me())}" aria-label="${esc(`${v}: ${uids.length}`)}">${reactIcon(v)}${list.length <= 3
          ? `<span class="r-react-who">${uids.map(u => ava(u, 18)).join('')}</span>` : `<span>${uids.length}</span>`}</button>`).join('')}</div>`;
  }

  // Меню сообщения, как в Telegram: правый клик (на телефоне — долгое нажатие). Сверху реакции, ниже действия.
  function openReactPicker(at, mid) {
    document.getElementById('react-pick')?.remove();
    const m = visibleRoomMsgs().find(x => x.id === mid);
    if (!m) return;
    const mine = m.from === me();
    const item = (attr, icon, label, danger) => chatMenuItem(`<i class="r-ctx-icon" aria-hidden="true">${icon}</i>`, T(label), `${attr}="${esc(mid)}"`, danger);
    const pick = document.createElement('div');
    pick.id = 'react-pick';
    pick.menuAnchor = at;
    pick.className = 'r-react-pick';
    pick.setAttribute('role', 'menu');
    pick.innerHTML = `
      <div class="r-react-bar">
        <div class="r-react-row">${REACTIONS.map(v => `<button type="button" role="menuitem" data-s-react-pick="${v}" data-mid="${esc(mid)}"${m.reactions?.[me()] === v ? ' class="on"' : ''}>${v}</button>`).join('')}
          <button type="button" class="r-react-more" data-s-react-more aria-label="${T('Ещё реакции')}"><svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg></button></div>
        <div class="r-react-row r-react-eggs${isPrem() ? '' : ' locked'}" hidden>${PREM_REACTIONS.map(v => `<button type="button" role="menuitem" data-s-react-pick="${v}" data-mid="${esc(mid)}"><img src="${stickerSrc(v)}" alt="" loading="lazy"></button>`).join('')}
          ${isPrem() ? '' : `<small class="r-react-lock">${T('Реакции стикерами-яйцами — с Prime')}</small>`}</div>
      </div>
      <div class="r-ctx">
        ${item('data-s-msg-reply', ICON.reply, 'Ответить')}
        ${canForwardChatMessages() ? item('data-s-msg-forward', ICON.right, 'Переслать') : ''}
        ${item('data-s-msg-select', ICON.tasks, 'Выбрать сообщение')}
        ${CHAT_MESSAGE_WRITES && roomGroup && roomGroup.owner === me() ? item('data-s-msg-pin', '📌', roomGroup.pin === mid ? 'Открепить сообщение' : 'Закрепить сообщение') : ''}
        ${canCreateTaskFromMessage() ? item('data-s-msg-task', ICON.plus, 'Создать задачу из сообщения') : ''}
        ${m.text ? item('data-s-msg-copy', ICON.copy, 'Копировать текст') : ''}
        ${item('data-s-msg-link', ICON.copy, 'Копировать ссылку на сообщение')}
        ${m.text && !inSavedChat() ? item('data-s-msg-save', ICON.egg, 'Сохранить текст в Избранное') : ''}
        ${mine && m.text ? item('data-s-msg-edit', ICON.edit, 'Изменить') : ''}
        ${canDeleteChatMessage(m) ? item('data-s-msg-del', ICON.trash, 'Удалить', true) : ''}
      </div>`;
    view.append(pick);
    placeChatMenu(pick, at);
  }

  const canCreateTaskFromMessage = () => CHAT_MESSAGE_WRITES && roomTasks?.id === roomId
    && !!view.querySelector('.r-tasks-form');
  function createTaskFromMessage(mid) {
    const m = visibleRoomMsgs().find(item => item.id === mid), state = roomTasks;
    if (!m || !state || !canCreateTaskFromMessage() || view.querySelector('.r-msg-task-dialog')) return;
    const dlg = document.createElement('dialog');
    dlg.className = 'r-crop r-ask r-msg-task-dialog';
    dlg.setAttribute('aria-labelledby', 'msg-task-heading');
    dlg.innerHTML = `
      <form class="r-crop-box">
        <h2 id="msg-task-heading">${T('Создать задачу из сообщения')}</h2>
        <label class="field">${T('Название задачи')}<input name="title" maxlength="240" required autofocus></label>
        <label class="field">${T('Проект')}<select name="project"></select></label>
        <p class="empty" role="status" hidden></p>
        <div class="r-crop-bar">
          <button type="button" class="btn">${T('Отмена')}</button>
          <button type="submit" class="btn primary">${T('Создать задачу')}</button>
        </div>
      </form>`;
    const form = dlg.querySelector('form');
    const { title, project } = form.elements;
    title.value = Array.from(summary(m).replace(/\s+/g, ' ').trim()).slice(0, 120).join('');
    project.add(new Option(T('Без проекта'), ''));
    for (const p of state.projectOptions()) project.add(new Option(p.name, p.id));
    const status = dlg.querySelector('[role=status]');
    const cancel = dlg.querySelector('[type=button]');
    const submit = dlg.querySelector('[type=submit]');
    cancel.onclick = () => dlg.close();
    dlg.addEventListener('cancel', e => { if (submit.disabled) e.preventDefault(); });
    dlg.addEventListener('close', () => dlg.remove());
    form.onsubmit = async e => {
      e.preventDefault();
      const text = title.value.trim();
      if (submit.disabled || !text || state !== roomTasks || roomId !== state.id) return;
      submit.disabled = cancel.disabled = true;
      status.hidden = true;
      try {
        const task = await state.addTask(text, project.value, mid);
        dlg.close();
        if (state === roomTasks) state.openTask(task);
      } catch (error) {
        console.error(error);
        status.textContent = T('Не удалось создать задачу.');
        status.hidden = false;
        submit.disabled = cancel.disabled = false;
      }
    };
    view.append(dlg);
    dlg.showModal();
  }

  // Ответ на сообщение: полоска над полем ввода, в сообщении — цитата с именем, по клику прокрутка к исходному.
  let replyTo = null;
  function startReply(mid) {
    const m = visibleRoomMsgs().find(x => x.id === mid);
    const form = view.querySelector('.r-chat-form');
    if (!m || !form) return;
    if (editingMsg) stopMsgEdit();
    replyTo = { id: m.id, from: m.from, text: summary(m).slice(0, 120) };
    view.querySelector('.r-reply-bar')?.remove();
    form.insertAdjacentHTML('beforebegin', `<div class="r-edit-bar r-reply-bar">${ICON.reply}<span><b>${nm(m.from)}</b> ${esc(replyTo.text)}</span><button type="button" class="r-iconbtn" data-s-reply-cancel aria-label="${T('Отмена')}">×</button></div>`);
    form.elements.text.focus();
  }
  function stopReply() { replyTo = null; view.querySelector('.r-reply-bar')?.remove(); }
  const replyQuote = m => (m.reply?.id ? `<button type="button" class="r-quote" data-s-goto="${esc(m.reply.id)}"><b>${esc(shownName(m.reply.from))}</b><span>${esc(String(m.reply.text || ''))}</span></button>` : '');
  function flashMessage(id) {
    const el = document.getElementById(`msg-${id}`);
    if (!el) return false;
    el.scrollIntoView({ block: 'center', inline: 'nearest' });
    el.classList.add('flash');
    clearTimeout(el.flashTimer);
    el.flashTimer = setTimeout(() => el.classList.remove('flash'), 1200);
    return true;
  }

  function messageLink(id) {
    if (!roomId || !MSG_ID.test(id)) return '';
    const hash = inSavedChat() ? '#saved' : roomGroup ? `#group/${roomId}` : `#dm/${roomPeer}`;
    return new URL(`${hash}/m.${id}`, location.origin + location.pathname).href;
  }

  function showLatestMessages(scroll = true) {
    historyWindow = messageJump = null;
    view.querySelector('[data-s-room-latest]').hidden = true;
    drawMsgs();
    if (scroll) {
      const box = view.querySelector('#chat-msgs');
      if (box) box.scrollTop = box.scrollHeight;
    }
  }

  function rejectUnseenLink() {
    if (!pendingMsg || !roomId || !chatListReady || chats.some(c => c.id === roomId)) return;
    pendingMsg = '';
    ctx.toast(T('Сообщение удалено или недоступно.'));
  }

  function openPendingMessage() {
    if (!pendingMsg) return;
    const id = pendingMsg;
    pendingMsg = '';
    gotoMsg(id);
  }

  function chatDetailLinks(text) {
    const urls = new Set();
    for (const raw of String(text || '').matchAll(/https?:\/\/[^\s<>"']+/gi)) {
      try {
        const url = new URL(raw[0].replace(/[.,;:!?)\]]+$/, ''));
        if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) continue;
        urls.add(url.href);
      } catch {}
      if (urls.size === 8) break;
    }
    return [...urls];
  }

  function openChatDetails() {
    const uid = me(), id = roomId, group = roomGroup, peer = roomPeer;
    if (!uid || !id || (!group && !peer) || inSavedChat() || view.querySelector('.r-chat-info')) return;
    if (group && !group.members.includes(uid)) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'r-chat-info';
    if (group) dialog.dataset.group = group.id;
    dialog.setAttribute('aria-labelledby', 'room-info-title');
    const tabs = [['photos', T('Фото')], ['voice', T('Голосовые')], ['links', T('Ссылки')]];
    dialog.innerHTML = `
      <header class="r-chat-info-head">
        <div class="r-chat-info-person">${group ? groupAva(group, 54) : ava(peer, 54)}
          <div><h2 id="room-info-title">${group ? esc(group.name) : nm(peer)}</h2>
          ${group ? `<small>${T('Участники')}: ${group.members.length}</small>` : `<a class="r-link" href="${profileHref(peer)}">${T('Открыть профиль')}</a>`}</div>
        </div>
        <form method="dialog"><button class="r-iconbtn" type="submit" aria-label="${T('Закрыть')}">×</button></form>
      </header>
      ${group ? `<details class="r-chat-info-members"><summary>${T('Участники')}</summary>
        <div>${group.members.map(member => `<a href="${profileHref(member)}" data-info-member="${esc(member)}">${ava(member, 24)}<span class="r-chat-info-member-label"><span>${nm(member)}</span><small data-info-online hidden>${T('в сети')}</small></span></a>`).join('')}</div>
      </details>` : ''}
      <div class="r-chat-info-tabs" role="group" aria-label="${T('Медиа и ссылки')}">
        ${tabs.map(([key, title]) => `<button class="r-pill ghost small" type="button" data-info-tab="${key}">${title}</button>`).join('')}
      </div>
      <p class="r-chat-info-note">${T('Из уже загруженных сообщений')}</p>
      <div class="r-chat-info-result"></div>`;
    view.querySelector('.r-room').append(dialog);
    const infoPage = 12;
    let active = 'photos', shown = infoPage;
    const result = dialog.querySelector('.r-chat-info-result');
    const belongs = () => me() === uid && roomId === id && dialog.isConnected && (!group || roomGroup?.members.includes(uid));
    const jump = m => `data-info-jump="${esc(m.id)}"`;
    const photo = (url, alt = '') => {
      const img = document.createElement('img');
      img.alt = alt;
      img.loading = 'lazy';
      img.src = blobSrc(url);
      return img;
    };
    const pendingThumbs = new Set();
    function loadVisibleThumbs() {
      if (!belongs() || active !== 'photos') return;
      for (const tile of result.querySelectorAll('[data-info-image]')) {
        const mid = tile.dataset.infoImage;
        if (tile.firstElementChild?.matches('img') || pendingThumbs.has(mid)) continue;
        pendingThumbs.add(mid);
        loadChatFile(id, mid).then(url => {
          if (!belongs() || active !== 'photos' || !DATA_IMAGE.test(url || '')) return;
          const current = result.querySelector(`[data-info-image="${CSS.escape(mid)}"]`);
          current?.replaceChildren(photo(url));
        }).catch(console.error).finally(() => pendingThumbs.delete(mid));
      }
    }
    function paint() {
      if (!belongs()) return;
      const combined = [...new Map([...roomMsgs, ...visibleRoomMsgs()].map(m => [m.id, m])).values()]
        .filter(m => MSG_ID.test(m.id)).sort((a, b) => ms(b.createdAt) - ms(a.createdAt));
      const entries = active === 'links'
        ? combined.flatMap(m => chatDetailLinks(m.text).map(url => ({ m, url })))
        : combined.filter(m => m.media === (active === 'photos' ? 'image' : 'voice')).map(m => ({ m }));
      for (const btn of dialog.querySelectorAll('[data-info-tab]')) btn.setAttribute('aria-pressed', String(btn.dataset.infoTab === active));
      result.innerHTML = `
        <div class="r-chat-info-items${active === 'photos' ? ' photos' : ''}">
          ${entries.slice(0, shown).map(({ m, url }) => {
            const stamp = esc(fullDate(m.createdAt));
            if (url) return `<div class="r-chat-info-link"><a class="r-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer nofollow ugc">${esc(url)}</a><button type="button" class="link linkbtn" ${jump(m)}>${T('К сообщению')}</button></div>`;
            if (active === 'voice') return `<button type="button" class="r-pill ghost r-chat-info-voice" ${jump(m)}>${ICON.play}<span>${clock(+m.secs || 0)} · ${stamp}</span></button>`;
            const cached = mediaFiles.get(`${id}/${m.id}`);
            return `<button type="button" class="r-chat-info-photo" data-info-image="${esc(m.id)}" ${jump(m)} aria-label="${T('Фото в сообщении')}, ${stamp}">
              ${DATA_IMAGE.test(cached || '') ? `<img src="${blobSrc(cached)}" alt="" loading="lazy">` : `<span>${T('Фото в сообщении')}</span>`}</button>`;
          }).join('')}
        </div>
        ${!entries.length ? `<p class="empty">${T('Здесь пока ничего нет.')}</p>` : ''}
        ${entries.length > shown ? `<button type="button" class="r-pill ghost" data-info-more>${T('Показать ещё')}</button>` : ''}`;
      loadVisibleThumbs();
    }
    const isBackdrop = e => {
      if (e.target !== dialog) return false;
      const bounds = dialog.getBoundingClientRect();
      return e.clientX < bounds.left || e.clientX >= bounds.right ||
        e.clientY < bounds.top || e.clientY >= bounds.bottom;
    };
    let downOnBackdrop = false;
    dialog.addEventListener('pointerdown', e => { downOnBackdrop = e.isPrimary && e.button === 0 && isBackdrop(e); });
    dialog.addEventListener('pointercancel', () => { downOnBackdrop = false; });
    dialog.addEventListener('click', e => {
      const dismiss = downOnBackdrop && isBackdrop(e);
      downOnBackdrop = false;
      if (dismiss) { dialog.close(); return; }
      const btn = e.target.closest('button');
      if (!belongs() || !btn) return;
      const { infoTab, infoMore, infoJump, infoImage } = btn.dataset;
      if (infoTab && tabs.some(([key]) => key === infoTab)) { active = infoTab; shown = infoPage; paint(); }
      else if (infoMore !== undefined) { shown += infoPage; paint(); }
      else if (infoImage && btn.firstElementChild?.matches('img')) {
        const images = [...result.querySelectorAll('[data-info-image] img')];
        viewImages(images, btn.firstElementChild, T);
      } else if (infoJump) { dialog.close(); gotoMsg(infoJump); }
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    paint();
    dialog.showModal();
    if (group) drawGroupMemberOnline(groupOnlineNow());
  }

  async function gotoMsg(id) {
    if (!MSG_ID.test(id) || !roomId || !ctx.user || !view.querySelector('#chat-msgs')) return;
    const token = messageJump = { room: roomId, uid: me(), seq };
    const stillHere = () => messageJump === token && roomId === token.room && me() === token.uid && seq === token.seq;
    if (flashMessage(id)) { messageJump = null; return; }
    if (roomMsgs.some(m => m.id === id)) { showLatestMessages(false); flashMessage(id); return; }
    try {
      const f = F(), msgs = col('chats', token.room, 'msgs');
      const target = await f.getDoc(ref('chats', token.room, 'msgs', id));
      if (!stillHere()) return;
      if (!target.exists()) return ctx.toast(T('Сообщение удалено или недоступно.'));
      const order = f.orderBy('createdAt');
      const [before, after] = await Promise.all([
        f.getDocs(f.query(msgs, order, f.endBefore(target), f.limitToLast(20))),
        f.getDocs(f.query(msgs, order, f.startAfter(target), f.limit(20))),
      ]);
      if (!stillHere()) return;
      const window = [...rows(before), { id, ...target.data() }, ...rows(after)];
      await loadPeople(window.map(m => m.from));
      if (!stillHere()) return;
      historyWindow = window;
      view.querySelector('[data-s-room-latest]').hidden = false;
      drawMsgs();
      flashMessage(id);
    } catch (e) {
      if (stillHere()) ctx.toast(T('Сообщение удалено или недоступно.'));
      console.error(e);
    } finally {
      if (stillHere()) messageJump = null;
    }
  }

  function toggleRoomSearch(open = !roomSearch) {
    const box = view.querySelector('#room-search'), button = view.querySelector('[data-s-room-search]');
    if (!box || !roomId) return;
    roomSearch = open ? { room: roomId, q: '', cursor: null, paged: false, page: null, busy: false, error: false } : null;
    button.setAttribute('aria-expanded', String(open));
    box.hidden = !open;
    if (open) {
      const field = box.querySelector('input');
      field.value = '';
      drawRoomSearch();
      field.focus();
    } else button.focus();
  }

  function drawRoomSearch() {
    const state = roomSearch, box = view.querySelector('#room-search');
    if (!state || !box || state.room !== roomId) return;
    const pool = state.page || roomMsgs;
    const matches = state.q ? pool.filter(m => String(m.text || '').toLocaleLowerCase().includes(state.q)).reverse() : [];
    const availability = state.paged ? !!state.cursor : latestCount === CHAT_WINDOW;
    const hint = !state.q ? T('Введите текст. Сначала ищем среди недавних сообщений.')
      : state.error ? T('Не удалось загрузить старые сообщения.')
      : state.busy ? T('Ищем…')
      : T(state.paged ? 'Совпадения в этой странице: {count}' : 'Совпадения в недавних: {count}', { count: matches.length });
    box.querySelector('.r-room-search-note').textContent = hint;
    box.querySelector('.r-room-search-results').innerHTML = matches.map(m => {
      const match = String(m.text).toLocaleLowerCase().indexOf(state.q);
      const start = Math.max(0, match - 28), end = match + Math.max(80, state.q.length);
      const excerpt = (start ? '…' : '') + m.text.slice(start, end) + (end < m.text.length ? '…' : '');
      return `<button type="button" data-s-room-result="${esc(m.id)}">
        <b>${esc(shownName(m.from))}</b><small>${esc(day(m.createdAt))}</small><span>${esc(excerpt)}</span>
      </button>`;
    }).join('');
    const more = box.querySelector('[data-s-room-search-more]');
    more.hidden = !state.q || !availability;
    more.disabled = state.busy;
  }

  async function searchOlderRoom() {
    const state = roomSearch;
    const cursor = state?.paged ? state.cursor : latestStart;
    if (!state?.q || !cursor || state.busy || state.room !== roomId) return;
    state.busy = true; state.error = false;
    drawRoomSearch();
    try {
      const f = F();
      const page = await f.getDocs(f.query(col('chats', state.room, 'msgs'), f.orderBy('createdAt'), f.endBefore(cursor), f.limitToLast(ROOM_SEARCH_PAGE)));
      if (roomSearch !== state || roomId !== state.room) return;
      state.page = rows(page);
      state.cursor = page.size === ROOM_SEARCH_PAGE ? page.docs[0] : null;
      state.paged = true;
      const matches = state.page.filter(m => String(m.text || '').toLocaleLowerCase().includes(state.q));
      await loadPeople(matches.map(m => m.from));
    } catch (e) {
      console.error(e);
      state.error = true;
    } finally {
      if (roomSearch === state) { state.busy = false; drawRoomSearch(); }
    }
  }

  async function react(mid, v) {
    document.getElementById('react-pick')?.remove();
    const m = visibleRoomMsgs().find(x => x.id === mid);
    if (!m || needAccount()) return;
    if (stickerSrc(v) && !isPrem()) return upsell(T('Реакции стикерами-яйцами — только с Prime.'));
    const same = m.reactions?.[me()] === v;
    m.reactions = { ...(m.reactions || {}) };
    if (same) delete m.reactions[me()]; else m.reactions[me()] = v;
    drawMsgs();
    try { await F().updateDoc(ref('chats', roomId, 'msgs', mid), { [`reactions.${me()}`]: same ? F().deleteField() : v }); }
    catch (e) { fail(e); }
  }
  const closePick = () => document.getElementById('react-pick')?.remove();
  document.addEventListener('click', e => { if (!e.target.closest('#react-pick, [data-s-react]')) closePick(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closePick(); });
  document.addEventListener('scroll', e => { if (!e.target.closest?.('#react-pick')) closePick(); }, true);
  bindChatContextMenu(view, target => messageSelection ? null : target.closest('.r-msg[data-mid]'),
    (msg, at) => openReactPicker(at, msg.dataset.mid), target => target.closest('a, .r-media'));
  bindSwipeReply(view, startReply, () => !!messageSelection || !!view.querySelector('#react-pick'));
  // Двойной клик по сообщению — 👍, как быстрая реакция в Telegram.
  view.addEventListener('dblclick', e => {
    if (messageSelection) return;
    const msg = e.target.closest('.r-msg');
    const mid = msg?.querySelector('[data-s-react]')?.dataset.sReact;
    if (mid && e.target.closest('.r-bubble')) { getSelection()?.removeAllRanges(); react(mid, '👍'); }
  });

  const markedSeen = new Map(); // чат -> время сообщения, которое уже отметили прочитанным

  function markSeen() {
    const c = chats.find(x => x.id === roomId);
    // Одно сообщение отмечаем один раз: иначе ответ базы снова вызвал бы запись, и так по кругу.
    if (!c || !unread(c) || !here() || markedSeen.get(c.id) === ms(c.lastAt)) return;
    const stamp = ms(c.lastAt);
    markedSeen.set(c.id, stamp);
    F().updateDoc(ref('chats', c.id), { [`seen.${me()}`]: F().serverTimestamp() }).catch(error => {
      if (markedSeen.get(c.id) === stamp) markedSeen.delete(c.id);
      console.error(error);
    });
  }

  function drawStaged(form) {
    const box = form.querySelector('.r-chat-staged');
    box.innerHTML = (form.photos || []).map((p, i) => `<span class="attach-preview"><img src="${p.data}" alt="${T('Открыть картинку')}" tabindex="0" role="button"><button type="button" data-chat-unstage="${i}" aria-label="${T('Убрать картинку')}">×</button></span>`).join('');
    box.hidden = !form.photos?.length;
  }

  // Отложенные фото: первое уходит с подписью из строки ввода, остальные следом без подписи.
  async function sendStaged(form) {
    const photos = form.photos;
    form.photos = [];
    drawStaged(form);
    for (const media of photos) await sendChat(form, { media });
  }

  async function saveMessageText(id) {
    const m = visibleRoomMsgs().find(x => x.id === id);
    if (!m?.text || needAccount() || inSavedChat()) return;
    if (m.text.length > textLimit()) return chatLimitNotice(m.text.length);
    const uid = me(), saved = savedChatId(uid), batch = F().writeBatch(ctx.db);
    batch.set(ref('chats', saved), {
      members: [uid], lastText: m.text.slice(0, 200), lastFrom: uid, lastAt: F().serverTimestamp(),
      seen: { [uid]: F().serverTimestamp() },
    }, { merge: true });
    batch.set(F().doc(col('chats', saved, 'msgs')), { from: uid, text: m.text, createdAt: F().serverTimestamp() });
    try { await batch.commit(); ctx.toast(T('Сохранено в Избранное')); } catch (e) { fail(e); }
  }

  const CHAT_FORWARD_ENABLED = true;
  const MAX_FORWARDED = 20;
  const MAX_FORWARD_DATA = 8 * 1024 * 1024; // Суммарный объём уже закодированных вложений за одну операцию.
  const forwardTargets = uid => [
    { id: savedChatId(uid), label: T('Избранное'), saved: true },
    ...chats.filter(c => c.id !== savedChatId(uid) && c.members.includes(uid) && (c.group || allows(peerOf(c), 'dm')))
      .map(c => {
        const peer = peerOf(c), username = handle(peer);
        return { id: c.id, label: c.group ? c.name : `${shownName(peer)}${username ? ` (@${username})` : ''}`, saved: false };
      }),
  ];

  async function prepareForward(source, message) {
    const text = message.text || '';
    if (!MSG_ID.test(message.id) || text.length > textLimit()) throw new Error('limit-text');
    const sticker = message.sticker;
    if (sticker && !stickerSrc(sticker)) throw new Error('asset');
    const record = { text, forwarded: true, ...(sticker ? { sticker } : {}) };
    const chunks = [];
    if (message.media) {
      const voice = message.media === 'voice';
      const count = voice ? (message.parts ?? 1) : 1;
      if ((!voice && message.media !== 'image') || !Number.isInteger(count) || count < 1 || count > 4
        || (voice && (!Number.isFinite(message.secs) || message.secs < 1 || message.secs > 600))) throw new Error('asset');
      const docs = await Promise.all(Array.from({ length: count }, (_, i) =>
        F().getDoc(ref('chats', source, 'media', i ? `${message.id}_${i}` : message.id))));
      for (const doc of docs) {
        const data = doc.data()?.data;
        if (typeof data !== 'string' || !data.length || data.length > 800000) throw new Error('asset');
        chunks.push(data);
      }
      const payload = chunks.join('');
      if (voice ? payload.length > VOICE_MAX || !AUDIO_DATA.test(payload) : !DATA_IMAGE.test(payload)) throw new Error('asset');
      if (voice) Object.assign(record, { media: 'voice', secs: message.secs, parts: count, ...(validWave(message.wave) ? { wave: message.wave } : {}) });
      else Object.assign(record, { media: 'image', ratio: Math.min(3, Math.max(.4, Number(message.ratio) || 1)) });
    }
    if (!text && !sticker && !chunks.length) throw new Error('asset');
    return { record, chunks, summary: summary(message) };
  }

  async function commitForward(target, sender, item, prefix, index) {
    const f = F();
    const batch = f.writeBatch(ctx.db);
    const chat = ref('chats', target.id);
    const stamp = f.serverTimestamp();
    const last = { lastText: item.summary, lastFrom: sender, lastAt: stamp };
    if (target.saved) batch.set(chat, { members: [sender], ...last, seen: { [sender]: stamp } }, { merge: true });
    else batch.update(chat, { ...last, [`seen.${sender}`]: stamp });
    const mRef = ref('chats', target.id, 'msgs', `${prefix}_${String(index).padStart(2, '0')}`);
    batch.set(mRef, { ...item.record, from: sender, createdAt: stamp });
    item.chunks.forEach((data, i) => batch.set(
      ref('chats', target.id, 'media', i ? `${mRef.id}_${i}` : mRef.id), { from: sender, data },
    ));
    await batch.commit();
  }

  function openForwardPicker(ids) {
    if (!CHAT_FORWARD_ENABLED || !CHAT_MESSAGE_WRITES || !roomId || needAccount() || view.querySelector('.r-forward-dialog')) return;
    if (!Array.isArray(ids)) return;
    const source = roomId, sender = me(), selected = new Set(ids);
    if (!selected.size) return;
    if (selected.size > MAX_FORWARDED) return ctx.toast(T('За раз можно переслать до 20 сообщений.'));
    const found = visibleRoomMsgs().filter(m => selected.has(m.id));
    if (found.length !== selected.size) return ctx.toast(T('Некоторые сообщения больше недоступны.'));
    const ordered = found.map(m => m.id);
    const dlg = document.createElement('dialog');
    dlg.className = 'r-crop r-ask r-forward-dialog';
    dlg.setAttribute('aria-labelledby', 'r-forward-heading');
    dlg.innerHTML = `
      <form class="r-crop-box">
        <h2 id="r-forward-heading">${T('Куда переслать?')}</h2>
        <p class="empty">${T('Выбрано сообщений: {count}', { count: ordered.length })}</p>
        <label class="field">${T('Чат')}<select name="target" autofocus required></select></label>
        <p class="empty" role="status" hidden></p>
        <div class="r-crop-bar">
          <button type="button" class="btn">${T('Отмена')}</button>
          <button type="submit" class="btn primary">${T('Переслать')}</button>
        </div>
      </form>`;
    const form = dlg.querySelector('form'), select = form.elements.target;
    const status = dlg.querySelector('[role=status]'), submit = form.querySelector('[type=submit]');
    const cancel = form.querySelector('[type=button]');
    select.add(new Option(T('Выберите чат'), '', true, true));
    select.options[0].disabled = true;
    for (const target of forwardTargets(sender)) select.add(new Option(target.label, target.id));
    const prefix = F().doc(col('chats', source, 'msgs')).id;
    let prepared = null, sent = 0, busy = false;
    const active = () => dlg.isConnected && roomId === source && me() === sender;
    cancel.onclick = () => dlg.close();
    dlg.addEventListener('cancel', e => { if (busy) e.preventDefault(); });
    dlg.addEventListener('close', () => { prepared = null; dlg.remove(); });
    form.onsubmit = async e => {
      e.preventDefault();
      if (busy || !active()) return;
      const target = forwardTargets(sender).find(t => t.id === select.value);
      if (!target) {
        status.textContent = T('Этот чат больше недоступен.');
        status.hidden = false;
        return;
      }
      busy = submit.disabled = select.disabled = cancel.disabled = true;
      status.textContent = T('Пересылаем сообщения…');
      status.hidden = false;
      const start = sent;
      try {
        if (!prepared) {
          const fresh = new Map(visibleRoomMsgs().map(m => [m.id, m]));
          const items = [];
          let bytes = 0;
          for (const id of ordered) {
            if (!active()) return;
            if (!fresh.has(id)) throw new Error('asset');
            const item = await prepareForward(source, fresh.get(id));
            bytes += item.chunks.reduce((sum, chunk) => sum + chunk.length, 0);
            if (bytes > MAX_FORWARD_DATA) throw new Error('limit-attachments');
            items.push(item);
          }
          prepared = items;
        }
        // По одному сообщению: каждая запись атомарна с её частями и заголовком чата.
        // В случае ошибки повторяем с первого неотправленного сообщения.
        while (sent < prepared.length) {
          if (!active()) return;
          await commitForward(target, sender, prepared[sent], prefix, sent);
          sent++;
        }
        dlg.close();
        ctx.toast(T('Переслано сообщений: {count}', { count: sent }));
      } catch (error) {
        console.error(error);
        const info = error.message === 'limit-text' ? 'Одно из сообщений превышает ваш лимит текста.'
          : error.message === 'limit-attachments' ? 'Слишком большой объём вложений. Выберите меньше сообщений.'
            : error.message === 'asset' ? 'Не удалось прочитать одно из сообщений или вложений.'
              : 'Не удалось завершить пересылку.';
        status.textContent = T(info) + (sent ? ` ${T('Уже переслано: {count}. Повтор продолжит с оставшихся.', { count: sent })}` : '');
      } finally {
        if (sent > start && me() === sender && !target.saved) ctx.push?.('chat', target.id);
        busy = submit.disabled = cancel.disabled = false;
        select.disabled = sent > 0;
      }
    };
    view.append(dlg);
    dlg.showModal();
  }

  function resizeChatInput(input) {
    input.style.height = '';
    if (!input.value) {
      input.scrollTop = 0;
      return;
    }
    input.style.height = `${Math.min(input.scrollHeight, 240)}px`;
  }

  async function sendChat(form, { sticker = '', media = null } = {}) {
    if (needAccount() || !roomId) return;
    if (editingMsg && !sticker && !media) return saveMsgEdit(form);
    if (!sticker && !media && form.photos?.length) return sendStaged(form);
    const targetRoom = roomId;
    const sender = me();
    const input = form.elements.text;
    const extra = sticker || media;
    const caption = !sticker && media?.kind !== 'voice'; // текст из строки ввода уходит с сообщением или как подпись к фото
    const text = caption ? input.value.trim() : '';
    if (!text && !extra) return;
    if (text.length > textLimit()) return chatLimitNotice(text.length);
    if (caption) { input.value = ''; resizeChatInput(input); setDraft(`chat:${roomId}`, null); sendTyping(''); }
    let motionKey;
    try {
      const batch = F().writeBatch(ctx.db);
      const label = sticker ? '[стикер]' : media?.kind === 'voice' ? '[голосовое]' : '[фото]';
      const last = { lastText: text.slice(0, 200) || T(label), lastFrom: me(), lastAt: F().serverTimestamp() };
      if (roomGroup) batch.update(ref('chats', roomId), { ...last, [`seen.${me()}`]: F().serverTimestamp() });
      else batch.set(ref('chats', roomId), { members: inSavedChat() ? [me()] : [me(), roomPeer].sort(), ...last, seen: { [me()]: F().serverTimestamp() } }, { merge: true });
      const mRef = F().doc(col('chats', roomId, 'msgs'));
      const chunks = [];
      if (media) for (let i = 0; i < media.data.length; i += media.kind === 'voice' ? VOICE_PART : media.data.length) chunks.push(media.data.slice(i, i + (media.kind === 'voice' ? VOICE_PART : media.data.length)));
      const parts = chunks.length;
      const reply = replyTo && !sticker ? replyTo : null;
      if (reply) stopReply();
      batch.set(mRef, {
        from: me(), text, createdAt: F().serverTimestamp(),
        ...(reply ? { reply } : {}),
        ...(sticker ? { sticker } : {}),
        ...(media ? { media: media.kind, ...(media.kind === 'voice' ? { secs: media.secs, parts, ...(validWave(media.wave) ? { wave: media.wave } : {}) } : { ratio: media.ratio }) } : {}),
      });
      if (media) {
        chunks.forEach((data, i) => batch.set(ref('chats', roomId, 'media', i ? `${mRef.id}_${i}` : mRef.id), { from: me(), data }));
        mediaFiles.set(`${roomId}/${mRef.id}`, media.data);
        if (media.kind === 'voice' && !validWave(media.wave)) void fillVoiceWave(targetRoom, mRef.id, media.data);
      }
      // Firestore may render the local write before commit resolves. Use its exact ID, once.
      motionKey = `${targetRoom}/${mRef.id}`;
      pendingSentMotion.add(motionKey);
      setTimeout(() => pendingSentMotion.delete(motionKey), 5000);
      await batch.commit();
      if (sender !== me()) return;
      if (targetRoom !== savedChatId(sender)) ctx.push?.('chat', targetRoom); // уведомление только собеседнику
      if (roomId === targetRoom && !stopMsgs) openRoomStream();
    } catch (e) {
      pendingSentMotion.delete(motionKey);
      if (sender !== me()) return;
      if (caption && !input.value && roomId === targetRoom && form.isConnected) {
        input.value = text;
        resizeChatInput(input);
        setDraft(`chat:${targetRoom}`, text);
      } else if (caption && !getDraft(`chat:${targetRoom}`)) {
        setDraft(`chat:${targetRoom}`, text);
      }
      fail(e);
    }
  }

  // Правка своего сообщения — в строке ввода, как в Telegram: так сохраняются переносы строк.
  function startMsgEdit(id) {
    const m = visibleRoomMsgs().find(x => x.id === id);
    const form = view.querySelector('.r-chat-form');
    if (!m || !form) return;
    stopReply();
    editingMsg = id;
    if (!view.querySelector('.r-edit-bar')) {
      form.insertAdjacentHTML('beforebegin', `<div class="r-edit-bar">${ICON.edit}<span>${T('Изменение сообщения')}</span><button type="button" class="r-iconbtn" data-s-msg-cancel aria-label="${T('Отмена')}">×</button></div>`);
    }
    const input = form.elements.text;
    input.value = m.text;
    input.focus();
    input.dispatchEvent(new Event('input', { bubbles: true })); // подогнать высоту поля
  }

  function stopMsgEdit() {
    editingMsg = null;
    view.querySelector('.r-edit-bar')?.remove();
    const input = view.querySelector('.r-chat-form textarea');
    if (input) { input.value = getDraft(`chat:${roomId}`) || ''; input.dispatchEvent(new Event('input', { bubbles: true })); }
  }

  // Строка в списке чатов, если правят или удаляют последнее сообщение.
  const summary = m => (m ? (m.text || '').slice(0, 200) || T(m.sticker ? '[стикер]' : m.media === 'voice' ? '[голосовое]' : '[фото]') : '');

  async function saveMsgEdit(form) {
    const id = editingMsg;
    const text = form.elements.text.value.trim();
    const m = visibleRoomMsgs().find(x => x.id === id);
    if (!m || !text) return;
    if (text === m.text) return stopMsgEdit();
    if (text.length > textLimit()) return chatLimitNotice(text.length);
    try {
      const batch = F().writeBatch(ctx.db);
      batch.update(ref('chats', roomId, 'msgs', id), { text, edited: F().serverTimestamp() });
      if (roomMsgs.at(-1)?.id === id) batch.update(ref('chats', roomId), { lastText: text.slice(0, 200) });
      await batch.commit();
      if (historyWindow?.includes(m)) { m.text = text; m.edited = true; drawMsgs(); }
      if (editingMsg === id) stopMsgEdit();
    } catch (e) { fail(e); }
  }

  async function deleteChatMessages(ids, state = null) {
    if (confirmingMessageDelete || !roomId || !me()) return;
    const room = roomId, uid = me(), group = roomGroup;
    const roomElement = view.querySelector('.r-room');
    const requested = new Set(ids);
    const candidates = visibleRoomMsgs().filter(m => requested.has(m.id) && MSG_ID.test(m.id) && canDeleteChatMessage(m, uid, group));
    if (!candidates.length || candidates.length !== requested.size || candidates.length > MAX_MESSAGE_SELECTION) return;
    const writes = candidates.reduce((n, m) => n + 1 + (m.media ? m.parts || 1 : 0), 1);
    if (writes > 500) return;
    const removed = new Set(candidates.map(m => m.id));
    const stillHere = () => roomElement?.isConnected && roomId === room && me() === uid && (!state || state === messageSelection);
    confirmingMessageDelete = true;
    drawMessageSelection();
    try {
      const yes = await askDialog(T, state ? {
        title: T('Удалить выбранные сообщения?'),
        text: T('Будут удалены у всех участников чата. Количество: {n}.', { n: candidates.length }),
        ok: 'Удалить', danger: true,
      } : {
        title: T('Удалить сообщение?'), text: T('Оно пропадёт у всех участников чата.'), ok: 'Удалить', danger: true,
      });
      if (!yes || !stillHere()) return;
      const current = new Map(visibleRoomMsgs().map(m => [m.id, m]));
      if (candidates.some(m => !canDeleteChatMessage(current.get(m.id)))) {
        ctx.toast(T('Список сообщений изменился. Выберите их ещё раз.'));
        return;
      }
      const latest = roomMsgs.at(-1), previous = roomMsgs.findLast(m => !removed.has(m.id));
      const roomRef = ref('chats', room);
      await F().runTransaction(ctx.db, async tx => {
        if (!stillHere()) throw new Error('Chat changed');
        const chat = (await tx.get(roomRef)).data();
        if (!stillHere() || !chat?.members.includes(uid) || candidates.some(m => !canDeleteChatMessage(m, uid, chat.group ? chat : null))) {
          throw new Error('Chat or membership changed');
        }
        for (const m of candidates) {
          tx.delete(ref('chats', room, 'msgs', m.id));
          // Фото и голосовые лежат отдельно; у длинного голосового несколько частей.
          if (m.media) for (let i = 0; i < (m.parts || 1); i++) tx.delete(ref('chats', room, 'media', i ? `${m.id}_${i}` : m.id));
        }
        // Не перетирать предпросмотр нового сообщения, пришедшего во время удаления.
        if (latest && removed.has(latest.id) && latest.from === chat.lastFrom && chat.lastAt?.isEqual(latest.createdAt)) {
          // lastFrom нельзя переписать на чужой UID: не приписываем чужой текст удалённому автору.
          tx.update(roomRef, { lastText: previous?.from === latest.from ? summary(previous) : T('Сообщение удалено') });
        }
      });
      if (!stillHere()) return;
      if (historyWindow) historyWindow = historyWindow.filter(m => !removed.has(m.id));
      if (state) {
        for (const id of removed) state.ids.delete(id);
        if (!state.ids.size) messageSelection = null;
      }
      drawMessageSelection();
      if (historyWindow) drawMsgs();
      if (removed.has(editingMsg)) stopMsgEdit();
    } catch (e) { if (stillHere()) fail(e); }
    finally { confirmingMessageDelete = false; drawMessageSelection(); }
  }

  /* ---------- Модерация ---------- */

  // Роли и ограничения людей: uid -> { mod, ban: { until, reason } | null }. Читать их может любой.
  const roles = new Map();
  async function loadRoles(uids, fresh = false) {
    const need = [...new Set(uids)].filter(u => u && (fresh || !roles.has(u)));
    await Promise.all(need.map(async uid => {
      const [m, b, a] = await Promise.all([F().getDoc(ref('mods', uid)), F().getDoc(ref('bans', uid)), F().getDoc(ref('authors', uid))].map(x => x.catch(() => null)));
      roles.set(uid, { mod: !!m?.exists(), ban: b?.exists() ? b.data() : null, admin: !!a?.exists() });
    }));
  }
  const isModUid = uid => !!roles.get(uid)?.mod;
  // Админа видно по authors/<uid>: этот документ при входе пишет только админ (сам список админов закрыт).
  const isAdminUid = uid => !!roles.get(uid)?.admin;
  // Действующее ограничение: until — мс до конца отстранения, null — бан навсегда. Истёкшее не считается.
  const banOf = uid => {
    const b = roles.get(uid)?.ban;
    if (!b) return null;
    const until = b.until ? ms(b.until) : null;
    return until === null || until > Date.now() ? { until, reason: b.reason || '' } : null;
  };
  const banText = b => (b.until === null ? T('Бан навсегда') : T('Отстранение до {date}', { date: new Date(b.until).toLocaleString(ctx.lang === 'en' ? 'en-GB' : 'ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }));
  const roleTags = uid => `${isAdminUid(uid) ? ` <span class="r-tag admin">${T('Админ')}</span>` : isModUid(uid) ? ` <span class="r-tag mod">${T('Модератор')}</span>` : ''}${banOf(uid) ? ` <span class="r-tag ban" title="${esc(banOf(uid).reason)}">${esc(banText(banOf(uid)))}</span>` : ''}`;

  // Меню модерации на чужом профиле: модератор и админ ограничивают, назначать модераторов может только админ.
  const canRestrict = uid => ctx.isStaff && uid !== me() && !isAdminUid(uid) && (ctx.isAdmin || !isModUid(uid));

  function modMenu(uid) {
    if (!ctx.isStaff || uid === me()) return '';
    // Другого админа не ограничивают и не назначают модератором, но Prime ему выдать можно.
    if (isAdminUid(uid) && !ctx.isAdmin) return '';
    if (!canRestrict(uid) && !ctx.isAdmin) return '';
    return `
      <details class="r-menu">
        <summary class="r-pill ghost" aria-label="${T('Модерация')}" title="${T('Модерация')}"><span class="r-mod-label">${T('Модерация')}</span><span class="r-mod-icon">${ICON.dots}</span></summary>
        <div class="r-menu-list">
          ${!canRestrict(uid) ? '' : banOf(uid) ? `<button type="button" data-s-unrestrict="${esc(uid)}">${T('Снять ограничение')}</button>` : `<button type="button" class="r-menu-danger" data-s-restrict="${esc(uid)}">${T('Отстранить или забанить…')}</button>`}
          ${ctx.isAdmin && !isAdminUid(uid) ? `<button type="button" data-s-mod="${esc(uid)}">${T(isModUid(uid) ? 'Снять модератора' : 'Сделать модератором')}</button>` : ''}
          ${ctx.isAdmin && people.get(uid) ? `<button type="button" data-s-prem="${esc(uid)}">${T(premOf(uid) ? 'Prime: продлить или забрать…' : 'Выдать Prime…')}</button>` : ''}
        </div>
      </details>`;
  }

  // Действия над человеком окном, а не выпадающим меню: в таблице админки меню обрезала бы рамка прокрутки.
  function modChooser(uid) {
    const acts = [
      ...(!canRestrict(uid) ? [] : banOf(uid) ? [['Снять ограничение', () => unrestrict(uid)]] : [['Отстранить или забанить…', () => restrict(uid)]]),
      ...(ctx.isAdmin && handle(uid) ? [[isModUid(uid) ? 'Снять модератора' : 'Сделать модератором', () => toggleMod(uid)]] : []),
      ...(ctx.isAdmin && people.get(uid) ? [[premOf(uid) ? 'Prime: продлить или забрать…' : 'Выдать Prime…', () => premiumChooser(uid)]] : []),
    ];
    const dlg = document.createElement('dialog');
    dlg.className = 'r-crop r-ask';
    dlg.innerHTML = `
      <form method="dialog" class="r-crop-box">
        <h2>${T('Модерация')}: ${userLabel(uid)}</h2>
        <div class="mod-acts">${acts.map(([label], n) => `<button type="button" class="btn" data-n="${n}">${T(label)}</button>`).join('')}</div>
        <div class="r-crop-bar"><button class="btn" formnovalidate>${T('Отмена')}</button></div>
      </form>`;
    dlg.addEventListener('click', e => {
      const b = e.target.closest('[data-n]');
      if (!b) return;
      dlg.close();
      acts[+b.dataset.n][1]();
    });
    dlg.addEventListener('close', () => dlg.remove());
    document.getElementById('view').append(dlg);
    dlg.showModal();
  }

  // Поля ограничения: отстранить на N минут/часов/дней или забанить навсегда. toggle — галочка «ограничить автора»
  // в окне удаления: поля появляются, только когда её отметили.
  const UNITS = [['m', 'минут', 6e4], ['h', 'часов', 36e5], ['d', 'дней', 864e5]];
  const restrictFields = (uid, toggle) => `
    ${toggle ? `<label class="mod-check"><input type="checkbox" name="on"><span>${T('Ограничить автора: {who}', { who: userLabel(uid) })}</span></label>` : ''}
    <div class="mod-fields"${toggle ? ' hidden' : ''}>
      ${toggle ? '' : `<p class="empty">${T('Пока ограничение действует, человек может только читать: не пишет посты, комментарии и сообщения, не ставит лайки и не подписывается.')}</p>`}
      <label class="field">${T('Что сделать')}<select name="kind"><option value="temp">${T('Отстранить на время')}</option><option value="ban">${T('Забанить навсегда')}</option></select></label>
      <div class="field mod-term"><span>${T('Срок')}</span>
        <span class="mod-term-row">
          <input type="number" name="n" min="1" max="999" value="1" inputmode="numeric" aria-label="${T('Сколько')}">
          <select name="unit" aria-label="${T('Единица')}">${UNITS.map(([id, label]) => `<option value="${id}"${id === 'h' ? ' selected' : ''}>${T(label)}</option>`).join('')}</select>
        </span>
      </div>
      <label class="field">${T('Причина')}<input name="reason" maxlength="300" autocomplete="off" placeholder="${T('Её увидит человек')}"></label>
    </div>`;

  function wireRestrict(dlg) {
    const f = dlg.querySelector('form').elements;
    const sync = () => {
      dlg.querySelector('.mod-fields').hidden = f.on ? !f.on.checked : false;
      dlg.querySelector('.mod-term').hidden = f.kind.value === 'ban';
    };
    dlg.addEventListener('change', sync);
    sync();
  }

  // { until: мс | null (навсегда), reason } или null, если ограничивать не нужно.
  function readRestrict(f) {
    if (f.on && !f.on.checked) return null;
    const reason = f.reason.value.trim().slice(0, 300);
    if (f.kind.value === 'ban') return { until: null, reason };
    const n = Math.min(999, Math.max(1, parseInt(f.n.value, 10) || 1));
    return { until: Date.now() + n * UNITS.find(u => u[0] === f.unit.value)[2], reason };
  }

  // Общее окно: подтверждение (удаление или ограничение) и, если можно, поля ограничения.
  function modDialog({ title, text = '', ok, uid, toggle }) {
    return new Promise(resolve => {
      const dlg = document.createElement('dialog');
      dlg.className = 'r-crop r-ask';
      dlg.innerHTML = `
        <form method="dialog" class="r-crop-box">
          <h2></h2>
          ${text ? '<p class="empty"></p>' : ''}
          ${uid ? restrictFields(uid, toggle) : ''}
          <div class="r-crop-bar">
            <button type="button" class="btn" data-ask-cancel>${T('Отмена')}</button>
            <button class="btn danger" value="yes">${T(ok)}</button>
          </div>
        </form>`;
      dlg.querySelector('h2').textContent = title;
      if (text) dlg.querySelector('p.empty').textContent = text;
      if (uid) wireRestrict(dlg);
      dlg.querySelector('[data-ask-cancel]').addEventListener('click', () => dlg.close());
      dlg.addEventListener('close', () => {
        resolve(dlg.returnValue === 'yes' ? { restrict: uid ? readRestrict(dlg.querySelector('form').elements) : null } : null);
        dlg.remove();
      });
      document.getElementById('view').append(dlg);
      dlg.showModal();
    });
  }

  async function applyRestrict(uid, r) {
    const data = { until: r.until === null ? null : F().Timestamp.fromMillis(r.until), reason: r.reason, by: me(), at: F().serverTimestamp() };
    await F().setDoc(ref('bans', uid), data);
    roles.set(uid, { ...roles.get(uid), ban: data });
  }

  async function restrict(uid) {
    const answer = await modDialog({ title: T('Ограничить {who}', { who: userLabel(uid) }), ok: 'Ограничить', uid, toggle: false });
    if (!answer?.restrict) return;
    try {
      await applyRestrict(uid, answer.restrict);
      ctx.toast(T('Ограничение поставлено.'));
      ctx.render();
    } catch (e) { fail(e); }
  }

  // Удаление чужого поста или комментария: модератору сразу предлагаем ограничить автора, как в Telegram.
  // true — удалять; ограничение, если выбрано, ставится тут же.
  async function confirmDelete(title, author) {
    const offer = author && author !== me() && canRestrict(author);
    if (offer) await loadRoles([author]);
    const answer = await modDialog({ title, ok: 'Удалить', uid: offer && canRestrict(author) ? author : null, toggle: true });
    if (!answer) return false;
    if (answer.restrict) {
      try {
        await applyRestrict(author, answer.restrict);
        ctx.toast(T('Удалено, автор ограничен.'));
      } catch (e) { fail(e); }
    }
    return true;
  }

  async function unrestrict(uid) {
    if (!await askDialog(T, { title: T('Снять ограничение с {who}?', { who: userLabel(uid) }), ok: 'Снять' })) return;
    try {
      await F().deleteDoc(ref('bans', uid));
      roles.set(uid, { ...roles.get(uid), ban: null });
      ctx.toast(T('Ограничение снято.'));
      ctx.render();
    } catch (e) { fail(e); }
  }

  // Админ выдаёт Prime на месяц, год или навсегда. Человеку приходит уведомление, сайт показывает ему плашку.
  const PREM_TERMS = [['month', 'На месяц', 30 * 864e5], ['year', 'На год', 365 * 864e5], ['forever', 'Навсегда', 0]];
  function premiumChooser(uid) {
    const cur = premOf(uid);
    const dlg = document.createElement('dialog');
    dlg.className = 'r-crop r-ask';
    dlg.innerHTML = `
      <form method="dialog" class="r-crop-box">
        <h2>${T('Prime для {who}', { who: userLabel(uid) })}</h2>
        ${cur ? `<p class="empty">${cur.until ? T('Сейчас: до {date}', { date: day(cur.until) }) : T('Сейчас: навсегда')}</p>` : ''}
        <div class="mod-acts">
          ${PREM_TERMS.map(([id, label]) => `<button type="button" class="btn" data-term="${id}">${T(label)}</button>`).join('')}
          ${cur ? `<button type="button" class="btn danger" data-term="off">${T('Забрать Prime')}</button>` : ''}
        </div>
        <div class="r-crop-bar"><button class="btn" formnovalidate>${T('Отмена')}</button></div>
      </form>`;
    dlg.addEventListener('click', e => {
      const b = e.target.closest('[data-term]');
      if (!b) return;
      dlg.close();
      setPremium(uid, b.dataset.term).catch(fail);
    });
    dlg.addEventListener('close', () => dlg.remove());
    document.getElementById('view').append(dlg);
    dlg.showModal();
  }

  async function setPremium(uid, term) {
    const t = PREM_TERMS.find(([id]) => id === term);
    // Продление считаем от конца действующего срока, а не от сегодня.
    const from = Math.max(Date.now(), premOf(uid)?.until || 0);
    const value = !t ? F().deleteField() : { until: t[2] ? F().Timestamp.fromMillis(from + t[2]) : null, by: me(), at: F().serverTimestamp() };
    await F().updateDoc(ref('profiles', uid), { premium: value });
    const d = await F().getDoc(ref('profiles', uid));
    remember(uid, d.exists() ? d.data() : null);
    if (t && uid !== me()) ctx.notify('premium', '', uid, '', term);
    ctx.toast(T(t ? 'Prime выдан.' : 'Prime забран.'));
    ctx.render();
  }

  async function reloadMe() {
    const d = await F().getDoc(ref('profiles', me()));
    if (!d.exists()) return;
    pub = d.data();
    remember(me(), pub);
    if (ctx.route().name === 'account') ctx.render();
  }

  // Админам Prime навсегда: при входе админ сам ставит его себе, если ещё нет.
  async function ensureAdminPremium() {
    if (!pub || pub.premium?.until === null) return;
    await F().updateDoc(ref('profiles', me()), { premium: { until: null, by: me(), at: F().serverTimestamp() } });
    pub = { ...pub, premium: { until: null } };
    remember(me(), pub);
  }

  async function toggleMod(uid) {
    const on = !isModUid(uid);
    if (!await askDialog(T, { title: T(on ? 'Сделать {who} модератором?' : 'Снять модератора с {who}?', { who: userLabel(uid) }), text: on ? T('Модератор сможет отстранять и банить людей, удалять посты и комментарии. В админку он не попадёт.') : '', ok: on ? 'Назначить' : 'Снять' })) return;
    try {
      if (on) await F().setDoc(ref('mods', uid), { by: me(), at: F().serverTimestamp() });
      else await F().deleteDoc(ref('mods', uid));
      roles.set(uid, { ...roles.get(uid), mod: on });
      ctx.render();
    } catch (e) { fail(e); }
  }

  /* ---------- Приватность ---------- */

  const writeBtn = (uid, p, wide = '') => (allows(uid, 'dm')
    ? `<a class="r-pill ghost${wide}" href="#chat/${esc(p.username)}">${ICON.chat}<span>${T('Написать')}</span></a>`
    : `<span class="r-pill ghost${wide} off" title="${T('Этот человек не принимает сообщения от вас.')}" aria-disabled="true">${ICON.chat}<span>${T('Написать')}</span></span>`);

  // Кто может писать мне (dm) и добавлять в группы (groups): все, только взаимные подписки или никто.
  // Запрет писать проверяют правила базы. Список участников группы правила перебрать не умеют,
  // поэтому запрет на группы проверяет сайт того, кто добавляет.
  const PRIVACY = [['all', 'Все'], ['mutual', 'Только взаимные подписки'], ['none', 'Никто']];
  const allows = (uid, field) => {
    const v = people.get(uid)?.[field] || 'all';
    return v === 'all' || (v === 'mutual' && isMutual(uid));
  };

  function privacyFields() {
    if (!pub) return '';
    const select = (field, label) => `
      <label class="field">${T(label)}
        <select data-s-privacy="${field}">${PRIVACY.map(([v, l]) => `<option value="${v}"${(pub[field] || 'all') === v ? ' selected' : ''}>${T(l)}</option>`).join('')}</select>
      </label>`;
    return `
      <section class="edit-card">
        <div class="edit-title"><h2>${T('Приватность')}</h2><p>${T('Сохраняется сразу.')}</p></div>
        <div class="edit-fields">
          ${select('dm', 'Кто может мне писать')}
          ${select('groups', 'Кто может добавлять меня в группы')}
          <label class="field">${T('Кто видит мой день рождения')}
            <select data-s-bday>
              <option value="all"${pub.birthday ? ' selected' : ''}>${T('Все')}</option>
              <option value="none"${pub.birthday ? '' : ' selected'}>${T('Только я')}</option>
            </select>
            <small class="r-hint">${T('Другим видно только число и месяц, без года.')}</small>
          </label>
        </div>
      </section>`;
  }

  // Яйца Prime в редактировании профиля: сохраняется сразу, как приватность.
  const FRAME_NAMES = { shell: 'Скорлупа', win95: 'Windows 95', aero: 'Frutiger Aero', glass: 'Liquid Glass', terminal: 'Терминал', y2k: 'Y2K', neon: 'Неон', pixel: 'Пиксели', town: 'Цветок' };
  const BUY = [['month', 99, 'на месяц'], ['year', 790, 'на год'], ['y3', 1990, 'на 3 года']];
  const STATUS_EMOJI = ['🥚', '🐣', '🍳', '🔥', '✨', '💯', '🚀', '🎧', '🎬', '💻', '🎮', '😴', '🤒', '🏖️', '❤️', '👑'];
  function premiumFields() {
    // Раздел есть у всех. Без Prime настройки видно, но они заблокированы, а сверху плашка с покупкой.
    const prem = premOf(me());
    if (!pub && prem) return '';
    const head = `<div class="edit-title"><h2>${T('Яйца Prime')}</h2><p>${prem ? (prem.until ? T('Действует до {date}. Сохраняется сразу.', { date: day(prem.until) }) : T('Навсегда. Сохраняется сразу.')) : T('Цвет ника, рамка аватарки и статус рядом с именем.')}</p></div>`;
    // Купить или продлить: оплата через ЮKassa, прем ставит сервер после оплаты. Навсегда — продлевать нечего.
    // Рубли и звёзды — две одинаковые карточки друг под другом, на всю ширину раздела.
    const buy = prem && !prem.until ? '' : `
      <div class="prem-pay">
        <section class="prem-stars">
          <div class="prem-stars-head"><span><b>${T('Картой или СБП')}</b><small>${T(prem ? 'Новый срок добавится к текущему. Оплата картой или через СБП в ЮKassa.' : 'Оплата картой или через СБП в ЮKassa. Prime включится сразу после оплаты.')}</small></span></div>
          <div class="prem-buy">
            ${BUY.map(([id, rub, label]) => `<button type="button" class="prem-plan${id === 'year' ? ' best' : ''}" data-prem-buy="${id}"><b>${rub} ₽</b><small>${T(label)}</small>${id === 'year' ? `<span>${T('выгодно')}</span>` : ''}</button>`).join('')}
          </div>
        </section>
        ${ctx.starsRow()}
      </div>`;
    const lock = prem ? '' : `
      <div class="prem-lock">
        <div class="prem-lock-head"><b>${T('Всё это — с Prime')}</b><small>${T('Цвет ника, статус, рамки аватарки и стили профиля. Ниже можно посмотреть, а после оплаты всё сразу включится.')}</small></div>
        ${buy}
      </div>`;
    if (!pub) return `<section class="edit-card prem-card locked">${head}${lock}</section>`;
    const cur = (k) => (prem && pub[k]) || '';
    const status = cur('status');
    return `
      <section class="edit-card prem-card${prem ? '' : ' locked'}" id="prem-card">
        ${head}${lock}
        <div class="edit-fields"${prem ? '' : ' inert'}>
          <div class="prem-col">
          <div class="field"><span>${T('Цвет ника')}</span>
            <div class="prem-row" role="group" aria-label="${T('Цвет ника')}">
              <button type="button" class="prem-sw none" data-s-pset="nameColor" data-v="" aria-pressed="${!cur('nameColor')}" title="${T('Обычный')}"></button>
              ${NAME_COLORS.map(([id, c]) => `<button type="button" class="prem-sw n-${id}" data-s-pset="nameColor" data-v="${id}" aria-pressed="${cur('nameColor') === id}" style="${c ? `--sw:${c}` : ''}" title="${id}"></button>`).join('')}
              <label class="prem-sw custom${HEX.test(cur('nameColor')) ? ' on' : ''}" title="${T('Свой цвет')}" style="${HEX.test(cur('nameColor')) ? `--sw:${cur('nameColor')}` : ''}" aria-pressed="${HEX.test(cur('nameColor'))}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 7 3 3"/><path d="M5 19l1.5-.5L17 8a2.1 2.1 0 0 0-3-3L3.5 15.5 3 17z"/><path d="m16 4 4 4"/></svg><input type="color" data-s-pcolor value="${HEX.test(cur('nameColor')) ? cur('nameColor') : '#ff8a5b'}" aria-label="${T('Свой цвет')}">
              </label>
            </div>
          </div>
          <div class="field"><span>${T('Статус')}</span>
            <div class="prem-row status" role="group" aria-label="${T('Статус')}">
              <button type="button" class="prem-st" data-s-pset="status" data-v="" aria-pressed="${!status}" title="${T('Без статуса')}">✕</button>
              ${STATUS_EMOJI.map(x => `<button type="button" class="prem-st" data-s-pset="status" data-v="${x}" aria-pressed="${status === x}">${x}</button>`).join('')}
              ${STICKERS.map(x => `<button type="button" class="prem-st" data-s-pset="status" data-v="${x}" aria-pressed="${status === x}"><img src="${stickerSrc(x)}" alt="" loading="lazy"></button>`).join('')}
            </div>
            <label class="prem-own">${T('Или своё эмодзи')}<input data-s-pown maxlength="24" value="${!stickerSrc(status) ? esc(status) : ''}" placeholder="🥚"></label>
          </div>
          <div class="field"><span>${T('Рамка аватарки')}</span>
            <div class="prem-row frames" role="group" aria-label="${T('Рамка аватарки')}">
              <button type="button" class="prem-fr" data-s-pset="frame" data-v="" aria-pressed="${!cur('frame')}"><span class="r-ava" style="--s:44px;--c:${color(me())}">${photoOf(me()) ? `<img src="${photoOf(me())}" alt="">` : ''}</span><small>${T('Без рамки')}</small></button>
              ${FRAMES.map(f => `<button type="button" class="prem-fr" data-s-pset="frame" data-v="${f}" aria-pressed="${cur('frame') === f}"><span class="r-ava f-${f}" style="--s:44px;--c:${color(me())}">${photoOf(me()) ? `<img src="${photoOf(me())}" alt="">` : ''}</span><small>${T(FRAME_NAMES[f])}</small></button>`).join('')}
            </div>
          </div>
          <p class="prem-preview">${T('Так видят другие:')} ${ava(me(), 28)} <b>${nm(me())}</b></p>
          </div>
          <div class="prem-col">
          <div class="field"><span>${T('Стиль профиля')}</span>
            <div class="prem-skins" role="group" aria-label="${T('Стиль профиля')}">
              <button type="button" class="prem-skin" data-s-pset="skin" data-v="" aria-pressed="${!cur('skin')}"><span class="prem-skin-prev none">✕</span><small>${T('Без стиля')}</small></button>
              ${SKINS.map(([id, label]) => `<button type="button" class="prem-skin" data-s-pset="skin" data-v="${id}" aria-pressed="${cur('skin') === id}"><span class="prem-skin-prev" data-skin="${id}"><b>Aa</b></span><small>${T(label)}</small></button>`).join('')}
            </div>
            <p class="r-hint">${T(cur('skin') ? 'Вся страница профиля в этом стиле. Чтобы вернуть свою тему с узором, выберите «Без стиля».' : 'Вся страница вашего профиля в выбранном стиле, с анимациями. Стиль заменяет тему профиля.')}</p>
          </div>
            ${cur('skin') === 'glass' ? `
          <div class="field"><span>${T('Цвет стиля')}</span>
            <div class="prem-row" role="group" aria-label="${T('Цвет страницы профиля')}">
              <button type="button" class="prem-sw none" data-s-pset="theme" data-v="" aria-pressed="${!cur('theme')}" title="${T('Без темы')}"></button>
              ${THEME_COLORS.map(c => `<button type="button" class="prem-sw" data-s-pset="theme" data-v="${c}" aria-pressed="${cur('theme') === c}" style="--sw:${c}"></button>`).join('')}
              <label class="prem-sw custom${HEX.test(cur('theme')) && !THEME_COLORS.includes(cur('theme')) ? ' on' : ''}" title="${T('Свой цвет')}" style="${HEX.test(cur('theme')) ? `--sw:${cur('theme')}` : ''}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 7 3 3"/><path d="M5 19l1.5-.5L17 8a2.1 2.1 0 0 0-3-3L3.5 15.5 3 17z"/><path d="m16 4 4 4"/></svg><input type="color" data-s-ptheme value="${HEX.test(cur('theme')) ? cur('theme') : '#7a3b52'}" aria-label="${T('Свой цвет')}">
              </label>
            </div>
            <p class="r-hint">${T('Liquid Glass переливается оттенками этого цвета.')}</p>
          </div>
` : cur('skin') ? '' : `
          <div class="field"><span>${T('Тема профиля')}</span>
            <div class="prem-row" role="group" aria-label="${T('Цвет страницы профиля')}">
              <button type="button" class="prem-sw none" data-s-pset="theme" data-v="" aria-pressed="${!cur('theme')}" title="${T('Без темы')}"></button>
              ${THEME_COLORS.map(c => `<button type="button" class="prem-sw" data-s-pset="theme" data-v="${c}" aria-pressed="${cur('theme') === c}" style="--sw:${c}"></button>`).join('')}
              <label class="prem-sw custom${HEX.test(cur('theme')) && !THEME_COLORS.includes(cur('theme')) ? ' on' : ''}" title="${T('Свой цвет')}" style="${HEX.test(cur('theme')) ? `--sw:${cur('theme')}` : ''}">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m14 7 3 3"/><path d="M5 19l1.5-.5L17 8a2.1 2.1 0 0 0-3-3L3.5 15.5 3 17z"/><path d="m16 4 4 4"/></svg><input type="color" data-s-ptheme value="${HEX.test(cur('theme')) ? cur('theme') : '#7a3b52'}" aria-label="${T('Свой цвет')}">
              </label>
            </div>
            <div class="prem-row pattern" role="group" aria-label="${T('Узор')}">
              <button type="button" class="prem-st" data-s-pset="pattern" data-v="" aria-pressed="${!cur('pattern')}" title="${T('Без узора')}">✕</button>
              ${THEME_ICONS.map(x => `<button type="button" class="prem-st" data-s-pset="pattern" data-v="${x}" aria-pressed="${cur('pattern') === x}">${x}</button>`).join('')}
            </div>
            <label class="prem-own">${T('Или своё эмодзи для узора')}<input data-s-ppat maxlength="16" value="${THEME_ICONS.includes(cur('pattern')) ? '' : esc(cur('pattern'))}" placeholder="🦇"></label>
            ${cur('theme') ? `<div class="prem-theme-prev">${themeLayer(me())}${themeDots(me(), true)}<span>${ava(me(), 40)}<b>${nm(me())}</b></span></div>` : `<p class="r-hint">${T('Выберите цвет — страница вашего профиля окрасится в него.')}</p>`}
                    </div>
`}
          </div>
          <div class="field"><span>${T('Песня профиля')}</span><a class="link" href="#u/${esc(pub.username)}">${T('Настроить в обзоре профиля')}</a></div>
          ${prem && buy ? `<div class="field prem-pay-field"><span>${T('Продлить')}</span>${buy}</div>` : ''}
        </div>
      </section>`;
  }

  async function setPremiumLook(field, value) {
    if (!pub || !premOf(me()) || !['nameColor', 'frame', 'status', 'theme', 'pattern', 'skin'].includes(field)) return;
    value = String(value).trim().slice(0, field === 'pattern' ? 16 : 24);
    try {
      await F().updateDoc(ref('profiles', me()), { [field]: value || F().deleteField() });
      pub = { ...pub, [field]: value };
      if (!value) delete pub[field];
      remember(me(), pub);
      const card = document.getElementById('prem-card');
      if (card) card.outerHTML = premiumFields();
      ctx.drawRail();
    } catch (e) { fail(e); }
  }

  async function setPrivacy(field, value) {
    if (!pub || !PRIVACY.some(([v]) => v === value)) return;
    try {
      await F().updateDoc(ref('profiles', me()), { [field]: value });
      pub[field] = value;
      remember(me(), pub);
      ctx.toast(T('Настройки приватности сохранены.'));
    } catch (e) { fail(e); }
  }

  // День рождения открыт всем — в публичном профиле лежит ММ-ДД (без года). Скрыт — поля там нет.
  // Сама дата живёт в приватном users/<uid>, её даёт app.js (ctx.birthday).
  const monthDay = d => /(\d{2}-\d{2})$/.exec(d || '')?.[1] || '';

  async function setBirthdayPublic(select) {
    if (!pub) return;
    const md = monthDay(ctx.birthday);
    if (select.value === 'all' && !md) {
      select.value = 'none';
      ctx.toast(T('Сначала укажите день рождения в «Основном» и сохраните.'));
      return;
    }
    try {
      await F().updateDoc(ref('profiles', me()), { birthday: select.value === 'all' ? md : F().deleteField() });
      if (select.value === 'all') pub.birthday = md;
      else delete pub.birthday;
      remember(me(), pub);
      ctx.toast(T('Настройки приватности сохранены.'));
    } catch (e) { fail(e); }
  }

  // Поменяли дату в профиле: если она открыта всем, обновляем и публичную копию.
  async function syncBirthday(date) {
    if (!pub?.birthday) return;
    const md = monthDay(date);
    await F().updateDoc(ref('profiles', me()), { birthday: md || F().deleteField() });
    if (md) pub.birthday = md;
    else delete pub.birthday;
    remember(me(), pub);
  }

  // У кого из взаимных подписок день рождения в этот ММ-ДД. Видна только открытая дата (profiles.birthday).
  async function mutualBirthdays(md) {
    const uids = [...following].filter(isMutual);
    await loadPeople(uids);
    return uids.filter(uid => people.get(uid)?.birthday === md).map(uid => ({ uid, name: shownName(uid) }));
  }

  // Строка в профиле: «🎂 10 ноября» или «Сегодня день рождения!».
  function birthdayLine(p) {
    const m = /^(\d{2})-(\d{2})$/.exec(p?.birthday || '');
    if (!m) return '';
    const now = new Date();
    const today = now.getMonth() + 1 === +m[1] && now.getDate() === +m[2];
    const date = new Date(2000, +m[1] - 1, +m[2]).toLocaleDateString(ctx.lang === 'en' ? 'en-US' : 'ru-RU', { day: 'numeric', month: 'long' });
    return `<p class="r-sub r-bday">🎂 ${today ? T('Сегодня день рождения!') : T('День рождения: {date}', { date })}</p>`;
  }

  // Перед созданием группы и добавлением людей: все ли разрешают добавлять себя.
  async function checkGroupPeople(uids) {
    await loadPeople(uids);
    const banned = uids.filter(uid => uid !== me() && !allows(uid, 'groups'));
    if (!banned.length) return true;
    ctx.toast(T('{who}: не разрешает добавлять себя в группы.', { who: banned.map(userLabel).join(', ') }));
    return false;
  }

  /* ---------- Аккаунт: @имя и «о себе» ---------- */

  const accountFields = () => `
    <label class="field">${T('Имя пользователя')}
      <span class="r-at"><span aria-hidden="true">@</span><input name="username" maxlength="20" pattern="[A-Za-z0-9_]{1,20}" autocomplete="username"
        value="${esc(pub?.username || '')}" ${pub ? 'required' : ''} title="${T('1–20 символов: латиница, цифры и _')}"></span>
      <small class="r-hint">${T('1–20 символов: латиница, цифры и _. По нему вас находят и упоминают.')}</small>
    </label>
    <label class="field wide">${T('О себе')}<textarea name="bio" rows="4" maxlength="300">${esc(pub?.bio || '')}</textarea></label>`;

  const netRow = (url = '') => `
    <div class="net-row">
      <img src="${netIcon(url)}" alt="" width="20" height="20">
      <input name="net" inputmode="url" autocomplete="off" aria-label="${T('Ссылка на соцсеть')}" placeholder="${T('Вставьте ссылку на свою страницу')}" value="${esc(url)}">
      <button type="button" class="net-del" data-net-del aria-label="${T('Убрать ссылку')}">×</button>
    </div>`;

  function netFields() {
    const saved = NETS.map(([id]) => pub?.links?.[id]).filter(Boolean);
    return `
      <section class="edit-card">
        <div class="edit-title"><h2>${T('Соцсети')}</h2><p>${T('Значки появятся в вашем профиле.')}</p></div>
        <div class="net-list">
          <div class="net-rows">${(saved.length ? saved : ['']).map(netRow).join('')}</div>
          <button type="button" class="r-pill ghost net-add" data-net-add ${saved.length >= NETS.length ? 'hidden' : ''}>${ICON.plus}<span>${T('Добавить соцсеть')}</span></button>
          <small class="r-hint">${T('Поддерживаются: {list}', { list: NETS.map(n => n[1]).join(', ') })}</small>
        </div>
      </section>`;
  }

  function drawNetAdd() {
    view.querySelector('[data-net-add]').hidden = view.querySelectorAll('.net-row').length >= NETS.length;
  }

  // Шапка без @имени тоже видна, но загрузить свою можно только в готовый публичный профиль.
  const bannerField = () => `
    <div class="r-banner edit-hero" style="${pub ? bannerStyle(me()) : `--c:${color(me())}`}">
      ${pub ? `
        <div class="edit-hero-actions">
          ${pub.banner ? `<button type="button" class="glass" id="banner-remove">${T('Убрать шапку')}</button>` : ''}
          <label class="glass">${T('Загрузить шапку')}<input id="banner" class="sr" type="file" accept="image/*,.heic,.heif"></label>
        </div>` : ''}
    </div>`;

  function readLinks(form) {
    const links = {};
    for (const input of form.querySelectorAll('[name=net]')) {
      const raw = input.value.trim();
      if (!raw) continue;
      const net = netOf(raw);
      if (!net) throw Object.assign(new Error('bad link'), { code: 'link/invalid' });
      if (links[net[0]]) throw Object.assign(new Error('same network'), { code: 'link/duplicate' });
      links[net[0]] = cleanLink(net[2], raw);
    }
    return links;
  }

  const accountNote = () => (pub
    ? `<a class="btn" href="#u/${esc(pub.username)}">${T('Открыть мой профиль')}</a>`
    : `<p class="msg ok">${T('Выберите @имя: без него нельзя писать посты, комментарии и сообщения.')}</p>`);

  async function saveIdentity({ username, bio, name, photo, links }) {
    username = String(username || '').trim().replace(/^@/, '').toLowerCase();
    if (!username && !pub) return;
    if (!USERNAME_RE.test(username)) throw Object.assign(new Error('bad username'), { code: 'username/invalid' });
    if (username === 'everyone' || username === 'devs') throw Object.assign(new Error('reserved'), { code: 'username/taken' });
    const old = pub?.username;
    const batch = F().writeBatch(ctx.db);
    if (username !== old) {
      const taken = await F().getDoc(ref('usernames', username));
      if (taken.exists()) throw Object.assign(new Error('taken'), { code: 'username/taken' });
      batch.set(ref('usernames', username), { uid: me() });
      if (old) batch.delete(ref('usernames', old));
    }
    const data = { username, name: name.slice(0, 80), photo: photo.length <= 100000 ? photo : '', bio: String(bio || '').trim().slice(0, 300), links };
    // update заменяет links целиком, иначе убранная из формы ссылка осталась бы в базе.
    if (pub) batch.update(ref('profiles', me()), data);
    else batch.set(ref('profiles', me()), { ...data, createdAt: F().serverTimestamp() });
    await batch.commit();
    if (old && old !== username) nameToUid.delete(old);
    pub = { ...pub, ...data, createdAt: pub?.createdAt || { toMillis: () => Date.now() } };
    remember(me(), pub);
    ctx.drawRail();
  }

  async function updatePublic(data) {
    await F().updateDoc(ref('profiles', me()), data);
    pub = { ...pub, ...data };
    remember(me(), pub);
  }

  // Имя и фото в публичном профиле повторяют приватный users/<uid>. Ошибка здесь не мешает сохранить основное.
  const mirror = data => (pub ? updatePublic(data).catch(console.error) : null);

  // Соавторы пишутся как @имена, в базе лежат uid: так они переживут смену имени.
  async function uidsByNames(text) {
    const names = [...new Set(String(text).toLowerCase().match(/[a-z0-9_]+/g) || [])];
    const uids = await Promise.all(names.map(uidByName));
    if (uids.includes(null)) throw Object.assign(new Error('unknown'), { code: 'username/unknown' });
    return uids;
  }

  /* ---------- Вход и выход ---------- */

  async function onUser(u) {
    stopProfileSong();
    closeChatListPresence();
    closeRoomTasks();
    closeRoomLive();
    stopMsgs?.();
    stopMsgs = null;
    roomId = null;
    pub = null;
    markedSeen.clear();
    stopVotes?.();
    stopVotes = null;
    myVotes = new Map();
    const session = myVotes;
    following = new Set();
    followers = new Set();
    if (u) {
      const safe = p => p.catch(e => { console.error(e); return null; });
      const [p, , outs, ins] = await Promise.all([
        safe(F().getDoc(ref('profiles', u.uid))),
        safe(watchVotes(u.uid)),
        safe(F().getDocs(F().query(col('follows'), F().where('from', '==', u.uid)))),
        safe(F().getDocs(F().query(col('follows'), F().where('to', '==', u.uid)))),
      ]);
      if (session !== myVotes) return;
      if (p?.exists()) { pub = p.data(); remember(u.uid, pub); }
      outs?.forEach(d => following.add(d.data().to));
      ins?.forEach(d => followers.add(d.data().from));
    }
    watchChats();
    watchDrafts();
    watchScheduled();
    beat(true);
  }

  /* ---------- Маршруты и события ---------- */

  function route([name, a, b]) {
    const part = name === 'saved' ? a : b;
    const message = part?.startsWith('m.') && MSG_ID.test(part.slice(2)) ? part.slice(2) : '';
    if (name === 'feed') return { name: 'feed', sort: SORTS.some(s => s[0] === a) ? a : 'new', social: true };
    if (name === 'post' && a) return { name: 'post', id: a, focus: b || '', social: true };
    if (name === 'u' && a) return { name: 'u', handle: a.toLowerCase(), tab: PROFILE_TABS.some(t => t[0] === b) ? b || '' : '', social: true };
    if (name === 'uid' && a) return { name: 'uid', uid: a, social: true };
    if (name === 'submit') return { name: 'submit', appId: a === 'drafts' || a === 'draft' ? '' : a || '', drafts: a === 'drafts', draft: a === 'draft' ? b || '' : '', social: true };
    if (name === 'saved') return { name: 'chat', handle: '', saved: true, message, social: true };
    if (name === 'chat') return { name: 'chat', handle: (a || '').toLowerCase(), message, social: true };
    if (name === 'group' && a) return { name: 'chat', handle: '', group: a, task: message ? '' : b || '', message, social: true };
    // Чат с человеком без @имени (не выбрал имя или удалил профиль): по uid, иначе его не открыть и не отметить прочитанным.
    if (name === 'dm' && a) return { name: 'chat', handle: '', peer: a, task: message ? '' : b || '', message, social: true };
    return null;
  }

  function render(r) {
    if (r.name !== 'u') stopProfileSong();
    if (r.name !== 'feed') stopFeedPaging();
    if (r.name !== 'chat') { closeChatListPresence(); messageSelection = null; closeGroupPresence(); stopMsgs?.(); stopMsgs = null; roomId = null; roomMsgs = []; historyWindow = roomSearch = messageJump = null; pendingMsg = ''; closeRoomTasks(); }
    finishRecording(false);
    playing?.audio.pause();
    playing = null;
    if (r.name !== 'post') { thread = null; stopComments(); }
    if (r.name === 'feed') renderFeed(r.sort);
    else if (r.name === 'post') renderPost(r.id, r.focus);
    else if (r.name === 'u') renderProfile(r.handle, r.tab);
    else if (r.name === 'uid') renderUid(r.uid);
    else if (r.name === 'submit') renderSubmit(r.appId, r.drafts, r.draft);
    else if (r.name === 'chat') renderChat(r.handle, r.group, r.saved ? me() : r.peer, r.task, r.message);
  }

  view.addEventListener('click', e => {
    const row = messageSelection && e.target.closest('.r-msg[data-mid]');
    if (row) {
      e.preventDefault();
      toggleMessageSelection(row.dataset.mid);
      return;
    }
    if (e.target.closest('video')) return;
    const picture = viewable(e.target);
    if (picture) return openImage(picture);
    const t = e.target.closest('button, a, summary');
    if (!t) {
      // Клик по пустому месту карточки открывает пост, как на Reddit. Выделение текста не считается.
      const card = e.target.closest('.r-post[data-href]');
      if (card && !getSelection().toString()) location.hash = card.dataset.href.slice(1);
      return;
    }
    const d = t.dataset;
    if (d.sSongPlay !== undefined) playProfileSong(t);
    else if (d.sSongEdit !== undefined) editProfileSong();
    else if (d.sSongCancel !== undefined) t.closest('dialog')?.close();
    else if (d.sSongRemove !== undefined) { t.closest('dialog')?.close(); removeProfileSong(); }
    else if (d.playPostVideo) playPostVideo(t);
    else if (d.postVideoClear !== undefined) {
      const form = t.closest('form');
      if (form.dataset.postSaving !== undefined) return;
      form.postVideo = null;
      showVideoAttachment(form, '');
    }
    else if (d.vote) vote(t);
    else if (d.sFollow) toggleFollow(d.sFollow);
    else if (d.sShare !== undefined) {
      const url = `${location.origin}${location.pathname}${d.sShare}`;
      navigator.clipboard?.writeText(url).then(() => ctx.toast(T('Ссылка скопирована.')), () => ctx.toast(url));
    }
    else if (d.sReply) toggleReply(t);
    else if (d.sCollapse !== undefined) t.closest('.r-c').classList.toggle('collapsed');
    else if (d.sCancel !== undefined) {
      const form = t.closest('form');
      if (form.classList.contains('reply')) form.remove();
      else { form.reset(); clearAttach(form); document.activeElement.blur(); }
    }
    else if (d.sCancelEdit !== undefined) drawPost(true);
    else if (d.sDelDraft) {
      askDialog(T, { title: T('Удалить черновик?'), text: T('Его нельзя будет вернуть.'), ok: 'Удалить', danger: true })
        .then(yes => { if (yes) putPostDraft(d.sDelDraft, null); });
    }
    else if (d.sEditPost !== undefined) {
      t.closest('details').open = false;
      startPostEdit().catch(fail);
    }
    else if (d.sEditComment) {
      const c = thread.comments.find(x => x.id === d.sEditComment);
      t.closest('.r-c-content').querySelector('.r-c-body').innerHTML = editForm('comment', c.id, c.body, !!(c.image || c.sticker));
    }
    else if (d.sDelComment) deleteComment(d.sDelComment);
    else if (d.sDelCard) deleteProfileComment(d.sDelCard);
    else if (d.sticker) sendSticker(t);
    else if (d.recStart !== undefined) startRecording(t.closest('form'));
    else if (d.recCancel !== undefined) finishRecording(false);
    else if (d.voice) toggleVoice(t);
    else if (d.sRestrict) { t.closest('details')?.removeAttribute('open'); restrict(d.sRestrict); }
    else if (d.sUnrestrict) { t.closest('details')?.removeAttribute('open'); unrestrict(d.sUnrestrict); }
    else if (d.sMod) { t.closest('details')?.removeAttribute('open'); toggleMod(d.sMod); }
    else if (d.sPset) setPremiumLook(d.sPset, d.v);
    else if (d.sPrem) { t.closest('details')?.removeAttribute('open'); premiumChooser(d.sPrem); }
    else if (d.sChatUnread !== undefined) {
      chatUnreadOnly = !chatUnreadOnly;
      t.setAttribute('aria-pressed', String(chatUnreadOnly));
      drawChatList();
    }
    else if (d.sLater !== undefined) scheduleChat(t.closest('form'));
    else if (d.sLaterPost !== undefined) schedulePost(t.closest('form'));
    else if (d.sUnschedule) F().deleteDoc(ref('scheduled', d.sUnschedule)).then(() => ctx.toast(T('Отменено.'))).catch(fail);
    else if (d.sReact) openReactPicker(t, d.sReact);
    else if (d.sReactPick) react(d.mid, d.sReactPick);
    else if (d.sReactMore !== undefined) {
      const pick = t.closest('#react-pick');
      const eggs = pick.querySelector('.r-react-eggs');
      eggs.hidden = !eggs.hidden;
      placeChatMenu(pick, pick.menuAnchor, false);
    }
    else if (d.sMsgReply) { closePick(); startReply(d.sMsgReply); }
    else if (d.sMsgPin) { closePick(); toggleRoomPin(d.sMsgPin); }
    else if (d.sReplyCancel !== undefined) stopReply();
    else if (d.sGoto) gotoMsg(d.sGoto);
    else if (d.sRoomInfo !== undefined) openChatDetails();
    else if (d.sRoomSearch !== undefined) toggleRoomSearch();
    else if (d.sRoomSearchMore !== undefined) searchOlderRoom();
    else if (d.sRoomResult) { toggleRoomSearch(false); gotoMsg(d.sRoomResult); }
    else if (d.sRoomLatest !== undefined) showLatestMessages();
    else if (d.sMsgLink) {
      closePick();
      const link = messageLink(d.sMsgLink);
      if (link) navigator.clipboard?.writeText(link).then(() => ctx.toast(T('Ссылка скопирована.')), () => ctx.toast(T('Не получилось скопировать.')));
    }
    else if (d.sMsgCopy) {
      closePick();
      const m = visibleRoomMsgs().find(x => x.id === d.sMsgCopy);
      navigator.clipboard?.writeText(m?.text || '').then(() => ctx.toast(T('Текст скопирован.')), () => ctx.toast(T('Не получилось скопировать.')));
    }
    else if (d.sMsgTask) { closePick(); createTaskFromMessage(d.sMsgTask); }
    else if (d.sMsgSave) { closePick(); saveMessageText(d.sMsgSave); }
    else if (d.sMsgEdit) { closePick(); startMsgEdit(d.sMsgEdit); }
    else if (d.sMsgSelect) {
      closePick();
      toggleMessageSelection(d.sMsgSelect);
      document.getElementById(`msg-${d.sMsgSelect}`)?.querySelector('[data-s-msg-check]')?.focus({ preventScroll: true });
    }
    else if (d.sMsgForward && canForwardChatMessages()) { closePick(); openForwardPicker([d.sMsgForward]); }
    else if (d.sSelectionForward !== undefined && canForwardChatMessages()) openForwardPicker(selectedChatMessages().map(m => m.id));
    else if (d.sSelectionCopy !== undefined) copyMessageSelection();
    else if (d.sSelectionDelete !== undefined) deleteChatMessages(selectedChatMessages().map(m => m.id), messageSelection);
    else if (d.sSelectionCancel !== undefined) cancelMessageSelection();
    else if (d.sMsgDel) { closePick(); deleteChatMessages([d.sMsgDel]); }
    else if (d.sMsgCancel !== undefined) stopMsgEdit();
    else if (d.sGroupAdd !== undefined) addToGroup();
    else if (d.sGroupName !== undefined) renameGroup();
    else if (d.sGroupDelete !== undefined) deleteGroup();
    else if (d.sGroupLeave !== undefined) leaveGroup();
    else if (d.sMute !== undefined) toggleMute();
    else if (d.emoji) insertEmoji(t);
    else if (d.fmt) insertFormat(t);
    else if (d.chatUnstage !== undefined) {
      const form = t.closest('form');
      form.photos.splice(+d.chatUnstage, 1);
      drawStaged(form);
    }
    else if (d.attachClear !== undefined) {
      const item = t.closest('.attach-list > .attach-preview'); // в посте убираем одну из картинок
      if (item) item.remove();
      else clearAttach(t.closest('form'));
    }
    else if (d.galleryStep) {
      const track = t.closest('.r-gallery').querySelector('.r-gallery-track');
      track.scrollBy({ left: +d.galleryStep * track.clientWidth, behavior: 'smooth' });
    }
    else if (d.netAdd !== undefined) {
      view.querySelector('.net-rows').insertAdjacentHTML('beforeend', netRow());
      view.querySelector('.net-row:last-child input').focus();
      drawNetAdd();
    }
    else if (d.netDel !== undefined) {
      // Последнее поле не убираем, а очищаем: иначе негде будет добавить ссылку.
      if (view.querySelectorAll('.net-row').length > 1) t.closest('.net-row').remove();
      else {
        t.closest('.net-row').querySelector('input').value = '';
        t.closest('.net-row').querySelector('img').src = netIcon('');
      }
      drawNetAdd();
    }
    else if (d.sDelPost !== undefined) deletePost();
    else if (d.sBack !== undefined) { if (history.length > 1) history.back(); else location.hash = 'feed'; }
    else if (d.sJump !== undefined) {
      e.preventDefault();
      document.getElementById('r-comments')?.scrollIntoView({ behavior: 'smooth' });
    }
  });

  view.addEventListener('change', e => {
    if (e.target.matches('[data-s-song-art]')) {
      const file = e.target.files[0]; e.target.value = '';
      if (file) { e.target.closest('dialog')?.close(); void refreshProfileSongCover(file); }
      return;
    }
    if (e.target.matches('[data-s-song-file]')) {
      const file = e.target.files[0]; e.target.value = '';
      if (file) { e.target.closest('dialog')?.close(); void saveProfileSong(file); }
      return;
    }
    if (e.target.matches('.r-submit [name=tag]')) syncUpdateCheck(e.target.form);
    if (e.target.matches('[data-s-privacy]')) setPrivacy(e.target.dataset.sPrivacy, e.target.value);
    if (e.target.matches('[data-s-pown]')) setPremiumLook('status', e.target.value);
    if (e.target.matches('[data-s-pcolor]') && HEX.test(e.target.value)) setPremiumLook('nameColor', e.target.value.toLowerCase());
    if (e.target.matches('[data-s-ptheme]') && HEX.test(e.target.value)) setPremiumLook('theme', e.target.value.toLowerCase());
    if (e.target.matches('[data-s-ppat]')) setPremiumLook('pattern', e.target.value);
    if (e.target.matches('[data-s-bday]')) setBirthdayPublic(e.target);
    if (e.target.matches('[data-s-sort]')) { commentSort = e.target.value; drawPost(true); }
    if (e.target.matches('[data-attach]')) attach(e.target);
    if (e.target.matches('[data-post-video-file]')) selectPostVideo(e.target);
    if (e.target.matches('[data-chat-photo]')) sendChatPhoto(e.target);
    if (e.target.id === 'group-photo') setGroupPhoto(e.target);
  });

  // Ctrl+V и перетаскивание картинки в форму с кнопкой картинки (пост, комментарий, чат) — как выбор файла.
  // Не над формой — картинка уходит в первую такую форму на странице (новый пост, комментарий к посту, открытый чат).
  const PICK = '[data-attach], [data-chat-photo]';
  const isImage = f => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name);
  const pickInput = t => {
    const form = t?.closest('form');
    if (form) return form.querySelector(PICK);
    return t?.closest('input, textarea, [contenteditable]') ? null : view.querySelector(`form :is(${PICK})`);
  };
  async function takeImages(input, files) {
    if (input.matches('[data-attach]')) return attach(input, input.multiple ? files : files[0]);
    for (const f of files) await sendChatPhoto(input, f);
  }
  document.addEventListener('paste', e => {
    const input = pickInput(e.target instanceof Element ? e.target : null);
    const files = [...(e.clipboardData?.files || [])].filter(isImage);
    if (!input || !files.length) return;
    e.preventDefault();
    takeImages(input, files);
  });
  let dropForm = null;
  const markDrop = form => { dropForm?.classList.remove('dropping'); dropForm = form; form?.classList.add('dropping'); };
  document.addEventListener('dragover', e => {
    if (!e.dataTransfer?.types.includes('Files')) return;
    const input = pickInput(e.target.closest?.('form') || view);
    markDrop(input?.closest('form'));
    if (!input) return;
    e.preventDefault(); // иначе браузер откроет картинку вместо сайта
    e.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('dragleave', e => { if (!e.relatedTarget) markDrop(null); });
  document.addEventListener('drop', e => {
    const input = pickInput(e.target.closest?.('form') || view);
    markDrop(null);
    if (!input) return;
    e.preventDefault();
    const files = [...(e.dataTransfer?.files || [])].filter(isImage);
    if (files.length) takeImages(input, files);
  });

  view.addEventListener('input', e => {
    if (e.target.matches('.r-submit [name=title]')) view.querySelector('.r-counter').textContent = `${e.target.value.length}/300`;
    if (e.target.matches('[data-suggest], .r-chat-form textarea')) {
      if (e.isComposing) closeSuggest();
      else updateSuggest(e.target);
    }
    if (e.target.id === 'chat-search') searchChats(e.target.value);
    if (roomSearch && e.target.matches('[data-room-search-query]')) {
      roomSearch = { room: roomId, q: e.target.value.trim().toLocaleLowerCase(), cursor: null, paged: false, page: null, busy: false, error: false };
      drawRoomSearch();
    }
    if (e.target.matches('[name=net]')) e.target.closest('.net-row').querySelector('img').src = netIcon(e.target.value.trim());
    if (e.target.matches('.r-submit [name=tag]')) {
      e.target.form.tagAppId = '';
      syncUpdateCheck(e.target.form);
    }
    if (e.target.matches('.r-chat-form textarea') && roomId && !editingMsg) {
      setDraft(`chat:${roomId}`, e.target.value);
      if (e.isTrusted) sendTyping(e.target.value); // не при подстановке черновика
    }
    if (e.target.matches('.r-chat-form textarea')) resizeChatInput(e.target);
    if (e.target.matches('.r-composer textarea')) {
      e.target.style.height = 'auto';
      e.target.style.height = `${Math.min(e.target.scrollHeight, e.target.closest('[data-s-form^=edit]') ? innerHeight * 0.6 : 240)}px`;
    }
  });

  view.addEventListener('mousedown', e => {
    if (e.target.closest('[data-fmt]')) e.preventDefault(); // поле не теряет фокус, клавиатура телефона не прячется
    const item = e.target.closest('.suggest [data-i]');
    if (!item) return;
    e.preventDefault(); // иначе поле потеряет фокус раньше, чем сработает выбор
    pickSuggest(+item.dataset.i);
  });
  view.addEventListener('focusout', e => { if (e.target === suggest?.input) closeSuggest(); });
  view.addEventListener('compositionend', e => {
    if (e.target.matches('[data-suggest], .r-chat-form textarea')) updateSuggest(e.target);
  });
  view.addEventListener('selectionchange', e => {
    if (suggest?.room && e.target === suggest.input &&
        (e.target.selectionStart !== suggest.caret || e.target.selectionEnd !== suggest.caret)) closeSuggest();
  });
  // beforeinput, а не keydown: клавиатура Android шлёт Enter внутри набора слова, keydown там не ловится.
  view.addEventListener('beforeinput', e => {
    if (!e.isComposing && e.inputType === 'insertLineBreak' && e.target.matches('.r-submit textarea, .r-composer textarea') && continueList(e.target)) e.preventDefault();
  });
  view.addEventListener('focusin', e => {
    if (e.target.matches('[data-suggest=app]')) updateSuggest(e.target);
    if (e.target.form && e.target.matches('textarea, input[name=title]')) e.target.form.emojiField = e.target;
  });

  view.addEventListener('keydown', e => {
    if (e.key === 'Escape' && messageSelection && !e.target.closest('dialog')) {
      e.preventDefault();
      cancelMessageSelection();
      return;
    }
    if (e.key === 'Escape' && roomSearch && e.target.closest('#room-search')) {
      e.preventDefault();
      toggleRoomSearch(false);
      return;
    }
    if (e.isComposing || e.keyCode === 229) return;
    if (suggest && e.target === suggest.input) {
      const n = suggest.items.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        suggest.active = (suggest.active + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
        drawSuggest();
        return;
      } else if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        pickSuggest(suggest.active);
        return;
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeSuggest();
        return;
      }
    }
    // Enter отправляет сообщение; Shift+Enter, Ctrl+Enter и ⌘+Enter добавляют новую строку.
    if (e.key === 'Enter' && e.target.matches('.r-chat-form textarea, .r-task-comment textarea, [data-s-form=comment] textarea, [data-s-form=edit-comment] textarea')) {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const field = e.target;
        const { selectionStart: start, selectionEnd: end, maxLength } = field;
        if (maxLength < 0 || field.value.length - (end - start) < maxLength) {
          field.setRangeText('\n', start, end, 'end');
          field.dispatchEvent(new Event('input', { bubbles: true }));
        }
      } else if (!e.shiftKey) {
        e.preventDefault();
        e.target.form.requestSubmit();
      }
    }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.matches('[data-s-form=edit-post] textarea')) {
      e.preventDefault();
      e.target.form.requestSubmit();
    }
  });

  const readIfActive = () => { if (ctx.route().name === 'chat') markSeen(); };
  document.addEventListener('visibilitychange', readIfActive);
  window.addEventListener('focus', readIfActive);
  document.addEventListener('click', e => {
    const menu = view.querySelector('.r-group-menu[open]');
    if (menu && !menu.contains(e.target)) menu.open = false;
  }, true);
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const menu = view.querySelector('.r-group-menu[open]');
    if (!menu) return;
    const focusInside = menu.contains(document.activeElement);
    menu.open = false;
    if (focusInside) menu.querySelector('summary')?.focus({ preventScroll: true });
  });
  document.addEventListener('click', e => {
    document.querySelectorAll('.emoji[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; });
  });
  // У низа экрана панель иначе открылась бы за его краем. Событие toggle не всплывает, поэтому ловим на погружении.
  document.addEventListener('toggle', e => {
    if (!e.target.matches('.emoji[open]')) return;
    const panel = e.target.querySelector('.emoji-panel');
    // Внизу страницы панель вылезла бы за её край, тогда открываем вверх.
    e.target.classList.remove('up');
    if (panel.getBoundingClientRect().bottom > view.getBoundingClientRect().bottom) e.target.classList.add('up');
    panel.scrollIntoView({ block: 'nearest' });
  }, true);

  function onSubmit(form) {
    const kind = form.dataset.sForm;
    if (kind === 'comment') return addComment(form);
    if (kind === 'post') return addPost(form);
    if (kind === 'chat') return recorder ? finishRecording(true) : sendChat(form);
    if (kind === 'group') return createGroup(form);
    if (kind === 'edit-post' || kind === 'edit-comment') return saveEdit(form);
  }

  return {
    route,
    render,
    cancelPendingRender() { seq++; stopProfileSong(); stopFeedPaging(); closeGroupPresence(); closeChatListPresence(); },
    preparePostComposer,
    onUser,
    onSubmit,
    fillAppThreads,
    accountFields,
    premiumFields,
    ensureAdminPremium,
    reloadMe,
    premOf,
    netFields,
    privacyFields,
    syncBirthday,
    mutualBirthdays,
    loadRoles,
    roleTags,
    banOf,
    isModUid,
    modChooser,
    accountNote,
    bannerField,
    readLinks,
    saveIdentity,
    mirror,
    updatePublic,
    isImage: url => DATA_IMAGE.test(url || ''),
    async recapImage(id) {
      const box = document.createElement('div');
      box.dataset.media = id;
      return (await fillMedia(box))?.src || '';
    },
    recapSong() {
      const uid = me(), song = people.get(uid)?.song;
      if (!uid || !validSong(song) || !premOf(uid)) return null;
      return {
        title: song.title, cover: DATA_IMAGE.test(song.cover || '') ? song.cover : '',
        volume: rememberedSongVolume(), load: () => songBlob(uid, song),
      };
    },
    pauseForRecap() {
      voiceRequest++;
      if (profileSongPlayer?.audio) profileSongPlayer.audio.pause();
      else stopProfileSong();
      playing?.audio.pause();
      view.querySelectorAll('video').forEach(video => video.pause());
    },
    attachBar,
    imageTag,
    clearAttach,
    loadPeople,
    uidByName,
    findPeople,
    personLine,
    likeBox: (appId, n) => voteBox('a', appId, n),
    uidsByNames,
    handleOf: handle,
    nameOf: uid => (people.get(uid) ? shownName(uid) : ''),
    profileHref,
    ava,
    unreadChatTime: () => ms(chats.find(c => unread(c) && !isMuted(c))?.lastAt),
    unreadChats: () => chats.filter(c => unread(c) && !isMuted(c)).length,
    // Самый свежий непрочитанный чат: от кого и что, для уведомления в приложении для Windows.
    lastUnread: () => {
      const c = chats.find(c => unread(c) && !isMuted(c)); // chats отсортированы от новых к старым
      if (!c) return null;
      const from = shownName(c.lastFrom);
      return {
        title: c.group ? `${from} · ${c.name}` : from,
        body: c.lastText || '',
        href: c.group ? `#group/${c.id}` : handle(c.lastFrom) ? `#chat/${handle(c.lastFrom)}` : profileHref(c.lastFrom),
      };
    },
    myHref: () => (pub ? `#u/${pub.username}` : '#account'),
    hasProfile: () => !!pub,
  };
}

/* ---------- Окно вопроса ---------- */

// Вместо браузерных confirm и prompt. Лежит внутри #view, чтобы в поле работали подсказки @.
// Возвращает текст поля, true для вопроса без поля, null при отмене.
export function askDialog(T, { title, text = '', input = false, value = '', placeholder = '', maxLength, suggest = '', ok = 'Да', danger = false }) {
  return new Promise(resolve => {
    const dlg = document.createElement('dialog');
    dlg.className = 'r-crop r-ask';
    dlg.innerHTML = `
      <form method="dialog" class="r-crop-box">
        <h2></h2>
        ${text ? '<p class="empty"></p>' : ''}
        ${input ? `<label class="field"><input name="answer" autocomplete="off" ${suggest ? `data-suggest="${suggest}"` : ''}></label>` : ''}
        <div class="r-crop-bar">
          <button type="button" class="btn" data-ask-cancel>${T('Отмена')}</button>
          <button class="btn ${danger ? 'danger' : 'primary'}" value="yes">${T(ok)}</button>
        </div>
      </form>`;
    dlg.querySelector('h2').textContent = title;
    if (text) dlg.querySelector('p').textContent = text;
    const field = dlg.querySelector('input');
    if (field) {
      field.value = value;
      field.placeholder = placeholder;
      if (maxLength) {
        field.maxLength = maxLength;
        field.required = true;
        field.pattern = '.*\\S.*';
        field.setAttribute('aria-label', placeholder);
      }
    }
    dlg.querySelector('[data-ask-cancel]').addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => {
      const yes = dlg.returnValue === 'yes';
      resolve(yes ? (field ? field.value : true) : null);
      dlg.remove();
    });
    document.getElementById('view').append(dlg);
    dlg.showModal();
    field?.focus();
    if (maxLength && value) field.select();
  });
}

/* ---------- Картинки ---------- */

// Фото с iPhone. Большинство браузеров HEIC не читает, поэтому конвертер качаем только когда такой файл выбрали.
const HEIC_LIB = 'https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js';
const isHeic = file => /^image\/hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name || '');
let heicLib = null;
let onHeic = () => {};

function loadHeicLib() {
  heicLib ||= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = HEIC_LIB;
    script.onload = () => resolve(window.heic2any);
    script.onerror = () => { heicLib = null; reject(new Error('heic lib')); };
    document.head.append(script);
  });
  return heicLib;
}

// Единая точка чтения картинки: сначала сам браузер (Safari умеет), для HEIC запасной путь через конвертер.
// Микрофон, выбранный в настройках приложения; если его отключили, берём микрофон по умолчанию.
export async function micStream() {
  let id = '';
  try { id = localStorage.getItem('mic') || ''; } catch { /* приватный режим */ }
  if (id) {
    try { return await navigator.mediaDevices.getUserMedia({ audio: { deviceId: { exact: id } } }); }
    catch (e) { if (e.name !== 'OverconstrainedError' && e.name !== 'NotFoundError') throw e; }
  }
  return navigator.mediaDevices.getUserMedia({ audio: true });
}

export function micError(e, T) {
  console.error(e);
  if (e?.name === 'NotFoundError') return T('Микрофон не найден. Подключите его и попробуйте ещё раз.');
  if (e?.name === 'NotReadableError') return T('Микрофон занят другой программой или выключен.');
  return T(navigator.userAgent.includes('YaytsaCloud/')
    ? 'Нет доступа к микрофону. Перезапустите приложение. Если не поможет, в Параметрах Windows откройте «Конфиденциальность → Микрофон» и включите «Разрешить классическим приложениям доступ к микрофону».'
    : 'Нет доступа к микрофону. Разрешите его в настройках браузера.');
}

export async function readImage(file) {
  try {
    return await createImageBitmap(file);
  } catch (e) {
    if (!isHeic(file)) throw e;
  }
  onHeic();
  const convert = await loadHeicLib();
  const jpeg = await convert({ blob: file, toType: 'image/jpeg', quality: 0.9 });
  return createImageBitmap(Array.isArray(jpeg) ? jpeg[0] : jpeg);
}

// Storage на бесплатном тарифе нет, поэтому картинка лежит строкой в документе. Лимит документа в базе 1 МиБ.
// ponytail: гифку нельзя ужать в браузере, не убив анимацию, поэтому она ограничена размером. Большие гифки — только через Storage.
const GIF_LIMIT = 590000;

function imageSize(url) {
  const img = new Image();
  img.src = url;
  return img.decode().then(() => img);
}

export async function fileToImage(file, { max = 1280, limit = 400000, shrunk = null } = {}) {
  if (file.type === 'image/gif') {
    if (file.size > GIF_LIMIT) throw new Error('big-gif');
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }
  const bitmap = await readImage(file);
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  if (k < 1) shrunk?.();
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  const g = canvas.getContext('2d');
  g.fillStyle = '#1B1B1B'; // JPEG без прозрачности: прозрачный PNG ляжет на цвет сайта, а не на чёрный
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  for (const q of [0.85, 0.75, 0.6, 0.45, 0.3]) {
    const url = canvas.toDataURL('image/jpeg', q);
    if (url.length <= limit) return url;
  }
  throw new Error('too-big');
}

/* ---------- Кадрирование ---------- */

// Окно с рамкой: фото двигают мышью или пальцем, масштаб — ползунком, колесом или клавишами.
// ratio 1 — круг для аватарки, больше 1 — вытянутая шапка, меньше 1 — портрет для селфи. Возвращает JPEG строкой или null, если нажали «Отмена».
export async function cropImage(file, T, { ratio = 1, out = 256, limit = 95000 } = {}) {
  const bitmap = await readImage(file);
  const { width: w, height: h } = bitmap;
  const SW = 560;  // холст в пикселях, на экране вдвое меньше — для чёткости на ретине
  const SH = Math.round(SW / ratio);
  return new Promise(resolve => {
    const dlg = document.createElement('dialog');
    dlg.className = `r-crop${ratio > 1 ? ' wide' : ratio < 1 ? ' tall' : ''}`;
    dlg.innerHTML = `
      <form method="dialog" class="r-crop-box">
        <h2>${T('Кадрирование фото')}</h2>
        <p class="empty">${T('Перетащите фото и выберите масштаб.')}</p>
        <div class="r-crop-stage" tabindex="0" aria-label="${T('Область кадрирования. Стрелки двигают фото, плюс и минус меняют масштаб.')}">
          <canvas width="${SW}" height="${SH}"></canvas>
        </div>
        <label class="r-crop-zoom">
          <span aria-hidden="true">${ICON.minus}</span>
          <input type="range" min="1" max="4" step="0.01" value="1" aria-label="${T('Масштаб')}">
          <span aria-hidden="true">${ICON.plus}</span>
        </label>
        <div class="r-crop-bar">
          <button class="btn" value="cancel">${T('Отмена')}</button>
          <button class="btn primary" value="ok">${T('Сохранить')}</button>
        </div>
      </form>`;
    document.body.append(dlg);
    const canvas = dlg.querySelector('canvas');
    const stage = dlg.querySelector('.r-crop-stage');
    stage.style.aspectRatio = ratio;
    const range = dlg.querySelector('input[type=range]');
    const g = canvas.getContext('2d');
    const base = Math.max(SW / w, SH / h);
    let zoom = 1;
    let cx = w / 2;
    let cy = h / 2;

    const clamp = () => {
      const halfW = SW / (2 * base * zoom);
      const halfH = SH / (2 * base * zoom);
      cx = Math.min(Math.max(cx, halfW), w - halfW);
      cy = Math.min(Math.max(cy, halfH), h - halfH);
    };
    const paint = (ctx2, width, height) => {
      const k = base * zoom * (width / SW);
      ctx2.fillStyle = '#1B1B1B';
      ctx2.fillRect(0, 0, width, height);
      ctx2.imageSmoothingQuality = 'high';
      ctx2.drawImage(bitmap, width / 2 - cx * k, height / 2 - cy * k, w * k, h * k);
    };
    const draw = () => { clamp(); paint(g, SW, SH); };
    const setZoom = z => { zoom = Math.min(4, Math.max(1, z)); range.value = zoom; draw(); };

    let drag = null;
    stage.addEventListener('pointerdown', e => {
      stage.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, cx, cy };
    });
    stage.addEventListener('pointermove', e => {
      if (!drag) return;
      const k = base * zoom * (stage.clientWidth / SW);
      cx = drag.cx - (e.clientX - drag.x) / k;
      cy = drag.cy - (e.clientY - drag.y) / k;
      draw();
    });
    const end = () => { drag = null; };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    stage.addEventListener('wheel', e => { e.preventDefault(); setZoom(zoom * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    stage.addEventListener('keydown', e => {
      const step = 20 / (base * zoom);
      const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (moves[e.key]) { cx += moves[e.key][0]; cy += moves[e.key][1]; draw(); e.preventDefault(); }
      if (e.key === '+' || e.key === '=') setZoom(zoom * 1.1);
      if (e.key === '-') setZoom(zoom / 1.1);
    });
    range.addEventListener('input', () => setZoom(+range.value));

    dlg.addEventListener('close', () => {
      let url = null;
      if (dlg.returnValue === 'ok') {
        const result = document.createElement('canvas');
        result.width = out;
        result.height = Math.round(out / ratio);
        paint(result.getContext('2d'), result.width, result.height);
        for (const q of [0.88, 0.8, 0.7, 0.6, 0.5]) {
          url = result.toDataURL('image/jpeg', q);
          if (url.length <= limit) break;
        }
      }
      bitmap.close?.();
      dlg.remove();
      resolve(url);
    });
    draw();
    dlg.showModal();
    stage.focus();
  });
}
