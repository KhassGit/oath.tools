// Paraphrased from the developer announcement supplied for Patch 103.
// Archive comparisons and formula verification are maintained independently.
export const patch103 = {
  title:
    'Patch 103 · Progression, summons & triggers|Patch 103 · Прогрессия, призывы и триггеры|补丁 103 · 进度、召唤物和触发|패치 103 · 진행, 소환 및 발동',
  summary:
    'Rupture progression slows from RL 80. The passive tree restores extra summons, projectiles, traps and totems; triggers now pay a cost.|С RL 80 прогрессия медленнее. В дерево вернулись дополнительные призывы, снаряды, ловушки и тотемы; за триггеры теперь нужно платить ману.',
  source:
    'Summary of the developer announcement|Сводка по посту разработчика|开发者公告摘要|개발자 공지 요약',
  sections: [
    [
      'Class and skill changes|Классы и навыки|职业和技能|직업과 스킬',
      [
        'Necromancer minions gain 15% movement and attack speed. Passives restore extra Skeleton Warriors, Zombies, Skeletal Mages and Golems. Flame Golem, Ice Golem, Storm Golem and Venom Golem now use individual limits; running more kinds costs more mana.|У прислужников некроманта +15% к скорости движения и атаки. Пассивки снова дают дополнительных воинов-скелетов, зомби, магов-скелетов и големов. У Flame Golem, Ice Golem, Storm Golem и Venom Golem отдельные лимиты; больше типов големов стоит больше маны.',
        'Summon Skeletons, Raise Zombie, Gravereap and Marrow Lance minions scale more with gem level. Bone Sovereign grants one extra Skeleton Warrior, Skeletal Mage and Zombie; Endless Legion now grants 40% more minion damage instead of 75% increased.|Прислужники Summon Skeletons, Raise Zombie, Gravereap и Marrow Lance сильнее растут с уровнем камня. Bone Sovereign добавляет по одному воину-скелету, магу-скелету и зомби; Endless Legion даёт 40% more урона прислужников вместо 75% increased.',
        'Mage: Sparking Sky gives +1 Spark; Winter Orrery gives +1 Winter Orb with 25% less Orb damage. Four cold notables trade freeze duration for cold area spell damage.|Маг: Sparking Sky даёт +1 Spark, Winter Orrery даёт +1 Winter Orb, но урон сфер снижен на 25% less. Четыре ледяных пассивки вместо длительности заморозки дают урон холодными заклинаниями по области.',
        'Ranger: Warden of Turrets adds a Ballista, Volley adds a Projectile, and a Trap passive adds a trap with 16% less trap damage. Warrior: Cold Iron converts 30% of physical damage to cold; Iron Echo adds an Afterimage with two-handed weapons.|Рейнджер: Warden of Turrets даёт +1 баллисту, Volley даёт +1 снаряд, а пассивка ловушек добавляет ловушку с 16% less урона. Воин: Cold Iron переводит 30% физического урона в холод, Iron Echo даёт +1 Afterimage с двуручным оружием.',
        'Paladin: Ancestral Host now adds two Ballistas and Totems instead of granting 60% more Totem damage. Chain Lightning, Drain Life, Ember Bolt, Frost Nova, Pyre of Faith and Rime Spark gain their damage earlier in gem progression.|Паладин: Ancestral Host даёт +2 баллисты и тотема вместо 60% more урона тотемов. У Chain Lightning, Drain Life, Ember Bolt, Frost Nova, Pyre of Faith и Rime Spark рост урона начинается раньше, а не скачком на уровнях камня 18–20.',
      ],
    ],
    [
      'Nerfs and balance|Ослабления и баланс|削弱和平衡|하향 및 밸런스',
      [
        "Runic Ward Energy Shield drops from 64% to 45%; Widening Gap's Hunter's Mark support effect drops from 20% to 10% for Mage and Ranger. Oath Echo changes Holy Elementals from 250% more damage to 200% more.|Щит Runic Ward: 64% → 45%. Эффект поддержки Hunter's Mark у Widening Gap: 20% → 10% у мага и рейнджера. Oath Echo: 250% → 200% more урона Holy Elementals.",
        'Oath of the Glass Edge costs 3% maximum Life instead of 12%. The developer reports that Shock on Guardians now stays around 6%, after a bug allowed it to reach 98%.|Oath of the Glass Edge стоит 3% максимального здоровья вместо 12%. По словам разработчика, шок на Стражах теперь около 6%: из-за ошибки он мог достигать 98%.',
      ],
    ],
    [
      'Triggers|Триггеры|触发机制|발동 메커니즘',
      [
        'Cast on Crit can start a chain when a triggered spell crits. The same skill cannot repeat in that chain; each link costs mana and deals 10% less damage. Other automatic triggers such as Cast when Hit also use their linked supports, cost mana and deal 10% less damage.|Крит от заклинания Cast on Crit может продолжить цепочку, но один навык не повторится в пределах цепочки. Каждое звено тратит ману и наносит 10% less урона. Автоматические триггеры вроде Cast when Hit также используют связанные поддержки, тратят ману и наносят 10% less.',
        'Area effects triggered by a hit or crit, such as novas, pillars or Sky Swords, now trigger once per cast rather than once per enemy. This affects twelve uniques including Quiver of the Ninth Storm, two Oathwords, Skyward Oath, One Breath, Dawnstorm Covenant and Dawnmarch.|Эффекты по области от попадания или крита, например новы, столбы и Sky Swords, срабатывают один раз за применение, а не на каждого врага. Изменение затронуло 12 уникальных предметов, включая Quiver of the Ninth Storm, два Oathword, Skyward Oath, One Breath, Dawnstorm Covenant и Dawnmarch.',
        'Rimewake, Grave Conscription, Pale Apprentices and Venom Bloom no longer wait between procs.|У Rimewake, Grave Conscription, Pale Apprentices и Venom Bloom убрали паузу между срабатываниями.',
      ],
    ],
    [
      'Ruptures and loot|Разломы и добыча|裂隙和战利品|균열 및 전리품',
      [
        'Riven Atlas maps are 30–40% larger, with more monsters and loot. From Rupture Level 80 a clear unlocks one level; a deathless clear under 90 seconds unlocks two. Riven Tiers also unlock one or two instead of up to five.|Карты Riven Atlas больше на 30–40%, с большим числом монстров и добычи. С Rupture Level 80 за прохождение открывается один уровень; за прохождение без смертей быстрее 90 секунд — два. Riven Tiers тоже открываются по одному или два вместо прежних пяти.',
        'Guardians, Gates and monster packs gain life at RL 21–200; Gate 10 gains 15%. World events return from RL 6. A Sigil slot can also unlock once your best RL passes its Gate, and monster death bursts deal 20% less damage.|Стражи, Врата и группы монстров на RL 21–200 получили больше здоровья; Врата 10 — на 15%. С RL 6 вернулись мировые события. Слот Sigil открывается и при превышении уровня соответствующих Врат; взрывы монстров при смерти бьют на 20% слабее.',
        'In Catacombs, holding the crypt seal pays out warden loot and RL 80–149 runs grant 40% more gold. Gnome Realms run 10 levels above the map card and no longer unlock the Atlas.|В Catacombs удержание печати склепа даёт добычу смотрителей, а забеги RL 80–149 приносят на 40% больше золота. Gnome Realms на 10 уровней выше карточки карты и больше не открывают Атлас.',
      ],
    ],
    [
      'Fixes and clarity|Исправления и интерфейс|修复和说明|수정 및 설명',
      [
        'Updated lines explain what changed. New items cannot roll the same damage-over-time line twice. Orbiting Hammers show their actual damage and Judgement gets its holy bolt back.|В игре изменённые строки объясняют, что поменялось. На новых предметах больше не выпадает два одинаковых мода периодического урона. Подсказка Orbiting Hammers показывает фактический урон, а Judgement снова выпускает святой снаряд.',
        'Purchased auras, gear effects and portals appear in the Wardrobe. Drag a gem from the Wagon onto a socket to buy and socket it directly. Fixed spots at the edge of the ground that trapped heroes.|Купленные ауры, эффекты экипировки и порталы видны в Wardrobe. Камень теперь можно купить и вставить, перетащив из Wagon в гнездо. Починили места на краях площадок, где застревали герои.',
      ],
    ],
  ],
};
