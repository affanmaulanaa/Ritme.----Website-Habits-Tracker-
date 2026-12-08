import { useId } from 'react';
import {
  formatStreakDayLabel,
  getStreakFlameConfig,
  type StreakFlameColor,
} from '../utils/streakFlame';

interface StreakFireProps {
  days: number;
  showLabel?: boolean;
  compact?: boolean;
}

const FLAME_GRADIENTS: Record<
  StreakFlameColor,
  {
    outerStart: string;
    outerMid: string;
    outerTop: string;
    tongue: string;
    innerStart: string;
    innerTop: string;
    core: string;
    auraInner: string;
    sparkA: string;
    sparkB: string;
  }
> = {
  dormant: {
    outerStart: '#D4C8B6',
    outerMid: '#DDD2C2',
    outerTop: '#E9E1D4',
    tongue: '#DDD4C6',
    innerStart: '#EAE3D6',
    innerTop: '#F5F0E6',
    core: '#FAF6EE',
    auraInner: 'rgba(180,164,142,0.14)',
    sparkA: '#D6CCBD',
    sparkB: '#D6CCBD',
  },
  red: {
    outerStart: '#991B1B',
    outerMid: '#DC2626',
    outerTop: '#FB7185',
    tongue: '#EF4444',
    innerStart: '#F97316',
    innerTop: '#FDE047',
    core: '#FEF9C3',
    auraInner: 'rgba(220,38,38,0.28)',
    sparkA: '#FB7185',
    sparkB: '#FBBF24',
  },
  orange: {
    outerStart: '#C2410C',
    outerMid: '#F97316',
    outerTop: '#FACC15',
    tongue: '#FB923C',
    innerStart: '#F59E0B',
    innerTop: '#FEF08A',
    core: '#FFFBEB',
    auraInner: 'rgba(249,115,22,0.30)',
    sparkA: '#FB923C',
    sparkB: '#FDE047',
  },
  purple: {
    outerStart: '#4C1D95',
    outerMid: '#9333EA',
    outerTop: '#F0ABFC',
    tongue: '#A855F7',
    innerStart: '#C084FC',
    innerTop: '#FAE8FF',
    core: '#FFFFFF',
    auraInner: 'rgba(147,51,234,0.32)',
    sparkA: '#C084FC',
    sparkB: '#F5D0FE',
  },
};

