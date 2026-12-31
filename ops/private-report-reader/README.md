# Private report reader

Use this dedicated Worker to check for new Price Check reports without a Cloudflare Dashboard session. It does not replace the admin or receive new reports. It only returns the timestamp, app version, failure stage/reason, capture source, and limited catalog identity of recent scan reports, in batches of 25, after authenticating the exact service identity. It takes no SQL, uses no cache, and does not return account or installation IDs, the raw evidence, clipboard text, or player names. The item identity contains base, rarity, the canonical unique ID when known, and the Emberforged marker when present. Missing or unknown values are null; a missing variant is not assumed to be normal.

## Verify locally

From the repository root with Node 24, run:

```sh
node --test ops/private-report-reader/worker.test.mjs
```

The tests run the prepared query against disposable SQLite fixtures, and mock the trusted Cloudflare Access context. They are not a production Cloudflare check.

## Deploy as a separate Worker

1. Create a dedicated Worker and a dedicated Cloudflare Access application for its full production hostname. Turn off previews. Use **Service Auth** with only its dedicated service token. Do not add a Bypass rule or attach this policy to the existing admin.
2. In a separate deployment configuration, bind the existing reports database as `DB`. Set `ACCESS_SERVICE_ID` to the allowed service Client ID and `REPORTS_FROM_MS` to the previously verified lower bound. Keep deployment identifiers and all credentials out of the public repository. Do not attach any other bindings or enable request logging.
3. Store the service credentials using a protected credential store available to the monitoring job. Send the two Cloudflare Access headers for every request. Never send credentials in the URL or in chat. Revoke the service token to disable the monitor and rotate it independently of admin access.
4. Verify on the deployed Worker: without the token and with an unrelated identity, no report response; with the allowed service, one bounded response containing only the projected fields. Reject writes and unknown fields. Verify the monitoring job can retrieve this while the desktop is off before switching from the previous monitor. Never send the result to public Actions logs or upload a data sample.
5. The first request has no query string. Resume with `?at=<cursor.at>&seq=<cursor.seq>` after processing and saving each page. Repeat while `more` is true. Keep the existing report fingerprint on the overlap with the old monitor. If the underlying table is rebuilt, reset the cursor to the last independently verified timestamp and deduplicate the overlap.

The Worker fails closed if the Access identity, database binding, or lower bound is unavailable. Before choosing a live hostname, verify that Access is in front of this Worker and provides the service-token identity via the Workers runtime. Do not downgrade that check if deployment differs from the fixture.
