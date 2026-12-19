// Interface texts. Works in the page and in the worker (no DOM here). Static
// texts in index.html name their key with data-i18n (plain text) or
// data-i18n-html (our own text with markup). Adapted from SSX3NX-installer,
// from defjam-sw-installer (R-drg), itself from the-simpsons-game-nx-installer.
// English only for now: another language is one more entry in LANGUAGES and
// TEXTS.

export const LANGUAGES = [
  { code: 'en', name: 'English', short: 'EN' },
];

const A = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
const REPO = 'https://github.com/sBananz/SSXOnTourNX';
const README = `${REPO}#playing`;
const GCNRECOMP = A('https://github.com/ethannicholas/gcn-recomp', 'gcn-recomp');
const ETHAN = A('https://github.com/ethannicholas', 'Ethan Nicholas');
const DTK = A('https://github.com/encounter/decomp-toolkit', 'decomp-toolkit');
const LIBNX = A('https://github.com/switchbrew/libnx', 'libnx');
const DKP = A('https://devkitpro.org', 'devkitPro');
const SDL = A('https://www.libsdl.org', 'SDL');
const MESA = A('https://www.mesa3d.org', 'Mesa');
const SSX3NX = A('https://github.com/sBananz/SSX3NX-installer', 'SSX3NX-installer');
const DEFJAM = A('https://github.com/R-drg/defjam-sw-installer', 'defjam-sw-installer');
const NFSMW = A('https://github.com/StevensND/nfsmw-nx-installer', 'nfsmw-nx-installer');

const TEXTS = {
  en: {
    lead:
      'Makes the <strong>Nintendo Switch</strong> package of <strong>SSX On Tour</strong> from your own ' +
      '<strong>USA GameCube</strong> disc image. Everything runs in <strong>this browser</strong>: your game is never uploaded.',
    languageBar: 'Language',
    step1: '1. Choose your disc image',
    formatIso: 'Disc image (.iso)',
    formatHint:
      'A plain GameCube <code>.iso</code> (1.4 GB) of the USA disc, <code>GXOE69</code>. A compressed image ' +
      '(<code>.rvz</code>, <code>.ciso</code>, <code>.nkit</code>) has to be converted to <code>.iso</code> first, ' +
      'for example with Dolphin (right-click the game, Convert File).',
    nothingChosen: 'Nothing chosen yet.',
    chosenFile: '{name} ({size})',
    step2: '2. Create the package',
    step2First: 'Installing for the first time (about 1.4 GB):',
    create: 'Create SSXOnTourNX.zip',
    step2Update: 'Already installed, and you only want the new version (<code>ssxot.nro</code>, README and licences; your game files and saves stay):',
    createUpdate: 'Create SSXOnTourNX-update.zip',
    step3: '3. Copy it to the Switch',
    step3Extract:
      'Extract the downloaded <code>.zip</code> to the <strong>root of the SD card</strong>: you get ' +
      '<code>sdmc:/switch/ssxot/</code>.',
    step3Start:
      'Hold <strong>R</strong> while starting any installed game to open the <strong>Homebrew Menu</strong> (the Album does ' +
      `not give it enough memory), then start <strong>SSX On Tour (SSXOnTourNX)</strong>. More in the ${A(README, 'README')}.`,
    checking: 'Checking your disc image…',
    supported: 'Supported: the USA release (GXOE69)',
    wrongRelease:
      'This is SSX On Tour, but not the release this port is made for, so it cannot run it. Only the USA GameCube ' +
      'release (GXOE69) is supported. If you think yours is that disc, it may be damaged or modified; include this code in a report:',
    notGame: 'This GameCube disc is not SSX On Tour.',
    gameName: 'SSX On Tour',
    notIso: 'Not a GameCube disc image',
    notIsoDetail: 'Not a GameCube disc image: {message}.',
    notSupported: 'this copy of the game is not the supported release (code {hash}).',
    downloadingBuild: 'Downloading SSXOnTourNX…',
    downloadFailed: 'could not download {url} (HTTP {status}). Check your connection and try again.',
    buildMismatch: 'the downloaded program is not the expected one. Reload the page and try again.',
    logRelease: 'Your copy: SSX On Tour, {edition}.',
    logUpdate: 'Update package: your game files and saves are not touched.',
    readingFiles: 'Reading your disc image…',
    makingFiles: 'Making the Switch controls, texts and pictures from your disc…',
    copied: 'Copied {path}',
    done: 'Package complete.',
    noStreaming: 'this browser window cannot save large downloads. Use a normal (not private) window of Chrome, Edge or Firefox.',
    downloadStarted: 'Download started ({size}). Keep this page open until it finishes.',
    finished: 'Finished in {seconds} s.',
    error: 'Error: {message}',
    cancelled: 'the download was cancelled',
    sourceCode: 'Source code',
    installerSource: 'Installer source',
    credits:
      `Built with ${GCNRECOMP} by ${ETHAN}, the game's functions found with ${DTK}. Runs on ${LIBNX} and ${DKP}, ` +
      `${SDL} and ${MESA}. This page is adapted from ${SSX3NX}, from ${DEFJAM} by R-drg, itself from ${NFSMW} ` +
      'by StevensND (GPL-3.0).',
    legal:
      'SSX and SSX On Tour are trademarks of Electronic Arts; SSX On Tour © 2005 Electronic Arts Inc. SSXOnTourNX is an unofficial fan project and is not affiliated with, endorsed or sponsored by Electronic Arts or Nintendo. Nintendo Switch and Nintendo GameCube are trademarks of Nintendo. This site does not host or distribute disc images or game data: your disc image is read only inside your browser, is never uploaded, and goes straight into the zip saved on your computer, with the few files the port changes made from it there. You need your own legally obtained copy of the game.',
  },
};

let current = 'en';

export function setLanguage(code) {
  current = TEXTS[code] ? code : 'en';
}

export function getLanguage() {
  return current;
}

// The saved choice, else the first browser language we have, else English.
export function preferredLanguage(saved) {
  if (saved && TEXTS[saved]) {
    return saved;
  }
  const wanted = (typeof navigator !== 'undefined' && navigator.languages) || [];
  for (const tag of wanted) {
    if (TEXTS[tag]) {
      return tag;
    }
    const base = tag.split('-')[0];
    if (TEXTS[base]) {
      return base;
    }
  }
  return 'en';
}

export function t(key, vars = {}) {
  const text = (TEXTS[current] && TEXTS[current][key]) ?? TEXTS.en[key] ?? key;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

export function formatSize(bytes) {
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(unit ? 1 : 0)} ${units[unit]}`;
}

export const KEYS = Object.keys(TEXTS.en);
export const ALL_TEXTS = TEXTS;
