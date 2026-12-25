# The web player: old game folders on your own site

The web player is one `.html` file that plays Game-Maker games in the browser. Put it on any
web host, next to folders of Game-Maker games as they were on a DOS disk, and it plays them.
The engine, its music player and styles are inside the file. It fetches each game's files,
its songs included, from its folder; `games.json`, which lists the folders, is optional.

A copy at <https://lewismoten.github.io/GameMaker-SandboxEdition/player/> lists this
project's games, but the site now keeps those games in .zip files rather than loose folders,
so that copy cannot start them. To try the player, use a game's "Web player" download
(below) on a local server. Download the player from
<https://lewismoten.github.io/GameMaker-SandboxEdition/web-player.html> (or with "Download this
player" at the bottom of any copy of it). Any game's Download button offers it too, as "Web
player": a .zip with the player as `index.html`, the game's folder and a `games.json` listing
it, ready to put on a host, or the player alone.

## Setting it up

```
my-site/
  player.html        the web player (any name works)
  games.json         optional: the list of games
  nebula/            a game's folder, as it was on disk
    NEBULA.GAM
    NEBULA.MAP
    ...
  castle/
    CASTLE.GAM
    ...
```

1. Copy each game's folder to the host as it is: its `.GAM` file and every file it uses (maps,
   blocks, characters, monsters, palettes, sounds, music, pictures, text screens). Automatic discovery tries lower and upper case. On a
   case-sensitive host, use the exact spelling in `games.json` for mixed-case names. Set
   `gam` for the game file and list extra files under `files`.
2. Put the web player beside the folders.
3. Add `games.json` beside it to show a list of games to choose from.

The player must be served by a web server: opened straight from a disk (`file://`), the
browser does not let it read the folders. A local server such as `python3 -m http.server`
works for trying it out.

## games.json

```json
{
  "title": "My old games",
  "games": [
    { "title": "Nebula Patrol", "folder": "nebula/", "gam": "NEBULA.GAM" },
    { "title": "Castle Quest", "folder": "castle/" }
  ]
}
```

A plain array of games (without `"title"`) works too. For each game:

| Field        | Needed | What it is                                                                                                                                                                         |
| ------------ | ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `"folder"`   | yes    | The game's folder, relative to `games.json` (or a full `https://` address; a folder on another origin must allow CORS).                                                            |
| `"gam"`      | no     | The game file in the folder. Without it, the player uses the first `.GAM` in `"files"`, or tries the folder's name (`castle/` → `castle.gam`, then `CASTLE.GAM`), then `<id>.gam`. |
| `"title"`    | no     | The name shown in the list. The folder's name otherwise.                                                                                                                           |
| `"id"`       | no     | What `?game=` calls it, and what its saves are kept under. The folder's name otherwise (lower case, letters, digits, `-`, `_`).                                                    |
| `"files"`    | no     | Extra file names to fetch from the folder, beyond the ones the `.GAM` names.                                                                                                       |
| `"author"`   | no     | Shown under the title.                                                                                                                                                             |
| `"year"`     | no     | Shown under the title.                                                                                                                                                             |
| `"about"`    | no     | A line about the game, shown under the title.                                                                                                                                      |
| `"autoplay"` | no     | `true` starts the game at once, without its "Play" screen. Set it on the list itself (beside `"games"`) for every game; a game's own setting wins.                                 |

The player never asks the host for a folder listing, even where the server offers one, so it works out which files a game needs from the
`.GAM`: every level's files and its high-score file, then the files those name (a sound set's
sounds, a slide show's pictures, a backdrop's picture). It also fetches `README.TXT`,
`LICENSE.TXT` and the usual order-form names, and shows a shareware author's notice from them.
A file nothing names, such as an extra picture a text screen does not list, needs `"files"`.
Give games distinct `"id"` values across all player pages and lists on the same origin:
their saves share that origin's store, even when the pages live in different folders.
Give each game in a single `games.json` its own `"id"` too. When games repeat an id, the
first keeps it and the others get suffixes like `-2` and `-3` in list order. Reordering
those games can make one game open another game's saves.

## Addresses

