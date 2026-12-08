export type StreakTier = 0 | 1 | 2 | 3 | 4 | 5;
export type StreakFlameColor = 'dormant' | 'red' | 'orange' | 'purple';
export type StreakFlameSize = 'small' | 'medium' | 'large';

export interface StreakFlameConfig {
  tier: StreakTier;
  color: StreakFlameColor;
  size: StreakFlameSize;
  label: string;
  sizePx: number;
  emberCount: number;
  flickerDurationSec: number;
}

export function formatStreakDayLabel(streakDays: number): string {
  const safeDays = Math.max(1, Math.floor(streakDays));
  return `Hari ke - ${safeDays}`;
}

/**
 * Progressive flame rules:
 * - 0 days: dormant (waiting for first daily activity)
 * - 1..3 days: small red flame
 * - 4..10 days: small orange flame
 * - 11..49 days: medium orange flame
 * - 50..99 days: large orange flame
 * - 100..499+ days: large purple flame
 */
export function getStreakFlameConfig(streakDays: number): StreakFlameConfig {
  const days = Math.max(0, Math.floor(streakDays));

  if (days === 0) {
    return {
      tier: 0,
      color: 'dormant',
      size: 'small',
      label: 'Api belum menyala',
      sizePx: 48,
      emberCount: 0,
      flickerDurationSec: 0,
    };
  }

  if (days <= 3) {
    return {
      tier: 1,
      color: 'red',
      size: 'small',
      label: 'Api menyala',
      sizePx: 54,
      emberCount: 2,
      flickerDurationSec: 2.3,
    };
  }

  if (days <= 10) {
    return {
      tier: 2,
      color: 'orange',
      size: 'small',
      label: 'Api menyala',
      sizePx: 64,
      emberCount: 2,
      flickerDurationSec: 2.1,
    };
  }

  if (days <= 49) {
    return {
      tier: 3,
      color: 'orange',
      size: 'medium',
      label: 'Api menyala',
      sizePx: 76,
      emberCount: 3,
      flickerDurationSec: 1.9,
    };
  }

  if (days <= 99) {
    return {
      tier: 4,
      color: 'orange',
      size: 'large',
      label: 'Api membara',
      sizePx: 88,
      emberCount: 4,
      flickerDurationSec: 1.7,
    };
  }

  return {
    tier: 5,
    color: 'purple',
    size: 'large',
    label: 'Api membara',
    sizePx: days >= 500 ? 104 : 96,
    emberCount: 4,
    flickerDurationSec: 1.55,
  };
}
