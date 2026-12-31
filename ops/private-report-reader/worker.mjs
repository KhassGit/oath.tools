const PAGE = 25;
const READ = `
  SELECT rowid AS seq, at, version, stage, reason, source,
         CASE WHEN json_valid(evidence) THEN json_extract(evidence, '$.base') END AS item_base,
         CASE WHEN json_valid(evidence) THEN json_extract(evidence, '$.rarity') END AS rarity,
         CASE WHEN json_valid(evidence) THEN json_extract(evidence, '$.unique') END AS item_unique,
         CASE WHEN json_valid(evidence) THEN json_extract(evidence, '$.variant') END AS item_variant
  FROM scan_reports
  WHERE at >= ?1 AND (at > ?2 OR (at = ?2 AND rowid > ?3))
  ORDER BY at, rowid
  LIMIT ?4
`;

function reply(status, body) {
  return Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function integer(value = "") {
  if (typeof value !== "string" || !/^(?:0|[1-9][0-9]{0,15})$/.test(value))
    return null;
  const number = Number(value);
  return Number.isSafeInteger(number) ? number : null;
}

const reasons = new Set([
  "clipboard_item_not_recognized",
  "empty_clipboard",
  "game_not_focused",
  "user_reported_result",
]);

function allowed(value, pattern) {
  return typeof value === "string" && pattern.test(value) ? value : null;
}

function project(row) {
  const unique = allowed(row.item_unique, /^[a-z][a-z0-9_]{0,79}$/);
  return {
    at: row.at,
    version: allowed(row.version, /^\d{1,4}\.\d{1,4}\.\d{1,4}$/),
    stage: allowed(row.stage, /^(identify|capture|focus|search)$/),
    reason: reasons.has(row.reason) ? row.reason : null,
    source: allowed(row.source, /^(clipboard|ocr)$/),
    item_base: allowed(row.item_base, /^[a-z][a-z0-9_]{0,79}$/),
    item_unique: unique,
    item_variant:
      unique && row.item_variant === "emberforged" ? "emberforged" : null,
    rarity: allowed(row.rarity, /^(normal|magic|rare|unique)$/i),
  };
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname !== "/v1/reports")
      return reply(404, { error: "not_found" });
    if (request.method !== "GET")
      return reply(405, { error: "method_not_allowed" });

    // This state comes from the Workers runtime, not from caller-controlled headers.
    if (
      typeof ctx?.access?.getIdentity !== "function" ||
      !env.ACCESS_SERVICE_ID
    )
      return reply(403, { error: "forbidden" });
    const identity = await ctx.access.getIdentity().catch(() => null);
    if (
      identity?.service_token_status !== true ||
      identity?.service_token_id !== env.ACCESS_SERVICE_ID
    ) {
      return reply(403, { error: "forbidden" });
    }

    const floor = integer(env.REPORTS_FROM_MS);
    if (floor === null || floor === 0 || !env.DB)
      return reply(503, { error: "unavailable" });

    const params = [...url.searchParams.keys()];
    if (
      params.length !== 0 &&
      (params.length !== 2 ||
        url.searchParams.getAll("at").length !== 1 ||
        url.searchParams.getAll("seq").length !== 1)
    ) {
      return reply(400, { error: "invalid_cursor" });
    }
    const at = integer(url.searchParams.get("at") ?? String(floor));
    const seq = integer(url.searchParams.get("seq") ?? "0");
    if (at === null || seq === null || at < floor || at > Date.now()) {
      return reply(400, { error: "invalid_cursor" });
    }

    try {
      const { results } = await env.DB.prepare(READ)
        .bind(floor, at, seq, PAGE + 1)
        .all();
      const last = results[Math.min(PAGE, results.length) - 1];
      return reply(200, {
        reports: results.slice(0, PAGE).map(project),
        cursor: last ? { at: last.at, seq: last.seq } : { at, seq },
        more: results.length > PAGE,
      });
    } catch {
      return reply(503, { error: "unavailable" });
    }
  },
};
