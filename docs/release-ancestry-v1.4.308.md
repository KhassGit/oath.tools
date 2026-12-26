# Release 1.4.308 ancestry reconciliation

PR #567 was squash-merged after the verified Windows package and Contributor checks passed. The release guard correctly refused to publish because the tested candidate was not an ancestor of main.

The release candidate `297b6787e002bc46030315d3c5c1362b6ccc1f4f` and the initial squash commit `0836f66dd1883636fc6cce8d0736da18cc774418` have identical Git tree `e2a3b0ea48990f8ec8cc0353f85aaf21c79509e4`. This reconciliation preserves both ancestors with no package or source changes. The tested release candidate, artifacts, and publication guards remain unchanged.

Future release PRs must be merged with a merge commit (not squash or rebase) to preserve the actual tested candidate in main's history.
