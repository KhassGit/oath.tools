const gap = 5;
const nativeWidth = 368;
const minWidth = 155;
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));

// BrowserWindow bounds and screen workArea are DIPs. A renderer anchor is
// CSS pixels, so pass the owner's page zoom, never the display scale factor.
function lotPreviewBounds({ owner, area, anchor, height, zoom = 1, preferInside = false }) {
  const endX = area.x + area.width,
    endY = area.y + area.height;
  const left = Math.max(area.x, owner.x),
    right = Math.min(endX, owner.x + owner.width);
  const top = Math.max(area.y, owner.y),
    bottom = Math.min(endY, owner.y + owner.height);
  if (right <= left || bottom <= top) return null;
  const scale = Number.isFinite(zoom) && zoom > 0 ? zoom : 1;
  const y = clamp(Math.round(owner.y + anchor.y * scale), top, bottom);
  const h = Math.max(32, Math.ceil(height));
  const outerLeft = owner.x - area.x - gap;
  const outerRight = endX - owner.x - owner.width - gap;
  const width = Math.min(nativeWidth, Math.max(outerLeft, outerRight));
  if (!preferInside && width >= minWidth) {
    const previewHeight = Math.min(area.height, h);
    const x = outerRight >= width ? owner.x + owner.width + gap : owner.x - width - gap;
    return { x, y: clamp(y, area.y, endY - previewHeight), width, height: previewHeight };
  }

  const innerWidth = Math.min(nativeWidth, right - left);
  const innerHeight = Math.min(h, bottom - top);
  const rowHeight =
    Number.isFinite(anchor.rowHeight) && anchor.rowHeight > 0 ? anchor.rowHeight : 20;
  const rowBottom = clamp(Math.ceil(owner.y + (anchor.y + rowHeight) * scale), y, bottom);
  const cursorX = Number.isFinite(anchor.x)
    ? clamp(Math.round(owner.x + anchor.x * scale), left, right)
    : (left + right) / 2;
  const above = Math.max(0, y - gap - top),
    below = Math.max(0, bottom - rowBottom - gap);
  const low = below >= innerHeight || below >= above;
  const insetX = clamp(Math.round(cursorX - innerWidth / 2), left, right - innerWidth);
  if (Math.max(above, below) >= innerHeight) {
    return {
      x: insetX,
      y: low ? rowBottom + gap : y - gap - innerHeight,
      width: innerWidth,
      height: innerHeight,
    };
  }

  // With limited vertical space keep the card beside the pointer, within
  // the owner. If neither direction fits, maximize its room away from the row.
  const cursorLeft = Math.floor(cursorX - gap - left),
    cursorRight = Math.floor(right - cursorX - gap);
  const fittingWidth = Math.min(innerWidth, Math.max(cursorLeft, cursorRight));
  if (fittingWidth >= minWidth) {
    return {
      x:
        cursorRight >= fittingWidth
          ? Math.ceil(cursorX + gap)
          : Math.floor(cursorX - gap - fittingWidth),
      y: clamp(y, top, bottom - innerHeight),
      width: fittingWidth,
      height: innerHeight,
    };
  }
  const visibleHeight =
    Math.max(above, below) >= 155 ? Math.min(innerHeight, Math.max(above, below)) : innerHeight;
  return {
    x: insetX,
    y: clamp(low ? rowBottom + gap : y - gap - visibleHeight, top, bottom - visibleHeight),
    width: innerWidth,
    height: visibleHeight,
  };
}
module.exports = { lotPreviewBounds };
