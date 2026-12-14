import data from './gameIndex.json';
import { itemIcon } from '../marketArt';
import art from '../ladderArt.json';
import { wikiStatus } from './wikiStatus.js';
import { wikiSupportEntries } from './reviewedSupports.mjs';
import { wikiActiveEntries } from './reviewedActiveSkills.mjs';

const records = (items, category, group) =>
  items.map((entry) => {
    const skill = group === 'active';
    const base = category === 'bases';
    const sprite = skill ? art.gem.idx[entry.id] : undefined;
    const imageSrc = base ? itemIcon(entry.id) : skill ? '' : itemIcon('support_' + entry.id);
    return {
      ...entry,
      category,
      group: group || entry.slot,
      title: entry.name,
      recipe: entry.kind || entry.name,
      imageSrc: imageSrc || './currency/oathshard.png',
      sprite,
      keys: [entry.id, ...entry.tags, ...(entry.home || []), ...Object.values(entry.stats)].join(
        ' ',
      ),
      reference: true,
    };
  });
export const gameEntries = [
  ...records(wikiActiveEntries(data.gems, wikiStatus.localGemCatalogBuild), 'gems', 'active'),
  ...records(wikiSupportEntries(data.supports, wikiStatus.localGemCatalogBuild), 'gems', 'support'),
  ...records(data.bases, 'bases'),
];
export const supportById = new Map(
  gameEntries.filter((x) => x.group === 'support').map((x) => [x.id, x]),
);
