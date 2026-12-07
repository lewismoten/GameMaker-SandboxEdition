# `desk/disks/`: the disk box, labels and drive A:

Part of [`desk/`](../README.md) and the [source map](../../README.md). The floppies on the desk: the box they stand in, their printed labels and the buttons beside drive A:.

Entry point: [`desk/desk.ts`](../desk.ts). [`boxes/gameBoxContents.ts`](../boxes/gameBoxContents.ts) also reuses the disk labels. The disks' contents are in [`retro/dos/disks.ts`](../../retro/dos/disks.ts); `dosPage/diskMenu.ts` is the DOS page's version of the box.

- `diskBox.ts`: flip through the floppies and put one in drive A:. `diskBoxFill.ts` draws the closed box. `stripQueue.ts` queues RSD and gameware labels' level strips one at a time when they come into view (or immediately if IntersectionObserver is unavailable); Sandbox labels load their artwork directly in `diskLabel.ts`.
- `diskGroups.ts` groups the disks in each case. Your case holds My games and Imported. The site case has dividers for the collections with disks in it, including Starters for the Sample Disk. Home combines Gameware and Shareware under CD. The desk's disk loader takes Gameware entries from the CD catalog, so only Gameware gets a CD divider. Which groups are folded shut is remembered per browser (`gm-disk-box-folded`). `diskDividers.ts` draws them: a manila card with a colored tab before each group (the tab folds it), and the row of tabs above each case that goes to a group. While a search is on, every group stands open with its count (0 too) and a "No disks match" line; each case keeps its width whatever the search leaves. PageUp/PageDown step through the groups.
- `diskLabel.ts`: a Sandbox Software disk's printed label; `rsdLabel.ts`: RSD's own.
- `driveActions.ts`: Play, Design (or New game), Today's web and Manual beside drive A:, where available. The Eject button belongs to [`pc/caseParts.ts`](../pc/caseParts.ts), wired by [`desk.ts`](../desk.ts).
- `*.css`: each next to the module it styles.

Must not: be imported from outside `desk/` except through the dynamic load of `desk/desk.ts` (the desk is its own chunk), and never from `dos.html` or `retro/` (`dosPage/boundary.test.ts`).

Tests: `diskGroups.test.ts` (grouping, order, empty groups, folded groups). Check: look at the box at 1440 and 390 wide, put a disk in with the keyboard, and run `npx tsc --noEmit -p .`.
