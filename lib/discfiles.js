// The disc files SSXOnTourNX replaces (the program reads them in place of the
// disc's, from switch/ssxot/disc_files/), made from the player's own image.
// A copy of tools/disc_files.py in the SSXOnTourNX repository: the same edits,
// the same checks, the same bytes (test/package_node.mjs compares the two).
//
// data/config/input.cfg and input2.cfg are the game's control script, one per
// control scheme: riding is laid out as the other SSX ports on Switch (B jump,
// Y boost, A handplant, X or - reset, R L ZL ZR the four grabs).
// data/locale/feamer.loc and data/memcard/mcamer.loc are string tables: the
// riding hints name the Switch's buttons, and the memory card messages are
// worded as a Switch game words them.

export class DiscFilesError extends Error {}

function fail(message) {
  throw new DiscFilesError(message);
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Latin-1 both ways (TextDecoder's 'latin1' is really windows-1252).
function latin1(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return s;
}

function fromLatin1(s) {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    out[i] = s.charCodeAt(i) & 0xff;
  }
  return out;
}

// Replaces the one-line definition `name = ...;`.
function assign(text, name, expr) {
  const re = new RegExp(`^(${escapeRegExp(name)}\\s*=\\s*)[^;\\r\\n]*;`, 'gm');
  let n = 0;
  const out = text.replace(re, (m, head) => {
    n++;
    return `${head}${expr};`;
  });
  if (n !== 1) {
    fail(`input script: ${n} definitions of ${name}`);
  }
  return out;
}

// In every line starting with `prefix`, replaces `old` with `now`.
function subLines(text, prefix, old, now) {
  const re = new RegExp(`^${escapeRegExp(prefix)}[^\\r\\n]*`, 'gm');
  let n = 0;
  const out = text.replace(re, (m) => {
    n++;
    return m.split(old).join(now);
  });
  if (!n) {
    fail(`input script: no lines starting ${prefix}`);
  }
  return out;
}

function controls(text) {
  let t = text;
  t = assign(t, 'WipeoutRecover', 'Y.pressed');
  t = assign(t, 'JumpPressed', 'B.pressed');
  t = assign(t, 'JumpHeld', 'B');
  t = assign(t, 'BoostPressed', 'Y.pressed');
  t = assign(t, 'BoostHeld', 'Y');
  t = assign(t, 'Handplant', 'A');
  if (/^Tweak\s*=\s*B;/m.test(t)) { // scheme 1: tweak on boost (scheme 2: shoulders)
    t = assign(t, 'Tweak', 'Y');
  }
  t = assign(t, 'ResetPath', 'X.pressed');
  // The third grab was the pad's Y, now boost: it is Z (ZL). The handplant button was X.
  t = subLines(t, 'Trick', 'Y.held', 'Z.held');
  t = subLines(t, 'UberGrind', 'Y.held', 'Z.held');
  t = subLines(t, 'UberGrind', 'X.held', 'A.held');
  // Z was reset and the camera; now a grab, it must not also switch camera or
  // toggle frame stepping, and the grabs together not the free camera.
  t = assign(t, 'CameraInGameNext', '0');
  t = assign(t, 'FrameAdvanceToggle', '0');
  t = assign(t, 'CameraActivate', '0');
  // Menus drawn by the game's own code: back was Y.
  let n = 0;
  t = t.replace(/Y\.pressed(\s*\?\s*MenuKeyBack)/g, (m, rest) => {
    n++;
    return `B.pressed${rest}`;
  });
  if (n !== 1) {
    fail('input script: MenuKeyBack not found');
  }
  return t;
}

// The riding hints name the GameCube's buttons: each becomes the Switch button
// now doing that job. There must be HINTS of them.
const BUTTON_NAMES = { A: 'B', B: 'Y', X: 'A', Y: 'ZL' };
const HINTS = 8;
const BUTTON = /\b([ABXY])([\xa0 ])Button/g;
const STICK = /Control([\xa0 ])Stick/g;

// Messages about the memory card, its slots and power button, as a Switch game
// words them. Keyed by the disc's text (a no-break space written as a space);
// every one must be found. "\\n" is the two characters the tables hold.
export const SAVE_TEXT = {
  // data/locale/feamer.loc
  ['An autosave feature is available that will automatically save your progress through the ' +
  'game, and any settings changes you make. Autosave will overwrite without confirmation. ' +
  'When the following icon is displayed, do not touch the Memory Card or POWER Button.']:
    'An autosave feature is available that will automatically save your progress through the ' +
    'game, and any settings changes you make. Autosave will overwrite without confirmation. ' +
    'When the following icon is displayed, do not turn off the console.',
  ['Memory Card removed. Autosave disabled.']: 'Save data unavailable. Autosave disabled.',
  ['Memory Card Message']: 'Save Data',
  ['Saving Options. Please don\'t turn off your Xbox console.']:
    'Saving Options. Please don\'t turn off the console.',
  ['An error has occurred.\\nTurn the power off and refer\\nto the Nintendo GameCube\\n' +
  'Instruction Booklet for\\nfurther instructions.']:
    'An error has occurred.\\nPlease close the software\\nand start it again.',
  ['Please reconnect the Controller to\\nController Socket %d and press\\nSTART to continue.']:
    'Please reconnect the controller\\nand press + to continue.',
  // data/memcard/mcamer.loc
  ['Manage Memory Card']: 'Manage Save Data',
  ['Format']: 'Erase All',
  ['No Memory Card found in Slot %1.']: 'No save data storage found.',
  ['Wrong device in Slot %1. Please insert a Memory Card.']: 'Save data storage is unavailable.',
  ['The Memory Card in Slot %1 is corrupt and needs to be formatted. You will not be able to ' +
  'save game data if you continue.']:
    'The save data is corrupt and needs to be erased. You will not be able to save game ' +
    'data if you continue.',
  ['The Memory Card in Slot %1 is damaged and cannot be used. You will not be able to save ' +
  'game data if you continue.']:
    'The save data cannot be used. You will not be able to save game data if you continue.',
  ['"There is not enough free space on the Memory Card in Slot %1 to save. %2 requires %3 ' +
  'file(s) and %4 block(s) to save. Existing files may be loaded and overwritten. To manage ' +
  'the contents of your Memory Card, use the Memory Card Screen."']:
    'There is not enough free space in system memory to save. %2 requires %3 file(s) and ' +
    '%4 block(s) to save. Existing files may be loaded and overwritten.',
  ['The Memory Card in Slot %1 does not have sufficient space to save all types of new %2 ' +
  'save files.']:
    'There is not enough space in system memory to save all types of new %2 save files.',
  ['"Existing files may be loaded and overwritten. To manage the contents of your Memory ' +
  'Card, use the Memory Card Screen."']:
    'Existing files may be loaded and overwritten.',
  ['There is not enough free space on the Memory Card in Slot %1 to save. %2 requires %3 ' +
  'file(s) and %4 block(s) to save. Existing files may be loaded and overwritten.']:
    'There is not enough free space in system memory to save. %2 requires %3 file(s) and ' +
    '%4 block(s) to save. Existing files may be loaded and overwritten.',
  ['There is not enough free space on the Memory Card in Slot %1 to save new files. %2 ' +
  'requires %3 file(s) and %4 free block(s) to save a new %5 file and an additional %6 ' +
  'file(s) and %7 block(s) to overwrite. ']:
    'There is not enough free space in system memory to save new files. %2 requires %3 ' +
    'file(s) and %4 free block(s) to save a new %5 file and an additional %6 file(s) and ' +
    '%7 block(s) to overwrite. ',
  ['Overwrite the existing %1 %2 %3 on the Memory Card in Slot %4? Previously saved data ' +
  'will be lost.']:
    'Overwrite the existing %1 %2 %3? Previously saved data will be lost.',
  ['Ready to save. Do not touch the Memory Card in Slot %1 or the POWER Button.']:
    'Ready to save. Do not turn off the console.',
  ['Saving. Do not touch the Memory Card in Slot %1 or the POWER Button.']:
    'Saving. Do not turn off the console.',
  ['An error has occurred while saving to the Memory Card in Slot %1.']:
    'An error has occurred while saving.',
  ['The %1 %2 file on the Memory Card in Slot %3 is corrupt. This file must be deleted.']:
    'The %1 %2 file is corrupt. This file must be deleted.',
  ['Ready to Load. Do not touch the Memory Card in Slot %1 or the POWER Button.']:
    'Ready to load. Do not turn off the console.',
  ['Loading. Do not touch the Memory Card in Slot %1 or the POWER Button.']:
    'Loading. Do not turn off the console.',
  ['An error has occurred while loading from the Memory Card in Slot %1.']:
    'An error has occurred while loading.',
  ['Formatting will erase all previously saved data.']:
    'This will erase all previously saved data.',
  ['Formatting. Do not touch the Memory Card in Slot %1 or the POWER Button.']:
    'Erasing. Do not turn off the console.',
  ['Format failed. An error occurred while formatting the Memory Card in Slot %1.']:
    'Erase failed. An error occurred while erasing the save data.',
  ['Deleting. Do not touch the Memory Card in Slot %1 or the POWER Button.']:
    'Deleting. Do not turn off the console.',
  ['Delete failed. An error occurred while deleting game data from the Memory Card in Slot %1.']:
    'Delete failed. An error occurred while deleting game data.',
  ['Memory Card Slot %1']: 'System Memory',
};

function saveText(t, found) {
  const key = t.replace(/\xa0/g, ' ');
  if (!Object.prototype.hasOwnProperty.call(SAVE_TEXT, key)) {
    return t;
  }
  found.add(key);
  return SAVE_TEXT[key];
}

function utf16le(bytes) {
  let s = '';
  for (let i = 0; i + 1 < bytes.length; i += 2) {
    s += String.fromCharCode(bytes[i] | (bytes[i + 1] << 8));
  }
  return s;
}

function toUtf16le(s) {
  const out = new Uint8Array(s.length * 2);
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    out[i * 2] = c & 0xff;
    out[i * 2 + 1] = c >> 8;
  }
  return out;
}

