import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import worker from "./worker.mjs";

const floor = 1700000000000;
const service = "test-client.access";
const allowed = {
  access: {
    async getIdentity() {
      return { service_token_status: true, service_token_id: service };
    },
  },
};
function setup() {
  const sql = new DatabaseSync(":memory:");
  sql.exec(`CREATE TABLE scan_reports ("key" TEXT PRIMARY KEY, at INTEGER,
    version TEXT, stage TEXT, reason TEXT, source TEXT, evidence TEXT,
    clipboard TEXT, steam_name TEXT)`);
  const add = (i, at, extra = {}) =>
    sql
      .prepare("INSERT INTO scan_reports VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run(
        "private-" + i,
        at,
        "1.4.283",
        "search",
        extra.reason ?? "user_reported_result",
        "clipboard",
        extra.evidence ??
          JSON.stringify({
            base: "item_" + i,
            rarity: "rare",
            secret: "private",
          }),
        "private clipboard",
        "private steam name",
      );
  let calls = 0;
  const env = {
    REPORTS_FROM_MS: String(floor),
    ACCESS_SERVICE_ID: service,
    DB: {
      prepare(query) {
        calls++;
        assert.match(query, /^\s*SELECT\b/);
        return {
          bind(...args) {
            return {
              async all() {
                return {
                  results: sql
                    .prepare(query)
                    .all(Object.fromEntries(args.map((x, i) => [i + 1, x]))),
                };
              },
            };
          },
        };
      },
    },
  };
  return { add, env, calls: () => calls };
}
const run = (env, ctx = allowed, path = "/v1/reports", init) =>
  worker.fetch(new Request("https://reader.example" + path, init), env, ctx);

test("access is mandatory before touching D1, and a user or different service is rejected", async () => {
  const { env, calls } = setup();
  const identity = (value) => ({
    access: {
      async getIdentity() {
        return value;
      },
    },
  });
  for (const ctx of [
    {},
    identity({ service_token_status: true, service_token_id: "other" }),
    identity({ email: "person@example.test" }),
    {
      access: {
        async getIdentity() {
          throw Error("private");
        },
      },
    },
  ]) {
    const r = await run(env, ctx, "/v1/reports", {
      headers: { "CF-Access-Jwt-Assertion": "forged" },
    });
    assert.equal(r.status, 403);
    assert.equal(r.headers.get("Cache-Control"), "private, no-store");
  }
  assert.equal((await run({ ...env, ACCESS_SERVICE_ID: "" })).status, 403);
  assert.equal(calls(), 0);
});

test("only GET is supported; caller SQL and past, malformed or partial cursors are rejected", async () => {
  const { env, calls } = setup();
  for (const q of [
    "?sql=SELECT",
    "?at=123&seq=0",
    "?at=9.9&seq=0",
    "?at=1700000000000",
    "?at=1700000000000&seq=1&seq=2",
    "?at=9007199254740991&seq=0",
  ]) {
    assert.equal((await run(env, allowed, "/v1/reports" + q)).status, 400, q);
  }
  assert.equal(
    (await run(env, allowed, "/v1/reports", { method: "POST" })).status,
    405,
  );
  assert.equal((await run(env, allowed, "/other")).status, 404);
  assert.equal((await run({ ...env, REPORTS_FROM_MS: "0" })).status, 503);
  assert.equal(calls(), 0);
});

test("pages at the same timestamp are neither truncated nor duplicated and skip older rows", async () => {
  const { add, env } = setup();
  add(0, floor - 1);
  for (let i = 1; i < 30; i++) add(i, floor);
  const first = await (await run(env)).json();
  assert.equal(first.reports.length, 25);
  assert.equal(first.more, true);
  assert.equal(first.reports[0].item_base, "item_1");
  const q = (x) => "/v1/reports?at=" + x.cursor.at + "&seq=" + x.cursor.seq;
  const second = await (await run(env, allowed, q(first))).json();
  assert.equal(second.reports.length, 4);
  assert.equal(second.reports[0].item_base, "item_26");
  assert.equal(second.more, false);
  assert.deepEqual(await (await run(env, allowed, q(second))).json(), {
    reports: [],
    cursor: second.cursor,
    more: false,
  });
});

test("only safe projected fields leave D1, including for corrupted or unexpected evidence", async () => {
  const { add, env } = setup();
  add(1, floor, { evidence: "{", reason: "sensitive message with spaces" });
  add(2, floor, {
    evidence: JSON.stringify({
      base: "../sensitive",
      rarity: { value: "private" },
    }),
  });
  const result = await run(env);
  assert.equal(result.status, 200);
  const raw = await result.text();
  assert.doesNotMatch(raw, /sensitive|private|steam_name|evidence/);
  const { reports } = JSON.parse(raw);
  assert.equal(reports[0].reason, null);
  assert.equal(reports[1].item_base, null);
  assert.equal(reports[1].rarity, null);
});

test("reports distinguish uniques of the same base without guessing variants", async () => {
  const { add, env } = setup();
  const base = "leather_gloves_4";
  const evidence = (unique, variant) =>
    JSON.stringify({
      base,
      rarity: "Unique",
      unique,
      variant,
      title: "private title",
    });
  add(1, floor, { evidence: evidence("adders_kiss") });
  add(2, floor, { evidence: evidence("facebreaker", "emberforged") });
  add(3, floor, { evidence: evidence("private name", "emberforged") });
  add(4, floor, { evidence: evidence("facebreaker", "normal") });
  add(5, floor, { evidence: evidence({ value: "private" }, "emberforged") });
  const result = await run(env);
  assert.equal(result.status, 200);
  const raw = await result.text();
  assert.doesNotMatch(raw, /private|clipboard text|evidence|title/);
  const { reports } = JSON.parse(raw);
  assert.deepEqual(Object.keys(reports[0]).sort(), [
    "at",
    "item_base",
    "item_unique",
    "item_variant",
    "rarity",
    "reason",
    "source",
    "stage",
    "version",
  ]);
  assert.deepEqual(
    reports.map((row) => [row.item_base, row.item_unique, row.item_variant]),
    [
      [base, "adders_kiss", null],
      [base, "facebreaker", "emberforged"],
      [base, null, null],
      [base, "facebreaker", null],
      [base, null, null],
    ],
  );
});

test("database errors give no details", async () => {
  const { env } = setup();
  const r = await run({
    ...env,
    DB: {
      prepare() {
        throw Error("internal fixture");
      },
    },
  });
  assert.equal(r.status, 503);
  assert.deepEqual(await r.json(), { error: "unavailable" });
});
