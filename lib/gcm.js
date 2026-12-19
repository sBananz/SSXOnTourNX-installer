// Reads a GameCube disc image (GCM, a plain .iso): its header, its executable
// (main.dol) and its file table, so single files can be read from the image
// without loading it. Written for SSXOnTourNX.
//
// The layout: the game ID at 0 (six ASCII characters), the GameCube magic
// 0xC2339F3D at 0x1C, the game's name at 0x20; at 0x420 the DOL's offset, at
// 0x424 the file table's offset and size. The file table (FST) is entries of
// 12 bytes -- a directory flag and a 24-bit name offset, then offset and size
// (a directory: its parent and the index after its last entry) -- followed by
// the names.

const MAGIC = 0xc2339f3d;

export class GcmError extends Error {}

async function readBytes(file, offset, length) {
  return new Uint8Array(await file.slice(offset, offset + length).arrayBuffer());
}

function view(bytes) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function ascii(bytes) {
  let s = '';
  for (const b of bytes) {
    if (!b) {
      break;
    }
    s += String.fromCharCode(b);
  }
  return s;
}

// The DOL's size: the end of its furthest section (7 code, 11 data; offsets at
// 0, sizes at 0x90).
export function dolSize(header) {
  const v = view(header);
  let end = 0x100;
  for (let i = 0; i < 18; i++) {
    const offset = v.getUint32(i * 4);
    const size = v.getUint32(0x90 + i * 4);
    if (size) {
      end = Math.max(end, offset + size);
    }
  }
  return end;
}

// file: a Blob (or { size, slice }) holding the image.
// Returns { gameId, name, dol: { offset, size }, files: Map(path -> { offset, size }), read(offset, length) }.
export async function openGcm(file) {
  if (file.size < 0x440) {
    throw new GcmError('too small to be a GameCube disc image');
  }
  const header = await readBytes(file, 0, 0x440);
  const h = view(header);
  if (h.getUint32(0x1c) !== MAGIC) {
    throw new GcmError('it is not a plain GameCube .iso (a compressed .rvz, .ciso or .nkit image has to be converted to .iso first)');
  }
  const gameId = ascii(header.subarray(0, 6));
  const name = ascii(header.subarray(0x20, 0x60));
  const dolOffset = h.getUint32(0x420);
  const fstOffset = h.getUint32(0x424);
  const fstSize = h.getUint32(0x428);
  if (dolOffset + 0x100 > file.size || fstOffset + fstSize > file.size || fstSize < 12) {
    throw new GcmError('the disc image is cut short');
  }
  const dolHeader = await readBytes(file, dolOffset, 0x100);
  const dol = { offset: dolOffset, size: dolSize(dolHeader) };
  if (dol.offset + dol.size > file.size) {
    throw new GcmError('the disc image is cut short');
  }

  const fst = await readBytes(file, fstOffset, fstSize);
  const f = view(fst);
  const count = f.getUint32(8);
  const names = count * 12;
  if (names > fst.length) {
    throw new GcmError('the disc image\'s file table is damaged');
  }
  const nameAt = (offset) => {
    let s = '';
    for (let i = names + offset; i < fst.length && fst[i]; i++) {
      s += String.fromCharCode(fst[i]);
    }
    return s;
  };
  const files = new Map();
  const dirs = []; // [end index, name]
  for (let i = 1; i < count; i++) {
    while (dirs.length && i >= dirs[dirs.length - 1][0]) {
      dirs.pop();
    }
    const e = i * 12;
    const isDir = fst[e] === 1;
    const name = nameAt(f.getUint32(e) & 0xffffff);
    const a = f.getUint32(e + 4);
    const b = f.getUint32(e + 8);
    if (isDir) {
      dirs.push([b, name]);
    } else {
      files.set([...dirs.map((d) => d[1]), name].join('/'), { offset: a, size: b });
    }
  }
  return {
    gameId,
    name,
    dol,
    files,
    read: (offset, length) => readBytes(file, offset, length),
    async readFile(path) {
      const entry = files.get(path);
      if (!entry) {
        throw new GcmError(`${path} is missing from the disc image`);
      }
      return readBytes(file, entry.offset, entry.size);
    },
  };
}