export function StreakFire({
  days,
  showLabel = true,
  compact = false,
}: StreakFireProps) {
  const uid = useId().replace(/:/g, '');
  const cfg = getStreakFlameConfig(days);
  const palette = FLAME_GRADIENTS[cfg.color];
  const renderPx = compact ? Math.round(cfg.sizePx * 0.45) : cfg.sizePx;

  return (
    <span
      className="inline-flex items-center gap-2 shrink-0"
      title={formatStreakDayLabel(days)}
      data-streak-days={days}
      data-streak-color={cfg.color}
      data-streak-size={cfg.size}
    >
      <span
        className="relative inline-flex items-center justify-center shrink-0 transition-[width,height,transform] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none"
        style={{ width: `${renderPx}px`, height: `${renderPx}px` }}
        aria-hidden="true"
      >
        {cfg.tier > 0 && (
          <span
            className="absolute inset-0 rounded-full pointer-events-none ritme-flame-aura motion-reduce:animate-none"
            style={{
              background: `radial-gradient(circle at 50% 60%, ${palette.auraInner} 0%, transparent 72%)`,
            }}
          />
        )}
        <svg
          viewBox="0 0 36 36"
          className="relative w-full h-full overflow-visible"
        >
          <defs>
            <linearGradient id={`outer-${uid}`} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor={palette.outerStart} />
              <stop offset="52%" stopColor={palette.outerMid} />
              <stop offset="100%" stopColor={palette.outerTop} />
            </linearGradient>
            <linearGradient id={`inner-${uid}`} x1="0" y1="1" x2="0" y2="0">
              <stop offset="0%" stopColor={palette.innerStart} />
              <stop offset="100%" stopColor={palette.innerTop} />
            </linearGradient>
          </defs>

          {cfg.tier === 0 ? (
            <g className="ritme-flame-dormant motion-reduce:animate-none">
              <path
                d="M18 6.5C18 6.5 25.5 13.5 25.5 20.8C25.5 25.3 22.1 29 18 29C13.9 29 10.5 25.3 10.5 20.8C10.5 17.3 12.3 14.3 14.1 12.4C14.3 14.4 15.5 15.6 16.8 15.6C16.1 12.4 17.1 9.1 18 6.5Z"
                fill={`url(#outer-${uid})`}
              />
              <path
                d="M18 14.5C19.5 17 21.8 19.2 21.8 22.4C21.8 25 20.1 27 18 27C15.9 27 14.2 25 14.2 22.4C14.2 20.3 15.2 18.6 16.3 17.4C16.4 18.7 17.2 19.4 17.8 19.6C17.5 17.9 17.8 16 18 14.5Z"
                fill={`url(#inner-${uid})`}
              />
            </g>
          ) : (
            <g className="ritme-flame-ignite motion-reduce:animate-none">
              {/* Independent side licks for fluid, luxurious fire motion */}
              <path
                d="M12.5 10.5C10.5 14 9.5 17.5 10.5 21.5C11.3 24.6 14 27 16.5 27.5C14.2 24.5 13.5 19.5 14 15.5C13.1 14 12.7 12.2 12.5 10.5Z"
                fill={palette.tongue}
                className="ritme-flame-tongue-l motion-reduce:animate-none"
              />
              <path
                d="M23.5 11.5C25.5 15 26.2 18.2 25.2 22C24.3 25 21.8 27.2 19.5 27.5C21.6 24.5 22.3 20 21.8 16C22.7 14.5 23.2 13 23.5 11.5Z"
                fill={palette.tongue}
                className="ritme-flame-tongue-r motion-reduce:animate-none"
              />

              {/* Main swaying outer flame body */}
              <g
                className="ritme-flame-active motion-reduce:animate-none"
                style={{ animationDuration: `${cfg.flickerDurationSec}s` }}
              >
                <path
                  d={
                    cfg.size === 'large'
                      ? 'M18 2C21.4 8 28.2 12.6 28.2 20.8C28.2 26.7 23.6 31.2 18 31.2C12.4 31.2 7.8 26.7 7.8 20.8C7.8 15.6 10.8 11.6 13.2 9C13.4 11.9 14.8 13.8 16.3 14.1C15.5 10 16.6 5.6 18 2Z'
                      : cfg.size === 'medium'
                        ? 'M18 4.5C20.7 9.5 26.4 13.5 26.4 20.8C26.4 26 22.6 30 18 30C13.4 30 9.6 26 9.6 20.8C9.6 16.4 11.8 13 13.9 10.7C14.1 13.1 15.4 14.6 16.7 14.9C16.1 11.4 17 7.5 18 4.5Z'
                        : 'M18 7.5C20.3 11.5 24.5 15 24.5 20.8C24.5 25.2 21.6 28.8 18 28.8C14.4 28.8 11.5 25.2 11.5 20.8C11.5 17.2 13.2 14.3 14.8 12.4C14.9 14.4 16 15.6 17 15.8C16.5 13 17.2 9.8 18 7.5Z'
                  }
                  fill={`url(#outer-${uid})`}
                />

                {/* Luminous inner flame core */}
                <path
                  className="ritme-flame-inner motion-reduce:animate-none"
                  d={
                    cfg.size === 'large'
                      ? 'M18 11.5C20 15.2 23.2 17.8 23.2 22.2C23.2 25.6 20.9 28.4 18 28.4C15.1 28.4 12.8 25.6 12.8 22.2C12.8 19.3 14.3 17 15.7 15.5C15.9 17.3 16.9 18.3 17.6 18.5C17.2 16.2 17.6 13.6 18 11.5Z'
                      : 'M18 14C19.6 16.8 22 19 22 22.4C22 25.2 20.2 27.4 18 27.4C15.8 27.4 14 25.2 14 22.4C14 20.1 15.1 18.2 16.3 16.9C16.4 18.4 17.2 19.2 17.8 19.4C17.5 17.6 17.8 15.5 18 14Z'
                  }
                  fill={`url(#inner-${uid})`}
                />

                {/* White-hot heart */}
                <ellipse
                  cx="18"
                  cy="24.2"
                  rx={cfg.size === 'large' ? 2.6 : 1.9}
                  ry={cfg.size === 'large' ? 3.5 : 2.6}
                  fill={palette.core}
                  opacity="0.92"
                />
              </g>

              {/* Floating luminous sparks/embers */}
              {cfg.emberCount >= 1 && (
                <circle
                  cx="13"
                  cy="10"
                  r="1.15"
                  fill={palette.sparkB}
                  className="ritme-ember-a motion-reduce:animate-none"
                />
              )}
              {cfg.emberCount >= 2 && (
                <circle
                  cx="23.5"
                  cy="11"
                  r="1.2"
                  fill={palette.sparkA}
                  className="ritme-ember-b motion-reduce:animate-none"
                />
              )}
              {cfg.emberCount >= 3 && (
                <circle
                  cx="18"
                  cy="5"
                  r="1.1"
                  fill={palette.sparkB}
                  className="ritme-ember-c motion-reduce:animate-none"
                />
              )}
              {cfg.emberCount >= 4 && (
                <circle
                  cx="25.5"
                  cy="7.5"
                  r="1.05"
                  fill={palette.sparkA}
                  className="ritme-ember-a motion-reduce:animate-none"
                />
              )}
            </g>
          )}
        </svg>
      </span>

      {showLabel && (
        <span className="font-mono tabular-nums text-sm font-semibold text-[#2B2118] whitespace-nowrap">
          {days}
        </span>
      )}
    </span>
  );
}
