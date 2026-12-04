# Security policy

## Supported versions

Only the latest release of each part gets fixes: the web site (`pages-v*` tags), the engine,
archives and tools packages (`engine-v*`, `archives-v*`, `tools-v*`), and the native downloads
built from them. Older releases are not patched.

## What is in scope

- The web site, a static page with no server side, no accounts and no tracking. It keeps its
  data in your browser. The optional AI features send text, and pictures of the game when a
  feature uses them, only to an address you set.
- The packages on GitHub Packages and the native player downloads.
- Opening a game file or archive someone else made (the readers in `web/packages/`), and games
  that other sites open through the link-in protocol (`docs/embed.md`).

The original 1990s source and CD in `code/`, `cd/` and `runtime/` are kept as they were
released and are out of scope.

## Reporting a problem

Open an issue at
https://github.com/lewismoten/GameMaker-SandboxEdition/issues. If the problem could hurt
people before it is fixed, keep the details out of the issue: say only that you have a
security report and ask for a private way to send it. I will reply in the issue.

Please include where you saw it (the site and the date, or a package and the version in its
`package.json`), what you did, and what happened.
