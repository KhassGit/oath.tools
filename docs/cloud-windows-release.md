# Windows releases without a desktop session

The Windows package job already runs on GitHub. The separate release workflow is off for production until the repository variable `OATH_AUTO_RELEASE` is set to `enabled`. Start through Actions → Publish verified Windows release on `main`, keeping **publish** off, and confirm the dry run for the current Latest. The rehearsal has read-only GitHub permissions and changes neither tags nor releases.

After a successful rehearsal and explicit owner approval, enable the variable. A version bump merged to protected `main` then runs the publish job. Only this job receives repository contents write permission, via its time-limited GitHub token. The matching same-repository release PR has to be merged and its exact head has to be an ancestor of `main`; the newest exact Windows package and contributor checks must both be green. The packer downloads the single named Windows artifact, verifies all five assets, creates a draft pinned to the tested commit, compares all uploaded digests, then makes it public.

Do not turn this on while another release publisher is operating. If a partial draft already exists, or Latest moves during checking, the job stops rather than replacing files or publishing a stale draft. Inspect partial drafts before retrying. No Cloudflare, Discord, or personal GitHub token is stored for this job. Creating and merging code PRs is a separate access requirement.

Published Windows artifacts still go through the existing VirusTotal workflow. The cloud publisher calls it directly because releases published via the workflow token do not dispatch the existing release event handler. Manual releases keep using the normal release event.

Use **Create a merge commit** for a release PR, not squash or rebase. The publisher checks that the exact packaged commit is an ancestor of protected `main`; identical file contents do not replace that check.
