// Run from the repository root; publish only the public passive projection.
const fs = require("node:fs/promises");
const { join } = require("node:path");
const { createPublicWikiPassives } = require("../desktop/wiki-data.cjs");

async function main() {
  // Ignore cache writes for this one-shot refresh: the parent path is not a directory.
  const snapshot = await createPublicWikiPassives(
    join(__filename, "cache.json"),
  )();
  if (!snapshot) throw Error("Public Wiki source is unavailable");
  const { build, hotfix, updated, passives, nodes, layout, layoutVersion } = snapshot;
  const guides = join("desktop", "guides");
  const versionPath = join(guides, "passiveStatSourcesVersion.json");
  const version = JSON.parse(await fs.readFile(versionPath, "utf8"));
  if (
    build < version.build ||
    (build === version.build && hotfix < version.hotfix) ||
    (build === version.build && hotfix === version.hotfix &&
      Date.parse(updated) < Date.parse(version.updated))
  )
    throw Error("Refusing to downgrade the bundled passive snapshot");
  const located = new Set(layout?.map(([id]) => id));
  if (!nodes.length || !nodes.every(({ id }) => located.has(id)))
    throw Error("The public tree does not have geometry for all passive entries");
  const compact = Object.entries(passives).map(
    ([stat, rows]) =>
      "  " +
      JSON.stringify(stat) +
      ": [\n" +
      rows.map((row) => "    " + JSON.stringify(row)).join(",\n") +
      "\n  ]",
  );
  await fs.writeFile(
    join(guides, "passiveStatSources.json"),
    "{\n" + compact.join(",\n") + "\n}\n",
  );
  await fs.writeFile(join(guides, 'passiveWikiNodes.json'), '[\n' + nodes.map((node) => '  ' + JSON.stringify(node)).join(',\n') + '\n]\n');
  await fs.writeFile(
    join(guides, "passiveMapLayout.json"),
    JSON.stringify({ source: { build, hotfix, updated }, version: layoutVersion, nodes: layout }) + "\n",
  );
  await fs.writeFile(
    versionPath,
    JSON.stringify({ build, hotfix, updated }, null, 2) + "\n",
  );
  console.log({
    build,
    hotfix,
    stats: Object.keys(passives).length,
    life: passives.Life?.length,
  });
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
