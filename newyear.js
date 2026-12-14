// Новогодняя тема для Яйца Cloud: гирлянда под шапкой, лёгкий снегопад на холсте и бейдж отсчёта.
// По умолчанию включена; любой пользователь может выключить её кнопкой-снежинкой в шапке.

export const NEW_YEAR_DEFAULT = true;

const BULB_COUNT = 5;
const rand = (a, b) => a + Math.random() * (b - a);
const isLight = () => document.documentElement.dataset.theme === 'light';
export const isNewYear = () => document.documentElement.dataset.ny === 'on';

// Ненавязчивая плашка рядом с заголовком каталога: отсчёт дней в декабре и поздравление в январе.
export function newYearBadge(T, plural) {
  const now = new Date();
  const m = now.getMonth();
  const d = now.getDate();
  const y = now.getFullYear();
  let label;
  if (m === 11) {
    const next = y + 1;
    const days = Math.round((new Date(next, 0, 1) - new Date(y, m, d)) / 86400000);
    label = days <= 1
      ? T('С наступающим {year}!', { year: next })
      : T('{n} {days} до {year}', { n: days, days: T(plural(days, 'день', 'дня', 'дней')), year: next });
  } else if (m === 0 && d <= 14) {
    label = T('С Новым {year} годом!', { year: y });
  } else {
    label = T('Новогоднее настроение');
  }
  return `<span class="ny-badge"><svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 1l1.7 4.7L14.5 7.5 9.7 9.3 8 14l-1.7-4.7-4.8-1.8 4.8-1.8z"/></svg><span>${label}</span></span>`;
}

