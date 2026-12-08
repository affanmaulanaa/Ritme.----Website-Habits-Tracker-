import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSmoothSplinePaths,
  clientXToChartFraction,
  easeOutCubic,
  fractionToNearestIndex,
  interpolateRates,
  resampleRates,
  sampleSmoothSplineAtFraction,
  stepSpringRates,
} from './chartGeometry';

test('buildSmoothSplinePaths generates smooth cubic Bezier curves clamped within bounds', () => {
  const pts = [
    { x: 40, y: 200 },
    { x: 140, y: 20 },
    { x: 240, y: 200 },
    { x: 340, y: 20 },
  ];
  const { linePath, areaPath } = buildSmoothSplinePaths(pts, 200, 10);
  assert.ok(linePath.startsWith('M 40.00 200.00 C '));
  assert.ok(areaPath.endsWith('L 340.00 200.00 L 40.00 200.00 Z'));

  // Ensure no control point Y goes below minY (10) or above baselineY (200)
  const commands = linePath.match(/C\s+[\d.-]+\s+([\d.-]+),\s+[\d.-]+\s+([\d.-]+)/g) ?? [];
  assert.equal(commands.length, 3);
  for (const cmd of commands) {
    const nums = cmd.match(/[\d.-]+/g)?.map(Number) ?? [];
    const cp1y = nums[1];
    const cp2y = nums[3];
    assert.ok(cp1y >= 10 && cp1y <= 200, `cp1y out of range: ${cp1y}`);
    assert.ok(cp2y >= 10 && cp2y <= 200, `cp2y out of range: ${cp2y}`);
  }
});

test('sampleSmoothSplineAtFraction stays bounded and hits endpoints accurately', () => {
  const pts = [
    { x: 40, y: 200 },
    { x: 140, y: 80 },
    { x: 240, y: 20 },
  ];
  const start = sampleSmoothSplineAtFraction(pts, 200, 10, 0);
  const mid = sampleSmoothSplineAtFraction(pts, 200, 10, 0.5);
  const end = sampleSmoothSplineAtFraction(pts, 200, 10, 1);

  assert.equal(start.x, 40);
  assert.ok(Math.abs(start.y - 200) < 0.1);
  assert.equal(mid.x, 140);
  assert.ok(Math.abs(mid.y - 80) < 0.1);
  assert.equal(end.x, 240);
  assert.ok(Math.abs(end.y - 20) < 0.1);

  const quarter = sampleSmoothSplineAtFraction(pts, 200, 10, 0.25);
  assert.equal(quarter.x, 90);
  assert.ok(quarter.y > 80 && quarter.y < 200);
});

test('clientXToChartFraction and fractionToNearestIndex clamp accurately', () => {
  assert.equal(clientXToChartFraction(0, 100, 1000, 1040, 46, 24), 0);
  assert.equal(clientXToChartFraction(1200, 100, 1000, 1040, 46, 24), 1);
  const midFrac = clientXToChartFraction(600, 100, 1000, 1040, 46, 24);
  assert.ok(midFrac > 0.45 && midFrac < 0.55);
  assert.equal(fractionToNearestIndex(0, 14), 0);
  assert.equal(fractionToNearestIndex(1, 14), 13);
  assert.equal(fractionToNearestIndex(0.5, 5), 2);
});

test('interpolateRates smoothly eases upward and downward transitions', () => {
  const start = [0, 50, 100];
  const target = [100, 20, 0];

  assert.deepEqual(interpolateRates(start, target, 0), [0, 50, 100]);
  assert.deepEqual(interpolateRates(start, target, 1), [100, 20, 0]);

  const mid = interpolateRates(start, target, 0.5);
  assert.ok(mid[0] > 50 && mid[0] < 100);
  assert.ok(mid[1] < 50 && mid[1] > 20);
  assert.ok(mid[2] < 100 && mid[2] > 0);
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
});

test('resampleRates interpolates cleanly between different period counts', () => {
  const resampled = resampleRates([0, 100], 5);
  assert.deepEqual(resampled, [0, 25, 50, 75, 100]);
});

test('stepSpringRates glides smoothly upward/downward and settles swiftly within ~350ms', () => {
  let values = [0, 80];
  let velocities = [0, 0];
  const targets = [75, 20];
  let settledFrame = -1;

  for (let frame = 0; frame < 40; frame++) {
    const next = stepSpringRates(values, velocities, targets, 1 / 60);
    values = next.values;
    velocities = next.velocities;
    if (next.settled) {
      settledFrame = frame;
      break;
    }
  }

  assert.ok(settledFrame > 0 && settledFrame < 30, `expected swift settle (<30 frames), got ${settledFrame}`);
  assert.deepEqual(values, targets);
});
