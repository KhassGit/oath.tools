# Public game data watch

The **Public game data watch** workflow runs on GitHub-hosted runners twice an hour. It does not need Steam, Discord credentials, a user's game files, or a maintainer's PC.

- It compares the [official game-data index](https://api.playbrokenoath.com/v1/game-data/index.json) with the last acknowledged build and data revision. An unchanged build with a newer data timestamp is a possible hotfix. The frequently updated generation time is not a game patch.
- It checks [Steam's official developer announcements](https://store.steampowered.com/news/app/5452900) independently. An announcement can describe a future playtest without changing the tables, and game data can change without a Steam announcement.
- A new signal creates a linked issue once. PR runs use read-only permissions and never open issues. This flow does not publish Wiki data or release a Windows build.

Review new signals before advancing `scripts/game-data-monitor-baseline.json`. Check the game-data schema, source build, public fields, and source dates. Do not copy unreleased or hidden records, raw game files or formulas inferred from metadata. See [wiki-data-channel](../openspec/changes/wiki-data-channel/proposal.md) for the read-only snapshot and cache design.

A failed source makes the check visibly fail; the other source can still report a verified change. Unchanged data does not produce an issue or a commit. If the job stops running, check **Actions → Public game data watch**, re-enable it if disabled, and choose **Run workflow**. [GitHub pauses scheduled workflows in inactive public repositories](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows); this check should not be the only freshness watchdog for an unmaintained repository.

## Stage a verified public passive snapshot

From the repository root with Node 24, create an empty local staging directory
and run `node scripts/wiki-passive-snapshot.cjs <directory>`. The export reads
only the official version metadata, game-data index and passive tree. It checks
the index revision on both sides of the tree fetch. That detects an advertised
mid-fetch change; the upstream tree has no per-file build stamp, so this is not
a cryptographic upstream provenance guarantee.

The same input produces the same digest, and the staged manifest has no
machine-local path, account data or runtime timestamp. `source.updated` is the
official data revision, not the date when a file was staged. The local artifact
contains only Wiki node details and grouped passive stats, not raw game assets
or formula validation. The exporter only writes to the supplied directory;
use one exporter at a time per directory.

For a future publication, review the projection and compare it to its previous
revision. Upload the immutable `passives-<sha256>.json` first, verify its bytes
and SHA-256 from the target origin, then advance `manifest.json`. Preserve the
previous payload so existing readers can still fetch it. This change does not
publish anything or configure a client to read the channel.

The offline-safe reader is exercised against a local fixture server. It validates the manifest and payload together, keeps its last valid cache after a timeout or downgrade, and is not wired to the application or a production origin.

The separate **Wiki snapshot dry run** runs on relevant PRs, manually, and every
three hours at :23 UTC after it reaches the default branch. It needs no secrets
or write permissions. It stages the current public projection in the runner's
temporary directory, reads it with the desktop validator, and simulates an
offline reopening. Logs contain revision metadata, counts and SHA-256 only.
The runner deletes the temporary files; no bundle is uploaded or published,
and no client origin is enabled. A failed run must be investigated before any
separate publication step.

### Exact skill diffs (pre-publication)

Run `node scripts/compare-public-skills.cjs 101 102` to compare the
official archived revisions currently labeled Patch 101 and Patch 102 Hotfix
1. The command can also compare an explicitly selected earlier build against
`current`. It reads only documented paths. It checks the source revision before
and after reading the skill table, and records both build/hotfix/timestamp/hash
identities. The comparison reports table values, not measured damage or an
editorial buff/nerf classification. Missing field values are not interpreted as
zero.

Archives are keyed by build, not hotfix. A future scheduled publisher must
retain the previous accepted projection by revision and compare it with the
new snapshot before advancing the pointer. Neither the current build minus
one nor the API change-summary baseline is safe to assume as its predecessor.
If the previous same-build revision was not captured, show that it is unavailable;
don't describe a cross-build comparison as the isolated hotfix. This stage
does not publish a file or wire the comparison into the desktop renderer.
