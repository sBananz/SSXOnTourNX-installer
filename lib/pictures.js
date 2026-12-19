// The one Switch picture that needs the player's disc: the paper behind the
// Controls screen's pad, with the lines from each label to the Switch button
// doing its job. Its texels come from the image; the lines are a mask that
// ships with the installer (assets/paper_lines.mask, made by
// tools/pad_pictures.py --installer). A copy of read_paper, upscale and blend
// in that file: the same integer steps, the same bytes.
// The other pictures need nothing from the disc and ship ready-made
// (assets/textures/).

export class PicturesError extends Error {}

// The paper: in data/fe/screens/screens.viv, the Controls screen's archive,
// in that its texture pack, at these bytes; 256x128 CI8 with an RGB5A3 palette.
const ARCHIVE = 'data/fe/screens/screens.viv';
const SCREEN = 'data/fe/screens/ssx/fe/options/controlsetup.big';
const PACK = 'controlsetup.gsh';
const TEXELS_AT = 168352;
const TEXELS_SHA1 = 'abf14cc5'; // the first 8 hex digits
export const PAPER_NAME = 'a2171dfce047bfb6';
const W = 256;
const H = 128;
const SCALE = 4;
const LINE_RGBA = [248, 200, 51, 255];

function view(bytes) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

// An EA BIG archive: a count at 8, then from 16 entries of offset, size (big
// endian) and a null-ended name.
function bigEntries(b) {
  const v = view(b);
  const n = v.getUint32(8);
  const out = new Map();
  let p = 16;
  for (let i = 0; i < n; i++) {
    const o = v.getUint32(p);
    const s = v.getUint32(p + 4);
    let e = p + 8;
    let name = '';
    while (b[e]) {
      name += String.fromCharCode(b[e++]);
    }
    out.set(name, [o, s]);
    p = e + 1;
  }
  return out;
}

// EA's RefPack (the 10 FB header): LZ77 with literal runs.
export function refpack(d) {
  const b0 = d[0];
  let p = 2;
  if (b0 & 0x01) {
    p += b0 & 0x80 ? 4 : 3;
  }
  const n = b0 & 0x80 ? 4 : 3;
  let size = 0;
  for (let i = 0; i < n; i++) {
    size = size * 256 + d[p + i];
  }
  p += n;
  const out = new Uint8Array(size);
  let o = 0;
  while (p < d.length) {
    const c = d[p];
    let plain;
    let ln;
    let off;
    if (c < 0x80) {
      plain = c & 3; ln = ((c & 0x1c) >> 2) + 3; off = ((c & 0x60) << 3) + d[p + 1] + 1;
      p += 2;
    } else if (c < 0xc0) {
      plain = (d[p + 1] >> 6) & 3; ln = (c & 0x3f) + 4; off = ((d[p + 1] & 0x3f) << 8) + d[p + 2] + 1;
      p += 3;
    } else if (c < 0xe0) {
      plain = c & 3; ln = ((c & 0x0c) << 6) + d[p + 3] + 5;
      off = ((c & 0x10) << 12) + (d[p + 1] << 8) + d[p + 2] + 1;
      p += 4;
    } else if (c < 0xfc) {
      plain = ((c & 0x1f) << 2) + 4; ln = 0; off = 0;
      p += 1;
    } else {
      for (let i = 0; i < (c & 3); i++) {
        out[o++] = d[p + 1 + i];
      }
      break;
    }
    if (o + plain + ln > size) {
      throw new PicturesError('refpack: the data runs past its size');
    }
    for (let i = 0; i < plain; i++) {
      out[o++] = d[p + i];
    }
    p += plain;
    for (let i = 0; i < ln; i++, o++) {
      out[o] = out[o - off];
    }
  }
  if (o !== size) {
    throw new PicturesError(`refpack: ${o} bytes, expected ${size}`);
  }
  return out;
}

function rgb5a3(v) {
  if (v & 0x8000) {
    return [Math.floor(((v >> 10) & 31) * 255 / 31), Math.floor(((v >> 5) & 31) * 255 / 31),
      Math.floor((v & 31) * 255 / 31), 255];
  }
  return [((v >> 8) & 15) * 17, ((v >> 4) & 15) * 17, (v & 15) * 17, Math.floor(((v >> 12) & 7) * 255 / 7)];
}