- `player.html` shows the list (or, with no `games.json`, how to set one up and a box to type
  a folder's name).
- `player.html?game=nebula` starts that game: a listed game's id or folder, or a folder beside
  the page (`?game=castle`, or `?game=old/CASTLE.GAM` for a game file with another name).
- `player.html?game=nebula&autoplay=1` starts it at once, without the "Play" screen
  (`&autoplay=0` keeps the screen, whatever the list says). Browsers keep the sound off until
  the visitor's first click or key press, so the game starts silent and the first touch turns
  the sound on. First-run hardware setup still appears when enabled. After the game ends, the "Play" screen comes back as usual.
- `player.html?list=more.json` reads another list. Lists and folders typed into `?game=` must
  be on the same site as the player.

## Video and audio setup

Before Play, **Show setup on first run** chooses whether an unconfigured game opens its
video/audio setup. **Save settings** remembers Sound Blaster or PC-speaker output and the VGA
choice for that game on this site. Sound Blaster plays music and digital samples; PC speaker
only plays effects. Auto-detect and Standard VGA both display 320 × 200 through the browser.

**Bypass setup** or Escape skips setup this time. Untick **Show setup for games without saved
settings** to bypass it by default, including autoplay. Saved per-game choices still apply.
**Video & audio…** on the Play screen lets you change them later. These browser preferences
do not alter the game files on the host; clearing site data resets them.

## Run like a slow PC

The **Run like a** menu in the player's top corner (modern computer, 486, 386, 286, IBM PS/1) runs any game
the way an old PC would, for trying how a game feels on slow machines. A round of the game that
takes longer than a tick (1/18 second) is skipped, as PLAYGAME skips it, so walking and animation
slow down. A digital sound (.VOC) is read from disk whole while the game waits, as PLAYGAME does;
the music keeps its own time. A level also takes time to load: the screen stays black while its
files are read from disk (each file costs an open, then its bytes at the disk's speed; for a big
level about 0.24 s on the 486, 0.4 s on the 386, 0.8 s on the 286 and 2 s on the PS/1), and the
game clock waits. The
costs are estimates, not measurements, and "modern computer" (the default) charges nothing. It changes nothing in the game's files or the host.

## Saves and high scores

Everything a game writes (its high scores, saved games and their names) is kept in the
browser's IndexedDB for that site, per game id, and is there the next time the game is
played. The list page shows each game's saves and can:

- **Export all (.zip)** or **Export** one game: a zip with a folder per game id holding the
  files as DOS wrote them (`nebula/NEBULA.HIS`, `nebula/GAME0.SAV`). A game's folder can
  also be copied into the DOS game's folder.
- **Import (.zip)**: puts the files of such a zip back, each replacing the file of the same
  name. Ids are cut to 60 characters, so a repeated 60-character id that got a suffix such as
  `-2` is too long to import, and that game's saves are skipped.
- **Delete** a game's saves.

When a browser does not allow storage (some private windows), saves are kept only in the
open page: reloading it or going to another page can lose them, even with the tab still open.
The list page says so; a game started straight from its address gives no warning.

## What it is

It is the web player of [Game-Maker: Sandbox Edition](../README.md), a fork of RSD
Game-Maker 3.0 (Game-Maker 3.0 by Recreational Software Designs, 1991–1995), under the MIT
License. It is not a real DOS PC: PLAYGAME is re-implemented in the browser from its released
C source, and no DOS or x86 code runs, so a game that relies on how real DOS or a real PC
behaves may act differently. To run the original programs, use DOSBox. The games belong to
their makers; the player only plays the files it is pointed at, in folders beside it or in
folders `games.json` lists.

To open a game on this site instead (with the editor, the desk and DOS Game-Maker), see
[Opening games from your site](embed.md).

## Full-window play page snapshots

On the site’s `play.html` full-window player, the camera button (**Save screenshot**) saves an unscaled PNG using the current DOS palette. Levels use 312 × 196 pixels, matching PLAYGAME’s crop of the right 8 pixels and bottom 4 rows. Pictures, animations, text pages, menus and function-key screens use 320 × 200. Press F12 during play to save one; keyboard focus stays on the game, so Enter and Space still go to the game. Tab reaches the button before play starts; while the button has focus, Enter or Space saves and Escape returns focus to the game. It also works by click or tap. The button fades when the pointer rests and returns with movement or keyboard focus. File names contain the game id, `scene-<number>` or `screen`, and local `YYYYMMDD-HHMMSS` time.
