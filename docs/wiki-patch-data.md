# Wiki archive comparisons
This feed is separate from editorial Patch Notes. It compares two named, archived Broken Oath game builds and describes changes in their public tables. It does not publish developer text, claim measured DPS, confirm game formulas, or attribute any result to a same-build hotfix.

The latest compatible comparison is served as `patch-data-v1.json` on the public `wiki-patch-data` branch. Earlier validated files stay under `history/<before>-<after>.json`. A stale, incomplete, regressing or unavailable source does not replace the previous file. A build skipped by the source or scheduler is visible in the explicit endpoints of the next comparison; no gap is renamed as a single-patch diff.

## Verify and publish
1. Run the **Wiki official archive comparison** workflow with `publish` unchecked. The verify job has read-only access. It returns an artifact only if the official game index and version both identify a newer archived build.
2. Examine its source, before/after builds and visible changes. Keep archive facts separate from anything that only the game's Guide or a gameplay test can verify.
3. On the trusted default branch, a scheduled run can publish the validated artifact; a manual run requires `publish` checked. A separate job revalidates the exact pair and the current public pointer before writing. It may only push updates to `wiki-patch-data` and uses the ephemeral workflow token; no Discord or Cloudflare credentials are needed.
4. Verify the raw JSON and open Patch Notes in the app. A newer comparison should appear after the feed refresh, without replacing the editorial articles. If publication is delayed, the verified game-data notice still indicates the newer game patch.

A same-build hotfix needs exact, previously captured revisions or content hashes. Neither the workflow nor the app should present two copies of the same official build archive as a verified hotfix comparison.
