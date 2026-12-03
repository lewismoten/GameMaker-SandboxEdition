### Fixed

- The `kit/audioEvents`, `kit/cameraLog`, `kit/palMerge`, `kit/shareBlocks`, `kit/tiledSignFont` and `embroidery/limits` subpaths, which the `./kit/*` and `./embroidery/*` exports already promised, now ship in the package, and the build fails if a wildcard export names a module it did not build.
