// Builds the SSXOnTourNX.zip package from the player's own disc image.
//
// Adapted from SSX3NX-installer, from defjam-sw-installer (R-drg), itself from
// the-simpsons-game-nx-installer, whose shape follows nfsmw-nx-installer
// (StevensND, GPL-3.0): identify the game by its executable's SHA-256,
// download the build made for it, check that too, and stream the zip to disk.
//
// For SSXOnTourNX the package is what the repository's build_switch.sh puts in
// dist/switch/ssxot/: the program, the disc image in rom/, the disc files the
// port changes (disc_files/, see discfiles.js) and the Switch's button
// pictures (textures/: ready-made, apart from the Controls screen's paper,
// which is the disc's own, see pictures.js), plus README.txt and LICENSES.txt.

import { ZipWriter, zipSize } from './zip.js';
import { openGcm } from './gcm.js';
import { makeDiscFiles } from './discfiles.js';
import { paperPicture, PAPER_NAME } from './pictures.js';
import { t } from './i18n.js';

const CHUNK = 16 * 1024 * 1024;
// Extracted at the root of the SD card: switch/ssxot/...
export const ROOT = 'switch/ssxot';
export const PROGRAM = 'ssxot.nro';
// The program takes the first .iso in rom/.
export const IMAGE = 'rom/SSX On Tour.iso';
// SSX On Tour for GameCube in any region: GXO, the region letter, EA's code 69.
export const GAME_ID = /^GXO.69$/;

export async function sha256(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function* chunksOf(file) {
  for (let offset = 0; offset < file.size; offset += CHUNK) {
    yield new Uint8Array(await file.slice(offset, Math.min(offset + CHUNK, file.size)).arrayBuffer());
  }
}

// Where the program is downloaded from. Its SHA-256 is part of the address,
// so a copy kept by the browser is never mistaken for a newer version.
export function programPath(build) {
  return `./release/${build.nro}?sha256=${build.nro_sha256}`;
}

function failWith(code, vars) {
  const error = new Error(t(code, vars));
  error.code = code;
  return error;
}

// Identifies the game. image: a Blob (or { size, slice }) of the disc image.
// Returns { gcm, gameId, dolHash, dolSize, build (null when this exact
// executable has no build) }. Throws (code notIsoDetail) for what is not a
// GameCube disc image.
export async function identifyGame(image, manifest) {
  let gcm;
  try {
    gcm = await openGcm(image);
  } catch (error) {
    throw failWith('notIsoDetail', { message: error.message });
  }
  const dol = await gcm.read(gcm.dol.offset, gcm.dol.size);
  const dolHash = await sha256(dol);
  const build = manifest.builds.find((b) => b.dol_sha256 === dolHash) || null;
  return { gcm, gameId: gcm.gameId, dolHash, dolSize: dol.length, build };
}

// release: { manifest, nro, readme, licenses, textures: [{ name, bytes }], paperMask }
// (Uint8Arrays apart from manifest)
// sink: { write(Uint8Array), close() } receiving the zip file
// onSize(bytes) is called with the exact size of the zip before the first byte.
// update: only the program, README and licences, for a folder that is already
// on the SD card; the disc image is identified but nothing of it is copied.
// Saves (made by the program next to itself) are never in a package.
export async function createPackage(image, release, sink, log = () => {}, progress = () => {}, onSize = () => {},
  { update = false } = {}) {
  const { gcm, dolHash, build } = await identifyGame(image, release.manifest);
  if (!build) {
    throw failWith('notSupported', { hash: dolHash });
  }
  log(t('logRelease', { edition: build.edition }));
  if (update) {
    log(t('logUpdate'));
  }

  const fixed = [
    { path: `${ROOT}/${PROGRAM}`, bytes: release.nro },
    { path: `${ROOT}/README.txt`, bytes: release.readme },
    { path: `${ROOT}/LICENSES.txt`, bytes: release.licenses },
  ];
  if (!update) {
    log(t('makingFiles'));
    const readFile = (path) => gcm.readFile(path);
    for (const f of await makeDiscFiles(readFile)) {
      fixed.push({ path: `${ROOT}/disc_files/${f.path}`, bytes: f.bytes });
    }
    for (const f of release.textures) {
      fixed.push({ path: `${ROOT}/textures/${f.name}`, bytes: f.bytes });
    }
    fixed.push({ path: `${ROOT}/textures/${PAPER_NAME}.rgba`, bytes: await paperPicture(readFile, release.paperMask) });
  }
  const copies = update ? [] : [{ path: `${ROOT}/${IMAGE}`, file: image }];
  onSize(zipSize([
    ...fixed.map((f) => ({ path: f.path, size: f.bytes.length })),
    ...copies.map((f) => ({ path: f.path, size: f.file.size })),
  ]));
  const zip = new ZipWriter(sink);
  for (const f of fixed) {
    await zip.addBytes(f.path, f.bytes);
  }
  const total = copies.reduce((sum, f) => sum + f.file.size, 0);
  let done = 0;
  for (const f of copies) {
    await zip.addFile(f.path, f.file.size, chunksOf(f.file), (chunk) => {
      done += chunk.length;
      progress(total ? done / total : 1);
    });
    log(t('copied', { path: IMAGE }));
  }
  await zip.finish();
  progress(1);
  log(t('done'));
  return { edition: build.edition, files: fixed.length + copies.length };
}
