const { test } = require('node:test');
const assert = require('node:assert/strict');
const { lotPreviewBounds } = require('../personal/lotPreviewBounds.cjs');

const main = { x: 0, y: 0, width: 1920, height: 1040 };
function within(bounds, rect) {
  assert.ok(bounds.x >= rect.x && bounds.y >= rect.y);
  assert.ok(bounds.x + bounds.width <= rect.x + rect.width);
  assert.ok(bounds.y + bounds.height <= rect.y + rect.height);
}

test('fullscreen owner no longer hides a preview when both external sides have zero room', () => {
  const owner = { ...main };
  const rect = lotPreviewBounds({
    owner,
    area: main,
    anchor: { x: 400, y: 560, rowHeight: 34 },
    height: 330,
  });
  within(rect, owner);
  assert.ok(rect.y >= 599 || rect.y + rect.height <= 555);
  assert.equal(rect.width, 368);
  assert.equal(rect.height, 330);
});

test('compact owner above fullscreen uses an inset preview without covering the row', () => {
  const owner = { x: 640, y: 195, width: 560, height: 640 };
  const params = { owner, area: main, anchor: { x: 111, y: 260, rowHeight: 24 }, height: 250 };
  const side = lotPreviewBounds(params);
  assert.equal(side.x, 1205, 'normal windows keep their outside placement');
  const inside = lotPreviewBounds({ ...params, preferInside: true });
  within(inside, owner);
  assert.equal(inside.y, 484);
});

test('negative monitor origin, smaller working area and page zoom use screen DIPs', () => {
  const area = { x: -2560, y: -120, width: 1280, height: 864 };
  const owner = { x: -2560, y: -150, width: 1260, height: 880 };
  const rect = lotPreviewBounds({
    owner,
    area,
    anchor: { x: 340, y: 240, rowHeight: 30 },
    zoom: 1.25,
    height: 290,
  });
  within(rect, owner);
  within(rect, area);
  assert.equal(rect.y, Math.ceil(-150 + 270 * 1.25) + 5);
});

test('tight owner uses the side away from cursor or keeps a bounded fallback', () => {
  const owner = { x: 20, y: 40, width: 360, height: 350 };
  const right = lotPreviewBounds({
    owner,
    area: main,
    anchor: { x: 19, y: 170, rowHeight: 30 },
    height: 310,
    preferInside: true,
  });
  within(right, owner);
  assert.ok(right.x >= owner.x + 19 + 5);
  const clipped = lotPreviewBounds({
    owner,
    area: main,
    anchor: { x: 180, y: 171, rowHeight: 30 },
    height: 680,
    preferInside: true,
  });
  within(clipped, owner);
});

test('no intersection between owner and work area is the only geometry reason to hide', () => {
  const owner = { x: 50, y: 50, width: 160, height: 160 };
  assert.equal(
    lotPreviewBounds({
      owner,
      area: { x: -600, y: 0, width: 100, height: 800 },
      anchor: { y: 10 },
      height: 200,
    }),
    null,
  );
});