// A .loc string table: a LOCH header, then chunks of tag and size. LOCL holds
// a string count, their offsets from the chunk's start, and the UTF-16 strings,
// each followed by two null characters (an empty one by one). Each string goes
// through change(); the chunk is laid out again at its old size, padded, so the
// chunks after it stay put. Laid out unchanged, the file is the disc's.
function rewriteLoc(name, data, change) {
  const v = view(data);
  if (String.fromCharCode(...data.subarray(0, 4)) !== 'LOCH') {
    fail(`${name}: not the expected string table`);
  }
  const tag = (at) => String.fromCharCode(...data.subarray(at, at + 4));
  let loc = v.getUint32(4, true);
  while (tag(loc) !== 'LOCL') {
    const step = loc + 8 <= data.length ? v.getUint32(loc + 4, true) : 0;
    if (loc + 8 > data.length || step === 0) {
      fail(`${name}: no LOCL chunk`);
    }
    loc += step;
  }
  const size = v.getUint32(loc + 4, true);
  const count = v.getUint32(loc + 12, true);
  const offs = [];
  for (let i = 0; i < count; i++) {
    offs.push(v.getUint32(loc + 16 + 4 * i, true));
  }
  const unique = [...new Set(offs)].sort((a, b) => a - b);
  const strings = new Map();
  for (const o of unique) {
    const a = loc + o;
    let e = a;
    while (!(data[e] === 0 && data[e + 1] === 0)) {
      e += 2;
    }
    strings.set(o, change(utf16le(data.subarray(a, e))));
  }
  const first = 16 + 4 * count;
  const parts = [];
  const moved = new Map();
  let bodyLength = 0;
  for (const o of unique) {
    moved.set(o, first + bodyLength);
    const s = strings.get(o);
    const enc = toUtf16le(s);
    parts.push(enc, new Uint8Array(s ? 4 : 2));
    bodyLength += enc.length + (s ? 4 : 2);
  }
  if (first + bodyLength > size) {
    fail(`${name}: the reworded strings do not fit`);
  }
  const out = new Uint8Array(data.length);
  out.set(data);
  const chunk = new Uint8Array(size); // zero padded
  const c = view(chunk);
  chunk.set([0x4c, 0x4f, 0x43, 0x4c]); // LOCL
  c.setUint32(4, size, true);
  c.setUint32(8, 0, true);
  c.setUint32(12, count, true);
  offs.forEach((o, i) => c.setUint32(16 + 4 * i, moved.get(o), true));
  let at = first;
  for (const p of parts) {
    chunk.set(p, at);
    at += p.length;
  }
  out.set(chunk, loc);
  return out;
}

