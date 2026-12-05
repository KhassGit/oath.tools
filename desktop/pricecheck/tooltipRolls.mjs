const plainDecimal = new Intl.NumberFormat('en-US', {
  useGrouping: false,
  maximumSignificantDigits: 8,
});

function sameFloat(a, b) {
  return Math.abs(a - b) <= 2 * Number.EPSILON * Math.max(Math.abs(a), Math.abs(b));
}

// Display-only: reconstruct a short decimal only when it round-trips to the
// observed float32 (or differs by ordinary float64 arithmetic noise).
export function formatTooltipRolls(text) {
  return typeof text === 'string'
    ? text.replace(/(?<![\p{L}\p{N}_.])\d+\.\d{8,}(?![\p{L}\p{N}_.])/gu, (token) => {
        const value = Number(token);
        if (!Number.isFinite(value) || value === 0) return token;
        for (let digits = 1; digits <= 8; digits++) {
          const candidate = Number(value.toPrecision(digits));
          if (sameFloat(value, candidate) || sameFloat(value, Math.fround(candidate))) {
            const short = plainDecimal.format(candidate);
            return short.length < token.length ? short : token;
          }
        }
        return token;
      })
    : text;
}
