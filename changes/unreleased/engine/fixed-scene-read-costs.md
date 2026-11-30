### Fixed

- Slower PC presets now count only the bytes DOS reads when entering or restoring a level. At level entry, DOS reads only the first of the two records in each `.chr` file, trimming about 25 ms from each load on the PS/1 preset. Both entry and restore skip trailing padding in fixed-size reads.
