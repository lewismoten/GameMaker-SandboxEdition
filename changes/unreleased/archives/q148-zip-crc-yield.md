### Fixed

- Reading a large ZIP entry checks its CRC-32 in 1 MiB pieces, pausing between them so the page stays responsive, and the CRC-32 itself runs faster.
