import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDragFraction,
  computeSquishScale,
  resolveActiveSectionByScroll,
  rubberBandValue,
  snapIndexFromDrag,
} from './liquidGlass';

test('rubberBandValue resists overscroll outside bounds', () => {
  assert.equal(rubberBandValue(1.5, 0, 2), 1.5);
  assert.ok(rubberBandValue(-1, 0, 2, 0.3) < 0 && rubberBandValue(-1, 0, 2, 0.3) > -0.5);
  assert.ok(rubberBandValue(3, 0, 2, 0.3) > 2 && rubberBandValue(3, 0, 2, 0.3) < 2.5);
});

test('computeDragFraction maps track coordinates cleanly across 3 items', () => {
  // Track left=100, width=308 (padding 4 each side -> usable 300 -> 100px per slot)
  const leftEdge = computeDragFraction(154, 100, 308, 3);
  assert.ok(Math.abs(leftEdge - 0) < 0.05);

  const mid = computeDragFraction(254, 100, 308, 3);
  assert.ok(Math.abs(mid - 1) < 0.05);

  const rightEdge = computeDragFraction(354, 100, 308, 3);
  assert.ok(Math.abs(rightEdge - 2) < 0.05);
});

test('computeSquishScale produces gentle volume-preserving stretch on fast drag', () => {
  const idle = computeSquishScale(0);
  assert.equal(idle.scaleX, 1);
  assert.equal(idle.scaleY, 1);

  const fast = computeSquishScale(1800);
  assert.ok(fast.scaleX > 1.05 && fast.scaleX <= 1.1);
  assert.ok(fast.scaleY < 1 && fast.scaleY > 0.94);
});

test('snapIndexFromDrag respects flick velocity and clamps to range', () => {
  assert.equal(snapIndexFromDrag(0.3, 900, 3), 1);
  assert.equal(snapIndexFromDrag(1.7, -900, 3), 1);
  assert.equal(snapIndexFromDrag(-0.5, -500, 3), 0);
  assert.equal(snapIndexFromDrag(2.5, 500, 3), 2);
});

test('resolveActiveSectionByScroll picks latest section above focus threshold', () => {
  const sections = [
    { id: 'dashboard' as const, top: -320 },
    { id: 'analytics' as const, top: 140 },
    { id: 'reminders' as const, top: 880 },
  ];
  assert.equal(resolveActiveSectionByScroll(sections, 180), 'analytics');
  assert.equal(resolveActiveSectionByScroll(sections, 100), 'dashboard');
  assert.equal(
    resolveActiveSectionByScroll(
      [
        { id: 'dashboard' as const, top: 40 },
        { id: 'analytics' as const, top: 520 },
      ],
      180
    ),
    'dashboard'
  );
});
