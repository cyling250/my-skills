// academic-word · 示例插图（纯 Node 生成的 600×360 PNG 示意折线图，供示例文档/底版演示 Figure 样式）
import zlib from 'zlib';

function crc32(buf) { let c, t = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } let r = 0xFFFFFFFF; for (const b of buf) r = t[(r ^ b) & 0xFF] ^ (r >>> 8); return (r ^ 0xFFFFFFFF) >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }

export function makeDemoChart() {
  const W = 1200, H = 720, px = Buffer.alloc(W * H * 3, 255);
  const set = (x, y, r, g, b) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const i = (y * W + x) * 3; px[i] = r; px[i + 1] = g; px[i + 2] = b; };
  const rect = (x0, y0, x1, y1, r, g, b) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, r, g, b); };
  const line = (x0, y0, x1, y1, r, g, b, w = 3) => { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2; for (let i = 0; i <= n; i++) { const x = Math.round(x0 + (x1 - x0) * i / n), y = Math.round(y0 + (y1 - y0) * i / n); rect(x - (w >> 1), y - (w >> 1), x + (w >> 1), y + (w >> 1), r, g, b); } };
  rect(0, 0, W - 1, H - 1, 255, 255, 255);
  for (let gy = 130; gy <= 640; gy += 102) line(100, gy, 1130, gy, 226, 229, 233, 1);
  line(100, 90, 100, 660, 60, 60, 60, 3); line(100, 660, 1130, 660, 60, 60, 60, 3);
  line(100, 90, 92, 104, 60, 60, 60, 3); line(100, 90, 108, 104, 60, 60, 60, 3);
  line(1130, 660, 1116, 652, 60, 60, 60, 3); line(1130, 660, 1116, 668, 60, 60, 60, 3);
  const pts = [];
  for (let x = 110; x <= 1120; x += 6) {
    const u = (x - 110) / 1010;
    const y1 = 655 - 430 * (0.22 + 0.07 * Math.sin(u * 4.7) + 0.04 * Math.sin(u * 12.3) + 0.60 * u);
    const y2 = 655 - 430 * (0.78 - 0.07 * Math.sin(u * 3.9 + 0.8) - 0.60 * u + 0.04 * Math.sin(u * 10.3));
    pts.push([x, Math.max(110, Math.min(648, y1)), Math.max(110, Math.min(648, y2))]);
  }
  for (let i = 1; i < pts.length; i++) {
    line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], 31, 78, 121, 4);
    line(pts[i - 1][0], pts[i - 1][2], pts[i][0], pts[i][2], 192, 0, 0, 4);
  }
  line(870, 108, 950, 108, 31, 78, 121, 5); line(870, 158, 950, 158, 192, 0, 0, 5);
  const OW = 600, OH = 360, out = Buffer.alloc(OW * OH * 3);
  for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) {
    let r = 0, g = 0, b = 0;
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const i = ((y * 2 + dy) * W + x * 2 + dx) * 3; r += px[i]; g += px[i + 1]; b += px[i + 2]; }
    const o = (y * OW + x) * 3; out[o] = r >> 2; out[o + 1] = g >> 2; out[o + 2] = b >> 2;
  }
  const raw = Buffer.alloc(OH * (OW * 3 + 1));
  for (let y = 0; y < OH; y++) { raw[y * (OW * 3 + 1)] = 0; out.copy(raw, y * (OW * 3 + 1) + 1, y * OW * 3, (y + 1) * OW * 3); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(OW, 0); ihdr.writeUInt32BE(OH, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
