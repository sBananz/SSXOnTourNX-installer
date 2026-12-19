// Builds the package off the main thread and streams the zip to the download
// service worker. Adapted from SSX3NX-installer, from defjam-sw-installer
// (R-drg), itself from the-simpsons-game-nx-installer and nfsmw-nx-installer
// by StevensND (GPL-3.0).
import { createPackage, identifyGame, programPath, sha256 } from './lib/installer.js';
import { setLanguage, t } from './lib/i18n.js';

const log = (text) => postMessage({ type: 'log', text });
const progress = (fraction) => postMessage({ type: 'progress', fraction });

async function fetchBytes(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(t('downloadFailed', { url, status: response.status }));
  }
  return new Uint8Array(await response.arrayBuffer());
}

// Sends every write as one chunk, and only when the download has asked for
// more ("pull"), so memory stays bounded however big the zip is.
function portSink(port) {
  let credits = 0;
  let cancelled = false;
  let waiting = null;
  port.onmessage = ({ data }) => {
    if (data.type === 'pull') {
      credits++;
    } else if (data.type === 'cancel') {
      cancelled = true;
    }
    if (waiting) {
      const wake = waiting;
      waiting = null;
      wake();
    }
  };
  return {
    async write(bytes) {
      while (!credits) {
        if (cancelled) {
          throw new Error(t('cancelled'));
        }
        await new Promise((resolve) => (waiting = resolve));
      }
      if (cancelled) {
        throw new Error(t('cancelled'));
      }
      credits--;
      const copy = bytes.slice();
      port.postMessage({ type: 'chunk', buffer: copy.buffer }, [copy.buffer]);
    },
    async close() {
      port.postMessage({ type: 'end' });
    },
    fail(message) {
      port.postMessage({ type: 'error', message });
    },
  };
}

self.onmessage = async ({ data }) => {
  setLanguage(data.lang);
  const sink = portSink(data.port);
  try {
    log(t('readingFiles'));
    const manifest = JSON.parse(new TextDecoder().decode(await fetchBytes('./release/manifest.json')));
    const { build, dolHash } = await identifyGame(data.file, manifest);
    if (!build) {
      throw new Error(t('notSupported', { hash: dolHash }));
    }
    log(t('downloadingBuild'));
    const [nro, readme, licenses] = await Promise.all([
      fetchBytes(programPath(build)),
      fetchBytes('./release/README.txt'),
      fetchBytes('./release/LICENSES.txt'),
    ]);
    if ((await sha256(nro)) !== build.nro_sha256) {
      throw new Error(t('buildMismatch'));
    }
    let textures = [];
    let paperMask = null;
    if (!data.update) {
      const names = JSON.parse(new TextDecoder().decode(await fetchBytes('./assets/textures.json')));
      textures = await Promise.all(names.map(async (name) =>
        ({ name, bytes: await fetchBytes(`./assets/textures/${encodeURIComponent(name)}`) })));
      paperMask = await fetchBytes('./assets/paper_lines.mask');
    }
    const result = await createPackage(data.file, { manifest, nro, readme, licenses, textures, paperMask }, sink, log,
      progress, (size) => postMessage({ type: 'size', size }), { update: Boolean(data.update) });
    postMessage({ type: 'done', result });
  } catch (error) {
    const message = error.message || String(error);
    sink.fail(message);
    postMessage({ type: 'error', message });
  }
};
