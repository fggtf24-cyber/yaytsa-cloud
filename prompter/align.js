// Яйца Суфлёр: where in the script the speaker is.
// The text is split into words; the recognizer's last few words are matched against a window of
// the text around the current position with a fuzzy local alignment (Smith–Waterman), so
// misheard words, word endings, skipped and extra words don't throw it off. A strong match
// earlier in the text means the speaker started a passage again (a retake) and the position
// jumps back there.

export function normWord(w) {
  return w.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
}

// Text → blocks of display tokens + the list of spoken words.
// Lines may carry light markdown: "# " … "### " headings, "- " / "1. " list items (indented
// with spaces for nesting). Words in [square brackets] are notes for the speaker: shown,
// never expected to be heard.
export function tokenize(text) {
  const paras = [];
  const words = [];
  let depth = 0;
  let sentEnd = true;
  for (let line of text.replace(/\r/g, '').split(/\n/)) {
    if (!line.trim()) { sentEnd = true; continue; }
    const block = { kind: 'p', toks: [] };
    let m;
    if ((m = /^\s*(#{1,6})\s+(.*)$/.exec(line))) { block.kind = 'h'; block.level = Math.min(3, m[1].length); line = m[2]; }
    else if ((m = /^(\s*)([-*•–]|\d{1,3}[.)])\s+(.*)$/.exec(line))) {
      block.kind = 'li';
      block.marker = /^\d/.test(m[2]) ? m[2] : '•';
      block.depth = Math.min(4, Math.floor(m[1].replace(/\t/g, '  ').length / 2));
      line = m[3];
    }
    if (!line.trim()) continue;
    const toks = block.toks;
    for (const raw of line.trim().split(/\s+/)) {
      const opens = (raw.match(/\[/g) || []).length;
      const closes = (raw.match(/\]/g) || []).length;
      const note = depth > 0 || opens > 0;
      depth = Math.max(0, depth + opens - closes);
      const norm = normWord(raw);
      if (note || !norm) { toks.push({ raw, i: -1, note }); continue; }
      const i = words.length;
      words.push({ norm, sent: sentEnd, para: paras.length });
      toks.push({ raw, i });
      sentEnd = /[.!?…]["»”')\]]*$/.test(raw);
    }
    paras.push(block);
    sentEnd = true;
  }
  return { paras, words };
}

function lev(a, b) {
  const m = a.length, n = b.length;
  let prev = new Array(n + 1), cur = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    [prev, cur] = [cur, prev];
  }
  return prev[n];
}

// 0..1: how alike a heard word and a script word are. Russian endings change a lot, so a long
// common beginning counts as a match ("программа" ~ "программы").
export function sim(a, b) {
  if (a === b) return 1;
  const la = a.length, lb = b.length, mn = Math.min(la, lb);
  if (mn < 3 || a[0] !== b[0]) return 0;
  let cp = 0;
  while (cp < mn && a[cp] === b[cp]) cp++;
  if (cp >= 4 && cp >= mn * 0.6) return 0.85;
  if (Math.abs(la - lb) > 3) return 0;
  const r = 1 - lev(a, b) / Math.max(la, lb);
  return r >= 0.7 ? r * 0.9 : 0;
}

const Q = 12;            // how many last heard words are matched
const GAP_HEARD = 0.45;  // a heard word that is not in the text (ad-lib, misrecognition)
const GAP_TEXT = 0.3;    // a text word that was not heard (skipped or dropped by the recognizer)
const MISS = 0.5;
const TAIL = 0.6;        // per heard word after the match end: the match must reach the latest words
const NEAR = 30;         // up to this many words ahead it is still "reading on", further is a jump

// How much proof a move needs.
// skip, perWord: newly heard words must match this much text to pass over skipped words
// jump, jumpMid: match needed to go back or far ahead, to a sentence start / into the middle of one
// long: at least this many long words in that match
// margin: how much better the far place must fit than the place where the speaker already is
// grow: the match must go on for this many more words before the text moves
const SENSE = {
  calm: { skip: 1.4, perWord: 0.15, jump: 3.4, jumpMid: 4.4, long: 4, margin: 1.5, grow: 2 },
  normal: { skip: 1.2, perWord: 0.1, jump: 3, jumpMid: 3.6, long: 3, margin: 1, grow: 1 },
  quick: { skip: 1, perWord: 0.05, jump: 2.6, jumpMid: 3.2, long: 3, margin: 0.5, grow: 1 },
};

export class Tracker {
  constructor(words, opts = {}) {
    this.words = words;
    this.pos = -1; // index of the last word spoken
    this.back = opts.back ?? 600;  // how far back a retake is searched for (words)
    this.fwd = opts.fwd ?? 400;
    this.retakes = opts.retakes ?? true;
    this.sense = opts.sense;
    this.pending = null;
    this.holdUntil = 0;
    const freq = new Map();
    for (const w of words) freq.set(w.norm, (freq.get(w.norm) || 0) + 1);
    const common = Math.max(8, words.length * 0.004);
    this.wt = words.map(w => {
      const l = w.norm.length;
      return (l <= 2 ? 0.35 : l === 3 ? 0.65 : 1) * (freq.get(w.norm) > common ? 0.6 : 1);
    });
  }

  // heard: normalized words, oldest first. Returns null or { pos, from, kind: 'forward' | 'meaning' | 'jump' | 'retake' }
  update(heard) {
    const q = heard.filter(Boolean).slice(-Q);
    const m = q.length;
    const N = this.words.length;
    if (!m || !N) return null;
    const C = SENSE[this.sense] || SENSE.calm;
    const held = Date.now() < this.holdUntil;
    const p = this.pos;
    const lo = Math.max(0, p - (this.retakes ? this.back : 3));
    const hi = Math.min(N, Math.max(p, 0) + this.fwd + 1);
    const n = hi - lo;
    const W = n + 1;
    const size = (m + 1) * W;
    const H = new Float32Array(size);
    const K = new Int16Array(size);   // long words matched along the path
    const S = new Int32Array(size);   // text index where the path starts
    // The same, only for text after the current position: what was heard there is the proof that
    // the speaker moved on. Words before it say only that the speaker was here.
    const F = new Float32Array(size);
    const FK = new Int16Array(size);
    const FN = new Int16Array(size);
    let here = null; // best match that ends where the speaker already is
    let step = null; // best believable match a little ahead
    let far = null;  // best match anywhere else
    for (let i = 1; i <= m; i++) {
      const qw = q[i - 1];
      const rq = 0.55 + 0.45 * i / m; // the latest words matter more
      for (let j = 1; j <= n; j++) {
        const t = lo + j - 1;
        const c = i * W + j, d = (i - 1) * W + j - 1, u = (i - 1) * W + j, l = i * W + j - 1;
        const s = sim(qw, this.words[t].norm);
        const diag = H[d] + (s > 0 ? s * this.wt[t] * rq : -MISS);
        const up = H[u] - GAP_HEARD;
        const left = H[l] - GAP_TEXT;
        if (diag >= up && diag >= left && diag > 0) {
          const on = H[d] > 0;
          const long = s > 0 && this.words[t].norm.length >= 4 ? 1 : 0;
          const ahead = s > 0 && t > p;
          H[c] = diag;
          K[c] = (on ? K[d] : 0) + long;
          S[c] = on ? S[d] : t;
          F[c] = (on ? F[d] : 0) + (ahead ? s * this.wt[t] : 0);
          FK[c] = (on ? FK[d] : 0) + (ahead ? long : 0);
          FN[c] = (on ? FN[d] : 0) + (ahead ? 1 : 0);
        } else {
          const from = up >= left ? u : l, h = Math.max(up, left);
          if (h <= 0) continue;
          H[c] = h; K[c] = K[from]; S[c] = S[from]; F[c] = F[from]; FK[c] = FK[from]; FN[c] = FN[from];
          continue;
        }
        if (s <= 0) continue;
        const val = H[c] - TAIL * (m - i);
        const delta = t - p;
        const adj = val - (delta >= 0 ? 0.003 * delta : 0.004 * -delta);
        if (delta <= 0 && delta >= -2) {
          if (!here || adj > here.adj) here = { adj, val, t };
        } else if (delta > 0 && delta <= NEAR) {
          if ((!step || adj > step.adj) && this.believable(C, val, K[c], delta - FN[c], F[c], FK[c], held)) step = { adj, val, t };
        } else if (!far || adj > far.adj) far = { adj, val, k: K[c], t, start: S[c], kind: delta > 0 ? 'jump' : 'retake' };
      }
    }

    // A big move. It must fit clearly better than the place where the speaker is, and go on
    // fitting for a few more words: a browser may send the same words many times a second
    // (Chrome on a computer does), so repeated updates alone prove nothing.
    const near = Math.max(0, here?.val ?? 0, step?.val ?? 0);
    if (far && !held) {
      const atSentence = this.words[far.start]?.sent || this.words[far.start - 1]?.sent;
      if (far.k >= C.long && far.val >= (atSentence ? C.jump : C.jumpMid) && far.val >= near + C.margin) {
        const pend = this.pending;
        const same = pend && pend.kind === far.kind && Date.now() - pend.at < 6000
          && Math.abs(far.start - pend.start) <= 8 && far.t >= pend.t - 2 && far.t - pend.t <= 14;
        if (!same) { this.pending = { t: far.t, start: far.start, kind: far.kind, at: Date.now() }; return null; }
        if (far.t - pend.t < C.grow) return null;
        this.pending = null;
        this.pos = far.t;
        return { pos: far.t, from: p, kind: far.kind, start: pend.start };
      }
    }
    if (step && step.adj >= (here?.adj ?? 0) && step.adj >= (far?.adj ?? 0)) {
      this.pending = null;
      this.pos = step.t;
      return { pos: step.t, from: p, kind: 'forward' };
    }
    // the speaker is still on the text: nothing to guess by meaning
    if (held || near > 1.5) return null;
    return this.byKeywords(heard);
  }

  // Is a match a little ahead enough to move there? The next few words need almost nothing;
  // the more text is passed over, the more of what follows must have been heard.
  believable(C, val, k, skipped, fresh, freshLong, held) {
    if (val < 0.9 || (k < 1 && val < 1.5)) return false;
    if (skipped <= 2) return true;
    if (held) return false;
    return freshLong >= (skipped > 10 ? 3 : 2) && fresh >= Math.min(3.5, C.skip + C.perWord * skipped);
  }

  // Paraphrase: the words are the speaker's own, but the key words of the next sentences are
  // still there, in any order. Distinct long stems heard recently that belong to one sentence
  // ahead move the position there, only forward and only a few sentences ahead. Words that were
  // just read from the text itself don't count: neighbouring sentences often share them.
  byKeywords(heard) {
    const p = this.pos;
    const stem = w => w.slice(0, 5);
    const stems = new Set(heard.slice(-20).filter(w => w.length >= 5).map(stem));
    for (let x = Math.max(0, p - 24); x <= p; x++) stems.delete(stem(this.words[x].norm));
    if (stems.size < 3) return null;
    const N = this.words.length;
    let i = p + 1, sentences = 0, best = null;
    while (i < N && sentences < 4) {
      let j = i + 1;
      while (j < N && !this.words[j].sent) j++;
      const seen = new Set();
      let last = -1;
      for (let x = i; x < j; x++) {
        const w = this.words[x].norm;
        if (w.length < 5 || this.wt[x] < 1) continue;
        const st = stem(w);
        if (stems.has(st) && !seen.has(st)) { seen.add(st); last = x; }
      }
      if (seen.size >= 3 && (!best || seen.size > best.n)) best = { n: seen.size, last };
      i = j;
      sentences++;
    }
    if (!best || best.last <= p) return null;
    this.pos = best.last;
    return { pos: best.last, from: p, kind: 'meaning' };
  }

  // The speaker says "I'm here": manual position. Big moves wait a moment so the words just
  // heard (from before the manual move) can't pull the text away.
  set(pos) {
    this.pos = pos;
    this.pending = null;
    this.holdUntil = Date.now() + 2500;
  }
}

// Index of the first word of the sentence that contains `i` (or of the previous one, `n` times back).
export function sentenceStart(words, i, n = 0) {
  let j = Math.max(0, Math.min(i, words.length - 1));
  while (j > 0 && !words[j].sent) j--;
  while (n-- > 0 && j > 0) {
    j--;
    while (j > 0 && !words[j].sent) j--;
  }
  return j;
}
