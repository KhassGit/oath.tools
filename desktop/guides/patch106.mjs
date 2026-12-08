const row = (term, aspect, before, after, kind, note) => ({
  term,
  aspect,
  before,
  after,
  kind,
  ...(note ? { note } : {}),
});

export const patch106 = {
  title: 'Patch 106 · Minions, Shock & Ruptures|Patch 106 · Миньоны, Shock и разломы',
  summary:
    'Minion limits return, several weaker skills improve, and stacking Shock is less effective. Monsters gain substantially more Life from Rupture Level 94.|Вернули бонусы к лимиту миньонов, усилили несколько умений и ослабили накопление Shock. С 94-го уровня разломов у монстров заметно больше здоровья.',
  source:
    'Editorial summary of the supplied Patch 106 notes. Public archive values are shown separately.|Редакционный пересказ предоставленного патчноута 106. Значения из публичных архивов показаны отдельно.',
  sections: [
    [
      'Added|Добавили',
      [
        'Broken Oath is free on the Crater Launcher and shares its online league with Steam. Broken Oath Mercenaries is also free there and is planned for Steam at launch.|Broken Oath бесплатна в Crater Launcher и использует общую лигу со Steam. Бесплатная Broken Oath Mercenaries уже доступна в лаунчере, а в Steam заявлена к запуску.',
        'Talk to Orsa, the Mercenary Guildmaster in the Elven Capital, to link your mercenary and claim their rewards.|Поговорите с Orsa, главой гильдии наёмников в столице эльфов, чтобы привязать наёмника и забрать его добычу.',
      ],
    ],
    [
      'Buffs and restored minion limits|Усиления и возврат лимитов миньонов',
      [
        'Necromancer: minions no longer reserve Mana or Life. At high gem levels Unholy Void deals about 60% more damage. Pyre Burst uses 24% of corpse Life instead of 20%. Reaper’s Tithe grants minions 10% Attack and Cast Speed while you wield a Scythe.|Некромант: миньоны больше не резервируют ману или здоровье. На высоких уровнях камня Unholy Void наносит примерно на 60% больше урона. Pyre Burst использует 24% здоровья трупа вместо 20%. Reaper’s Tithe даёт миньонам 10% скорости атак и чар, пока у вас коса.',
        'Marrow Lord and the Bone Tyrant Dragonling keystone again grant +1 to each minion kind. Barrow Archers adds a projectile; its bonus to minion damage goes from 36% to 28%.|Marrow Lord и кейстоун дракончика Bone Tyrant снова дают +1 миньона каждого вида. Barrow Archers даёт дополнительный снаряд, а бонус урона миньонов снижен с 36% до 28%.',
        'Existing and new uniques regain minion counts: Crown of the Bone King +4 Skeleton Warriors, The Charnel Bell +3, The Ossuary Chorus +2, The Ossuary Lantern +2 Skeletal Mages and Lightsworn Reliquary +2 Holy Elementals.|Старые и новые уники возвращают бонусы к числу миньонов: Crown of the Bone King +4 Skeleton Warriors, The Charnel Bell +3, The Ossuary Chorus +2, The Ossuary Lantern +2 Skeletal Mages, Lightsworn Reliquary +2 Holy Elementals.',
        'Warrior: Cleave deals up to triple damage by gem level 20, Shield Charge gains 45% damage at high gem levels and Wheeling Axe throws 25% faster.|Воин: урон Cleave к 20-му уровню камня вырастает до трёх раз, Shield Charge на высоких уровнях получает +45% урона, а Wheeling Axe бросает на 25% быстрее.',
        'Paladin: Holy Charge hits about 15 times harder at high gem levels; Holy Slash gains up to 60% damage. Consecrated Guardian again grants +1 Holy Elemental, while its multiplier for Holy Elemental damage drops from 95% more to 30% more. Thirteen small Life/Armour passives now also grant 3% Elemental and Poison resistance.|Паладин: на высоких уровнях камня Holy Charge бьёт примерно в 15 раз сильнее, Holy Slash получает до +60% урона. Consecrated Guardian снова даёт +1 Holy Elemental, но его множитель урона элементалей снижен с 95% more до 30% more. Тринадцать малых пассивок здоровья и брони дополнительно дают 3% сопротивлений стихиям и яду.',
        'Mage: Living Orb has 25% more area. Conjured Pair loses its 25% less damage penalty. Each Kindling stack grants 1.5% Spell Damage and 0.4% Cast Speed, up from 0.5% and 0.2%.|Маг: область Living Orb выросла на 25%. У Conjured Pair убрали штраф 25% less. Один стак Kindling теперь даёт 1,5% урона чар и 0,4% скорости сотворения вместо 0,5% и 0,2%.',
        'Samurai: the Sheathe damage from Second Draw now applies to Sheathe bursts.|Самурай: бонус Second Draw к урону Sheathe теперь работает на взрывы Sheathe.',
        'Whirling Host no longer reduces damage by 8%. Rimewake’s frost burst uses 100% of the hit instead of 25%. Entropic Focus adds 6% of the hit to the Entropy share, and Gathering Dark reduces the implosion delay to 4.5 seconds instead of 6.|У Whirling Host убрали штраф 8% less. Взрыв Rimewake берёт 100% урона попадания вместо 25%. Entropic Focus добавляет 6% попадания к доле Entropy, а Gathering Dark уменьшает задержку схлопывания с 6 до 4,5 секунды.',
        'Points allocated to Marrow Lord, Consecrated Guardian and Barrow Archers are refunded.|Очки Marrow Lord, Consecrated Guardian и Barrow Archers возвращены.',
      ],
    ],
    [
      'Nerfs|Ослабления',
      [
        'The strongest Shock still counts in full; each additional Shock contributes only 25% of its own effect. A single Shock is unchanged.|Сильнейший Shock по-прежнему учитывается полностью, каждый следующий даёт только 25% своего эффекта. Один Shock не изменился.',
        'Chain Lightning deals 25% less damage at high gem levels. With the Shock change, the notes estimate roughly half the former damage against Guardians; that is not a universal multiplier.|На высоких уровнях камня Chain Lightning наносит на 25% меньше урона. С изменением Shock патчноут оценивает урон по Стражам примерно в половину прежнего; это не универсальный множитель.',
      ],
    ],
    [
      'Rupture and Riven scaling|Масштабирование разломов и Riven',
      [
        'At Rupture Levels 94–200, Guardians have 4–7× their previous Life and packs 3–4×, with monster damage unchanged. Levels 1–93 are unchanged. The notes estimate around 25 seconds for a Guardian with a prepared build instead of 3–7.|На уровнях разломов 94–200 у Стражей в 4–7 раз больше здоровья, у пачек в 3–4 раза. Урон монстров и уровни 1–93 не изменились. По оценке из патчноута бой со Стражем у готового билда теперь около 25 секунд вместо 3–7.',
        'Riven Tier 1 starts at the new Rupture Level 200 difficulty. The extra scaling tapers back to its previous values by Riven Tier 65 for packs and Tier 100 for Guardians.|Riven Tier 1 по сложности соответствует новому Rupture Level 200. Дополнительное масштабирование сходит на нет к Riven Tier 65 для пачек и к Tier 100 для Стражей.',
      ],
    ],
    [
      'Fixes and quality of life|Исправления и интерфейс',
      [
        'Cold resistance remains visible after swapping gear. The Pinnacle Sigil list gets paging arrows beyond six kinds, and Resist Turning works on top-tier Riven resistances.|Сопротивление холоду больше не пропадает при смене экипировки. Для более чем шести видов сигилов Pinnacle добавили перелистывание. Resist Turning работает на Riven-сопротивлениях высшего тира.',
        'Jarl’s Roar and Horn of the Jarls now boost every Multistrike repeat. Gravefeast displays its buff icon. Thousand Cuts flows without pauses, and boss buff icons stay still.|Jarl’s Roar и Horn of the Jarls усиливают каждый повтор Multistrike. Gravefeast показывает значок бафа. Thousand Cuts работает без пауз, а значки бафов босса больше не скачут.',
        'Controller: the Catacombs chart can select every node. The Atlas stops dragging when released. The Rupture Map shows Run again with the level.|На контроллере доступны все узлы карты Catacombs. Атлас больше не тянется после отпускания. Rupture Map показывает кнопку Run again с уровнем.',
        'Riven lines above triple their base size grant the full value, and the Rivenstone reroll hint reads it correctly. Ear goes from 42% to 45% weapon damage, above Gebo.|Riven-моды свыше тройного базового значения дают полный бонус, и подсказка Rivenstone показывает его правильно. У Ear урон оружия вырос с 42% до 45%, выше Gebo.',
        'Volatile Dead, Swift Dead and The Abomination have clearer descriptions. Chest armour no longer claims to replace a skill; the gem shop’s Fits filter names your main skill.|У Volatile Dead, Swift Dead и The Abomination уточнили описания. Нагрудники больше не предлагают заменить умение; фильтр Fits в магазине камней называет основное умение.',
        'The Sell list has more room and the market buy list has a Shards category. Drag a new item onto a locked equipped one to replace it; right-click remains protected.|В списке Sell стало больше места, а в покупках появилась категория Shards. Заблокированный надетый предмет можно заменить перетаскиванием, правый клик остаётся защищённым.',
        'The Core hint explains that above Pressure 10 danger rises without extra rewards. Supporter cosmetics are available in the Wardrobe.|Подсказка Core поясняет: выше Pressure 10 риск растёт без дополнительной награды. Косметика сторонников доступна в Wardrobe.',
      ],
    ],
  ],
  comparisons: [
    row(
      'Shock',
      'Effect of additional Shocks|Эффект дополнительных шоков',
      'Full',
      '25% each',
      'nerf',
      'The strongest Shock still counts in full.|Сильнейший шок работает полностью.',
    ),
    row('Chain Lightning', 'High-level damage|Урон на высоких уровнях', '100%', '75%', 'nerf'),
    row(
      'Unholy Void',
      'High-level spell damage|Урон чар на высоких уровнях',
      '100%',
      '≈160%',
      'buff',
      'Estimate from the patch notes; not a measured Poison DPS increase.|Оценка из патчноута, не замер прироста DPS яда.',
    ),
    row('Pyre Burst', 'Fraction of corpse Life|Доля здоровья трупа', '20%', '24%', 'buff'),
    row('Cleave', 'Damage at gem level 20|Урон на 20-м уровне камня', '100%', 'Up to 300%', 'buff'),
    row('Shield Charge', 'High-level damage|Урон на высоких уровнях', '100%', '145%', 'buff'),
    row('Whirling Host', 'Damage penalty|Штраф к урону', '8% less', 'None', 'buff'),
    row('Conjured Pair', 'Damage penalty|Штраф к урону', '25% less', 'None', 'buff'),
    row('Rimewake', 'Frost burst share of the hit|Доля попадания во взрыве', '25%', '100%', 'buff'),
    row('Gathering Dark', 'Implosion time|Время до схлопывания', '6 s', '4.5 s', 'change'),
    row(
      'Consecrated Guardian',
      'Holy Elemental damage multiplier|Множитель урона Holy Elemental',
      '95% more',
      '30% more',
      'nerf',
    ),
    row('Barrow Archers', 'Minion damage increase|Бонус урона миньонов', '36%', '28%', 'nerf'),
    row(
      'Guardians',
      'Life at Rupture Levels 94–200|Здоровье на уровнях разломов 94–200',
      '1×',
      '4–7×',
      'change',
    ),
    row('Ear', 'Weapon damage|Урон оружия', '42%', '45%', 'buff'),
  ],
  fileComparison: {
    from: 'Build 105',
    to: 'Build 106',
    note: 'Directly compared public archive records. Coefficients are not DPS; note-only changes appear separately.|Прямое сравнение записей публичных архивов. Коэффициенты не равны DPS; изменения только из патчноута приведены отдельно.',
    rows: [
      row(
        'Unholy Void',
        'Ground tick multiplier|Множитель тика ауры',
        '0.7',
        '1.0',
        'buff',
        'The interval remains 0.5 s. This does not establish a change to Poison stacks.|Интервал остался 0,5 с. Из этого не следует изменение стаков яда.',
      ),
      row(
        'Unholy Void',
        'Late effectiveness coefficient|Поздний коэффициент урона',
        '62.4',
        '71.76',
        'buff',
      ),
      row(
        'Chain Lightning',
        'Late effectiveness coefficient|Поздний коэффициент урона',
        '4.2814',
        '3.2111',
        'nerf',
      ),
    ],
  },
};
