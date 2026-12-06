import { scannedModifiers } from './scanResult.mjs';

export function createScanHandler({
  item,
  mods,
  showPicker,
  status,
  wideRows,
  widePreviousRows,
  catalog,
  searchBase,
  requestRows,
  finishGameSearch,
  resetGameNotice,
  resolveItem,
  preserveTrade,
  resetForItem,
  invalidateModifierFilters,
}) {
  return function receiveSearchEvent(data) {
    if (data.kind === 'scanning') {
      resetGameNotice?.();
      item.value = null;
      mods.value = [];
      showPicker.value = false;
      status.value = 'Распознаю предмет…';
      return;
    }
    if (data.kind === 'search-rows') {
      wideRows.value = data.rows;
      if (widePreviousRows) widePreviousRows.value = data.previousRows || [];
      return;
    }
    if (data.kind === 'catalog') {
      catalog.value = data;
      wideRows.value = null;
      if (widePreviousRows) widePreviousRows.value = [];
      if (item.value && searchBase.value !== item.value.base) requestRows();
      return;
    }
    if (data.kind === 'game-search-result') {
      finishGameSearch?.(data);
      return;
    }
    if (data.kind === 'status') {
      status.value = data.message;
      return;
    }
    if (data.kind === 'unreadable') {
      if (item.value) {
        status.value = data.message;
        return;
      }
      item.value = null;
      mods.value = [];
      showPicker.value = true;
      status.value = data.message;
      return;
    }
    if (data.kind !== 'item') return;

    data = resolveItem(data);
    const previous = item.value;
    if (data.background && (!previous || previous.base !== data.base || previous.uid !== data.uid))
      return;
    const continuingTrade =
      previous?.source === 'trade' && data.source === 'trade' && preserveTrade?.();
    item.value = data;
    mods.value = scannedModifiers(data, mods.value);
    if (data.catalogStale && !previous?.catalogStale && data.background)
      invalidateModifierFilters();
    if (!data.background && !continuingTrade) resetForItem(data);
  };
}
