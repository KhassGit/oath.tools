---
name: oath-documentation
description: "Write or review oath.tools README, player guides, Wiki text, contributor documentation, and release notes for the intended reader. Use for documentation changes and doc reviews, not to change application behavior or publish a release."
---

# Write documentation for oath.tools

Before drafting, identify the reader, what they already know, and what they should be able to do after reading. If different readers have different goals, give them separate paths rather than one longer page.

## Pick the right home

- **README:** Start with what oath.tools does for a Broken Oath player, the current Windows download, and the shortest verified path to a first result. Link to feature guides and `CONTRIBUTING.md`. Don't duplicate build and test commands here.
- **Player guide or Wiki:** Lead with a task, decision, or question. Use the actual UI labels and defaults, step-sized actions, and a visible result. If a failure is common, give one useful recovery step. Put screenshots beside the instruction they clarify. For game mechanics, follow the evidence and version-history rules in `CONTRIBUTING.md`.
- **Developer or maintainer docs:** Put contributor entry points in `CONTRIBUTING.md`; link to deeper architecture or operations docs. Give the shell, working directory, prerequisites, runnable commands, and what passing looks like. Explain the module boundary or failure mode only where it helps the reader act.
- **Release notes:** Start with what changed for the player, why it matters, and anything they must do. Put implementation detail in the PR or developer docs. Keep oath.tools releases, Broken Oath patches, and game-data build changes distinct.

Public repository prose and screenshots are English by default; follow the existing locale rules for in-app content and the user's language for chat. Keep quoted UI labels tied to the locale shown.

## Verify what matters

1. Read the current page and its neighbours before creating another page. Tie each changed behavior to the relevant version, game patch, league or settings **only when that scope changes the answer**.
2. Check labels, defaults and results against the matching build or source and its tests. For commands, check prerequisites against the workflow and package metadata; run the documented path when feasible. For changed links and images, open the target or confirm the repository path; judge what the linked content says, not just whether it exists.
3. Preserve distinctions that change player decisions: asks are not completed sales; no matches in a complete snapshot is not the same as a partial or unavailable sample; a Builder estimate is not measured Guardian DPS; a changed game table does not verify a combat formula. Do not inflate a replay, mock, or static check into live verification. Flag material unknowns instead of guessing.
4. Read the result as its intended reader: can a player finish without reading code, can a contributor reproduce the result, and can a release reader see what changed quickly? Keep useful technical detail in the right place rather than removing it everywhere.

When unsure about the boundary between two audiences, or when rechecking this skill, use the [worked review cases](references/review-cases.md).
