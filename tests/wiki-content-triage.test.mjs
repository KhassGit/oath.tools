import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import test from "node:test";

const script = resolve("scripts/wiki-content-triage.mjs");
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), "oath-wiki-triage-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const path = (...parts) => join(root, ...parts);
  const write = (name, data) => {
    const file = path(name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(data));
    return file;
  };
  mkdirSync(path("before"));
  mkdirSync(path("after"));
  const invoke = (...args) => [
    script,
    "--before",
    path("before"),
    "--after",
    path("after"),
    "--from",
    "102",
    "--to",
    "103",
    ...args,
  ];
  return {
    write,
    path,
    invoke,
    run: (...args) =>
      JSON.parse(execFileSync(process.execPath, invoke(...args))),
  };
}
const row = (Id, Name, fields) => ({ Id, Name, ...fields });
const notes = (patch, hotfix = 0) => ({
  schemaVersion: 1,
  revision: 1,
  generatedAt: "2026-12-05T00:00:00Z",
  patches: [
    {
      id: "patch-" + patch + (hotfix ? "-hotfix-" + hotfix : ""),
      patch,
      hotfix,
      title: "Reviewed patch",
      summary: "Reviewed summary",
      sections: [["New encounters", ["The Drowned Orrery opens in the Deep."]]],
      provenance: { source: "in-game-guide", build: "Patch " + patch },
    },
  ],
});

test("public archives classify changes; a different patch or hotfix cannot clear the note wait", (t) => {
  const f = fixture(t);
  f.write("before/skills.json", {
    skills: [row("power", "Power", { Damage: 2 })],
  });
  f.write("after/skills.json", {
    skills: [row("power", "Power", { Damage: 3 }), row("draw", "Draw")],
  });
  f.write("before/item_bases.json", {
    bases: [row("bow", "Bow", { Slot: "MainHand", TypeName: "Bow" })],
  });
  f.write("after/item_bases.json", {
    bases: [
      row("bow", "Bow", { Slot: "MainHand", TypeName: "Bow" }),
      row("greatbow", "Greatbow", { Slot: "MainHand", TypeName: "Greatbow" }),
      row("charm", "Charm", { Slot: "Charm", TypeName: "Fire charm" }),
    ],
  });
  f.write("before/core_ruptures.json", {
    LandPool: ["old_zone"],
    GuardianPool: ["old_guardian"],
  });
  f.write("after/core_ruptures.json", {
    LandPool: ["new_zone"],
    GuardianPool: ["new_guardian"],
  });
  f.write("after/monsters.json", {
    monsters: [row("new_boss", "Boss", { bGuardian: true })],
  });
  const oldNotes = f.write("old-notes.json", notes(102));
  assert.equal(f.run("--notes", oldNotes).status, "waiting-for-note");
  const premature = f.write("hotfix.json", notes(103, 1));
  assert.equal(f.run("--notes", premature).status, "waiting-for-note");
  const note = f.write("exact.json", notes(103));
  const result = f.run("--notes", note);
  assert.equal(result.status, "ready-for-editorial-review");
  assert.equal(result.formulaVerification, "not-performed");
  assert.deepEqual(result.actions.find((a) => a.id === "power").fields, [
    "Damage",
  ]);
  assert.equal(
    result.actions.find((a) => a.id === "draw").action,
    "check-for-page-or-create",
  );
  assert.equal(
    result.actions.find((a) => a.kind === "item-category").name,
    "Charm",
  );
  assert.equal(
    result.actions.find((a) => a.kind === "item-type").name,
    "Greatbow",
  );
  assert.ok(result.actions.some((a) => a.kind === "location"));
  assert.ok(result.actions.some((a) => a.kind === "boss"));
  assert.ok(
    !result.actions.some((a) => a.id === "new_boss"),
    "one-sided file is not proof of an addition",
  );
  assert.match(result.evidence["skills.json"].after, /^[0-9a-f]{64}$/);
  assert.equal(result.note.sections[0][0], "New encounters");
});

test("installed game files route shipped locations and preserve old boss pages", (t) => {
  const f = fixture(t);
  f.write("before/Rifts/biomes.json", {
    variants: [row("old_zone", "Old Zone", { bShipped: true })],
  });
  f.write("after/Rifts/biomes.json", {
    variants: [
      row("old_zone", "Old Zone", { bShipped: true }),
      row("new_zone", "New Zone", { bShipped: true }),
      row("preview_only", "Preview", { bShipped: false }),
    ],
  });
  f.write("before/Rifts/bosses.json", {
    guardians: [row("retired_boss", "Retired Boss")],
  });
  f.write("after/Rifts/bosses.json", { guardians: [] });
  const result = f.run("--installed");
  assert.equal(result.inputLayout, "installed-data");
  assert.equal(
    result.actions.find((a) => a.id === "new_zone").kind,
    "location",
  );
  assert.ok(!result.actions.some((a) => a.id === "preview_only"));
  assert.equal(
    result.actions.find((a) => a.id === "retired_boss").action,
    "review-removal-preserve-history",
  );
});

test("empty inputs and invalid duplicate rows never become actionable matched releases", (t) => {
  const f = fixture(t);
  const note = f.write("exact.json", notes(103));
  assert.equal(f.run("--notes", note).status, "waiting-for-tables");
  f.write("before/skills.json", { skills: [] });
  f.write("after/skills.json", {
    skills: [row("same", "One"), row("same", "Two")],
  });
  const result = spawnSync(process.execPath, f.invoke("--notes", note), {
    encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.equal(result.stdout, "");
  assert.match(result.stderr, /duplicate/);
});

test("passive nodes use stable IDs and distinguish real changes from rebuild fingerprints", (t) => {
  const f = fixture(t);
  const old = [
    row("repeat_name_a", "Shared Name", { Kind: "Notable", Region: "Mage", Fp: "old", Links: ["a"] }),
    row("repeat_name_b", "Shared Name", { Kind: "Small", Region: "Mage", Fp: "old" }),
    row("class_start", "Mage", { Kind: "Start" }),
  ];
  f.write("before/passive_tree.json", { nodes: old });
  f.write("after/passive_tree.json", {
    nodes: [
      { ...old[0], Fp: "new", Links: ["a", "new_node"] },
      { ...old[1], Fp: "new" },
      { ...old[2], Text: "Not a passive page" },
      row("new_node", "Stitched Flesh", {
        Kind: "Small", Region: "Necromancer", Fp: "new", Mods: [{ Stat: "MinionLife", Value: 12 }],
      }),
    ],
  });
  const result = f.run();
  const passives = result.actions.filter((action) => action.kind === "passive");
  assert.deepEqual(passives.map((action) => action.id), ["new_node", "repeat_name_a"]);
  assert.equal(passives[0].action, "check-for-page-or-create");
  assert.equal(passives[0].region, "Necromancer");
  assert.equal(passives[0].nodeKind, "Small");
  assert.deepEqual(passives[1].fields, ["Links"]);
  assert.equal(result.formulaVerification, "not-performed");
});
