### Fixed

- `decodePartialJpeg` now fails with a plain error, not a TypeError, when a damaged scan header names a component or Huffman table the file never defined.
