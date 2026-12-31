# Notices

This package contains portable archive and game-import code from Game-Maker: Sandbox Edition by Lewis Moten, under the MIT License. See LICENSE for the original copyright and license terms.

The ZIP implementation was written for this project from PKWARE's ZIP file format (APPNOTE). Compression and decompression use the platform's CompressionStream and DecompressionStream; no third-party ZIP library is bundled. The ZIP reader handles stored and deflated files and ZIP-based self-extracting archives. It never executes DOS programs.

Game discovery and player-file recovery follow RSD Game-Maker 3.0 by Recreational Software Designs: G. Andrew Stone, G. Oliver Stone, Oliver Stone Jr. and Joan Stone. Andy Stone released its source under the MIT License in 2014. No original DOS executable or game content is included.

Player identification uses this project's MD5 implementation, written from RFC 1321 (R. Rivest, MIT Laboratory for Computer Science and RSA Data Security, Inc., 1992). It does not include the RFC's reference implementation. The implementation is covered by the project's MIT License.

The underlying ZIP and import code was written with Anthropic Claude Opus 5.5 under Lewis Moten's direction. OpenAI Codex (GPT-6/6.1) consolidated the portable package, API, tests, documentation, and consumer integration under his direction.

Later work, each directed by Lewis Moten: Claude Sonnet 5.5 (Anthropic) added the default ZIP limits, one shared byte budget for nested ZIPs, the stored-entry size check and CRC-32 checks of large entries in yielding slices. OpenAI Codex (GPT-6.2 Astra) fixed import scans that lost games after DOS name collisions, a stack overflow on misnamed files, and reader cache collisions between same-named ZIP files. Hermes Agent running OpenAI Codex GPT-6.1 Sol fixed the decoding of imported author fragments.

OpenAI Codex (GPT-6.1 Sol) added cancellation support for ZIP entry reads, including decompression and CRC-32 checks. OpenAI Codex (GPT-6.2 Astra) added shared byte and time budgets to keep cancellation responsive while reading many small stored ZIP entries and wrote the regression tests.

OpenAI Codex (gpt-6.2-astra) fixed ZIP cancellation during directory scans and entry reads, bounded stored-file copies, and wrote the regression tests. OpenAI Codex (GPT-6.1 Sol) added the cancellation check after the CRC-32 calculation, before the reader returns file data or reports a checksum error, and wrote the regression tests.

OpenAI Codex (GPT-6.2 Astra) connected import cancellation to active ZIP member reads and wrote the regression tests.

OpenAI Codex (GPT-6.1 Terra) fixed and tested ZIP decompression cancellation reasons: a `TypeError` abort reason was caught and reported as file damage, so `signal.throwIfAborted()` now rethrows the real cancellation first.
