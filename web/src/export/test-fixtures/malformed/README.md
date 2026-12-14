# Damaged page inputs

`malformedPage.test.ts` keeps two inputs that exposed native errors in exported-page import:

- `truncated-game.gz`: gzip of the original RSD CD's `cd/gameware/donut/donut.gam` (6,286 bytes), with the final gzip trailer byte removed. The damaged stream exposed an empty `TypeError`. Recreate with Python's `gzip.compress(source, mtime=0)[:-1]`.
- `invalid-text-entity.html`: a minimal version 2 page manifest and external CP437 text screen containing `&#1114112;`, one above Unicode's largest character number. It exposed a `RangeError`. Tests also move decimal, hexadecimal and overflowing references across the 4,096-character text boundary.

The CD game's [credits](../../../../../cd/gameware/donut/donutc.txt) name Eric-Jon Waugh as its author. The gzip fixture contains his game data. OpenAI Codex (GPT-6) made the malformed variants and their regression tests. Both fixtures are used only by the tests.
