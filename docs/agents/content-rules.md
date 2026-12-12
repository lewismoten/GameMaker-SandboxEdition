# Content rules (continued)

These rules from `AGENTS.md` apply in full to anything that ships (games, text, art, pages,
commit messages). They moved here to keep what every session loads short; nothing was
softened. The rules that guard against the worst mistakes (secret games, privacy, friendly
clowns, US English, one voice, Starters) stay in `AGENTS.md`. Read this page before writing
game text, art, printables or credits.

- **Made-up domains** must be listed in `web/src/manual/magazine/mockSites.json` and pass `npm run domains:check`; a test fails on any unlisted domain.
- **Trademarks:** use generic words instead of casual trademarks ("building blocks", not a
  brand). Lyrics quoted word for word and historical tech names (Sound Blaster, MS-DOS,
  VGA…) stay; NOTICE.md lists them.
- **Spelling:** these notes are for you, not the player. Don't repeat them in game or site
  text ("two n's", "no clown nose", "never Dr."); just get them right.
  - **Gwinn** (two n's) is the troublemaker dog.
  - **Teddy** is the corgi; his ears match (neither is shorter).
  - **Doc Leo** is never "Dr. Leo".
  - **Clown Club** is the club's name, spelled normally (never "Klown Klub"); wherever it is
    lettered in a picture (signs, box art), the "o" in "Clown" is drawn as a red rubber nose.
  - **THE CHEZ** is a tomato-red 1976½ CitiCar with a black roof and only the door window
    from the side (no back passenger window). It has two charcoal stripes with red between them and a white pinstripe,
    stepping up in an S behind the door; white wheels; square bumpers; and the charge port
    at the rear passenger side. From behind it has a back window. Draw it with `games/kit/chez.ts`. Teddy rides in
    the front passenger seat, looking out the door window. Keep "THE CHEZ" together on one line
    (a non-breaking space on the site; never wrapped between the words in a game). It's
    electric: it has a motor (an "engine" only inside a dream), no hood (the battery is under
    the seat), one windshield wiper and no defroster.
  - **Kit** is the Starters' hero. Kit and the eight helpers who take turns leading Starters
    (`web/src/project/starterHeroes.ts`) are "they" in player text.
- **Bard of Bizarre credits:** music and vocals made with Riffusion (now Google Flow
  Music); lyrics shaped by ChatGPT from the maintainer's prompts. Exceptions are noted in
  NOTICE.md. Riffusion, Producer.ai and Google Flow Music are one service under successive
  names (Riffusion renamed itself Producer.ai; Google bought it); never present them as
  different companies. The recordings made on the service's free plan, and every clip cut
  from them, are for personal, non-commercial use only, not MIT: a new Bard game, clip or
  download carries that note (NOTICE.md, `web/src/export/notices.ts`).
- **Facts and jokes:**
  - Use the maintainer's personal facts as given. Don't invent family or history details.
  - Background you were given isn't game text: leave out anything that explains itself to
    the player.
  - When revising, keep deliberate jokes and numbers as they are.
- **Printables:** colors bleed past the cut line, stickers are at least 1 inch, and there are
  no dashed cut marks (a cutting machine cuts them).
- **The web player** is "sort of an emulator", not a true DOS emulator; never call rebuilt menus
  "the original DOS Game-Maker".
- **Where it's read:** text must hold wherever it's read. A README is read on GitHub and on
  npm, and a DOS export's credits shouldn't mention the web.
- **Originality:**
  - Write manuals and text fresh. Don't copy RSD's printed manual.
  - The maintainer's reference photos are reference only, unless they're asked for. The person
    in game art is always Doc Leo, never Lewis: green tie, purple shirt, dark blue corduroy
    jacket, tattered fedora.
- **Game bar:** a Sandbox game aims for a 15+ minute walkthrough and a "wow" (story, wit,
  sound, animated transitions, palette-swapped variety); collecting alone isn't fun. A level
  that ends on a timer shows an on-screen countdown or meter. Specials are for young adults:
  sharp, witty writing and real challenge, still all-ages clean.
- **Art budget:** each game draws its own art in a style of its own; don't import Starter or
  other games' art. Audit unused pictures and blocks before calling a game full. Signs use the
  kit's plaques (`starter/microPlaque.ts`, `games/kit/README.md`), which share letter tiles.
- Draw 3½-inch floppy disks with the metal shutter at the bottom.
- **Game conventions:** walking characters and monsters face four directions (heroes also
  have a climbing view) unless they should look the same every way. A sign tells the player
  how to save, at least in the level after an egg. Walking stays fast, and levels work for
  slow hands that can't tap or alternate keys quickly. The player exits the moment they touch
  a visible door. Notice lines are 30 characters or fewer.
- **Jumping and scrolling:** no jumping again before landing unless the game means it (a jet
  pack, a special ability). The kit hero's held-rise jump is the model (`heldRise`;
  `games/kit/midairJump.ts` lists heroes that can jump again). Space jumps, Enter fires, and
  heroes fire the way they face (`facingCheck.ts`). Design jumps around PLAYGAME's scroll thresholds.
  `ChangeScroll` uses the hero's screen position, so landing alone doesn't recenter the view (`code/GM/PLAYGAME.C:3910`).
  Fix these in hero data and the kit, not one level at a time.
- **Voice clips:** a level's ending voice must play to the end (the next scene's intro cuts
  it). Bots wait for clips (`sim.waitForClip()`). Score and pickup sounds must not cut voices.
