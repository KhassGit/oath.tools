# oath.tools 1.4.241

- Fixed Price Check market loading when the current league's listings are delivered as Brotli or gzip. Temporary page failures are retried; incomplete data cannot replace a complete saved snapshot.
- Restored recognition of known item bases and uniques when the installed game catalog is unavailable or the clipboard format changes. Known items can still be priced by identity without guessing modifiers.
- Distinguish a saved market snapshot from a confirmed live one, and an exact Emberforged variant with no listings from a failed item scan.
