# Third-party notices

| Component | Where | Licence |
|---|---|---|
| [SSX3NX-installer](https://github.com/sBananz/SSX3NX-installer), from [defjam-sw-installer](https://github.com/R-drg/defjam-sw-installer) by R-drg, from [the-simpsons-game-nx-installer](https://github.com/R-drg/the-simpsons-game-nx-installer) and [nfsmw-nx-installer](https://github.com/StevensND/nfsmw-nx-installer) by StevensND | `lib/zip.js` (unchanged), `sw.js`, `worker.js`, `app.js`, `index.html`, `favicon.svg`, `serve.py`, `lib/installer.js`, `lib/i18n.js`, `test/`, `.github/` (adapted); each file says so at the top | GPL-3.0 |

`lib/gcm.js`, `lib/discfiles.js` and `lib/pictures.js` were written for this installer. `lib/discfiles.js` and
`lib/pictures.js` repeat `tools/disc_files.py` and `tools/pad_pictures.py` of
[SSXOnTourNX](https://github.com/sBananz/SSXOnTourNX). The pictures in `assets/` are made by that repository's
`tools/button_icons.py` and `tools/pad_pictures.py --installer` from its own art; they contain nothing from the game.

The licences of the software inside the package (the NRO and its libraries) are in `release/LICENSES.txt`, and its
source code is at https://github.com/sBananz/SSXOnTourNX.
