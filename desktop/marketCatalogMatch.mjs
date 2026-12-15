const normalizeMatch = (value) =>
  String(value ?? '')
    .normalize('NFC')
    .trim()
    .toLowerCase();

export function exactNoOfferMatch(row, query, itemName) {
  const match = normalizeMatch(query);
  return (
    !!match &&
    row[7] === 0 &&
    row[5] == null &&
    row[6] == null &&
    (match === normalizeMatch(itemName) || match === normalizeMatch(row[1] || row[0]))
  );
}

export function offerAbsence(quoteTime, capped) {
  if (!Number.isFinite(quoteTime) || quoteTime <= 0) return 'unavailable';
  return capped === true ? 'sample' : capped === false ? 'snapshot' : 'unknown';
}

// Price aggregates do not prove that no matching listing exists.
export function quoteAbsenceLabel(quoteTime, capped) {
  return {
    unavailable: 'Данные о предложениях недоступны',
    sample: 'Нет цен в выборке',
    snapshot: 'Нет цен в снимке',
    unknown: 'Нет цен; полнота данных неизвестна',
  }[offerAbsence(quoteTime, capped)];
}