function view(bytes) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

// The four files, in order, as { path, bytes }. readFile(path) gives a disc
// file's bytes.
export async function makeDiscFiles(readFile) {
  const found = new Set();
  const out = [];
  const pad = (path, bytes, size, fill) => {
    if (bytes.length > size) {
      fail(`${path}: ${bytes.length} bytes, longer than the disc's ${size}`);
    }
    const full = new Uint8Array(size).fill(fill);
    full.set(bytes);
    return full;
  };
  for (const path of ['data/config/input.cfg', 'data/config/input2.cfg']) {
    const data = await readFile(path);
    out.push({ path, bytes: pad(path, fromLatin1(controls(latin1(data))), data.length, 0x20) });
  }
  {
    const path = 'data/locale/feamer.loc';
    const data = await readFile(path);
    let hints = 0;
    const change = (t) => {
      BUTTON.lastIndex = 0;
      if (BUTTON.test(t)) {
        hints++;
      }
      let now = t.replace(BUTTON, (m, b, space) => `${BUTTON_NAMES[b]}${space}Button`);
      now = now.replace(STICK, (m, space) => `Left${space}Stick`);
      return saveText(now, found);
    };
    const bytes = rewriteLoc('feamer.loc', data, change);
    if (hints !== HINTS) {
      fail(`feamer.loc: ${hints} riding hints name a button, expected ${HINTS}`);
    }
    out.push({ path, bytes: pad(path, bytes, data.length, 0) });
  }
  {
    const path = 'data/memcard/mcamer.loc';
    const data = await readFile(path);
    const bytes = rewriteLoc('mcamer.loc', data, (t) => saveText(t, found));
    const missing = Object.keys(SAVE_TEXT).filter((k) => !found.has(k));
    if (missing.length) {
      fail(`save messages not found: ${missing.join(' | ')}`);
    }
    out.push({ path, bytes: pad(path, bytes, data.length, 0) });
  }
  return out;
}
