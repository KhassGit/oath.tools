import { ref, watch } from 'vue';
export const languages = { ru: 'Русский', en: 'English', zh: '简体中文', ko: '한국어' };
export const locale = ref(
  window.oath?.language?.() ||
    localStorage.getItem('ui-language') ||
    document.documentElement.lang ||
    'en',
);
if (!languages[locale.value]) locale.value = 'en';
window.addEventListener('storage', (e) => {
  if (e.key === 'ui-language' && languages[e.newValue]) locale.value = e.newValue;
});
watch(
  locale,
  (id, previous) => {
    document.documentElement.lang = id;
    if (previous !== undefined) {
      localStorage.setItem('ui-language', id);
      window.oath?.control('lang-' + id);
    }
  },
  { immediate: true },
);
const messages = {};
for (const line of `
Игра потеряла фокус. Кликни в окно Broken Oath, наведи курсор на предмет и нажми свою клавишу Price Check.|Broken Oath lost focus. Click the game, hover the item, and press your Price Check shortcut.|游戏窗口失去焦点。点击 Broken Oath 窗口，将鼠标悬停在物品上，然后按下查价快捷键。|Broken Oath 창에 포커스가 없습니다. 게임 창을 클릭하고 아이템에 마우스를 올린 뒤 가격 확인 단축키를 누르세요.
Данные о предложениях недоступны|Offer data unavailable|挂单数据不可用|매물 데이터 없음
Нет предложений в выборке|No offers in sample|样本中没有挂单|표본에 매물 없음
Нет предложений в снимке|No offers in snapshot|快照中没有挂单|스냅샷에 매물 없음
Нет цен в снимке|No prices in snapshot|快照中没有价格|스냅샷에 가격 없음
Нет цен в выборке|No prices in sample|样本中没有价格|표본에 가격 없음
Нет цен; полнота данных неизвестна|No prices; coverage unknown|没有价格；数据覆盖范围未知|가격 없음; 데이터 범위 미확인
Полнота списка предложений неизвестна|Offer coverage unknown|挂单覆盖范围未知|매물 집계 범위 미확인
Лига|League|联赛|리그
Разлом|Rupture|裂隙|균열
Мучение|Torment|苦痛|고행
Героев в рейтинге|Heroes ranked|上榜角色|순위에 오른 영웅
С закрытым разломом|With a Rupture completed|已完成裂隙|균열 완료
Самый глубокий разлом|Deepest Rupture|最深裂隙|가장 깊은 균열
Лучший DPS по стражу|Top Guardian DPS|最高守卫 DPS|최고 수호자 DPS
Лучший расчётный DPS|Highest estimated DPS|最高预估 DPS|최고 추정 DPS
Урон по умениям|Damage by skill|各技能伤害|스킬별 피해
Данные профиля|profile snapshot|角色资料快照|프로필 스냅샷
Доля от общего урона в сохранённом профиле. С каждым применением умения вес старых попаданий уменьшается. Это не замер DPS по стражу и не расчёт Builder.|Share of total damage in the saved profile. Each cast reduces the weight of older damage. This is not measured Guardian DPS or a Builder estimate.|占已保存角色资料中总伤害的比例。每次施放技能都会降低较早伤害的权重。这不是守卫实测 DPS，也不是构筑器的估算。|저장된 프로필의 전체 피해에서 차지하는 비율입니다. 스킬을 사용할 때마다 이전 피해의 가중치가 줄어듭니다. 수호자 실측 DPS나 빌더 추정치가 아닙니다.
Снимок|Snapshot|快照|스냅샷
Снимок другого билда или уровня разлома|Snapshot from a different build or Rupture level|不同构筑或裂隙等级的快照|다른 빌드 또는 균열 레벨의 스냅샷
Версия билда для расчёта неизвестна|Build revision used for estimate is unknown|估算使用的构筑版本未知|추정에 사용된 빌드 버전 알 수 없음
Версия расчёта неизвестна|Calculation version unknown|计算版本未知|계산 버전 알 수 없음
Максимальный EHP|Highest estimated EHP|最高预估有效生命|최고 추정 유효 체력
Игровая медиана|In-game median|游戏内中位数|게임 내 중앙값
Оценка Builder, не замер в бою|Builder estimate, not measured in combat|Builder 估算，非实战测量|Builder 추정치, 전투 실측 아님
Шкала Sim DPS до патча 110|Pre-Patch 110 Sim DPS scale|补丁 110 之前的模拟 DPS 数值尺度|패치 110 이전 시뮬레이션 DPS 척도
Шкала Sim DPS с патча 110|Patch 110+ Sim DPS scale|补丁 110 起的模拟 DPS 数值尺度|패치 110 이후 시뮬레이션 DPS 척도
В патче 110 изменилась шкала Sim DPS. Скачок между шкалами не означает усиление билда.|Patch 110 changed the Sim DPS scale. A jump across that boundary does not mean the build got stronger.|补丁 110 更改了模拟 DPS 的数值尺度。跨版本的数值跳升并不表示配装变强。|패치 110에서 시뮬레이션 DPS 척도가 바뀌었습니다. 전후 수치가 크게 달라도 빌드가 강해졌다는 뜻은 아닙니다.
Оценка Builder|Builder estimate|Builder 估算|Builder 추정치
В этом снимке нет данных о модификаторах предметов.|This snapshot does not contain item modifiers.|此快照未记录物品词缀。|이 스냅샷에는 아이템 속성이 기록되지 않았습니다.
В снимке нет данных о модификаторах|No modifier data in this snapshot|此快照没有词缀数据|이 스냅샷에는 속성 데이터가 없습니다
В лоте нет модификаторов|No modifiers in this listing|此挂单没有词缀|이 매물에는 속성이 없습니다
Торговля|Trade filters|交易筛选|거래 필터
Цена за единицу|Unit buyout price|单价|개당 가격
Эквивалент Gloomsilver|Gloomsilver equivalent|折算银币|글룸실버 환산
Диапазон цены|Price range|价格区间|가격 범위
Фильтры|Filters|筛选|필터
Отправлять данные, помогающие разработке приложения|Share data to help improve the app|发送有助于改进应用的数据|앱 개선에 도움이 되는 데이터 보내기
Запускать эту копию oath.tools при входе в Windows|Start this copy of oath.tools when I sign in to Windows|登录 Windows 时启动这个 oath.tools 副本|Windows에 로그인할 때 이 oath.tools 사본 시작
Не удалось настроить автозапуск. Проверьте раздел «Автозагрузка приложений» в Windows.|Could not configure startup. Check Startup apps in Windows.|无法配置自动启动。请检查 Windows 的启动应用。|자동 시작을 설정하지 못했습니다. Windows의 시작 앱을 확인하세요.
Основное окно поверх всех окон|Keep main window on top|主窗口置顶|메인 창을 항상 맨 위에 표시
Последний снимок истории слишком большой для отправки.|The latest Rift history snapshot was too large to upload.|最近的裂隙历史记录过大，无法上传。|최근 균열 기록의 크기가 너무 커서 업로드할 수 없습니다.
Телеметрия|Telemetry|遥测|원격 측정
Помогает улучшать распознавание: отправляются случайный ID установки, версия и число успешных и неудачных проверок. Без скриншотов и названий предметов.|Helps improve recognition by sharing a random installation ID, version and counts of successful and failed checks. Screenshots and item names stay on your device.|发送随机安装标识、版本和识别成功及失败次数以改进识别。截图和物品名称保留在本地。|인식 개선을 위해 임의 설치 ID, 버전, 성공 및 실패 횟수를 보냅니다. 스크린샷과 아이템 이름은 기기에만 저장됩니다.
Гнёзда для рун|Rune sockets|符文插槽|룬 소켓
Любое количество|Any count|任意数量|모든 수량
Номер Vow виден на предмете. В рыночных лотах его нет.|Vow slots appear on copied items. Market listings do not report them.|誓约槽位可在复制的物品中查看，市场挂单不提供该信息。|복사한 아이템에는 서약 슬롯이 표시되지만 거래 매물에는 제공되지 않습니다.
Назад|Back|返回|뒤로
Разделы|Sections|栏目|섹션
Настройки HUD|HUD settings|HUD 设置|HUD 설정
Главная|Home|主页|홈
Фарм за сессию|Session farm|本次刷图收益|세션 파밍
Подобрано на картах|Picked up in maps|地图拾取|지도 획득량
Обменный курс|Exchange rate|兑换汇率|교환 비율
Покупка 1 Rivenstone|Buy 1 Rivenstone|购买 1 Rivenstone|Rivenstone 1개 구매
Нет предложений за Gloomsilver|No offers for Gloomsilver|没有以 Gloomsilver 出售的报价|Gloomsilver 판매 매물 없음
Учтена только валюта с известным курсом|Only currencies with a market rate included|仅计入有市场汇率的货币|시장 환율이 있는 통화만 포함
Нет данных|No data|暂无数据|데이터 없음
За час|Per hour|每小时|시간당
Сравнить цены и лоты|Compare prices and listings|比较价格与挂单|가격과 매물 비교
Раздел|Section|分类|섹션
Добавлено|Date saved|收藏日期|저장 날짜
Название|Name|名称|이름
Все разделы|All sections|全部分类|모든 섹션
Поиски|Searches|搜索|검색
Найти в избранном|Search favorites|搜索收藏|즐겨찾기 검색
Ничего не найдено|No matches|没有结果|검색 결과 없음
В этом разделе пока нет избранного|No favorites in this section yet|此分类中暂无收藏|이 섹션에는 아직 즐겨찾기가 없습니다
Пока нет избранного|No favorites yet|暂无收藏|즐겨찾기가 없습니다
Добавляйте записи звездой на нужной странице.|Use the star on a page to save it here.|点击页面上的星标即可收藏。|페이지의 별을 눌러 저장하세요.
Избранное|Favorites|收藏|즐겨찾기
Открыть сохранённые поиски|Open saved searches|打开已保存的搜索|저장된 검색 열기
Подобрать базу и моды|Find a base and modifiers|查找基底和词缀|베이스 및 옵션 검색
Найти сборку персонажа|Explore character builds|浏览角色构筑|캐릭터 빌드 탐색
Рецепты и симуляторы|Recipes and simulators|配方和模拟器|레시피 및 시뮬레이터
Настроить игровой HUD|Configure the in-game HUD|设置游戏 HUD|게임 HUD 설정
Посмотреть источники уников|Find unique drop sources|查找独特物品来源|고유 아이템 획득처 찾기
Патчи игры|Game Patches|游戏补丁|게임 패치
История патчей и хотфиксов|Patch and hotfix history|补丁和热修复历史|패치 및 핫픽스 기록
Обычный уник|Non-Primal|非原初|일반 고유
Вики|Wiki|百科|위키
Крафт, механики и боссы|Crafting, mechanics and bosses|制作、机制和首领|제작, 메커니즘과 보스
Неуникальные|Non-unique|非独特|고유 제외
Поиск предметов|Item search|物品搜索|아이템 검색
Группа модов|Stat group|词缀组|옵션 그룹
Условие|Condition|条件|조건
Вес|Weight|权重|가중치
Добавить мод|Add modifier|添加词缀|옵션 추가
Удалить|Remove|移除|삭제
Все выбранные моды|Require every modifier|需要全部词缀|모든 옵션 필요
Исключить лоты с любым совпадением|Exclude listings matching any rule|排除匹配任一规则的物品|하나라도 일치하면 제외
Если мод есть, он должен попасть в диапазон|If present, the modifier must be in range|存在的词缀必须在范围内|옵션이 있으면 범위 충족
Количество совпавших модов|Number of matching modifiers|匹配词缀数量|일치 옵션 수
Сумма первых значений модов с учётом веса|Weighted sum of first roll values|首项数值的加权和|첫 수치의 가중합
Проверить предмет|Check hovered item|检查悬停物品|가리킨 아이템 확인
Открыть прайсчек|Open price check|打开估价|가격 확인 열기
Нажми сочетание|Press shortcut|按下快捷键|단축키 입력
Назначить|Assign|设置|지정
Сочетание занято|Shortcut unavailable|快捷键不可用|사용할 수 없는 단축키
Не удалось начать проверку предмета. Нажмите сочетание ещё раз.|Price Check did not start. Press the shortcut again.|未能开始估价。请再按一次快捷键。|가격 확인을 시작하지 못했습니다. 단축키를 다시 누르세요.
Ctrl+C копирует предмет в игре. Выберите другое сочетание.|Ctrl+C copies the item in the game. Choose another shortcut.|Ctrl+C 用于在游戏中复制物品。请选择其他快捷键。|Ctrl+C는 게임에서 아이템을 복사합니다. 다른 단축키를 선택하세요.
Windows резервирует F12. Выберите другое сочетание.|Windows reserves F12. Choose another shortcut.|Windows 保留了 F12。请选择其他快捷键。|F12는 Windows에서 예약한 키입니다. 다른 단축키를 선택하세요.
Горячие клавиши|Shortcuts|快捷键|단축키
Поиск в игре|Game search|游戏内搜索|게임 내 검색
Искать в игре|Apply search|应用搜索|검색 적용
Название или база|Name or base|名称或基底|이름 또는 베이스
Нажатые в игре кнопки фильтров не меняются|Existing filter chips in the game are left unchanged|游戏中已启用的筛选按钮不变|게임에서 선택된 필터 버튼은 변경되지 않습니다
Поля заполнены. Нажми Search в игре.|Fields autofilled. Select Search in the game.|字段已填充。请在游戏中点击搜索。|입력 완료. 게임에서 검색을 누르세요.
Не удалось подтвердить поля Market → Buy. Запрос остался в тулзе.|Could not verify the Market → Buy form. Your query is still in the overlay.|无法确认市场购买表单。查询仍保留在悬浮窗中。|마켓 구매 화면을 확인할 수 없습니다. 검색어는 오버레이에 남아 있습니다.
Искать без этих условий|Search without these conditions|忽略这些条件并搜索|이 조건 없이 검색
Скопировать фильтры|Copy filters|复制筛选条件|필터 복사
Запрос слишком длинный для автозаполнения|Query too long to autofill|查询过长，无法自动填充|자동 입력하기에 검색어가 너무 깁니다
Часть условий доступна только в оверлее|Some conditions apply only in the overlay|部分条件仅适用于悬浮窗|일부 조건은 오버레이에서만 적용됩니다
Открой Market → Buy в игре и очисти поля поиска|Open Market → Buy in the game and clear the search fields|打开游戏市场购买页面并清空搜索栏|게임에서 Market → Buy를 열고 검색 필드를 비우세요
Найти в игре|Find in game|在游戏中查找|게임에서 찾기
Сначала открой в игре Market → Buy|First open Market → Buy in Broken Oath|先在游戏中打开市场 → 购买|먼저 게임에서 시장 → 구매를 여세요
Проверь запрос, затем запусти поиск|Review the query, then start the search|确认查询后开始搜索|검색 조건을 확인한 뒤 검색하세요
Проверяю Market → Buy|Checking Market → Buy…|正在检查市场 → 购买…|시장 → 구매 확인 중…
Выбери название, базу или поддерживаемый фильтр|Choose a name, base, or supported filter|请选择名称、基底或可用筛选条件|이름, 베이스 또는 지원되는 필터를 선택하세요
Искать с упрощёнными условиями|Search with broader filters|使用更宽松的条件搜索|완화된 조건으로 검색
Вкладка открыта — искать|Buy is open — search|购买页已打开，开始搜索|구매 탭을 열었습니다 — 검색
Открой Market → Buy в игре|Open Market → Buy in Broken Oath|请打开游戏市场的购买页面|Broken Oath에서 Market → Buy를 여세요
Проверь текст полей рынка: автоматический поиск остановлен|Check the market fields. Automatic search stopped because the text could not be verified.|请检查市场搜索框。无法验证输入，已停止自动搜索。|시장 입력란을 확인하세요. 입력을 확인할 수 없어 검색을 중단했습니다.
Не удалось активировать окно Broken Oath|Could not focus the Broken Oath window|无法激活 Broken Oath 窗口|Broken Oath 창을 활성화할 수 없습니다
Проверь длину и текст запроса|Check the query text and length|请检查查询文本及长度|검색어와 길이를 확인하세요
Искать на рынке игры|Search in-game market|搜索游戏市场|게임 시장 검색
Пересчёт валют|Conversions|货币换算|환산
Параметры поиска|Search options|搜索选项|검색 옵션
Классы|Classes|职业|직업
Все классы|All classes|全部职业|모든 직업
Основные навыки|Main skills|主要技能|주력 스킬
Глубина по навыку|Deepest by skill|技能最高层数|스킬별 최고 층
Мета|Meta|流派统计|메타
Любой камень|Any gem|任意宝石|모든 젬
Предмет или база|Item or base|物品或底材|아이템 또는 베이스
Ранг|Rank|排名|순위
Ключевые пассивы|Keystones|核心天赋|핵심 패시브
Уровень|Level|等级|레벨
Валюты|Currencies|货币|화폐
Цена за единицу в Gloomsilver|Gloomsilver per unit|每单位的 Gloomsilver 价格|단위당 Gloomsilver 가격
Обменные предложения и оценка по общим товарам|Best exchange offers and an estimate from comparable goods|最佳兑换报价与可比商品估值|최우선 환전 호가 및 공통 상품 추정치
Купить за|Buy for|买入价|구매가
Продать за|Sell for|卖出价|판매가
По товарам|Basket estimate|商品估值|상품 추정치
Товаров|Goods|商品数|상품 수
Курс прайсчека|Price-check rate|估价汇率|가격 확인 환율
Двусторонний обмен|Two-sided exchange|双边兑换|양방향 환전
По рынку|Market estimate|市场估算|시장 추정
Показать валюты без котировок|Show currencies without quotes|显示暂无报价的货币|시세 없는 화폐 표시
Лотов с ценой в валюте|Listings priced in currency|以此货币标价的挂单|이 화폐로 표시된 매물
В этом снимке рынка нет котировок обмена.|This market snapshot has no exchange quotes.|此市场快照没有兑换报价。|이 시장 스냅샷에는 환율 호가가 없습니다.
Счётчик показывает объявления с ценой в этой валюте, а не обменные предложения.|The counts show listings priced in each currency, not exchange offers.|数量表示以该货币标价的挂单，而非兑换报价。|표시된 수는 해당 화폐로 가격을 매긴 매물이며, 환전 제안이 아닙니다.
Одна котировка|One quote|一条报价|시세 1건
Вызывает|Triggers|触发|발동
База поиска|Search base|搜索底材|검색 베이스
Любая база|Any base|任意底材|모든 베이스
Из истории|Historical price|历史价格|과거 가격
По точным совпадениям|Strict matches|严格匹配|엄격한 일치
С учётом аналогов|Including comparable items|含相似物品估价|유사 매물 포함
Только база|Base only|仅底材|베이스만 일치
По аналогам|Comparable offers|相似报价|유사 매물
Уникальное оружие|Unique weapons|独特武器|고유 무기
Уникальная броня|Unique armour|独特护甲|고유 방어구
Уникальные украшения|Unique accessories|独特饰品|고유 장신구
Вторая рука|Unique offhands|独特副手|고유 보조 장비
Экипировка|Equipment|装备|장비
Показать редкие предложения|Show low confidence|显示低置信度|낮은 신뢰도 표시
При 1–2 лотах медиана ненадёжна|With only 1–2 listings the median may be misleading|仅有一两条报价时中位数不可靠|매물 1–2개의 중앙값은 신뢰하기 어렵습니다
Лотов до +10%|Listings within +10%|最低价 +10% 内|최저가 +10% 이내
От минимума до +10% включительно|From minimum through +10%, inclusive|最低价至 +10%（含）|최저가부터 +10%까지 포함
Свободные аффиксы|Open affixes|空余词缀|빈 속성
Всего|Total|总数|전체
Префиксы|Prefixes|前缀|접두사
Суффиксы|Suffixes|后缀|접미사
Золото за единицу|Gold per unit|每单位金币|개당 골드
Старый ролл: значения предмета могут отличаться от текущих диапазонов.|Older roll: item values may differ from current ranges.|旧版词缀：物品数值可能与当前范围不同。|이전 수치: 아이템 수치가 현재 범위와 다를 수 있습니다.
Каталог модов не подтверждён для этой проверки. Проверь предмет снова после обновления игры.|Modifier data is unverified for this scan. Check the item again after the game update.|本次扫描的词缀数据未经验证。游戏更新后请重新检查物品。|이번 확인의 속성 데이터가 검증되지 않았습니다. 게임 업데이트 후 아이템을 다시 확인하세요.
Предмет распознан. Из-за формата или версии каталога моды не применены автоматически.|Item recognized. Its format or catalog version prevented automatic modifier filters.|已识别物品。由于格式或目录版本不同，未自动应用词缀筛选。|아이템을 인식했습니다. 형식 또는 카탈로그 버전 차이로 속성 필터를 자동 적용하지 않았습니다.
Проверь строки тултипа|Check tooltip rows|检查提示行|툴팁 행 확인
Текст не прочитан|Unreadable text|无法读取文字|텍스트 판독 실패
Стоимость снаряжения|Gear value|装备估值|장비 추정가
Оценено предметов|Items priced|已估价物品|가격 확인 장비
Источники и механики|Drops & mechanics|掉落与机制|드롭 및 콘텐츠
Дроп боссов|Boss drops|首领掉落|보스 드롭
Ядро|The Core|核心|코어
Древние катакомбы|Ancient Catacombs|远古地下墓穴|고대 지하 묘지
Миры гномов|Gnome Realms|侏儒国度|노움 왕국
Пустыня тундры|Tundra Desert|苔原沙漠|툰드라 사막
Источник выпадения|Drop source|掉落来源|드롭 출처
Босс или зона|Boss or zone|首领或区域|보스 또는 지역
Общий пул выпадения|Global drop pool|全局掉落池|공통 드롭 풀
к весу в этой зоне|drop weight in this zone|该区域掉落权重|이 지역 드롭 가중치
Нужны две медианы за выбранный период|Requires two median observations in the selected period|所选期间需要两次价格中位数|선택한 기간에 가격 중앙값이 두 개 필요합니다
Источник не подтверждён|Drop source unconfirmed|掉落来源未确认|드롭 출처 미확인
Вес выпадения|Drop weight|掉落权重|드롭 가중치
Источник|Source|来源|출처
Пример лота|Example listing|示例挂单|매물 예시
Ладдер|Ladder|排行榜|순위표
Кто носит|Who wears it|使用者|착용자
Предмет в Вики|Item Wiki|物品百科|아이템 위키
База в Вики|Base Wiki|底材百科|베이스 위키
Источники дропа|Drop sources|掉落来源|드롭 출처
Профили|Profiles|档案|프로필
Срез экипировки|Gear snapshot|装备快照|장비 스냅샷
Сохранённая экипировка|Saved gear|已保存装备|저장된 장비
Фильтр использует сохранённую экипировку, а не проверку текущего билда.|This filter uses saved gear, not a check of the current build.|此筛选使用已保存的装备，不核对当前配装。|이 필터는 현재 빌드를 확인하지 않고 저장된 장비를 사용합니다.
Профили загружены|Profiles loaded|已加载角色|불러온 프로필
Полные архивные билды|Full archived builds|完整归档配装|전체 보관 빌드
Замер DPS по Стражу|Measured Guardian DPS|实测守护者 DPS|수호자 실측 DPS
Расчётный DPS|Estimated DPS|预估 DPS|추정 DPS
Первое поддерживаемое умение по недавнему урону, не максимум|First supported skill by recent damage, not the highest simulated DPS|按近期伤害排序的首个可模拟技能，并非模拟 DPS 最高的技能|최근 피해량 순으로 첫 번째 계산 가능 스킬이며, 최고 모의 DPS가 아닙니다
Минимальный EHP|Minimum EHP|最低 EHP|최소 EHP
Фильтры билдов|Build filters|构筑筛选|빌드 필터
Рейтинг|Rankings|排名|순위
Индекс экипировки|Equipment index|装备索引|장비 색인
№ в классе|Class #|职业排名|직업 순위
Место в классе|Class rank|职业排名|직업 순위
Класс, навык или ID|Class, skill or ID|职业、技能或 ID|직업, 스킬 또는 ID
В публичном рейтинге этой лиги нет имён. Ищите по классу, навыку или ID.|This league’s public ladder does not include names. Search by class, skill, or ID.|本联赛的公开排行榜不包含昵称。请按职业、技能或 ID 搜索。|이 리그의 공개 순위에는 닉네임이 없습니다. 직업, 스킬 또는 ID로 검색하세요.
Ник, класс, навык или ID|Name, class, skill or ID|昵称、职业、技能或 ID|닉네임, 직업, 스킬 또는 ID
Персонажи|Characters|角色|캐릭터
Персонаж|Character|角色|캐릭터
Основной навык|Main skill|主技能|주요 스킬
Оценка экипировки|Estimated gear value|装备估价|장비 추정가
Оценено|Priced|已估价|평가됨
Навыки|Skills|技能|스킬
Пассивы|Passives|天赋|패시브
Ссылка на билд|Copy build link|复制构筑链接|빌드 링크 복사
Скопировано|Copied|已复制|복사됨
Персонаж отсутствует в текущем ладдере|Character is no longer in the current ladder|当前排行榜中没有该角色|현재 래더에 캐릭터가 없습니다
Открыть в билдере|Open in Builder|在构筑器中打开|빌더에서 열기
Сбросить фильтры|Reset filters|重置筛选|필터 초기화
Похожие лоты|Comparable listings|类似挂单|유사 매물
Нет лотов той же базы и редкости|No listings with this base and rarity|没有相同基底和稀有度的挂单|같은 베이스와 희귀도 매물 없음
Входит в оценку|Valuation match|估价匹配|평가 일치
Сравнение|Comparison|对照|비교
Совпадает только база и редкость|Only the base and rarity match|仅基底和稀有度匹配|베이스와 희귀도만 일치
IMPLICIT|Implicit|固有词缀|고정 속성
Item level|Item level|物品等级|아이템 레벨
Минимальный item level|Minimum item level|最低物品等级|최소 아이템 레벨
Максимальный item level|Maximum item level|最高物品等级|최대 아이템 레벨
Область поиска|Search scope|搜索范围|검색 범위
Normal|Normal|普通|일반
Magic|Magic|魔法|마법
Rare|Rare|稀有|희귀
Unique|Unique|暗金|고유
Ctrl+D занят другим приложением.|Ctrl+D is in use by another application.|Ctrl+D 已被其他程序占用。|다른 앱이 Ctrl+D를 사용 중입니다.
Открыть черновик GitHub|Open GitHub draft|打开 GitHub 草稿|GitHub 초안 열기
Игра не передала распознаваемый предмет. Наведи курсор и повтори проверку.|No readable item was copied. Hover the item and try again.|未复制到可识别的物品。请悬停后重试。|읽을 수 있는 아이템이 복사되지 않았습니다. 아이템에 커서를 올리고 다시 시도하세요.
Не удалось определить предмет. Выбери базу или уник вручную.|Item not recognized. Select a base or unique manually.|未识别物品，请手动选择基底或暗金。|아이템을 인식하지 못했습니다. 베이스나 고유 아이템을 선택하세요.
Модуль распознавания остановился. Перезапусти оверлей.|Item recognition stopped. Restart the overlay.|识别已停止，请重新启动。|인식 모듈이 중지되었습니다. 오버레이를 재시작하세요.
Ошибка обновления рынка|Market refresh failed|市场更新失败|시장 갱신 실패
Не запустился модуль распознавания|Recognition failed to start|识别模块启动失败|인식 모듈 시작 실패
Выгрузка сменилась во время загрузки. Повтори позже.|Market data changed during the download. Try again later.|下载期间市场数据已变化，请稍后重试。|다운로드 중 시장 데이터가 변경되었습니다. 나중에 다시 시도하세요.
Открыть в рынке|Open in market|在市场中打开|시장에서 열기
Все варианты в рынке|View all variants in Market|在市场中查看所有变体|시장에서 모든 변형 보기
Нет наблюдений|No observations|暂无数据|관측값 없음
Для улучшения приложения отправляются открытия разделов, счётчики проверок, фарм, ник и класс персонажа.|Helps improve oath.tools by sharing feature usage, scan counts, farm rates, character name and class.|分享功能使用情况、识别次数、收益、角色名及职业，帮助改进应用。|기능 사용량, 인식 횟수, 파밍 수익, 캐릭터 이름과 직업을 공유해 앱 개선을 돕습니다.
Настройки|Settings|设置|설정
Ошибка распознавания?|Report a scan issue|报告识别问题|인식 오류 신고
Загрузка снимка…|Loading capture…|正在加载截图…|캡처 불러오는 중…
Нет снимка. Повтори сканирование в игре.|No capture available. Scan the item again in game.|没有截图。请在游戏中重新扫描。|게임에서 아이템을 다시 스캔하세요.
Выдели подсказку предмета на снимке.|Drag around the item tooltip.|拖动以选中物品提示。|아이템 설명을 드래그하여 선택하세요.
Какой предмет или мод должен был определиться?|Which item or modifier should this have matched?|应识别出哪个物品或词缀？|어떤 아이템이나 속성이 인식되어야 하나요?
Выделенная область скопируется. Вставь её в черновик GitHub перед публикацией.|The selected image will be copied. Paste it into the GitHub draft before posting.|所选区域将被复制。发布前请粘贴到 GitHub 草稿中。|선택한 이미지가 복사됩니다. 게시하기 전에 GitHub 초안에 붙여넣으세요.
Скопировать снимок и открыть черновик|Copy image and open draft|复制图片并打开草稿|이미지 복사 및 초안 열기
Не удалось открыть отчёт. Попробуй ещё раз.|Could not open the report. Try again.|无法打开报告。请重试。|신고서를 열 수 없습니다. 다시 시도하세요.
Сообщить об ошибке|Report a bug|报告问题|버그 신고
Язык|Language|语言|언어
Рынок|Market|市场|시장
Открыть прайсчек|Open price check|打开估价|가격 확인 열기
Скрыть окно|Hide window|隐藏窗口|창 숨기기
Свернуть в трей|Hide to system tray|隐藏到系统托盘|시스템 트레이로 숨기기
Выход|Quit|退出|종료
Закрыть|Close|关闭|닫기
Категории|Categories|类别|카테고리
Все предметы|All items|全部物品|전체 아이템
Руны|Runes|符文|룬
Уники|Uniques|暗金装备|고유 아이템
Идолы|Idols|神像|우상
Прочее|Other items|其他物品|기타 아이템
Нагрудник|Body armour|胸甲|갑옷
Шлем|Helmet|头盔|투구
Ботинки|Boots|靴子|장화
Перчатки|Gloves|手套|장갑
Основная рука|Main hand|主手|주 무기
Вторая рука|Off hand|副手|보조 장비
Кольцо|Ring|戒指|반지
Амулет|Amulet|护符|목걸이
Пояс|Belt|腰带|허리띠
Идол|Idol|神像|우상
Дворфийская руна|Dwarven rune|矮人符文|드워프 룬
Тип предмета|Item type|物品类型|아이템 유형
Защита базы|Base defences|基底防御|베이스 방어
Любая защита|Any defence|任意防御|모든 방어
Включая гибриды|Includes hybrids|包括混合|혼합 포함
Точный профиль|Exact defences|精确防御|정확한 방어
Или лучше|Or better|或更好|이상
Любой тир|Any tier|任意阶级|모든 등급
Тир|Tier|阶级|등급
Широкий поиск|Wide search|宽屏搜索|넓은 검색
Компактный вид|Compact view|紧凑视图|간략히 보기
Текст мода|Modifier text|词缀文本|속성 텍스트
Модификаторы из каталога|Catalog modifiers|目录词缀|카탈로그 속성
Значение|Roll|数值|수치
Поиск по названию|Search by name|按名称搜索|이름 검색
Слот|Slot|部位|슬롯
Все слоты|All slots|全部部位|모든 슬롯
Мин. лотов|Min. listings|最低挂单数|최소 매물
Период|Period|周期|기간
дн.|days|天|일
Предмет|Item|物品|아이템
За период|Change|涨跌|변동
Динамика|Trend|趋势|추이
Медиана|Median|中位数|중앙값
Лотов|Listings|挂单数|매물 수
Цена от|From|起价|최저가
Цены выставления|Asking prices|挂单价格|등록 가격
Множитель Riven|Riven multiplier|裂隙倍率|균열 배율
RT источника мода (оценка)|Mod source RT (estimate)|词缀来源 RT（估算）|속성 출처 RT (추정)
Дни по UTC|Days in UTC|日期按 UTC|UTC 기준 날짜
День (UTC)|Day (UTC)|日期（UTC）|날짜(UTC)
Время снимка (UTC)|Snapshot time (UTC)|快照时间（UTC）|스냅샷 시각(UTC)
Некоторые награды разлома не распознаны|Some Rift rewards were not recognized|部分裂隙奖励未能识别|일부 균열 보상을 인식하지 못했습니다
Предыдущая цена|Previous price|上一价格|이전 가격
Нет нового наблюдения цены|No new price observation|没有新的价格观测|새 가격 관측 없음
Наблюдаемая медиана|Observed median|观测中位数|관측 중앙값
Нет пригодной цены в снимке|No usable asking price in snapshot|快照中没有可用的挂单价格|스냅샷에 사용할 수 있는 등록 가격 없음
Снимков за период|Observations in period|周期内快照数|기간 내 관측 수
Лимит API|API cap|接口数量上限|API 한도
Загрузка…|Loading…|加载中…|불러오는 중…
Повторить|Retry|重试|다시 시도
Один снимок|One snapshot|一个快照|스냅샷 1개
Без изменений · 0%|Unchanged · 0%|无变化 · 0%|변동 없음 · 0%
История цены|Price history|价格历史|가격 기록
Минимальная цена|Lowest ask|最低挂单价|최저 판매가
Архив|Archive|归档|보관함
Архивный снимок|Archived snapshot|历史快照|보관된 스냅샷
Сохранённый снимок|Saved snapshot|已保存的快照|저장된 스냅샷
Умения и поддержки|Skills and supports|技能与辅助|스킬 및 보조
Экипировка отсутствует в снимке.|No equipment recorded in this snapshot.|此快照未记录装备。|이 스냅샷에 기록된 장비가 없습니다.
Основная экипировка не записана|No main equipment recorded|未记录主要装备|주요 장비가 기록되지 않았습니다
Идолы и другие записанные предметы показаны отдельно ниже.|Idols and other recorded items are listed separately below.|神像和其他已记录的物品在下方单独列出。|우상과 기록된 기타 아이템은 아래에 따로 표시됩니다.
Эта запись не содержит предметов в основных слотах.|This record has no items in the main equipment slots.|此记录的主要装备栏中没有物品。|이 기록의 주요 장비 슬롯에는 아이템이 없습니다.
В снимке нет данных об умениях.|No skills recorded in this snapshot.|此快照未记录技能。|이 스냅샷에 기록된 스킬이 없습니다.
Снимок билда отсутствует|No build snapshot available|暂无角色构筑快照|빌드 스냅샷이 없습니다
Не удалось загрузить билд|Could not load build|无法加载角色构筑|빌드를 불러오지 못했습니다
Не удалось загрузить рейтинг|Could not load rankings|无法加载排行榜|순위를 불러오지 못했습니다
Не удалось загрузить историю|Could not load history|无法加载历史|기록을 불러오지 못했습니다
Героя нет в выбранном снимке|This character is not in the selected snapshot|所选快照中没有此角色|선택한 스냅샷에 이 캐릭터가 없습니다
Срез профиля|Profile snapshot|角色快照|캐릭터 스냅샷
Расчёт Builder|Builder estimate|构建器估算|빌더 추정
Версия билда не подтверждена|Build revision unconfirmed|构建版本未确认|빌드 버전 미확인
Бои со Стражами|Guardian fights|守护者战斗|수호자 전투
За этот период боёв не было|No fights in this period|此期间没有战斗|이 기간에 전투 없음
Победы в боях|Wins|胜场|승리
Поражения в боях|Losses|败场|패배
Медианное время победы|Median kill time|击杀时间中位数|처치 시간 중앙값
Окно статистики боёв|Fight window|战斗时间范围|전투 기간
Архив рынка недоступен|Market history unavailable|市场历史不可用|시장 기록을 불러올 수 없음
Архив рынка отстаёт|Market history delayed|市场历史更新延迟|시장 기록 업데이트 지연
Последний снимок рынка|Latest market snapshot|最新市场快照|최신 시장 스냅샷
Последний снимок архива|Latest history snapshot|最新历史快照|최신 기록 스냅샷
Текущий рейтинг недоступен. Показан сохранённый снимок.|Live rankings unavailable. Showing the saved capture.|实时排名暂不可用，正在显示已保存的快照。|실시간 순위를 불러올 수 없어 저장된 스냅샷을 표시합니다.
Нет совпадений|No matches|没有结果|검색 결과 없음
Проверка цены|Price check|估价|가격 확인
Выбрать предмет|Choose item|选择物品|아이템 선택
Наведи на предмет в Broken Oath и нажми Ctrl+D|Hover an item in Broken Oath and press Ctrl+D|在游戏中将鼠标移到物品上并按 Ctrl+D|게임에서 아이템에 마우스를 올리고 Ctrl+D를 누르세요
Диапазоны цен по валютам|Price ranges by currency|各币种价格区间|화폐별 가격 범위
Валюта|Currency|货币|화폐
Мин.|Min.|最低|최소
Макс.|Max.|最高|최대
Название, база или ID предмета|Item name, base or ID|物品名称、基底或 ID|아이템 이름, 베이스 또는 ID
Поиск предмета|Find item|搜索物品|아이템 찾기
Любая редкость|Any rarity|全部稀有度|모든 희귀도
Совпадений нет|No matches|没有结果|검색 결과 없음
Этот уник|Exact unique|指定暗金|이 고유 아이템
По базе|Base type|按基底|베이스
Редкость|Rarity|稀有度|희귀도
Модификаторы|Modifiers|词缀|속성
выбрано|selected|已选|선택됨
От|Min|最低|최소
До|Max|最高|최대
Найти мод|Find modifier|搜索词缀|속성 검색
Из избранного|Remove favorite|取消收藏|즐겨찾기 해제
В избранное|Add favorite|收藏|즐겨찾기 추가
Предложения|Listings|挂单|매물
По выбранным модам|Filtered modifiers|所选词缀|선택한 속성
Все валюты|All currencies|全部货币|모든 화폐
Продавцов|Sellers|卖家数|판매자 수
Цена за шт.|Unit price|单价|개당 가격
Продавец|Seller|卖家|판매자
Выставлен|Listed|上架时间|등록 시점
Впервые не в снимке|First seen missing|首次未出现在快照中|스냅샷에서 처음 누락
Недавно исчезли с рынка|Recently missing from the market|近期不再显示的挂单|최근 시장에서 사라진 매물
Этих лотов нет в последнем полном снимке. Продажа не подтверждена.|These offers are absent from the last complete snapshot. A sale is not confirmed.|这些挂单未出现在最新完整快照中，无法确认是否已售出。|최신 전체 스냅샷에 없는 매물입니다. 판매 여부는 확인되지 않았습니다.
Показать ещё лоты|Show more listings|显示更多挂单|매물 더 보기
Лотов в снимке рынка|Market snapshot listings|市场快照中的挂单数|시장 스냅샷 매물 수
Снимок рынка ещё не получен|Market snapshot not received yet|尚未收到市场快照|아직 시장 데이터를 받지 못했습니다
Справочные цены публичной лиги|Public league reference prices|公共联赛参考价格|공개 리그 참고 가격
В снимке есть лоты этого уника. Текущий поиск их не показывает.|This unique has listings in the snapshot. None match the current search.|快照中有此暗金物品的挂单，但当前搜索没有匹配结果。|스냅샷에 이 고유 아이템의 매물이 있지만 현재 검색과 일치하는 매물이 없습니다.
Показать все лоты этого уника|Show all listings for this unique|显示此暗金物品的所有挂单|이 고유 아이템의 모든 매물 보기
Для подходящих лотов указана другая валюта.|No matching listing quotes the selected currency.|没有匹配的挂单使用所选货币报价。|선택한 화폐로 표시된 매물이 없습니다.
Фильтр цены исключил все подходящие лоты.|The price filter excludes all matching listings.|价格筛选排除了所有匹配挂单。|가격 필터로 인해 일치하는 매물이 모두 제외되었습니다.
В снимке рынка нет предложений именно для этой Emberforged-версии.|No listings for this Emberforged variant in the market snapshot.|市场快照中没有此 Emberforged 变体的挂单。|시장 스냅샷에 이 Emberforged 변형 매물이 없습니다.
В полученном снимке нет совпадений.|No matching listings in this snapshot.|当前快照没有匹配结果。|이 스냅샷에 일치하는 매물이 없습니다.
API ограничил выдачу. На рынке могут быть другие лоты.|The API capped this snapshot. Other listings may exist.|接口限制了快照大小，市场可能还有其他挂单。|API 한도로 일부 매물이 빠질 수 있습니다.
Нет распознанных строк для фильтрации. Можно выбрать мод вручную.|No modifiers recognized. Select a modifier manually.|未识别到词缀。可手动选择。|인식된 속성이 없습니다. 직접 선택할 수 있습니다.
Другие моды|More modifiers|更多词缀|다른 속성
Распознаю предмет…|Reading item…|正在识别物品…|아이템 인식 중…
Нажмите F1–F24 или букву/цифру с Ctrl, Alt или Shift.|Press F1–F24 or a letter or digit with Ctrl, Alt or Shift.|请按 F1–F24，或按 Ctrl、Alt 或 Shift 加字母或数字。|F1–F24 또는 Ctrl, Alt, Shift와 문자나 숫자를 누르세요.
Проверить обновления|Check for updates|检查更新|업데이트 확인
Проверить GitHub|Check GitHub|检查 GitHub|GitHub 확인
Обновление готово|Update ready|更新已就绪|업데이트 준비 완료
Перезапустить сейчас|Restart now|立即重启|지금 재시작
Наведи курсор на предмет в Broken Oath.|Hover an item in Broken Oath.|请将光标移到 Broken Oath 中的物品上。|Broken Oath에서 아이템에 커서를 올리세요.
Проверяю GitHub…|Checking GitHub…|正在检查 GitHub…|GitHub 확인 중…
актуально|up to date|最新|최신
Обновление|Updating|正在更新|업데이트
Загрузка|Downloading|正在下载|다운로드
Установка и перезапуск…|Installing and restarting…|正在安装并重启…|설치 후 재시작 중…
Повторить проверку GitHub|Retry GitHub check|重新检查 GitHub|GitHub 다시 확인
лотов|listings|个挂单|개 매물
лимит выдачи API|API cap|接口数量上限|API 한도
шт.|unit|件|개
Предыдущая|Previous|上一页|이전
Следующая|Next|下一页|다음
`
  .trim()
  .split('\n')) {
  const [ru, en, zh, ko] = line.split('|');
  messages[ru] = { ru, en, zh, ko };
}
Object.assign(messages, {
  'Open Market → Buy in Broken Oath, then click again.': {
    ru: 'Открой Market → Buy в Broken Oath и нажми кнопку ещё раз.',
    zh: '请在游戏中打开市场 → 购买，然后再次点击。',
    ko: '게임에서 Market → Buy를 열고 다시 클릭하세요.',
  },
  'Filters filled. Click Search in the game.': {
    ru: 'Фильтры заполнены. Нажми Search в игре.',
    zh: '筛选条件已填写，请在游戏中点击搜索。',
    ko: '필터가 입력됐습니다. 게임에서 검색을 누르세요.',
  },
  'Could not confirm the filters. Check the game and try again.': {
    ru: 'Не удалось подтвердить фильтры. Проверь игру и попробуй снова.',
    zh: '无法确认筛选条件，请检查游戏并重试。',
    ko: '필터를 확인할 수 없습니다. 게임을 확인하고 다시 시도하세요.',
  },
  'The game search is unavailable. Try again.': {
    ru: 'Поиск в игре недоступен. Попробуй ещё раз.',
    zh: '游戏内搜索不可用，请重试。',
    ko: '게임 검색을 사용할 수 없습니다. 다시 시도하세요.',
  },
  'The game search is too long.': {
    ru: 'Слишком длинный запрос для поиска в игре.',
    zh: '游戏内搜索条件太长。',
    ko: '게임 검색 조건이 너무 깁니다.',
  },
  'Select a base or a supported filter first.': {
    ru: 'Сначала выбери базу или поддерживаемый фильтр.',
    zh: '请先选择底材或受支持的筛选条件。',
    ko: '먼저 기본 장비나 지원되는 필터를 선택하세요.',
  },
  'Checking Market → Buy…': {
    ru: 'Проверяю Market → Buy…',
    zh: '正在检查市场 → 购买…',
    ko: 'Market → Buy 확인 중…',
  },
  'Not sent to the game:': {
    ru: 'Не передано в игру:',
    zh: '未发送到游戏：',
    ko: '게임에 전송하지 않은 조건:',
  },
  'Supported filters filled. Review them and click Search in the game.': {
    ru: 'Перенесены только поддерживаемые условия. Проверь их и нажми Search в игре.',
    zh: '仅填写了受支持的条件，请确认后在游戏中点击搜索。',
    ko: '지원되는 조건만 입력했습니다. 확인 후 게임에서 검색을 누르세요.',
  },
  'Weapon base': { ru: 'База оружия' },
  'Armour base': { ru: 'База брони' },
  Requirements: { ru: 'Требования' },
  'Minimum damage': { ru: 'Минимальный урон' },
  'Maximum damage': { ru: 'Максимальный урон' },
  'Base DPS': { ru: 'Базовый DPS' },
  'Critical chance (%)': { ru: 'Шанс крита (%)' },
  'Required level': { ru: 'Требуемый уровень' },
  Rune: { ru: 'Руна', en: 'Rune', zh: '符文', ko: '룬' },
  Prefix: { ru: 'Префикс', en: 'Prefix', zh: '前缀', ko: '접두사' },
  Suffix: { ru: 'Суффикс', en: 'Suffix', zh: '后缀', ko: '접미사' },
});
export function t(key) {
  return messages[key]?.[locale.value] || key;
}
export function message(text) {
  if (!text || locale.value === 'ru') return text;
  if (messages[text]) return t(text);
  if (text.includes(': ')) {
    const i = text.indexOf(': ');
    if (messages[text.slice(0, i)]) return t(text.slice(0, i)) + ': ' + message(text.slice(i + 2));
  }
  for (const key of ['актуально', 'Обновление', 'Загрузка'])
    if (text.includes(key)) return text.replace(key, t(key));
  return text;
}
