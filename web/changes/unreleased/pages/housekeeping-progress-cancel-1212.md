### Fixed

- Cancel, close or Esc during a backup restore now waits for the write to finish and still shows the Restored dialog, instead of silently leaving the project changed with no confirmation or reload prompt.
- Cancel during "Download backup" no longer saves the file.
- The import dialog's progress bar starts indeterminate instead of a misleading 0% bar before the first real count arrives.
