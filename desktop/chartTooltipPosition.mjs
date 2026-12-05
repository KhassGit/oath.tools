export function chartTooltipPosition(x, y, width, height, viewportWidth, viewportHeight) {
  const edge = 8;
  const gap = 14;
  function fit(pointer, size, viewport) {
    const after = pointer + gap;
    const before = pointer - gap - size;
    const max = Math.max(edge, viewport - edge - size);
    const start = after <= max ? after : before >= edge || pointer >= viewport / 2 ? before : after;
    return Math.max(edge, Math.min(max, start));
  }
  return { left: fit(x, width, viewportWidth), top: fit(y, height, viewportHeight) };
}
