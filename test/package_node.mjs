// Runs the page's identification and packaging code in Node on a synthetic
// GameCube disc image (a fake main.dol and made-up control scripts and string
// tables, no game data), writes the zips to a temporary folder and checks them
// with Python's zipfile.
// Usage: node test/package_node.mjs [<real SSX On Tour.iso> [<SSXOnTourNX checkout>]]
// With a real image it also makes the full package from it; with the
// repository too, it checks the package's disc_files/ and textures/ are byte
// for byte what tools/disc_files.py, button_icons.py and pad_pictures.py make.
// Adapted from SSX3NX-installer, from defjam-sw-installer (R-drg), itself from
// the-simpsons-game-nx-installer.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createPackage, identifyGame, ROOT, sha256 } from '../lib/installer.js';
import { makeDiscFiles, SAVE_TEXT } from '../lib/discfiles.js';
import { refpack } from '../lib/pictures.js';

let failed = 0;
function expect(condition, what) {
  console.log(`${condition ? 'ok  ' : 'FAIL'} ${what}`);
  if (!condition) {
    failed++;
  }
}

const python = process.platform === 'win32' ? 'python' : 'python3';
const latin1 = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));

function utf16(s) {
  const out = new Uint8Array(s.length * 2);
  for (let i = 0; i < s.length; i++) {
    out[i * 2] = s.charCodeAt(i) & 0xff;
    out[i * 2 + 1] = s.charCodeAt(i) >> 8;
  }
  return out;
}

// A .loc string table: LOCH, then a LOCL chunk with room to spare, then LOCT.
function fakeLoc(strings, spare = 4096) {
  const count = strings.length;
  const first = 16 + 4 * count;
  const parts = strings.map((s) => [utf16(s), new Uint8Array(s ? 4 : 2)]).flat();
  const body = parts.reduce((n, p) => n + p.length, 0);
  const size = first + body + spare;
  const out = new Uint8Array(16 + size + 8);
  const v = new DataView(out.buffer);
  out.set(latin1('LOCH'));
  v.setUint32(4, 16, true);
  out.set(latin1('LOCL'), 16);
  v.setUint32(20, size, true);
  v.setUint32(28, count, true);
  let at = first;
  strings.forEach((s, i) => {
    v.setUint32(16 + 16 + 4 * i, at, true);
    at += utf16(s).length + (s ? 4 : 2);
  });
  at = 16 + first;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  out.set(latin1('LOCT'), 16 + size);
  return out;
}

// The lines the control-script edits look for, in the game's form.
function fakeScript(tweakOnBoost) {
  return [
    'WipeoutRecover = A.pressed;',
    'JumpPressed = A.pressed;',
    'JumpHeld = A;',
    'BoostPressed = B.pressed;',
    'BoostHeld = B;',
    'Handplant = X;',
    tweakOnBoost ? 'Tweak = B;' : 'Tweak = L | R;',
    'ResetPath = Z.pressed;',
    'Trick3 = Y.held;',
    'UberGrind1 = X.held & Y.held;',
    'CameraInGameNext = Z.pressed;',
    'FrameAdvanceToggle = Z.pressed & Start;',
    'CameraActivate = L & R & Z;',
    'MenuBack = Y.pressed ? MenuKeyBack : 0;',
    '',
  ].join('\r\n') + ' '.repeat(64);
}

const HINTS = ['Press the A Button to jump.', 'Hold the B Button to boost.', 'X Button: handplant.',
  'Y Button grabs.', 'Tap the A Button.', 'Use the Control Stick.', 'B Button again.', 'X Button again.', 'Y Button again.'];
const feamer = fakeLoc(['', 'Title', ...HINTS, 'Memory Card Message']);
const mcamer = fakeLoc(Object.keys(SAVE_TEXT).filter((k) => k !== 'Memory Card Message'));

// A DOL header: one text section at 0x100 of 0x700 bytes.
function fakeDol(salt) {
  const dol = new Uint8Array(0x800);
  const v = new DataView(dol.buffer);
  v.setUint32(0, 0x100);
  v.setUint32(0x90, 0x700);
  dol[0x400] = salt;
  return dol;
}

