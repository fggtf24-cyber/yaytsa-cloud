// Векторные значки для существующих ID. Одно и то же лицо от реакции 16 px до карточки 1080 px.
const ink = '#462819', pink = '#ff5976', red = '#d83934', blue = '#55b6fd', orange = '#ff990a';
const oval = (x, y, rx, ry = rx, fill = ink) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`;
const shape = (d, fill = ink) => `<path d="${d}" fill="${fill}"/>`;
const line = (d, w = 4, color = ink) => `<path d="${d}" stroke="${color}" stroke-width="${w}" fill="none"/>`;
const pair = s => s + `<g transform="translate(100 0) scale(-1 1)">${s}</g>`;
const tilt = (s, n) => `<g transform="rotate(${n} 50 54)">${s}</g>`;
const label = (s, x, y, size, color = ink) => `<text x="${x}" y="${y}" text-anchor="middle" fill="${color}" font-family="Arial,sans-serif" font-weight="900" font-size="${size}">${s}</text>`;
const eyes = pair(oval(35, 48, 5.2, 8.5) + oval(33.7, 45, 1.7, 2, '#fff'));
const dots = pair(oval(36, 49, 4));
const happy = pair(line('M26 50 Q34 36 42 50', 4.5));
const sleepy = pair(line('M27 48 Q34 55 42 48'));
const angry = pair(line('M25 35 Q35 35 43 41', 4.6) + oval(37, 46, 5, 6));
const worry = pair(line('M25 39 Q33 38 39 30'));
const smile = line('M32 62 Q49 81 68 62', 4.6);
const smirk = shape('M27 61 Q48 72 73 60 Q51 88 27 61');
const grin = shape('M26 59 Q50 66 74 59 C73 88 27 88 26 59') + shape('M31 64 Q50 69 69 64 Q50 79 31 64', 'white');
const laugh = shape('M25 57 H75 Q73 84 50 84 Q27 84 25 57') + shape('M33 75 Q50 62 67 75 Q50 88 33 75', pink);
const tiny = line('M44 65 Q50 69 56 65');
const flat = line('M33 68 H67', 5);
const frown = shape('M32 73 Q47 50 68 73 Q49 68 32 73');
const open = oval(50, 69, 10.5, 13);
const blush = pair(oval(28, 57, 8, 6, '#ff91a2'));
const wide = pair(oval(34, 48, 13, 14, '#fff') + oval(33, 48, 5.5));
const tongue = shape('M38 65 H62 V78 A12 12 0 0 1 38 78Z', pink) + line('M50 66 V81', 2, red);
const drop = shape('M26 48 C25 55 15 62 15 69 A10 10 0 0 0 35 69 C35 61 29 56 26 48', blue);
const hand = line('M24 89L34 82L50 81M32 84L29 69', 12, orange);
const brow = line('M26 36 Q34 32 42 36') + line('M56 32 Q65 26 74 34');
const zipper = line('M28 66H72', 7, '#768084') + line('M33 62v8M40 62v8M47 62v8M54 62v8M61 62v8M68 62v8M70 66l12 6-6 10-9-13', 3, '#bac4c3');
const alien = pair(shape('M22 35 C37 33 47 50 46 58 C31 60 20 47 22 35', '#182634') + oval(29, 41, 3, 2, 'white'));
const glasses = pair(shape('M5 36Q21 32 44 36H50V42L46 43 Q45 62 25 60Q10 59 9 42L5 41Z', '#171824') + line('M16 40H33', 3, '#515568'));
const hat = shape('M12 25Q9 11 19 18Q26 26 30 9Q32 0 42 5Q50 10 58 5Q69 0 71 10Q75 26 82 18Q94 11 88 25Q50 50 12 25', '#884115') + line('M31 22Q50 27 69 22', 7, '#4d2410');
const faces = [
  alien + tiny,
  angry + line('M28 68H72', 23, '#252434') + label('#%!?', 50, 74, 18, 'white'),
  pair(shape('M23 41 Q3 1 36 19', pink)) + dots + oval(50, 67, 19, 13, pink) + pair(oval(42, 67, 3, 5, '#a03252')),
  pair(oval(35, 42, 10, 11) + oval(35, 42, 8, 9, 'white') + oval(39, 43, 5)) + laugh,
  oval(34, 48, 5, 7) + line('M58 49L70 43M59 49L72 50') + smile,
  angry + frown,
  hat + eyes + smirk,
  sleepy + oval(50, 67, 8, 5) + label('z', 73, 31, 15, red) + label('Z', 84, 19, 20, red),
  shape('M25 39Q50 17 75 39L57 43L60 66H40L43 43Z M34 76Q50 66 66 76V81H34Z', '#65717a') + line('M50 42V61', 4, '#a5b4be'),
  angry + frown + pair(line('M43 69L32 80', 5, 'white') + oval(27, 82, 11, 8, '#d4e5e9')),
  eyes + frown,
  eyes + grin,
  pair(shape('M24 36Q8 25 12 5Q23 19 36 19', '#fddece')) + angry + smile,
  pair(line('M27 40L42 47L26 51')) + open + line('M49 73V95', 19, '#78aa44') + pair(oval(43, 79, 3, 4, '#439653')),
  angry + pair(oval(36, 46, 6, 4, '#fff8c0')) + frown + hand,
  eyes + zipper,
  happy + smirk + line('M60 67V82', 7, '#81cdff'),
  eyes + flat,
  eyes + grin + line('M72 66L84 52Q92 45 85 39Q79 33 74 40Q69 47 80 50M85 41L92 28L87 18M89 36L80 25M93 38L96 26', 6, '#ffc399'),
  line('M18 45L33 40M44 51L57 47M34 59L63 71', 6) + dots + hand,
  pair(oval(35, 50, 12, 14, '#fff6f0') + oval(30, 52, 4)),
  blush + happy + tiny,
  eyes + open,
  happy + grin + line('M34 78L56 52M38 85L66 59M49 87L71 68M36 82L32 63', 10, orange),
  eyes + brow + line('M44 69Q51 64 58 69M77 50V82') + oval(65, 48, 15, 15, '#4c4a51') + oval(65, 48, 12, 12, '#aadaee') + line('M57 53L70 41', 4, 'white'),
  tilt(pair(oval(35, 47, 15, 8) + oval(35, 47, 12, 5, 'white') + oval(39, 47, 5)) + line('M26 61 Q50 74 79 59', 9) + line('M26 61 Q50 74 79 59', 4, '#c96042'), 6) + hand,
  worry + dots + frown + line('M49 69L78 52', 6, 'white') + line('M49 69L64 60', 3, red),
  brow + dots + line('M39 68Q47 64 57 70') + hand,
  pair(oval(35, 43, 12, 13, 'white') + oval(35, 37, 5)) + line('M41 66H59'),
  wide + hand + line('M41 68Q52 62 59 69'),
  line('M24 44Q31 36 38 36M61 36Q69 36 76 43M31 50L41 49M60 49L69 50M40 68Q53 70 62 62'),
  label('$', 35, 55, 24) + label('$', 65, 55, 24) + smirk + line('M50 69V83', 21, '#54983f') + label('$', 50, 88, 21, 'white'),
  oval(50, 13, 33, 9, blue) + oval(50, 12, 25, 4, '#fdf6cf') + happy + smile,
  pair(shape('M35 58C1 39 26 23 35 37C45 23 63 40 35 58', pink)) + smirk,
  happy + oval(71, 66, 9, 12, pink) + smile,
  happy + grin + pair(drop),
  pair(shape('M34 29L39 40L50 41L41 49L44 60L34 54L24 60L27 49L18 41L29 40Z', '#fd541a')) + grin,
  tilt(pair(line('M28 39L40 46L28 50')) + grin, 16) + hand,
  line('M25 48Q33 40 42 48') + oval(65, 45, 13, 14, 'white') + oval(65, 45, 6) + smirk + tongue,
  worry + eyes + frown + drop,
  brow + dots + open + line('M45 66H55', 4, 'white'),
  tilt(wide + grin + tongue, -12),
  brow + dots + flat,
  glasses + smirk,
  worry + sleepy + pair(line('M35 53V91', 7, blue)) + oval(50, 68, 8, 9) + oval(50, 71, 6, 4, pink),
  tilt(eyes + grin, -9) + line('M70 62L84 41V18M84 40L75 32', 8, '#ffd4ad'),
  tilt(happy + grin, -11) + label('??', 76, 30, 22),
  tilt(eyes + smile, 180),
  dots + open + line('M50 19V10', 10, '#ff5722') + oval(50, 10, 20, 7, '#ff5722') + oval(51, 8, 11, 6, '#ffb522'),
  worry + sleepy + shape('M25 78Q50 39 75 78Q50 70 25 78') + shape('M36 69Q50 58 64 69Z', 'white'),
  blush + wide + line('M41 71H59'),
];

const urls = new Map();
export function eggIcon(id) {
  if (urls.has(id)) return urls.get(id);
  const n = Number(id.slice(3));
  const shell = n === 1 ? ['#e1eff9','#93a8c0'] : n === 15 ? ['#ff996a','#e62421'] : ['#fff0dc','#efb79c'];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 100 100" stroke-linecap="round" stroke-linejoin="round">
    <defs><radialGradient id="shell" cx=".35" cy=".35" r=".72"><stop stop-color="${shell[0]}"/><stop offset=".74" stop-color="${shell[0]}"/><stop offset="1" stop-color="${shell[1]}"/></radialGradient></defs>
    <path d="M50 5C29 5 17 40 17 60C17 108 83 108 83 60C83 40 71 5 50 5Z" fill="url(#shell)" stroke="${shell[1]}" stroke-width="1.5"/>
    <path d="M32 29 Q36 20 43 17" stroke="white" opacity=".48" stroke-width="5" fill="none"/>
    ${faces[n - 1]}</svg>`;
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  urls.set(id, url);
  return url;
}
