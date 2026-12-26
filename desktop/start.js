import index from './guides/gameIndex.json';
import bosses from './guides/bossRewardsData.mjs';
import locations from './guides/bossLocations.json';
import catalog from './guides/dropCatalog.json';
import guardian from './guides/guardianRollData.mjs';
import formulaReviews from './guides/wikiReviewed.json';
import acceptedInputs from '../scripts/game-data-baseline.json';
import { assessWikiReview } from './guides/wikiReview.mjs';
import { wikiStatus } from './guides/wikiStatus';
import combat from './guides/combatSnapshot.json';
import items from './guides/cubeItems.json';
import drops from './uniqueDrops.json';
import recipes from './guides/cubeReference.json';
import reviewed from './guides/cubeSource.json';
import { mergeInstalledCubeRecords } from './guides/installedCubeRecords.mjs';
import vows from './guides/vowRulesData.mjs';
import forge from './guides/forgeReference.json';
import codex from './guides/codex.json';
import wiki from './guides/wikiRecords.json';
import passives from './guides/passiveStatSources.json';
import { applyPassiveStatSources, loadWikiSources } from './guides/installedPassives.mjs';
import { shouldUseInstalledCatalog } from './guides/bundledCatalog.mjs';

import bundledPassives from './guides/passiveStatSourcesVersion.json';

let passiveBuild = bundledPassives.build;
wikiStatus.publicPassives = { ...bundledPassives, bundled: true };
wikiStatus.groupedPassiveSourcesBuild = passiveBuild;

function apply(data) {
  if (!data || !Number.isInteger(data.build) || data.build < 1) return;
  // Source of the local build number is Gameplay/changed_patch.json, never API latest.
  wikiStatus.installedAffixBuild = data.build;
  if (data.build < combat.build) return;
  const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (
    ![data.recipes, data.notes, data.gems, data.supports, data.monsters, data.words].every(
      Array.isArray,
    ) ||
    ![data.items, data.drops, data.forge, data.vows].every(isRecord) ||
    ![...data.recipes, ...data.notes].every((row) => typeof row?.id === 'string')
  )
    return;
  if (
    isRecord(data.bossRewards) &&
    isRecord(data.bossLocations) &&
    Array.isArray(data.dropCatalog) &&
    isRecord(data.guardianRules)
  ) {
    Object.assign(bosses, data.bossRewards);
    for (const key of Object.keys(locations)) delete locations[key];
    Object.assign(locations, data.bossLocations);
    wikiStatus.localBossLocationsBuild = data.build;
    catalog.splice(0, catalog.length, ...data.dropCatalog);
    Object.assign(guardian, data.guardianRules);
    Object.assign(wikiStatus, assessWikiReview(data.inputDigest, acceptedInputs, formulaReviews));
  }
  const next = mergeInstalledCubeRecords(data.recipes, reviewed, recipes);
  Object.assign(forge, data.forge);
  const oldNotes = new Map(codex.map((r) => [r.id, r]));
  const installedIds = new Set(data.notes.map((r) => r.id));
  const curatedNotes = codex.filter((r) => r.curated && !installedIds.has(r.id));
  codex.splice(
    0,
    codex.length,
    ...curatedNotes,
    ...data.notes.map((row) => {
      const previous = oldNotes.get(row.id);
      const record = { ...previous, ...row };
      if (previous && row.id.startsWith('codex-')) {
        const keepTranslation = (text, bundled) =>
          bundled?.split('|')[0] === text ? bundled : text;
        record.title = keepTranslation(row.title, previous.title);
        record.notes = row.notes.map(([heading, text], i) => [
          heading,
          keepTranslation(text, previous.notes?.[i]?.[1]),
        ]);
      }
      return record;
    }),
  );
  const currentCatalog = shouldUseInstalledCatalog(data.build);
  if (currentCatalog) {
    index.gems = data.gems;
    index.supports = data.supports;
    wikiStatus.localGemCatalogBuild = data.build;
    wiki.find((r) => r.id === 'oathwords').rows = data.words;
  }
  combat.monsters.monsters = data.monsters;
  if (data.scaling) combat.scaling = data.scaling;
  combat.build = data.build;
  if (Array.isArray(data.items.mods)) wikiStatus.localAffixReferenceBuild = data.build;
  for (const [family, entries] of Object.entries(data.items))
    if (family !== 'uniques' || currentCatalog) items[family] = entries;
  if (data.build > passiveBuild && applyPassiveStatSources(passives, data.passiveStatSources)) {
    passiveBuild = data.build;
    wikiStatus.groupedPassiveSourcesBuild = passiveBuild;
    wikiStatus.publicPassives = null;
  }
  for (const id of Object.keys(drops)) delete drops[id];
  Object.assign(drops, data.drops);
  recipes.splice(0, recipes.length, ...next);
  Object.assign(vows, data.vows);
}

// Apply data before the guide modules build search indexes and simulator pools.
async function start() {
  if (location.search.includes('economy')) {
    const api = window.oath;
    await loadWikiSources(
      () => api.installedWikiData(),
      () => api.publicWikiPassives?.(),
      apply,
      (slice) => {
        if (
          slice?.nodes?.length &&
          (slice.build > bundledPassives.build ||
            (slice.build === bundledPassives.build &&
              (slice.hotfix > bundledPassives.hotfix ||
                (slice.hotfix === bundledPassives.hotfix &&
                  Date.parse(slice.updated) >= Date.parse(bundledPassives.updated)))))
        ) {
          const { nodes, build, hotfix, updated, layout, rulesVersion, cached } = slice;
          wikiStatus.publicPassiveNodes = {
            nodes,
            build,
            hotfix,
            updated,
            layout,
            rulesVersion,
            cached,
            publicSource: true,
          };
        }
        if (
          slice?.build >= passiveBuild &&
          (slice.build !== bundledPassives.build || slice.hotfix >= bundledPassives.hotfix) &&
          applyPassiveStatSources(passives, slice.passives)
        ) {
          passiveBuild = slice.build;
          wikiStatus.groupedPassiveSourcesBuild = passiveBuild;
          wikiStatus.publicPassives = slice;
        }
      },
      (source, error) => console.warn('Wiki ' + source + ' data unavailable', error),
    );
    // Refresh on return to the window, without interrupting an active craft.
    window.addEventListener('focus', async () => {
      if (await window.oath.wikiPatchChanged()) window.oath.reloadWiki();
    });
  }
  await import('./mount.js');
}
start();
