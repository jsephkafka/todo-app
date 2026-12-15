// 아이콘 PNG 생성 (외부 패키지 없이): 파란 둥근 사각형 + 흰 체크 표시
const fs = require('fs'), zlib = require('zlib'), path = require('path');
function crc32(buf) { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let crc = -1; for (const b of buf) crc = t[(crc ^ b) & 255] ^ (crc >>> 8); return (crc ^ -1) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, c]); }
function distSeg(px, py, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; let t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy); t = Math.max(0, Math.min(1, t)); const x = ax + t * dx - px, y = ay + t * dy - py; return Math.sqrt(x * x + y * y); }
function make(size, file, pad) {
  const S = 4, raw = Buffer.alloc((size * 4 + 1) * size), k = size / 512, p = (pad || 0) * size;
  const inner = size - 2 * p, kk = inner / 512, r = 112 * kk;
  const pts = [[146, 268], [224, 346], [376, 178]].map(([x, y]) => [p + x * kk, p + y * kk]), w = 24 * kk;
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let bg = 0, fg = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) {
        const X = x + (sx + .5) / S, Y = y + (sy + .5) / S;
        const cx = Math.min(Math.max(X, p + r), size - p - r), cy = Math.min(Math.max(Y, p + r), size - p - r);
        const inRect = pad === -1 ? true : ((X - cx) ** 2 + (Y - cy) ** 2 <= r * r);
        if (inRect) { bg++; if (distSeg(X, Y, ...pts[0], ...pts[1]) <= w || distSeg(X, Y, ...pts[1], ...pts[2]) <= w) fg++; }
      }
      const a = bg / (S * S), f = bg ? fg / bg : 0, o = y * (size * 4 + 1) + 1 + x * 4;
      raw[o] = Math.round(0x25 + (255 - 0x25) * f); raw[o + 1] = Math.round(0x64 + (255 - 0x64) * f); raw[o + 2] = Math.round(0xcf + (255 - 0xcf) * f); raw[o + 3] = Math.round(a * 255);
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
const root = path.join(__dirname, '..');
make(192, path.join(root, 'web/icon-192.png'));
make(512, path.join(root, 'web/icon-512.png'));
make(512, path.join(root, 'build/icon.png'));
make(32, path.join(root, 'electron/tray.png'));
console.log('icons ok');
