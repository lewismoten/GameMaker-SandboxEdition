# Q504 DOS designer reads and saves

On Sunday, November 29, 2026 at 4:21 p.m. ET, the feature branch and the local `origin/develop` ref both pointed to the reviewed merge, `8f5ad26ef`. The requested history search returned no matches.

## Scratch probes

The same four Vitest probes ran before edits at 4:22 p.m. ET and after the fix at 4:30 p.m. ET. The fixture’s original palette byte was 7.

| Probe                                                         | Before                                    | After                                          |
| ------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------- |
| P1 · Read from CD with C queued                               | One prompt and one saved project          | Returned 7, zero prompts and saves             |
| P2 · Read from CD three times with E queued                   | Three prompts and three undefined results | Returned 7 three times, zero prompts and saves |
| P3 · Read from the installed folder                           | Silently saved `hd-nebula`                | Returned 7, zero prompts and saves             |
| P4 · Write a new palette with verified project `home` present | Offered Create and saved a new project ID | Offered Open your copy and saved `home` once   |

## Fix

Designer reads use a saved project when its catalog origin is verified, or the original files when there is no such copy. Installed folders keep serving their hosted files until the first write. The work area remembers when the open buffer came from original media. Saving it back protects a verified copy created in the meantime. A save into a different folder uses the normal copy chooser, including for free downloads. The leave dialog still honors its offer to save an already-open CD palette separately.

## Verification

The eight focused suites cover WorkArea, folders, leaveProgram in Chromium, homeCopies, linkIn/start, saveFirst, playHackDisk, and the Integrator layout. One Chromium run failed to fetch the desk module from its temporary server. At 4:31 p.m. ET the full focused rerun passed all 91 tests, including the existing browser assertions for both palettes in IndexedDB. Changed TypeScript passed Prettier and ESLint. The full web typecheck passed with a larger Node heap. Browser fixtures used temporary ports and closed after testing.

The Pages release fragment describes the fix. NOTICE.md credits OpenAI Codex (GPT-6) for the reproduction, fix, and tests. Changes are uncommitted.
