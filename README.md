# SSXOnTourNX installer

The installer page of [SSXOnTourNX](https://github.com/sBananz/SSXOnTourNX), the Nintendo Switch port of
*SSX On Tour* (USA GameCube): **https://sbananz.github.io/SSXOnTourNX-installer/**

You give it your own GameCube disc image of the game (a plain `.iso`) and it gives you a zip to extract to the root of
the SD card. Everything runs in your browser: the game never leaves your computer.

It is [SSX3NX-installer](https://github.com/sBananz/SSX3NX-installer) adapted for this game, itself
[defjam-sw-installer](https://github.com/R-drg/defjam-sw-installer) by R-drg, adapted from
[the-simpsons-game-nx-installer](https://github.com/R-drg/the-simpsons-game-nx-installer) and
[nfsmw-nx-installer](https://github.com/StevensND/nfsmw-nx-installer) by StevensND. It uses the same three steps, the
same zip writer, and the same way of streaming a large package to disk.

## What it does

1. Reads the image's header and file table (`lib/gcm.js`), and identifies its executable (`main.dol`) by its SHA-256
   in `release/manifest.json`. SSXOnTourNX is compiled from one exact executable, the USA release:

   | | |
   |---|---|
   | Game ID | `GXOE69` |
   | `main.dol` SHA-256 | `40061b0ce58bc7a3aa4af70bce371855d018fdf70e37e837350c613bea8cbbea` |
   | `main.dol` SHA-1 | `6b621e67f43e4c65d5598a2686bc0b3bd3cd7eea` |
   | `main.dol` size | 4,217,024 bytes |

   Any other executable is refused. The page tells another release of SSX On Tour (game ID `GXO?69`) apart from a
   different game.
2. Downloads `ssxot.nro` and checks its SHA-256.
3. Makes, from the image, the files the port changes. These are byte for byte what the SSXOnTourNX repository's tools
   make:
   - `lib/discfiles.js` (`tools/disc_files.py`): the control scripts with the Switch layout, the riding hints naming
     the Switch's buttons, and the save messages worded for the Switch.
   - `lib/pictures.js` (`tools/pad_pictures.py`): the Controls screen's paper, with lines to the Switch's buttons.
4. Writes the zip, everything under `switch/ssxot/`:

   | File | |
   |---|---|
   | `ssxot.nro` | the program |
   | `README.txt`, `LICENSES.txt` | instructions, and the licences of the software in the NRO |
   | `rom/SSX On Tour.iso` | the disc image (first install only) |
   | `disc_files/data/...` | the four changed disc files (first install only) |
   | `textures/*.rgba` | the Switch button prompts and controller pictures (first install only) |

   The update package holds only the program, `README.txt` and `LICENSES.txt`. The saves (`saves/`, made by the game)
   are never in a package.
5. Streams the zip to disk through the service worker, so it never has to fit in memory.

The page and the downloaded program are cached by the service worker. After the first visit, the page also works
without a connection.

## Layout

| Path | Contents |
|---|---|
| `index.html`, `app.js` | The page and its interface (texts in `lib/i18n.js`, English) |
| `worker.js` | Builds the package off the main thread |
| `sw.js` | Offline cache and the download stream |
| `lib/` | Disc image reader, disc file and picture makers, identification and packaging, zip writer (ZIP64) |
| `assets/` | The pictures that need nothing from the disc, and the Controls screen's line mask |
| `release/` | The list of builds, the README and the licences that go into the zip |
| `test/` | A Node script that runs the same code as the page on a synthetic disc image |

## Deployment

The NRO is not stored here. It is the `ssxot.nro` asset of a release of
[sBananz/SSXOnTourNX](https://github.com/sBananz/SSXOnTourNX/releases). The workflow in `.github/workflows/deploy.yml`
tests the package code, downloads the NRO from the latest release, checks its SHA-256 against `release/manifest.json`,
and publishes the page on GitHub Pages. It runs on every push to `main`. Pages is set to deploy from GitHub Actions
(Settings > Pages > Source).

To publish a new build:

1. In SSXOnTourNX, build `ssxot.nro` from the commit being released and attach it to a GitHub release.
2. Actions > Deploy to GitHub Pages > Run workflow, give the tag and tick *Take this release into the manifest*. Or
   edit `nro_sha256` and `version` in `release/manifest.json` by hand and push. (A `repository_dispatch` of type
   `ssxontournx-release`, payload `{ "tag", "nro_sha256" }`, does the same.)
3. `release/README.txt` and `release/LICENSES.txt` are this repository's versions of the package's README and
   licences; edit them here.

When the repository's `tools/button_icons.py` or `tools/pad_pictures.py` change, make `assets/` again:

```sh
python tools/button_icons.py out && python tools/pad_pictures.py --installer out   # in SSXOnTourNX
# copy out/*.rgba to assets/textures/, out/paper_lines.mask to assets/, list the .rgba names in assets/textures.json
```

## Testing locally

```sh
node test/package_node.mjs ["path/to/SSX On Tour.iso" [path/to/SSXOnTourNX]]
cp /path/to/ssxot.nro release/
python3 serve.py           # http://127.0.0.1:8194/
```

With your own disc image, the test also makes the full package from it. With the SSXOnTourNX repository too, it checks
that the package's disc files and pictures are identical to what the repository's tools make.

## Licence

GPL-3.0 (`LICENSE`), as SSX3NX-installer, defjam-sw-installer and nfsmw-nx-installer. Third-party parts are listed in
[NOTICES.md](NOTICES.md).

<sub>*SSX On Tour* © 2005 Electronic Arts Inc. This is an unofficial fan project, not affiliated with or endorsed by
Electronic Arts or Nintendo.</sub>
