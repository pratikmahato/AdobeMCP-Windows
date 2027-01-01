/**
 * Generates placeholder assets for demos and live tests, with no dependencies:
 * a "campus" photo (PNG) and a round logo (SVG). Replace them with real files
 * by passing paths to the demo script.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Encodes an RGB image; pixel(x, y) returns [r, g, b]. */
export function encodePng(width, height, pixel) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  let o = 0;
  for (let y = 0; y < height; y++) {
    raw[o++] = 0;
    for (let x = 0; x < width; x++) {
      const [r, g, b] = pixel(x, y);
      raw[o++] = r;
      raw[o++] = g;
      raw[o++] = b;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 6 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const lerp = (a, b, t) => Math.round(a + (b - a) * t);
const mix = (c1, c2, at, t = Math.min(1, Math.max(0, at))) => [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];

/* Simple campus scene: sky, building with window grid, lawn. */
function campusPixel(w, h) {
  const horizon = h * 0.72;
  const bLeft = w * 0.18;
  const bRight = w * 0.82;
  const bTop = h * 0.3;
  return (x, y) => {
    if (y >= horizon) return mix([86, 160, 72], [52, 110, 48], (y - horizon) / (h - horizon));
    const inBuilding = x >= bLeft && x <= bRight && y >= bTop;
    const inTower = x >= w * 0.44 && x <= w * 0.56 && y >= h * 0.16;
    if (inBuilding || inTower) {
      const wx = (x - bLeft) % 60;
      const wy = (y - bTop) % 70;
      const isWindow = inBuilding && wx > 18 && wx < 46 && wy > 18 && wy < 52 && y < horizon - 30;
      return isWindow ? [255, 236, 170] : mix([228, 222, 210], [196, 188, 172], (x - bLeft) / (bRight - bLeft));
    }
    return mix([120, 180, 235], [214, 236, 250], y / horizon);
  };
}

/* Soft edge: 0 outside, 1 inside, over about two pixels. */
const edge = (d) => Math.min(1, Math.max(0, d / 2 + 0.5));

/* Science fair scene: a model volcano with lava and smoke on a table. */
function volcanoPixel(w, h) {
  const puffs = [[0.5, 0.23, 0.055], [0.545, 0.19, 0.055], [0.457, 0.18, 0.05], [0.505, 0.15, 0.055]];
  return (x, y) => {
    let c = mix([250, 226, 186], [253, 243, 222], y / h);
    for (const [px, py, r] of puffs) {
      c = mix(c, [226, 216, 212], edge(r * w - Math.hypot(x - px * w, y - py * h)));
    }
    const top = h * 0.3;
    const t = Math.max(0, (y - top) / (h * 0.84 - top));
    const half = w * (0.045 + 0.27 * t ** 1.35);
    const inside = y >= top ? edge(half - Math.abs(x - w / 2)) : 0;
    c = mix(c, x < w / 2 ? [104, 82, 88] : [82, 62, 72], inside);
    /* three streams, the middle one longest */
    const off = Math.abs(x / w - 0.5);
    const lavaEnd = 0.46 - 1.6 * off + 0.2 * Math.cos(off / 0.0085);
    if (t < lavaEnd) c = mix(c, mix([255, 196, 60], [226, 74, 40], t / 0.7), inside * edge(Math.min(half * 0.72, w * 0.08) - off * w));
    return mix(c, mix([150, 100, 62], [118, 76, 46], (y - h * 0.84) / (h * 0.16)), edge(y - h * 0.84));
  };
}

/* Layered hills under a morning sky. */
function hillsPixel(w, h) {
  const layers = [[0.42, 0.1, 2.1, 0.4, [158, 186, 212]], [0.56, 0.08, 3.3, 1.7, [104, 146, 178]], [0.7, 0.06, 4.7, 3.1, [58, 104, 128]], [0.84, 0.04, 6.1, 0.9, [30, 70, 84]]];
  return (x, y) => {
    let c = mix([255, 206, 150], [252, 236, 214], y / (h * 0.5));
    c = mix(c, [255, 246, 214], edge(h * 0.11 - Math.hypot(x - w * 0.72, y - h * 0.3)));
    for (const [base, swing, waves, shift, colour] of layers) {
      const a = (x / w) * waves * 2 + shift;
      c = mix(c, colour, edge(y - h * (base - swing * (Math.sin(a) + 0.4 * Math.sin(a * 2.7)))));
    }
    return c;
  };
}

/* A shelf of books in the newsletter's colours. */
function booksPixel(w, h) {
  const colours = [[24, 58, 110], [244, 190, 40], [196, 74, 58], [92, 140, 150], [236, 226, 204], [70, 96, 60], [120, 70, 90]];
  const books = [];
  for (let x = 0, i = 0; x < w; i++) {
    const width = 34 + ((i * 37) % 41);
    books.push({ x, width, top: h * (0.14 + ((i * 53) % 19) / 100), colour: colours[(i * 5 + (i % 3)) % colours.length] });
    x += width + 3;
  }
  const floor = h * 0.9;
  return (x, y) => {
    if (y >= floor) return mix([150, 104, 66], [112, 74, 46], (y - floor) / (h - floor));
    const book = books.findLast((b) => b.x <= x);
    if (x >= book.x + book.width || y < book.top) return mix([58, 44, 38], [84, 62, 50], y / h);
    const at = (x - book.x) / book.width;
    const band = Math.abs(y - book.top - h * 0.09) < 5 || Math.abs(y - book.top - h * 0.13) < 2 || Math.abs(y - floor + h * 0.08) < 5;
    return mix(band ? mix(book.colour, [255, 244, 214], 0.65) : book.colour, [0, 0, 0], 0.3 * Math.abs(at - 0.4) ** 1.5);
  };
}

/** Extra pictures for the newsletter demo; returns their paths. */
export function writeNewsletterAssets(dir) {
  mkdirSync(dir, { recursive: true });
  const science = join(dir, 'science-placeholder.png');
  const hills = join(dir, 'hills-placeholder.png');
  writeFileSync(science, encodePng(1800, 960, volcanoPixel(1800, 960)));
  writeFileSync(hills, encodePng(2160, 600, hillsPixel(2160, 600)));
  const books = join(dir, 'books-placeholder.png');
  writeFileSync(books, encodePng(1800, 640, booksPixel(1800, 640)));
  return { science, hills, books };
}

export function placeholderLogoSvg(label = 'BIC') {
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" viewBox="0 0 400 400">',
    '<circle cx="200" cy="200" r="190" fill="#FFFFFF"/>',
    '<circle cx="200" cy="200" r="168" fill="none" stroke="#0B3D91" stroke-width="14"/>',
    `<text x="200" y="236" font-family="Helvetica" font-weight="bold" font-size="120" fill="#0B3D91" text-anchor="middle">${label}</text>`,
    '</svg>',
  ].join('\n');
}

/** Writes photo.png (1600x1000) and logo.svg into dir; returns their paths. */
export function writePlaceholderAssets(dir) {
  mkdirSync(dir, { recursive: true });
  const photo = join(dir, 'campus-placeholder.png');
  const logo = join(dir, 'logo-placeholder.svg');
  writeFileSync(photo, encodePng(1600, 1000, campusPixel(1600, 1000)));
  writeFileSync(logo, placeholderLogoSvg());
  return { photo, logo };
}
