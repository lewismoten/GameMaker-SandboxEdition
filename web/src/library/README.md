# `library/`: the Library

Part of the [source map](../README.md).

The Library (`#/library`, the top bar's Library link): a card for
everything to read or print, sorted by game or by type (`?by=type`) and narrowed to one game or
kind (`&only=levelmap`) and, within a kind, one game (`&game=teddy`), all remembered per
browser (`prefs.ts`). Opened with no sort in the address just after a game's page, a look
inside a game or a copy of one in the editor, it starts on that game's shelf if it has one
(`../libraryStart.ts`, outside `library/` so `main.ts`'s router can note each view; used once), with a "Showing: <game> · All games"
line. Level Maps cards show the first level's picture (`levelMaps` `preview`); each box's Sandbox
Scoop shows its issue number and date and sorts by it; each game's walkthrough is a card
(`walkShelf.ts`) with its length from the catalog (M:SS, or H:MM:SS from an hour up) over its title screen, shortest first by type,
played in the walkthrough player. Videos about the site (`videos.ts`, plain data: one entry a
video, with its description and chapters) and each game's walkthrough video on YouTube (`videosWalk.ts`,
shelved under its game; one marked `stale`, of an older version of its game, stays hidden until its
new id is put in; a secret game's is `web/public/videos/walk-<idHash>.json`, fetched only once the
game is revealed) show their length over a picture kept in `web/public/videos/`,
and open in `videoDialog.ts`: nothing comes from YouTube until Play (or a chapter, or a time in the
transcript, which start it there), which embeds youtube-nocookie.com; closing removes the player.
A tour's Transcript disclosure fetches `web/public/videos/<id>.transcript.json` when opened, written from
YouTube's automatic captions or a local Whisper transcription by `web/scripts/videoTranscript.ts`;
`web/scripts/videoTranscribe.ts` makes the latter, and the dialog labels the recorded source
(see [`web/scripts/`](../../scripts/README.md)).
`shelf.ts` is the list as data (the kinds of paper, from manuals, hint books and maps to
keyboard reference, registration, business and ID, and license and warranty cards and hint
book postcards; the games, a secret one only once revealed in this browser, and the two
sorts), `siteShelf.ts` the site's own reading (TURBO BUTTON, the Guides, the desk's zine once
found), `listing.ts` builds it from the catalog (`loadCatalog`) and the boxes' pieces, and the
page lists it afresh when a secret game is revealed or hidden (`catalogWatch.ts`), `thumbs.ts` draws each
card's first sheet while it is near the window, one at a time and giving the browser back between
them (`covers.ts` draws just the cover of manuals, hint books and TURBO BUTTON), `shared.ts` lists once the pieces the same in
every box (the catalog and the BBS ad) with how many boxes they are in, and `libraryPage.ts` is
the page; a card opens its piece in the box viewer (`openBox`'s `start`), the magazine, the Guide or the zine.
`printShelf.ts` adds the print shop's cards: each listed game's Disk labels and (with a box) Retail
box, the Game-Maker box flat and its CD's label with the Game-Maker box's paper, and TURBO BUTTON's cover disc with the site's
reading, under the kinds Disk and CD labels and Retail boxes; they open in the print shop
(`../manual/printables/printShop.ts`, loaded when one is opened or drawn).
The page is a card catalog over stacks. `cabinet.ts` is the cabinet: a drawer (an ARIA tab: arrow keys, Home and End,
one tab stop) for each group of the sort, with a brass label holder showing its call number and name; the open
drawer is the address's `only` (the first drawer when none is named, and the game a start-on-this-game
opens). Below it the open group's cards stand on wooden shelves (CSS and markup only; each card's
thumbnail and click are unchanged), each with a spine label. `tinyShelf.ts` holds the few call numbers used, in the
Tiny Shelf Classification (public domain, Lewis Moten, github.com/lewismoten/Tiny-Pockets-Press) `code-short-author`
form, e.g. 614-MAH TED. Games whose titles share a mark are told apart by number in the order of their ids
(TED, TED2, TED3; `setAuthorMarks`, set when `listing.ts` builds the shelf). `cabinet.ts` also draws the
brass plaque on the cabinet's top rail with the Tiny Pockets Press logo (`web/public/library/tiny-pockets-press.webp`,
ISC, Lewis Moten; see NOTICE.md and the Credits page).
`libraryRoom.ts` is the room, the page's main view under the "Library" heading, a fixed 2:1 picture. `roomGeo.ts` is its one perspective (a camera
just inside the door; `proj` puts a point of the floor plan, in meters, on the picture), `roomArt.ts` draws the dim octagonal
library with it in SVG (the far wall and the two beside it, shelves and books placed by world position, a beamed ceiling, a lamp's glow,
a high window and the thin gap to L-Space between two shelf ends), `roomObjects.ts` draws the card catalog, copier, circulation desk, a reading table, two stools, a floor lamp and a book cart (plain props, no button, hidden from screen readers) as boxes in that
perspective (front, top and side faces) and stands the flat pictures (Joe, the trash can, the notebook, visitors) on the floor at their
depth, `roomAvCart.ts` draws the AV cart (black open shelves tapering toward the top, on casters, a deep 1990s CRT TV on top (4:3 tube, wider than tall, rounded corners), a VCR on the middle shelf whose cyan-blue vacuum fluorescent display blinks 12:00, steady under reduced motion; `.av-blink` in `libraryRoom.css`) in front of the stools, and `libraryRoom.css` styles it.
The cart is the one button among the props: the TV (`open=tv`, "TV: videos and walkthroughs") opens a dialog (`showTv` in `libraryPage.ts`) of the shelf's own video and walkthrough cards (site videos, then each listed game's walkthrough, by length; a secret game's only once revealed, as on the shelves), which play in `videoDialog.ts` and the walkthrough player.
Each object is a labeled button and opens a dialog from `libraryPage.ts`, which keeps the open one in the address (`open=stacks|catalog|copier|
toybox|tv|notebook|trash|joe|note`, so a reload reopens it; `by`, `only` and `game` work as before): the stacks (the open drawer's whole list, with
the game picker, and By type's All / Sandbox / Bizarre choice: radio buttons, remembered in prefs.ts and the address as `series`), the card catalog (By game / By type and the drawers; picking one closes it), the copier, Mystery Robot Joe behind
the desk (help; his art is `../tinHearts/joeArt.ts`, from Keep It Brief!; he steps out while the guided tour runs, with a
"Back in a moment" sign), the toy box on the floor (`toyBox.ts`, loaded when opened: every game's 3D-printable trinkets together, grouped by game, each with a real picture drawn once by the box viewer's own renderer (`../desk/boxes/trinketSnap.ts`, when its card scrolls near), a labeled 3MF colors / STL one color switch that redraws it, and STL and 3MF download links; pressing a picture opens a closer look (`toyCloseUp.ts`: the trinket large and turning on the box viewer's turntable, `../desk/boxes/trinketTurntable.ts`, with Previous / Next through that game's trinkets); the games and their manifests are read through `../desk/boxes/trinketData.ts`, which the desk's shelf shares, and the desk's code is imported dynamically; `toyBoxList.ts` lists the games: a secret game never appears, revealed or not, and one with no trinket files drops out; the desk's shelf has no other gate, so none is added here), the composition notebook lying on the desk (`../imported/notesShelf.ts('here')`) and the trash can on the floor
(`notesShelf('removed')`, crumpled reviews when there are any). `spines.ts` stands the open drawer's items on the far wall as spines (as
many as fit; the last, "...", opens the stacks dialog). `sandNote.ts` is the folded note on the floor, half under the reading table (a button with a name for screen readers and no
visible label: something to find): it opens the only key to Sandscript, the Sandbox games' secret alphabet
(`games/kit/sandscript.ts`), every letter laid out from that source by `sandLayout.ts`, with a line to try it on;
`sandscript.test.ts` keeps the key and the source in step and the key out of every other page. `lSpace.ts` is L-Space, the dim gap between two stacks in a corner of the room (a button with a name for screen readers and no visible label) (a nod to Terry
Pratchett's Discworld): it picks a random game's shelf, the magazine or the Guide. `ambience.ts` sends cast visitors (Teddy, Gwinn,
Doc Leo, Teenage Lewie) wandering through now and then (still with reduced motion) and, after the first click or key, makes a very
quiet cough, page turn or chair creak (Web Audio, silent when the demo sound is None, stopped on leaving). Under 700px the room is a
row of labeled buttons. `libraryMusic.ts` plays Keep It Brief!'s `library.cmf` (a bell over a pad, 100 BPM, looping) softly
under the Music setting: it starts on the first click or key press, pauses while a video or walkthrough dialog is open (`libraryMedia.ts`: an open player counts as playing, since YouTube's state can't be read without its API), while the tab is hidden, is silent when the demo
sound is None, and stops on leaving (the engine loads on that first gesture).
`callOrder.ts` puts the drawers, and the cards within each part of a drawer, in call-number order (the three-digit class, then the
author mark with numbers as numbers: 614-MAH TED, 660-GAM TED, 660-GAM TED2, 660-GAM TED10); cards with the same
call number keep the order `shelf.ts` gave them. The drawer labels show no count; `libraryPage.ts`
keeps a screen-reader status count that Joe's help also reads, and the open drawer's heading
shows its item count (a filtered count out of the whole drawer when one game is selected).
`copier.ts` is the photocopier beside the cabinet (below it on small windows): "Copies: choose a paper" lists the
print shop's pieces in the open drawer and COPY sweeps a green scan light (a still glow with reduced motion), then
opens that piece in the print shop through `libraryPage.ts`'s `openPiece`. With nothing to print its display reads
NO ORIGINAL.
`readerAddress.ts` keeps the Game-Maker box's open piece and chapter in the address
(`&gm=ultimate&ch=12`): a link opens it there, each chapter chosen is a history entry, and Back
past the opening closes it.

Teddy’s Navigator/player relay sheet (`manual/printables/relay.ts`) appears with Letters
and papers and on Teddy’s shelf. It reuses the existing box-piece opening and real sheet
thumbnail, with Level Maps and the hint book nearby.
