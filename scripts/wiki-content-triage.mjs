/** Create a Wiki editing queue from two verified archive folders and a reviewed note. */
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { parsePatchFeed } from "../desktop/guides/patchFeedContract.mjs";

const MAX_FILE = 8 * 1024 * 1024;
const canonical = (value) => {
  if (Array.isArray(value)) return value.map(canonical);
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonical(value[key])]),
    );
  return value;
};
const packed = (value) => JSON.stringify(canonical(value));
const digest = (buffer) => createHash("sha256").update(buffer).digest("hex");
const entity = (field) =>
  typeof field === "string" && /^[a-z0-9][a-z0-9_.-]{0,119}$/i.test(field);
const text = (value) =>
  typeof value === "string" &&
  value.trim() &&
  value.length <= 180 &&
  !/[\p{Cc}\p{Cf}]/u.test(value);

function read(path) {
  try {
    if (statSync(path).size > MAX_FILE)
      throw TypeError("Wiki evidence file too large: " + path);
    const raw = readFileSync(path);
    if (raw.byteLength > MAX_FILE)
      throw TypeError("Wiki evidence file too large: " + path);
    return { data: JSON.parse(raw.toString("utf8")), sha256: digest(raw) };
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

const tables = [
  ["skills.json", "skills", () => "skill"],
  ["supports.json", "supports", () => "support"],
  [
    "passive_tree.json",
    "nodes",
    () => "passive",
    (row) => row.Id !== "hidden" && row.Name !== "hidden" && row.Kind !== "Start",
    ({ Fp: _fingerprint, ...node }) => node,
  ],
  [
    "monsters.json",
    "monsters",
    (row) => (row.bGuardian === true ? "boss" : "encounter"),
  ],
  ["item_bases.json", "bases", () => "item-base"],
  ["uniques.json", "uniques", () => "unique-item"],
];
const mechanics = [
  [
    "stacking.json",
    "damage-stacking",
    "Damage stacking",
    (d) =>
      Object.fromEntries(
        Object.entries(d).filter(
          ([key]) => !key.startsWith("_") && key !== "Lines",
        ),
      ),
  ],
  ["element_families.json", "element-families", "Element families", (d) => d],
  ["defence_layers.json", "defence-layers", "Defence layers", (d) => d],
  ["progression.json", "level-progression", "Progression", (d) => d],
  [
    "core_ruptures.json",
    "core",
    "The Core",
    (d) =>
      Object.fromEntries(
        Object.entries(d).filter(
          ([key]) =>
            !key.startsWith("_") && !["LandPool", "GuardianPool"].includes(key),
        ),
      ),
  ],
];

function records(doc, key, include = () => true, project = (row) => row) {
  const values = doc[key];
  if (!Array.isArray(values))
    throw TypeError("Unsupported official record collection: " + key);
  const out = new Map();
  for (const row of values) {
    if (!entity(row?.Id) || !text(row?.Name) || out.has(row.Id))
      throw TypeError("Invalid or duplicate official record in " + key);
    if (include(row)) out.set(row.Id, project(row));
  }
  return out;
}
function changedFields(before = {}, after = {}) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .sort()
    .filter(
      (name) =>
        !name.startsWith("_") && packed(before[name]) !== packed(after[name]),
    );
}
function label(value) {
  const match = /^([1-9]\d{0,5})(?:\.(0|[1-9]\d{0,3}))?$/.exec(value ?? "");
  if (!match) throw TypeError("Patch labels must be N or N.H (hotfix)");
  return [Number(match[1]), Number(match[2] ?? 0)];
}

export function triage({ before, after, from, to, notes, installed = false }) {
  const [oldPatch, oldHotfix] = label(from);
  const [patch, hotfix] = label(to);
  if (patch < oldPatch || (patch === oldPatch && hotfix <= oldHotfix)) {
    throw TypeError("The target patch must be newer than its baseline");
  }
  const id = "patch-" + patch + (hotfix ? "-hotfix-" + hotfix : "");
  const source = notes && read(notes);
  if (notes && !source)
    throw TypeError("The reviewed patch feed was not found");
  const note = source
    ? parsePatchFeed(source.data).patches.find((entry) => entry.id === id)
    : null;
  const evidence = {};
  const actions = [];
  const checked = (file) => {
    if (!Object.hasOwn(evidence, file)) {
      const first = read(join(before, file)),
        last = read(join(after, file));
      evidence[file] = {
        before: first?.sha256 ?? null,
        after: last?.sha256 ?? null,
      };
      return first && last ? [first.data, last.data] : null;
    }
  };
  const localTable = (file) =>
    (["item_bases.json", "uniques.json"].includes(file)
      ? "Items/"
      : "Gameplay/") + file;
  const localMechanic = (file) =>
    (file === "core_ruptures.json" ? "Rifts/" : "Gameplay/") + file;
  const selectedTables = installed
    ? [
        ...tables.map(([file, ...rest]) => [localTable(file), ...rest]),
        [
          "Rifts/biomes.json",
          "variants",
          () => "location",
          (row) => row.bShipped === true,
        ],
        ["Rifts/bosses.json", "guardians", () => "boss"],
      ]
    : tables;
  for (const [file, collection, kind, include, project] of selectedTables) {
    const pair = checked(file);
    if (!pair) continue;
    const [old, current] = pair.map((doc) => records(doc, collection, include, project));
    for (const key of [...new Set([...old.keys(), ...current.keys()])].sort()) {
      const first = old.get(key),
        last = current.get(key);
      const fields = changedFields(first, last);
      if (!fields.length) continue;
      const row = last ?? first;
      actions.push({
        kind: kind(row),
        id: key,
        name: row.Name,
        ...(collection === "nodes" ? { nodeKind: row.Kind, region: row.Region } : {}),
        action: !first
          ? "check-for-page-or-create"
          : !last
            ? "review-removal-preserve-history"
            : "update-page",
        file,
        fields,
      });
    }
    if (collection === "bases") {
      const knownSlots = new Set([...old.values()].map(({ Slot }) => Slot));
      const knownTypes = new Set(
        [...old.values()].map(({ Slot, TypeName }) =>
          JSON.stringify([Slot, TypeName]),
        ),
      );
      const addedSlots = new Map(),
        addedTypes = new Map();
      for (const row of current.values()) {
        if (!text(row.Slot)) continue;
        if (!knownSlots.has(row.Slot)) addedSlots.set(row.Slot, row.Id);
        else if (text(row.TypeName)) {
          const key = JSON.stringify([row.Slot, row.TypeName]);
          if (!knownTypes.has(key)) addedTypes.set(key, row.Id);
        }
      }
      for (const [name, sampleId] of [...addedSlots].sort())
        actions.push({
          kind: "item-category",
          action: "review-new-section",
          name,
          sampleId,
          file,
        });
      for (const [key, sampleId] of [...addedTypes].sort()) {
        const [slot, name] = JSON.parse(key);
        actions.push({
          kind: "item-type",
          action: "review-within-existing-section",
          slot,
          name,
          sampleId,
          file,
        });
      }
    }
  }
  const selectedMechanics = installed
    ? [
        ...mechanics
          .filter(([file]) => file !== "stacking.json")
          .map(([file, ...rest]) => [localMechanic(file), ...rest]),
        [
          "Rifts/boss_mechanics.json",
          "boss-mechanics",
          "Boss mechanics",
          (d) => d,
        ],
      ]
    : mechanics;
  for (const [file, key, name, projection] of selectedMechanics) {
    const pair = checked(file);
    if (!pair) continue;
    const fields = changedFields(...pair.map(projection));
    if (fields.length)
      actions.push({
        kind: "mechanic",
        id: key,
        name,
        action: "review-mechanic",
        file,
        fields,
      });
    if (key === "core") {
      for (const field of ["LandPool", "GuardianPool"]) {
        const [first, last] = pair.map((doc) => doc[field]);
        if (
          Array.isArray(first) &&
          Array.isArray(last) &&
          packed(first) !== packed(last)
        ) {
          actions.push({
            kind: field === "LandPool" ? "location" : "boss",
            id: "core-" + field.toLowerCase(),
            name: "The Core",
            action: "verify-pool-and-update-linked-pages",
            file,
            fields: [field],
          });
        }
      }
    }
  }
  for (const file of Object.keys(evidence)) {
    const { before: old, after: current } = evidence[file];
    if (!old || !current)
      actions.push({ kind: "coverage", action: "check-missing-table", file });
  }
  if (!note)
    actions.push({
      kind: "coverage",
      action: "wait-for-matching-editorial-note",
    });
  if (note?.sections.length)
    actions.push({
      kind: "coverage",
      action: "check-note-only-mechanics-bosses-and-locations",
    });
  return {
    schema: 1,
    from,
    to,
    id,
    inputLayout: installed ? "installed-data" : "public-archive",
    status: !Object.values(evidence).some((item) => item.before && item.after)
      ? "waiting-for-tables"
      : note
        ? "ready-for-editorial-review"
        : "waiting-for-note",
    formulaVerification: "not-performed",
    note: note
      ? { id, provenance: note.provenance, sections: note.sections }
      : null,
    evidence,
    actions,
  };
}

if (
  process.argv[1] &&
  pathToFileURL(resolve(process.argv[1])).href === import.meta.url
) {
  try {
    const { values } = parseArgs({
      options: {
        ...Object.fromEntries(
          ["before", "after", "from", "to", "notes"].map((key) => [
            key,
            { type: "string" },
          ]),
        ),
        installed: { type: "boolean" },
      },
    });
    if (!["before", "after", "from", "to"].every((key) => values[key]))
      throw TypeError(
        "Usage: node scripts/wiki-content-triage.mjs --before DIR --after DIR --from PATCH --to PATCH [--notes REVIEWED_FEED] [--installed]",
      );
    console.log(JSON.stringify(triage(values), null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