export function setupNewYear({ T, onChange } = {}) {
  const btn = document.getElementById('ny-toggle');
  const topBar = document.querySelector('.top');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');

  // Если inline-скрипт в <head> не сработал, выставляем состояние здесь.
  if (!document.documentElement.dataset.ny) {
    let saved = null;
    try { saved = localStorage.getItem('newyear'); } catch { /* приватный режим */ }
    document.documentElement.dataset.ny = saved === '0' ? 'off' : saved === '1' || NEW_YEAR_DEFAULT ? 'on' : 'off';
  }

  const drawButton = () => {
    if (!btn) return;
    const on = isNewYear();
    const label = T(on ? 'Выключить новогоднюю тему' : 'Включить новогоднюю тему');
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', label);
    btn.title = label;
  };

  // Гирлянда вдоль нижнего края шапки: без тяжёлых SVG-фильтров, цвета переключаются через CSS-переменные.
  let garland = null;
  let lastGarlandKey = '';
  const buildGarland = () => {
    if (!topBar || !isNewYear()) return;
    if (!garland) {
      garland = document.createElement('div');
      garland.className = 'ny-garland';
      garland.setAttribute('aria-hidden', 'true');
      topBar.prepend(garland);
    }
    const mobile = innerWidth <= 640;
    const step = mobile ? 46 : 62;
    const count = Math.max(4, Math.ceil(innerWidth / step) + 1);
    const key = `${mobile ? 'm' : 'd'}:${count}`;
    if (key === lastGarlandKey) return;
    lastGarlandKey = key;

    const width = count * step;
    const height = mobile ? 18 : 23;
    const sag = mobile ? 5.2 : 7;
    const wireY = 1;
    const sockW = mobile ? 4 : 4.8;
    const sockH = mobile ? 2.6 : 3.2;
    const rx = mobile ? 2.5 : 3.1;
    const ry = mobile ? 3.5 : 4.3;
    const haloOuter = mobile ? 7.2 : 9.4;
    const haloInner = mobile ? 4.6 : 6;

    let wires = '';
    let bulbs = '';
    for (let i = 0; i < count; i++) {
      const x = i * step;
      const cx = x + step / 2;
      const dip = wireY + sag * 0.5;
      const sockY = dip - 0.6;
      const bulbY = sockY + sockH + ry * 0.72;
      const colorIndex = i % BULB_COUNT;
      const dur = (3.1 + ((i * 1.37) % 2.1)).toFixed(2);
      const delay = (-((i * 1.73) % 4.6)).toFixed(2);

      wires += `M${x},${wireY}Q${cx},${wireY + sag} ${x + step},${wireY}`;
      bulbs += `
        <g class="ny-bulb ny-b${colorIndex}" style="--d:${dur}s;--dl:${delay}s">
          <circle class="ny-halo-o" cx="${cx}" cy="${bulbY}" r="${haloOuter}"/>
          <circle class="ny-halo-i" cx="${cx}" cy="${bulbY}" r="${haloInner}"/>
          <rect class="ny-sock" x="${(cx - sockW / 2).toFixed(1)}" y="${sockY.toFixed(1)}" width="${sockW}" height="${sockH}" rx="1.2"/>
          <ellipse class="ny-glass" cx="${cx}" cy="${bulbY.toFixed(1)}" rx="${rx}" ry="${ry}"/>
          <ellipse class="ny-glint" cx="${(cx - rx * 0.32).toFixed(1)}" cy="${(bulbY - ry * 0.28).toFixed(1)}" rx="${(rx * 0.26).toFixed(1)}" ry="${(ry * 0.34).toFixed(1)}"/>
        </g>`;
    }

    garland.innerHTML = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><path class="ny-wire" d="${wires}"/>${bulbs}</svg>`;
  };

  // Снегопад на фиксированном холсте: 3 слоя глубины, мягкий ветер от курсора, полная остановка в фоне.
  let canvas = null;
  let ctx = null;
  let raf = 0;
  let w = 0;
  let h = 0;
  let lastTs = 0;
  let elapsed = 0;
  let wind = 0;
  let targetWind = 0;
  const flakes = [];
  const sparkles = [];

  const targetCount = () => Math.max(22, Math.min(56, Math.round((w * h) / 23000)));

  const makeFlake = (scatterY = false) => {
    const roll = Math.random();
    const layer = roll < 0.45 ? 0 : roll < 0.85 ? 1 : 2;
    const r = layer === 0 ? rand(0.9, 1.6) : layer === 1 ? rand(1.8, 2.9) : rand(3.4, 5.1);
    const vy = layer === 0 ? rand(18, 34) : layer === 1 ? rand(32, 54) : rand(44, 68);
    return {
      x: rand(0, w),
      y: scatterY ? rand(0, h) : rand(-40, -6),
      r,
      vy,
      layer,
      phase: rand(0, Math.PI * 2),
      freq: rand(0.55, 1.35),
      sway: layer === 0 ? rand(6, 14) : layer === 1 ? rand(12, 24) : rand(16, 30),
      alpha: layer === 0 ? rand(0.24, 0.46) : layer === 1 ? rand(0.42, 0.72) : rand(0.56, 0.82),
      rot: rand(0, Math.PI * 2),
      vr: rand(-0.65, 0.65),
    };
  };

  const ensureCanvas = () => {
    if (canvas) return;
    canvas = document.createElement('canvas');
    canvas.id = 'ny-snow';
    canvas.className = 'ny-snow';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.append(canvas);
    ctx = canvas.getContext('2d');
  };

  const sizeCanvas = () => {
    if (!canvas || !ctx) return;
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth;
    h = innerHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const need = targetCount();
    while (flakes.length < need) flakes.push(makeFlake(true));
    if (flakes.length > need) flakes.length = need;
  };

  const drawCrystal = (f) => {
    const r = f.r;
    const b = r * 0.48;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(f.rot);
    ctx.lineWidth = Math.max(0.85, r * 0.22);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      ctx.moveTo(0, 0);
      ctx.lineTo(ca * r, sa * r);
      const mx = ca * (r * 0.58);
      const my = sa * (r * 0.58);
      const a1 = a + 0.62;
      const a2 = a - 0.62;
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + Math.cos(a1) * b * 0.55, my + Math.sin(a1) * b * 0.55);
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + Math.cos(a2) * b * 0.55, my + Math.sin(a2) * b * 0.55);
    }
    ctx.stroke();
    ctx.restore();
  };

  const spawnBurst = (el) => {
    if (motion.matches || !el) return;
    const rect = el.getBoundingClientRect();
    const ox = rect.left + rect.width / 2;
    const headerBottom = topBar ? topBar.getBoundingClientRect().bottom : rect.bottom;
    const oy = Math.max(rect.bottom, headerBottom + 2);
    const colors = ['#8FD3FF', '#FFFFFF', '#FFD166', '#5CE1FF'];
    for (let i = 0; i < 16; i++) {
      const angle = 0.08 * Math.PI + (i / 15) * 0.84 * Math.PI + rand(-0.08, 0.08);
      const speed = rand(52, 130);
      sparkles.push({
        x: ox + rand(-6, 6),
        y: oy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: rand(0.45, 0.85),
        max: 0.85,
        r: rand(2.4, 4.4),
        color: colors[i % colors.length],
      });
    }
  };

  const frame = (ts) => {
    raf = 0;
    if (!isNewYear() || document.hidden || motion.matches || !ctx) return;
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    elapsed += dt;
    wind += (targetWind - wind) * Math.min(1, dt * 3);
    targetWind *= Math.pow(0.25, dt);

    ctx.clearRect(0, 0, w, h);
    const light = isLight();

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      const swayVx = Math.sin(elapsed * f.freq + f.phase) * f.sway;
      f.x += (swayVx + wind * (f.layer + 1) * 14) * dt;
      f.y += f.vy * dt;
      if (f.layer === 2) f.rot += f.vr * dt;

      if (f.y > h + 14) {
        flakes[i] = makeFlake(false);
        continue;
      }
      if (f.x < -14) f.x = w + 12;
      else if (f.x > w + 14) f.x = -12;

      if (f.layer === 2) {
        ctx.globalAlpha = light ? f.alpha * 0.88 : f.alpha * 0.86;
        ctx.strokeStyle = light ? '#4A90D9' : '#E8F4FF';
        drawCrystal(f);
      } else {
        ctx.globalAlpha = light ? f.alpha * 0.80 : f.alpha;
        ctx.fillStyle = light ? (f.layer === 1 ? '#5B9EE2' : '#7CB4EC') : (f.layer === 1 ? '#FFFFFF' : '#CFE6FF');
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
        if (light && f.layer === 1) {
          ctx.globalAlpha = f.alpha * 0.78;
          ctx.fillStyle = '#FFFFFF';
          ctx.beginPath();
          ctx.arc(f.x - f.r * 0.25, f.y - f.r * 0.25, f.r * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Короткий салют из звёздочек при нажатии на снежинку.
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i];
      s.life -= dt;
      if (s.life <= 0) { sparkles.splice(i, 1); continue; }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.pow(0.18, dt);
      s.vy = s.vy * Math.pow(0.18, dt) + 28 * dt;
      ctx.globalAlpha = Math.max(0, s.life / s.max);
      ctx.fillStyle = light && s.color === '#FFFFFF' ? '#2B85F5' : s.color;
      ctx.beginPath();
      const r = s.r;
      ctx.moveTo(s.x, s.y - r);
      ctx.quadraticCurveTo(s.x, s.y, s.x + r, s.y);
      ctx.quadraticCurveTo(s.x, s.y, s.x, s.y + r);
      ctx.quadraticCurveTo(s.x, s.y, s.x - r, s.y);
      ctx.quadraticCurveTo(s.x, s.y, s.x, s.y - r);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(frame);
  };

  const startSnow = () => {
    if (!isNewYear() || motion.matches || document.hidden) return;
    ensureCanvas();
    sizeCanvas();
    if (!raf) {
      lastTs = 0;
      raf = requestAnimationFrame(frame);
    }
  };

  const stopSnow = () => {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    if (ctx && canvas) ctx.clearRect(0, 0, w, h);
    sparkles.length = 0;
  };

  const sync = ({ burstFrom = null } = {}) => {
    drawButton();
    if (isNewYear()) {
      buildGarland();
      if (burstFrom) {
        ensureCanvas();
        sizeCanvas();
        spawnBurst(burstFrom);
      }
      startSnow();
    } else {
      stopSnow();
    }
  };

  const toggle = () => {
    const next = !isNewYear();
    document.documentElement.dataset.ny = next ? 'on' : 'off';
    try { localStorage.setItem('newyear', next ? '1' : '0'); } catch { /* приватный режим */ }
    sync({ burstFrom: next ? btn : null });
    onChange?.(next);
  };

  btn?.addEventListener('click', toggle);

  let lastPointerX = null;
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !isNewYear() || motion.matches) return;
    if (lastPointerX !== null) {
      const dx = e.clientX - lastPointerX;
      targetWind = Math.max(-2.2, Math.min(2.2, targetWind + dx * 0.012));
    }
    lastPointerX = e.clientX;
  }, { passive: true });

  addEventListener('resize', () => {
    if (!isNewYear()) return;
    buildGarland();
    sizeCanvas();
  }, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopSnow();
    else if (isNewYear()) startSnow();
  });

  motion.addEventListener?.('change', () => {
    if (motion.matches) stopSnow();
    else if (isNewYear()) startSnow();
  });

  sync();
  return { updateLabels: drawButton, isOn: isNewYear };
}
