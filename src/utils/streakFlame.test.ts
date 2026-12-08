import test from 'node:test';
import assert from 'node:assert/strict';
import { formatStreakDayLabel, getStreakFlameConfig } from './streakFlame';

test('getStreakFlameConfig matches requested color and size brackets', () => {
  const d0 = getStreakFlameConfig(0);
  assert.equal(d0.tier, 0);
  assert.equal(d0.color, 'dormant');

  // 1-3: red small
  for (const d of [1, 2, 3]) {
    const cfg = getStreakFlameConfig(d);
    assert.equal(cfg.color, 'red');
    assert.equal(cfg.size, 'small');
  }

  // 4-10: orange small
  for (const d of [4, 7, 10]) {
    const cfg = getStreakFlameConfig(d);
    assert.equal(cfg.color, 'orange');
    assert.equal(cfg.size, 'small');
  }

  // 11-49: orange medium
  for (const d of [11, 25, 49]) {
    const cfg = getStreakFlameConfig(d);
    assert.equal(cfg.color, 'orange');
    assert.equal(cfg.size, 'medium');
  }

  // 50-99: orange large
  for (const d of [50, 75, 99]) {
    const cfg = getStreakFlameConfig(d);
    assert.equal(cfg.color, 'orange');
    assert.equal(cfg.size, 'large');
  }

  // 100-499+: purple large
  for (const d of [100, 250, 499, 600]) {
    const cfg = getStreakFlameConfig(d);
    assert.equal(cfg.color, 'purple');
    assert.equal(cfg.size, 'large');
  }
});

test('getStreakFlameConfig scales pixel size prominently across size tiers', () => {
  const redSmall = getStreakFlameConfig(1);
  const orangeSmall = getStreakFlameConfig(5);
  const orangeMed = getStreakFlameConfig(20);
  const orangeLarge = getStreakFlameConfig(60);
  const purpleLarge = getStreakFlameConfig(150);

  assert.ok(redSmall.sizePx >= 50);
  assert.ok(redSmall.sizePx < orangeSmall.sizePx);
  assert.ok(orangeSmall.sizePx < orangeMed.sizePx);
  assert.ok(orangeMed.sizePx < orangeLarge.sizePx);
  assert.ok(orangeLarge.sizePx < purpleLarge.sizePx);
});

test('formatStreakDayLabel formats day 0 and positive days cleanly as Hari ke - N', () => {
  assert.equal(formatStreakDayLabel(0), 'Hari ke - 1');
  assert.equal(formatStreakDayLabel(1), 'Hari ke - 1');
  assert.equal(formatStreakDayLabel(2), 'Hari ke - 2');
  assert.equal(formatStreakDayLabel(120), 'Hari ke - 120');
});
