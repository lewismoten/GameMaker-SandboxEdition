# `linkIn/`: opening a game another site sends

Part of the [source map](../README.md).

Opening a game sent by another site ([`docs/embed.md`](../../../docs/embed.md)),
from start to finish in `start.ts`: `?open=<url>` asks permission to contact the external host, then fetches it (`fetchGame.ts`), `?receive` takes it
from the opener with postMessage (`receive.ts`); `protocol.ts` checks the addresses, messages and
limits, `unpack.ts` reads the files (zip, pack, exported page) without trusting them, `dialogs.ts`
asks for download consent and then confirms the inspected game, `keep.ts` opens the chosen copy or keeps a new Imported game, `receipts.ts` remembers which site sent it, and `notice.ts` is the "not a
real DOS PC" note for the desk and `dos.html`.

Cancel passes an abort signal through linked fetches, ZIP and pack inflation, and exported-page decoding, closing active readers. A canceled check never opens a consent or error dialog, even if a reader finishes or fails afterward. Exported HTML games use the same bounded decoder as local HTML imports.