async function sha1Hex(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-1', bytes));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// The paper as W x H RGBA.
export async function readPaper(readFile) {
  const viv = await readFile(ARCHIVE);
  const screenAt = bigEntries(viv).get(SCREEN);
  if (!screenAt) {
    throw new PicturesError('the Controls screen is not in the disc image where expected');
  }
  const screen = viv.subarray(screenAt[0], screenAt[0] + screenAt[1]);
  const packAt = bigEntries(screen).get(PACK);
  if (!packAt) {
    throw new PicturesError('the Controls screen\'s textures are not where expected');
  }
  const gsh = refpack(screen.subarray(packAt[0], packAt[0] + packAt[1]));
  const texels = gsh.subarray(TEXELS_AT, TEXELS_AT + W * H);
  if ((await sha1Hex(texels)).slice(0, 8) !== TEXELS_SHA1) {
    throw new PicturesError('the Controls screen\'s paper is not where expected (another disc?)');
  }
  const pv = view(gsh);
  const lut = [];
  for (let i = 0; i < 256; i++) {
    lut.push(rgb5a3(pv.getUint16(TEXELS_AT + W * H + 32 + 2 * i)));
  }
  const img = new Uint8Array(W * H * 4);
  let k = 0;
  for (let ty = 0; ty < H; ty += 4) { // CI8: 8x4 tiles
    for (let tx = 0; tx < W; tx += 8) {
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 8; x++) {
          img.set(lut[texels[k++]], ((ty + y) * W + tx + x) * 4);
        }
      }
    }
  }
  return img;
}

// SCALE times larger: colours weighted by alpha, each output texel the
// bilinear mix of the two nearest texels on each axis (weights in eighths,
// edges clamped), the weighting then removed.
export function upscale(img, w = W, h = H) {
  const pre = new Int32Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const a = img[i * 4 + 3];
    for (let c = 0; c < 3; c++) {
      pre[i * 4 + c] = Math.floor((img[i * 4 + c] * a + 127) / 255);
    }
    pre[i * 4 + 3] = a;
  }
  const FRAC = [5, 7, 1, 3];
  const axis = (n) => {
    const first = [];
    const second = [];
    const frac = [];
    for (let o = 0; o < n * 4; o++) {
      const i = o >> 2;
      const j = o & 3;
      const f = j < 2 ? i - 1 : i;
      first.push(Math.min(Math.max(f, 0), n - 1));
      second.push(Math.min(Math.max(f + 1, 0), n - 1));
      frac.push(FRAC[j]);
    }
    return { first, second, frac };
  };
  const X = axis(w);
  const Y = axis(h);
  const ow = w * 4;
  const oh = h * 4;
  const out = new Uint8Array(ow * oh * 4);
  const v = [0, 0, 0, 0];
  for (let y = 0; y < oh; y++) {
    const fy = Y.frac[y];
    const r0 = Y.first[y] * w;
    const r1 = Y.second[y] * w;
    for (let x = 0; x < ow; x++) {
      const fx = X.frac[x];
      const c0 = X.first[x];
      const c1 = X.second[x];
      for (let c = 0; c < 4; c++) {
        const p00 = pre[(r0 + c0) * 4 + c];
        const p01 = pre[(r0 + c1) * 4 + c];
        const p10 = pre[(r1 + c0) * 4 + c];
        const p11 = pre[(r1 + c1) * 4 + c];
        v[c] = Math.floor(((8 - fy) * ((8 - fx) * p00 + fx * p01) + fy * ((8 - fx) * p10 + fx * p11) + 32) / 64);
      }
      const o = (y * ow + x) * 4;
      const al = v[3];
      for (let c = 0; c < 3; c++) {
        out[o + c] = al > 0 ? Math.min(255, Math.floor((v[c] * 255 + (al >> 1)) / al)) : 0;
      }
      out[o + 3] = al;
    }
  }
  return out;
}

// The line colour laid over rgba through mask (one byte a texel, 0-255).
export function blend(rgba, mask) {
  const out = new Uint8Array(rgba.length);
  for (let i = 0; i < mask.length; i++) {
    const m = mask[i];
    for (let c = 0; c < 4; c++) {
      out[i * 4 + c] = Math.floor((rgba[i * 4 + c] * (255 - m) + LINE_RGBA[c] * m + 127) / 255);
    }
  }
  return out;
}

// The finished paper texture (.rgba bytes), from the disc and the lines' mask.
export async function paperPicture(readFile, mask) {
  if (mask.length !== W * SCALE * H * SCALE) {
    throw new PicturesError('the lines\' mask is not the expected size');
  }
  return blend(upscale(await readPaper(readFile)), mask);
}
