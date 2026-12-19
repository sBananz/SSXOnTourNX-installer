SSX On Tour for Nintendo Switch (SSXOnTourNX) - version 0.9.0
=============================================================

A native Switch port of SSX On Tour (USA GameCube version), built from a
static recompilation of the game with gcn-recomp. It runs as homebrew (.nro)
at the Switch's stock clocks, in 16:9.

This package was made by the SSXOnTourNX web installer from your own copy of
the GameCube disc. rom/ holds that copy, and disc_files/ and one picture in
textures/ are made from it: they are yours alone, so don't share this package.

This is a preview (0.9): the whole game plays, but the busiest moments of
some races still slow down below 30 FPS.


WHAT YOU NEED
-------------
- A Switch running custom firmware (Atmosphere) with the Homebrew Menu.
- About 1.5 GB free on the SD card.


INSTALLING
----------
1. Extract the zip to the root of your SD card. You should end up with:

     sdmc:/switch/ssxot/ssxot.nro
     sdmc:/switch/ssxot/README.txt
     sdmc:/switch/ssxot/LICENSES.txt
     sdmc:/switch/ssxot/rom/SSX On Tour.iso
     sdmc:/switch/ssxot/disc_files/data/...
     sdmc:/switch/ssxot/textures/...

2. Start the Homebrew Menu by opening a game while holding R
   (title override). Don't use the Album: homebrew started from there
   doesn't get enough memory to run the game.

3. Pick SSX On Tour (SSXOnTourNX).

To update to a new version, make the update package on the installer page
(it holds only ssxot.nro, README.txt and LICENSES.txt) and extract it the
same way: your game files and saves are left as they are.


CONTROLS
--------
Riding is laid out as in the other SSX ports on Switch:

  B            jump
  Y            boost (tap to recover after a fall)
  A            handplant
  R L ZL ZR    the four grabs
  X or -       reset to the course
  Left Stick   steer and spin
  Right Stick  monster tricks
  +            pause

In menus A selects and B goes back. The game's lessons and the Controls
screen show the Switch's buttons.


SAVES
-----
The game saves to a memory card file, sdmc:/switch/ssxot/saves/memcard_a.raw.
Back up the saves folder to keep your progress.


KNOWN ISSUES
------------
- The heaviest seconds of some races (many riders and effects on screen)
  drop below 30 FPS, to about 23 at worst.


CREDITS AND LICENCES
--------------------
Built on gcn-recomp by Ethan Nicholas. Runs on libnx and devkitPro, SDL and
Mesa. Licences: LICENSES.txt. Source code:
https://github.com/sBananz/SSXOnTourNX

SSX and SSX On Tour are trademarks of Electronic Arts; SSX On Tour (c) 2005
Electronic Arts Inc. This is an unofficial fan project, not affiliated with,
endorsed or sponsored by Electronic Arts or Nintendo.
