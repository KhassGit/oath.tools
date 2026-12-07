# Collection watchdog

This private Cloudflare Worker has no public HTTP route. It reuses the repository-scoped GitHub App and can only dispatch the fixed Market and Ladder workflows on `main`. Do not put an App key or an installation token in source, the PR, or logs.

- Existing Market behavior is unchanged. For Ladder, the default is `LADDER_RESERVE_MODE=off`. Use `observe` to report a would-dispatch result without getting a token, acquiring a slot, or starting GitHub Actions.
- Ladder allows 15 minutes after the scheduled :55 UTC slot. Both public leagues must be identifiable, and a delayed publication is eligible only when the official data has advanced. A running Market or Ladder blocks the reserve. It takes one durable claim per due UTC hour; an uncertain POST does not release the claim. Native jobs still share the GitHub publishing queue.
- Start by verifying that the deployed version uses the existing private Worker, bindings, secrets and compatibility flag. Keep the existing Market environment values when deploying: the safe defaults in this file are intentionally not production overrides. Enable only `observe` first and inspect a natural tick.
- After switching only Ladder to `dispatch`, verify the real actor and workflow, actual published timestamps for SC and HC, and that Market still publishes. Roll back by setting only `LADDER_RESERVE_MODE=off`. Keep native schedules during validation.
- Run `node --test decision.test.mjs worker/scheduled.test.mjs worker/ladder.test.mjs` here. A bundle check is not a production deploy or confirmation of a scheduled run.