// A GameCube image: header, DOL, file table, files.
function fakeImage(gameId, dol, files) {
  const names = [];
  const entries = [{ dir: true, name: '', a: 0, b: 0 }];
  const tree = {};
  for (const f of files) {
    let node = tree;
    const parts = f.path.split('/');
    for (const p of parts.slice(0, -1)) {
      node = node[p] ??= {};
    }
    node[parts[parts.length - 1]] = f.bytes;
  }
  const blobs = [];
  const walk = (node, parent) => {
    for (const [name, value] of Object.entries(node)) {
      if (value instanceof Uint8Array) {
        entries.push({ dir: false, name, bytes: value });
        blobs.push(entries[entries.length - 1]);
      } else {
        const index = entries.length;
        const e = { dir: true, name, a: parent, b: 0 };
        entries.push(e);
        walk(value, index);
        e.b = entries.length;
      }
    }
  };
  walk(tree, 0);
  entries[0].b = entries.length;
  let nameBytes = [];
  for (const e of entries) {
    e.nameAt = nameBytes.length;
    nameBytes = nameBytes.concat([...latin1(e.name), 0]);
  }
  const fstOffset = 0x440 + dol.length;
  const fstSize = entries.length * 12 + nameBytes.length;
  let at = Math.ceil((fstOffset + fstSize) / 32) * 32;
  for (const e of blobs) {
    e.a = at;
    e.b = e.bytes.length;
    at = Math.ceil((at + e.b) / 32) * 32;
  }
  const image = new Uint8Array(at);
  const v = new DataView(image.buffer);
  image.set(latin1(gameId));
  v.setUint32(0x1c, 0xc2339f3d);
  image.set(latin1('Test Game'), 0x20);
  v.setUint32(0x420, 0x440);
  v.setUint32(0x424, fstOffset);
  v.setUint32(0x428, fstSize);
  image.set(dol, 0x440);
  entries.forEach((e, i) => {
    const o = fstOffset + i * 12;
    v.setUint32(o, (e.dir ? 0x01000000 : 0) | (i ? e.nameAt : 0));
    v.setUint32(o + 4, e.a);
    v.setUint32(o + 8, e.b);
  });
  image.set(nameBytes, fstOffset + entries.length * 12);
  for (const e of blobs) {
    image.set(e.bytes, e.a);
  }
  return new Blob([image]);
}

function fileSink(target) {
  const fd = fs.openSync(target, 'w');
  return {
    async write(bytes) {
      fs.writeSync(fd, bytes);
    },
    async close() {
      fs.closeSync(fd);
    },
  };
}

function zipEntries(zip) {
  const out = execFileSync(python, ['-c', `
import sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
bad = z.testzip()
print("BAD " + bad if bad else "CRC-OK")
for i in z.infolist(): print(i.filename, i.file_size)
`, zip]).toString().trim().split(/\r?\n/);
  return { crcOk: out[0] === 'CRC-OK', entries: out.slice(1) };
}

const disc = [
  { path: 'data/config/input.cfg', bytes: latin1(fakeScript(true)) },
  { path: 'data/config/input2.cfg', bytes: latin1(fakeScript(false)) },
  { path: 'data/locale/feamer.loc', bytes: feamer },
  { path: 'data/memcard/mcamer.loc', bytes: mcamer },
];
const dol = fakeDol(1);
const image = fakeImage('GXOE69', dol, disc);
const manifest = {
  version: 'test',
  builds: [{ edition: 'test disc', dol_sha256: await sha256(dol), nro: 'ssxot.nro', nro_sha256: 'x' }],
};
const release = {
  manifest,
  nro: new Uint8Array([0x4e, 0x52, 0x4f, 0x30]),
  readme: new TextEncoder().encode('readme\n'),
  licenses: new TextEncoder().encode('licences\n'),
  textures: [],
  paperMask: new Uint8Array(1024 * 512),
};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ssxontournx-test-'));

const id = await identifyGame(image, manifest);
expect(id.build && id.gameId === 'GXOE69' && id.dolSize === 0x800, 'the supported executable is recognised, its size read');
const other = await identifyGame(fakeImage('GXOP69', fakeDol(2), disc), manifest);
expect(!other.build && /^GXO.69$/.test(other.gameId), 'another release of the game is told apart by its game ID');
let notIso = false;
try {
  await identifyGame(new Blob([new Uint8Array(0x2000)]), manifest);
} catch (error) {
  notIso = error.code === 'notIsoDetail';
}
expect(notIso, 'what is not a GameCube image is refused');

const readDisc = async (p) => disc.find((f) => f.path === p).bytes;
const made = await makeDiscFiles(readDisc);
const text = (i) => String.fromCharCode(...made[i].bytes);
expect(made.every((f, i) => f.bytes.length === disc[i].bytes.length), 'disc files keep their sizes');
expect(/^JumpPressed = B\.pressed;/m.test(text(0)) && /^BoostHeld = Y;/m.test(text(0)) && /^Tweak = Y;/m.test(text(0))
  && /^Tweak = L \| R;/m.test(text(1)) && /^Trick3 = Z\.held;/m.test(text(0)) && /^UberGrind1 = A\.held & Z\.held;/m.test(text(0))
  && /^CameraActivate = 0;/m.test(text(0)) && /B\.pressed \? MenuKeyBack/.test(text(0)), 'control scripts: the Switch layout');
const locText = (bytes) => new TextDecoder('utf-16le').decode(bytes);
expect(locText(made[2].bytes).includes('Press the B Button to jump.') && locText(made[2].bytes).includes('Hold the Y Button')
  && locText(made[2].bytes).includes('ZL Button grabs.') && locText(made[2].bytes).includes('Left Stick')
  && locText(made[2].bytes).includes('Save Data') && String.fromCharCode(...made[2].bytes.subarray(-8, -4)) === 'LOCT',
  'riding hints name the Switch buttons, the chunk after the strings stays');
