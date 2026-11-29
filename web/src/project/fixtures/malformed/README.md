# Malformed .zpart fixtures

Small synthetic files, not game content, that `test/malformedReaders.test.ts` found broke `joinPart` before
`decodePart` checked its header. `zipParts.test.ts` reads them.

- `zpart-no-size.zpart`: a header whose `size` key is damaged (two bytes replaced, which decode to U+FFFD), with 4
  own bytes. `joinPart` made an empty ZIP and then threw `RangeError: offset is out of bounds`.
- `zpart-huge-size.zpart`: a header that says the joined ZIP is 2^40 bytes. `joinPart` tried to allocate it and threw
  `RangeError: Array buffer allocation failed`.