expect(locText(made[3].bytes).includes('Ready to save. Do not turn off the console.')
  && !locText(made[3].bytes).includes('Memory Card in Slot'), 'save messages worded for the Switch');
let short = false;
try {
  await makeDiscFiles(async (p) => (p.endsWith('feamer.loc') ? fakeLoc(HINTS.slice(0, 7)) : readDisc(p)));
} catch {
  short = true;
}
expect(short, 'a string table without the expected hints is refused');
const unchanged = await makeDiscFiles(async (p) => (p.endsWith('mcamer.loc') ? fakeLoc([...Object.keys(SAVE_TEXT), 'x', ''], 64) : readDisc(p)));
expect(unchanged.length === 4, 'a table with room to spare and an empty string is laid out again');

// RefPack: a literal run, a back reference and the end code.
const packed = new Uint8Array([0x10, 0xfb, 0, 0, 10, 0xe0, 1, 2, 3, 4, 0x0c, 3, 0xfc]);
expect(JSON.stringify([...refpack(packed)]) === JSON.stringify([1, 2, 3, 4, 1, 2, 3, 4, 1, 2]), 'RefPack decodes');

let size = 0;
const upd = path.join(dir, 'SSXOnTourNX-update.zip');
await createPackage(image, release, fileSink(upd), () => {}, () => {}, (s) => (size = s), { update: true });
const updZip = zipEntries(upd);
expect(updZip.crcOk && fs.statSync(upd).size === size && JSON.stringify(updZip.entries) === JSON.stringify([
  `${ROOT}/ssxot.nro 4`, `${ROOT}/README.txt 7`, `${ROOT}/LICENSES.txt 9`]),
  'update package: program, README and licences only');

let refused = false;
try {
  await createPackage(fakeImage('GXOE69', fakeDol(3), disc), release, fileSink(path.join(dir, 'x.zip')));
} catch {
  refused = true;
}
expect(refused, 'an executable with no build is refused');

const [realImage, repo] = process.argv.slice(2);
if (realImage) {
  const assets = new URL('../assets/', import.meta.url);
  const names = JSON.parse(fs.readFileSync(new URL('textures.json', assets)));
  const real = {
    ...release,
    manifest: JSON.parse(fs.readFileSync(new URL('../release/manifest.json', import.meta.url))),
    textures: names.map((name) => ({ name, bytes: new Uint8Array(fs.readFileSync(new URL(`textures/${name}`, assets))) })),
    paperMask: new Uint8Array(fs.readFileSync(new URL('paper_lines.mask', assets))),
  };
  const blob = await fs.openAsBlob(realImage);
  const known = await identifyGame(blob, real.manifest);
  expect(known.build, `real image: ${known.gameId}, executable ${known.dolHash.slice(0, 16)}… known to release/manifest.json`);
  const full = path.join(dir, 'SSXOnTourNX.zip');
  await createPackage(blob, real, fileSink(full), () => {}, () => {}, (s) => (size = s));
  const fullZip = zipEntries(full);
  expect(fullZip.crcOk && fs.statSync(full).size === size, `real image: full package, every CRC checks, size exact (${size})`);
  expect(fullZip.entries.length === 3 + 4 + names.length + 1 + 1
    && fullZip.entries[fullZip.entries.length - 1] === `${ROOT}/rom/SSX On Tour.iso ${blob.size}`,
    `real image: ${fullZip.entries.length} files, the image last`);
  if (repo) {
    const ref = path.join(dir, 'ref');
    execFileSync(python, [path.join(repo, 'tools/disc_files.py'), realImage, path.join(ref, 'disc_files')]);
    execFileSync(python, [path.join(repo, 'tools/button_icons.py'), path.join(ref, 'textures')]);
    execFileSync(python, [path.join(repo, 'tools/pad_pictures.py'), path.join(ref, 'textures'), realImage]);
    const out = path.join(dir, 'unzipped');
    execFileSync(python, ['-c', 'import sys, zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', full, out]);
    const pkg = path.join(out, ROOT);
    const listed = (d) => fs.readdirSync(d, { recursive: true }).filter((f) => fs.statSync(path.join(d, f)).isFile());
    const want = [...listed(path.join(ref, 'disc_files')).map((f) => `disc_files/${f}`),
      ...listed(path.join(ref, 'textures')).filter((f) => f.endsWith('.rgba')).map((f) => `textures/${f}`)];
    const differ = want.filter((f) => !fs.existsSync(path.join(pkg, f))
      || Buffer.compare(fs.readFileSync(path.join(pkg, f)), fs.readFileSync(path.join(ref, f))) !== 0);
    expect(!differ.length, `real image: ${want.length} disc files and pictures identical to the repository's tools`
      + (differ.length ? ` (differ: ${differ.join(', ')})` : ''));
  }
}

fs.rmSync(dir, { recursive: true, force: true });
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
