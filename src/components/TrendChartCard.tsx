import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Award, Minus, Pin, RotateCcw, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import type { TrendPoint } from '../types/habit';
import {
  buildSmoothSplinePaths,
  clientXToChartFraction,
  fractionToNearestIndex,
  resampleRates,
  sampleSmoothSplineAtFraction,
  stepScalarSpring,
  stepSpringRates,
} from '../utils/chartGeometry';
import { formatPercentID } from '../utils/habitAnalytics';
import { LiquidGlassSlider } from './LiquidGlassSlider';

export type TrendGranularity = 'daily' | 'weekly' | 'monthly';

const LS_PINNED_FRACTION_KEY = 'ritme_chart_pinned_fraction_v1';

function loadSavedPinnedFraction(): number | null {
  try {
    const raw = localStorage.getItem(LS_PINNED_FRACTION_KEY);
    if (raw === null) return null;
    const parsed = Number(raw);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

interface TrendChartCardProps {
  dailySeries: TrendPoint[];
  weeklySeries: TrendPoint[];
  monthlySeries: TrendPoint[];
  granularity: TrendGranularity;
  onChangeGranularity: (g: TrendGranularity) => void;
}

export function TrendChartCard({
  dailySeries,
  weeklySeries,
  monthlySeries,
  granularity,
  onChangeGranularity,
}: TrendChartCardProps) {
  const svgRef = useRef<SVGSVGElement>(null);

  // Pinned marker fraction [0..1] (stays fixed anywhere user sets it)
  const [pinnedFraction, setPinnedFraction] = useState<number | null>(() =>
    loadSavedPinnedFraction()
  );
  const [hoverFraction, setHoverFraction] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const latestPinnedRef = useRef<number | null>(pinnedFraction);
  const svgTouchStartRef = useRef<{ x: number; y: number } | null>(null);

  const savePinnedFractionToStorage = useCallback((frac: number | null) => {
    try {
      if (frac === null) {
        localStorage.removeItem(LS_PINNED_FRACTION_KEY);
      } else {
        localStorage.setItem(LS_PINNED_FRACTION_KEY, frac.toFixed(4));
      }
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  const persistPinnedFraction = useCallback(
    (frac: number | null) => {
      latestPinnedRef.current = frac;
      setPinnedFraction(frac);
      savePinnedFractionToStorage(frac);
    },
    [savePinnedFractionToStorage]
  );

  const series =
    granularity === 'daily'
      ? dailySeries
      : granularity === 'weekly'
        ? weeklySeries
        : monthlySeries;

  const targetRates = useMemo(() => series.map((p) => p.rate), [series]);
  const targetRatesKey = targetRates.join(',');

  // Responsive zero-delay spring physics for chart curve (instant kickoff frame + ~210ms smooth settle)
  const [displayRates, setDisplayRates] = useState<number[]>(targetRates);
  const springValuesRef = useRef<number[]>(targetRates);
  const springVelocitiesRef = useRef<number[]>(new Array(targetRates.length).fill(0));
  const targetsRef = useRef<number[]>(targetRates);
  const rafIdRef = useRef<number>(0);
  const lastFrameTimeRef = useRef<number>(0);

  targetsRef.current = targetRates;

  useEffect(() => {
    const nextTargets = targetsRef.current;
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      if (rafIdRef.current) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
      springValuesRef.current = [...nextTargets];
      springVelocitiesRef.current = new Array(nextTargets.length).fill(0);
      setDisplayRates(nextTargets);
      return;
    }

    if (springValuesRef.current.length !== nextTargets.length) {
      springValuesRef.current = resampleRates(
        springValuesRef.current,
        nextTargets.length
      );
      springVelocitiesRef.current = resampleRates(
        springVelocitiesRef.current,
        nextTargets.length
      );
    }

    const alreadyAtRest =
      springValuesRef.current.every(
        (v, idx) => Math.abs(v - nextTargets[idx]) < 0.03
      ) &&
      springVelocitiesRef.current.every((vel) => Math.abs(vel) < 0.08);

    if (alreadyAtRest) {
      springValuesRef.current = [...nextTargets];
      springVelocitiesRef.current = new Array(nextTargets.length).fill(0);
      setDisplayRates(nextTargets);
      return;
    }

    // Immediate kickoff step on frame 0 so checkbox toggles reflect with 0ms delay
    const kickoff = stepSpringRates(
      springValuesRef.current,
      springVelocitiesRef.current,
      nextTargets,
      1 / 60,
      880,
      58
    );
    springValuesRef.current = kickoff.values;
    springVelocitiesRef.current = kickoff.velocities;
    setDisplayRates(kickoff.values);

    if (kickoff.settled) {
      if (rafIdRef.current) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
      return;
    }

    if (rafIdRef.current) return;

    lastFrameTimeRef.current = performance.now();

    const tick = (now: number) => {
      const dtSec = (now - lastFrameTimeRef.current) / 1000;
      lastFrameTimeRef.current = now;

      const step = stepSpringRates(
        springValuesRef.current,
        springVelocitiesRef.current,
        targetsRef.current,
        dtSec,
        880,
        58
      );

      springValuesRef.current = step.values;
      springVelocitiesRef.current = step.velocities;
      setDisplayRates(step.values);

      if (!step.settled) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        rafIdRef.current = 0;
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [targetRatesKey]);

  useEffect(() => {
    return () => {
      if (rafIdRef.current) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
    };
  }, []);

  // Target horizontal fraction for the red marker dot:
  // If pinned (or dragging), stay pinned there; otherwise follow hover or rest at latest (1).
  const targetFraction =
    pinnedFraction !== null
      ? pinnedFraction
      : hoverFraction !== null
        ? hoverFraction
        : 1;

  const [displayFraction, setDisplayFraction] = useState<number>(targetFraction);
  const fracValRef = useRef<number>(targetFraction);
  const fracVelRef = useRef<number>(0);
  const fracTargetRef = useRef<number>(targetFraction);
  const fracRafRef = useRef<number>(0);
  const fracLastTimeRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);

  fracTargetRef.current = targetFraction;
  isDraggingRef.current = isDragging;

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    // During active pointer drag or reduced motion, snap 1:1 with zero lag
    if (isDraggingRef.current || prefersReduced) {
      if (fracRafRef.current) {
        window.cancelAnimationFrame(fracRafRef.current);
        fracRafRef.current = 0;
      }
      fracValRef.current = targetFraction;
      fracVelRef.current = 0;
      setDisplayFraction(targetFraction);
      return;
    }

    if (Math.abs(fracValRef.current - targetFraction) < 0.0008) {
      fracValRef.current = targetFraction;
      fracVelRef.current = 0;
      setDisplayFraction(targetFraction);
      return;
    }

    if (fracRafRef.current) return;
    fracLastTimeRef.current = performance.now();

    const stepFrac = (now: number) => {
      const dtSec = (now - fracLastTimeRef.current) / 1000;
      fracLastTimeRef.current = now;

      // Normalized to [0..100] scale for consistent spring settle threshold
      const next = stepScalarSpring(
        fracValRef.current * 100,
        fracVelRef.current * 100,
        fracTargetRef.current * 100,
        dtSec,
        520,
        42
      );

      const nextFrac = Math.max(0, Math.min(1, next.value / 100));
      fracValRef.current = nextFrac;
      fracVelRef.current = next.settled ? 0 : next.velocity / 100;
      setDisplayFraction(nextFrac);

      if (!next.settled) {
        fracRafRef.current = window.requestAnimationFrame(stepFrac);
      } else {
        fracRafRef.current = 0;
      }
    };

    fracRafRef.current = window.requestAnimationFrame(stepFrac);
  }, [targetFraction, isDragging]);

  useEffect(() => {
    return () => {
      if (fracRafRef.current) {
        window.cancelAnimationFrame(fracRafRef.current);
        fracRafRef.current = 0;
      }
    };
  }, []);

  const latest = series[series.length - 1];
  const previous = series.length > 1 ? series[series.length - 2] : latest;
  const periodDelta = latest && previous ? latest.rate - previous.rate : 0;
  const averageRate =
    series.length > 0
      ? series.reduce((acc, p) => acc + p.rate, 0) / series.length
      : 0;
  const peakRate =
    series.length > 0 ? Math.max(...series.map((p) => p.rate)) : 0;
  const productivePeriods = series.filter((p) => p.rate > 0).length;
  const displayAvg =
    displayRates.length > 0
      ? displayRates.reduce((acc, r) => acc + r, 0) / displayRates.length
      : averageRate;

  // SVG chart dimensions
  const width = 1040;
  const height = 258;
  const padLeft = 46;
  const padRight = 38;
  const padTop = 30;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const baselineY = padTop + plotH;

  const coords = series.map((pt, idx) => {
    const x =
      series.length <= 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (series.length - 1)) * plotW;
    const rateVal = idx < displayRates.length ? displayRates[idx] : pt.rate;
    const clamped = Math.max(0, Math.min(100, rateVal));
    const y = padTop + plotH - (clamped / 100) * plotH;
    return { x, y, rateVal: clamped, pt, idx };
  });

  const { linePath, areaPath } = buildSmoothSplinePaths(
    coords.map(({ x, y }) => ({ x, y })),
    baselineY,
    padTop
  );

  const avgY =
    padTop + plotH - (Math.max(0, Math.min(100, displayAvg)) / 100) * plotH;
  const target75Y = padTop + plotH - 0.75 * plotH;
  const latestIdx = coords.length - 1;

  // Evaluate exact red dot coordinates on the live animated spline curve
  const splineSample = sampleSmoothSplineAtFraction(
    coords.map(({ x, y }) => ({ x, y })),
    baselineY,
    padTop,
    displayFraction
  );
  const nearestIdx = fractionToNearestIndex(displayFraction, coords.length);
  const nearestCoord = coords[nearestIdx] ?? coords[coords.length - 1];
  const sampleRateVal = Math.max(
    0,
    Math.min(100, ((baselineY - splineSample.y) / plotH) * 100)
  );

  // Also compute target spline reading for header readout
  const targetCoords = series.map((pt, idx) => {
    const x =
      series.length <= 1
        ? padLeft + plotW / 2
        : padLeft + (idx / (series.length - 1)) * plotW;
    const clamped = Math.max(0, Math.min(100, pt.rate));
    const y = padTop + plotH - (clamped / 100) * plotH;
    return { x, y };
  });
  const targetSample = sampleSmoothSplineAtFraction(
    targetCoords,
    baselineY,
    padTop,
    targetFraction
  );
  const targetSampleRate = Math.max(
    0,
    Math.min(100, ((baselineY - targetSample.y) / plotH) * 100)
  );
  const targetNearestIdx = fractionToNearestIndex(targetFraction, series.length);
  const targetPoint = series[targetNearestIdx] ?? latest;

  // Clamp floating SVG callout cleanly inside chart area (dynamic width for longer labels like "Minggu Ini")
  const calloutLabel = nearestCoord
    ? `${nearestCoord.pt.label} · ${formatPercentID(sampleRateVal)}`
    : '';
  const calloutW = Math.max(
    pinnedFraction !== null ? 142 : 128,
    Math.ceil(calloutLabel.length * 6.8 + (pinnedFraction !== null ? 34 : 22))
  );
  const calloutH = 26;
  const calloutX = Math.max(
    padLeft + 4,
    Math.min(width - padRight - calloutW - 4, splineSample.x - calloutW / 2)
  );
  const calloutY = Math.max(4, splineSample.y - calloutH - 14);

  const getFractionFromClientX = useCallback((clientX: number) => {
    const svg = svgRef.current;
    if (!svg) return 1;
    const rect = svg.getBoundingClientRect();
    return clientXToChartFraction(
      clientX,
      rect.left,
      rect.width,
      width,
      padLeft,
      padRight
    );
  }, []);

  // Dragging handler: slides the red dot instantaneously and persists once at release point
  const handleStartDrag = useCallback(
    (clientX: number) => {
      const frac = getFractionFromClientX(clientX);
      isDraggingRef.current = true;
      setIsDragging(true);
      fracValRef.current = frac;
      fracVelRef.current = 0;
      latestPinnedRef.current = frac;
      setDisplayFraction(frac);
      setPinnedFraction(frac);
    },
    [getFractionFromClientX]
  );

  useEffect(() => {
    if (!isDragging) return;

    const onWindowPointerMove = (e: PointerEvent) => {
      const frac = getFractionFromClientX(e.clientX);
      fracValRef.current = frac;
      fracVelRef.current = 0;
      latestPinnedRef.current = frac;
      setDisplayFraction(frac);
      setPinnedFraction(frac);
    };

    const onWindowPointerEnd = () => {
      isDraggingRef.current = false;
      setIsDragging(false);
      savePinnedFractionToStorage(latestPinnedRef.current);
    };

    window.addEventListener('pointermove', onWindowPointerMove);
    window.addEventListener('pointerup', onWindowPointerEnd);
    window.addEventListener('pointercancel', onWindowPointerEnd);

    return () => {
      window.removeEventListener('pointermove', onWindowPointerMove);
      window.removeEventListener('pointerup', onWindowPointerEnd);
      window.removeEventListener('pointercancel', onWindowPointerEnd);
    };
  }, [getFractionFromClientX, isDragging, savePinnedFractionToStorage]);

  const handleSvgPointerMove = (clientX: number) => {
    if (isDraggingRef.current || pinnedFraction !== null) return;
    setHoverFraction(getFractionFromClientX(clientX));
  };

  const handleMarkerKeyDown = (e: React.KeyboardEvent) => {
    const step = 0.02;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      persistPinnedFraction(Math.max(0, (pinnedFraction ?? displayFraction) - step));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      persistPinnedFraction(Math.min(1, (pinnedFraction ?? displayFraction) + step));
    } else if (e.key === 'Home') {
      e.preventDefault();
      persistPinnedFraction(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      persistPinnedFraction(1);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      persistPinnedFraction(null);
      setHoverFraction(null);
    }
  };

  return (
    <section
      aria-label="Grafik Tren Kenaikan dan Penurunan Produktivitas"
      className="ritme-liquid-glass-subtle rounded-[24px] p-4 sm:p-6 lg:p-7"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-[19px] sm:text-[21px] font-bold tracking-tight text-[#2B2118]">
              Tren Produktivitas
            </h2>
            <span
              className={`inline-flex items-center gap-1 text-xs font-mono font-semibold tabular-nums ${
                periodDelta > 0
                  ? 'text-[#2F855A]'
                  : periodDelta < 0
                    ? 'text-[#D13B3B]'
                    : 'text-[#8C7A68]'
              }`}
            >
              {periodDelta > 0 ? (
                <TrendingUp className="w-3.5 h-3.5" />
              ) : periodDelta < 0 ? (
                <TrendingDown className="w-3.5 h-3.5" />
              ) : (
                <Minus className="w-3.5 h-3.5" />
              )}
              <span>
                {periodDelta > 0
                  ? `Naik ${formatPercentID(periodDelta, true)}`
                  : periodDelta < 0
                    ? `Turun ${formatPercentID(periodDelta)}`
                    : `Stabil ${formatPercentID(0)}`}
              </span>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#6F5E4E]">
            <span>
              Rata-rata:{' '}
              <span className="font-mono tabular-nums font-semibold text-[#2B2118]">
                {formatPercentID(averageRate)}
              </span>
            </span>
            <span aria-hidden="true" className="text-[#C7B6A0]">·</span>
            <span className="inline-flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-[#9C4D25]" />
              Puncak:{' '}
              <span className="font-mono tabular-nums font-semibold text-[#2B2118]">
                {formatPercentID(peakRate)}
              </span>
            </span>
            <span aria-hidden="true" className="text-[#C7B6A0]">·</span>
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#2F855A]" />
              Aktif:{' '}
              <span className="font-mono tabular-nums font-semibold text-[#2B2118]">
                {productivePeriods}/{series.length}
              </span>
            </span>
          </div>
        </div>

        <LiquidGlassSlider
          variant="segmented"
          ariaLabel="Rentang grafik tren"
          value={granularity}
          onChange={(id) => {
            setHoverFraction(null);
            onChangeGranularity(id);
          }}
          items={[
            { id: 'daily', label: 'Harian' },
            { id: 'weekly', label: 'Mingguan' },
            { id: 'monthly', label: 'Bulanan' },
          ]}
          className="self-start sm:self-auto shrink-0"
        />
      </div>

      {/* Active / Pinned Point Scrubber Bar */}
      {targetPoint && (
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-2 border-b border-[#4A3422]/[0.08] text-xs">
          <div className="flex flex-wrap items-center gap-2 text-[#6F5E4E]">
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#D13B3B] shrink-0" aria-hidden="true" />
            <span className="font-semibold text-[#2B2118]">
              {targetPoint.sublabel}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {targetPoint.completed}/{targetPoint.target} kebiasaan selesai
            </span>
            {pinnedFraction !== null && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#D13B3B]/10 text-[#B92B2B] font-medium text-[11px]">
                <Pin className="w-3 h-3" />
                <span>Ditetapkan</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 font-mono tabular-nums">
            <span className="text-[#D13B3B] font-semibold">
              {formatPercentID(targetSampleRate)}
            </span>
            <span
              className={
                targetPoint.delta > 0
                  ? 'text-[#2F855A] font-medium'
                  : targetPoint.delta < 0
                    ? 'text-[#D13B3B] font-medium'
                    : 'text-[#8C7A68]'
              }
            >
              {targetPoint.delta > 0
                ? `Naik ${formatPercentID(targetPoint.delta, true)}`
                : targetPoint.delta < 0
                  ? `Turun ${formatPercentID(targetPoint.delta)}`
                  : `${formatPercentID(0)} perubahan`}
            </span>
            {pinnedFraction !== null && (
              <button
                type="button"
                aria-label="Reset titik grafik ke posisi terkini"
                onClick={() => {
                  persistPinnedFraction(null);
                  setHoverFraction(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full font-sans text-[11px] font-semibold bg-[#4A3422]/[0.07] text-[#4A3B2D] hover:bg-[#D13B3B]/12 hover:text-[#B92B2B] transition-colors"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Titik</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Expressive Multi-Layer SVG Spline + Draggable/Pinnable Crimson Marker Dot */}
      <div className="w-full overflow-hidden">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          className={`w-full h-[210px] sm:h-[256px] lg:h-[296px] select-none overflow-visible touch-pan-y ${
            isDragging ? 'cursor-grabbing' : 'cursor-pointer'
          }`}
          role="img"
          aria-label="Grafik garis tren pencapaian kebiasaan. Klik atau geser titik merah untuk menetapkan posisi."
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse') {
              if (e.button !== 0) return;
              e.preventDefault();
              handleStartDrag(e.clientX);
              return;
            }
            svgTouchStartRef.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={(e) => {
            if (e.pointerType === 'mouse' || isDraggingRef.current) return;
            const start = svgTouchStartRef.current;
            svgTouchStartRef.current = null;
            if (!start) return;
            if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < 10) {
              const frac = getFractionFromClientX(e.clientX);
              fracValRef.current = frac;
              fracVelRef.current = 0;
              setDisplayFraction(frac);
              persistPinnedFraction(frac);
            }
          }}
          onPointerCancel={() => {
            svgTouchStartRef.current = null;
          }}
          onPointerMove={(e) => handleSvgPointerMove(e.clientX)}
          onPointerLeave={() => {
            if (!isDraggingRef.current && pinnedFraction === null) {
              setHoverFraction(null);
            }
          }}
          onDoubleClick={() => {
            persistPinnedFraction(null);
            setHoverFraction(null);
          }}
        >
          <defs>
            <linearGradient id="ritmeTrendStroke" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#7C3616" />
              <stop offset="55%" stopColor="#B4532A" />
              <stop offset="100%" stopColor="#2F855A" />
            </linearGradient>
            <linearGradient id="ritmeTrendArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9C4D25" stopOpacity="0.28" />
              <stop offset="55%" stopColor="#C47129" stopOpacity="0.10" />
              <stop offset="100%" stopColor="#9C4D25" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="ritmeBarColumn" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#9C4D25" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#9C4D25" stopOpacity="0.02" />
            </linearGradient>
            <linearGradient id="ritmeBarColumnActive" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D13B3B" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#D13B3B" stopOpacity="0.03" />
            </linearGradient>
            <filter id="ritmeLineGlow" x="-8%" y="-20%" width="116%" height="145%">
              <feDropShadow dx="0" dy="4" stdDeviation="4" floodColor="#9C4D25" floodOpacity="0.24" />
            </filter>
          </defs>

          {/* Top Consistency Target Zone (75%+) */}
          <rect
            x={padLeft}
            y={padTop}
            width={plotW}
            height={target75Y - padTop}
            rx="8"
            fill="rgba(47, 133, 90, 0.055)"
          />
          <text
            x={padLeft + 10}
            y={padTop + 14}
            textAnchor="start"
            className="fill-[#2F855A] opacity-75 text-[9.5px] font-mono font-semibold"
          >
            Zona Konsisten 75%+
          </text>

          {/* Horizontal Gridlines */}
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = padTop + plotH - (tick / 100) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="rgba(74, 52, 34, 0.1)"
                  strokeDasharray={tick === 0 ? undefined : '3 4'}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 10}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[#8C7A68] text-[10px] font-mono tabular-nums"
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {/* Subtle Ambient Vertical Rhythm Columns under each data point */}
          {coords.map(({ x, y, rateVal, pt, idx }) => {
            if (rateVal <= 0.5) return null;
            const isActive = nearestIdx === idx;
            const colW = granularity === 'daily' ? 18 : granularity === 'weekly' ? 28 : 34;
            const colH = Math.max(4, baselineY - y);
            return (
              <rect
                key={`col-${pt.key}`}
                x={x - colW / 2}
                y={y}
                width={colW}
                height={colH}
                rx="6"
                fill={isActive ? 'url(#ritmeBarColumnActive)' : 'url(#ritmeBarColumn)'}
              />
            );
          })}

          {/* Baseline Average Dashed Line */}
          <line
            x1={padLeft}
            y1={avgY}
            x2={width - padRight}
            y2={avgY}
            stroke="#9C4D25"
            strokeOpacity="0.35"
            strokeWidth="1"
            strokeDasharray="4 4"
          />

          {/* Soft Translucent Area Fill */}
          {areaPath && <path d={areaPath} fill="url(#ritmeTrendArea)" />}

          {/* Primary Smooth Spline with Soft Warm Elevation Glow */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="url(#ritmeTrendStroke)"
              strokeWidth="3.25"
              strokeLinecap="round"
              strokeLinejoin="round"
              filter="url(#ritmeLineGlow)"
            />
          )}

          {/* Gliding Scrubber Vertical Guide */}
          {nearestCoord && (
            <line
              x1={splineSample.x}
              y1={padTop}
              x2={splineSample.x}
              y2={baselineY}
              stroke="#D13B3B"
              strokeOpacity={pinnedFraction !== null ? '0.42' : '0.28'}
              strokeWidth={pinnedFraction !== null ? '1.5' : '1.25'}
              strokeDasharray={pinnedFraction !== null ? undefined : '4 3'}
            />
          )}

          {/* X-axis Labels, Live Beacon Pulse & Data Nodes */}
          {coords.map(({ x, y, pt, idx }) => {
            const isActive = nearestIdx === idx;
            const isLatest = idx === latestIdx;
            const nodeColor =
              pt.delta < 0 ? '#D13B3B' : pt.delta > 0 ? '#2F855A' : '#9C4D25';
            return (
              <g key={pt.key}>
                {(granularity !== 'daily' || idx % 2 === 0 || idx === coords.length - 1) && (
                  <text
                    x={x}
                    y={height - 10}
                    textAnchor="middle"
                    className={`text-[10px] font-mono ${
                      isActive ? 'fill-[#D13B3B] font-semibold' : 'fill-[#8C7A68]'
                    }`}
                  >
                    {pt.label}
                  </text>
                )}

                {isLatest && pt.rate > 0 && (
                  <circle
                    cx={x}
                    cy={y}
                    r={8}
                    fill="none"
                    stroke={nodeColor}
                    strokeWidth="2"
                    className="ritme-chart-beacon motion-reduce:animate-none"
                  />
                )}

                <circle
                  cx={x}
                  cy={y}
                  r={3.2}
                  fill="#FFFBF4"
                  stroke={nodeColor}
                  strokeWidth={2}
                />
              </g>
            );
          })}

          {/* Draggable & Pinnable Crimson Red Marker Dot + Callout */}
          {nearestCoord && (
            <g
              role="slider"
              tabIndex={0}
              aria-label="Titik merah grafik tren yang bisa digeser dan ditetapkan di mana pun"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(sampleRateVal * 10) / 10}
              aria-valuetext={`${nearestCoord.pt.label} ${formatPercentID(sampleRateVal)}${
                pinnedFraction !== null ? ', ditetapkan' : ''
              }`}
              onPointerDown={(e) => {
                if (e.button !== 0 && e.pointerType === 'mouse') return;
                e.stopPropagation();
                e.preventDefault();
                handleStartDrag(e.clientX);
              }}
              onKeyDown={handleMarkerKeyDown}
              className={`touch-none focus:outline-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              {/* Generous invisible hit area for easy touch & mouse grabbing */}
              <circle
                cx={splineSample.x}
                cy={splineSample.y}
                r={26}
                fill="transparent"
              />
              <circle
                cx={splineSample.x}
                cy={splineSample.y}
                r={isDragging ? 15 : 12.5}
                fill="#D13B3B"
                fillOpacity={isDragging ? '0.24' : '0.16'}
                className="pointer-events-none transition-[r] duration-150"
              />
              {pinnedFraction !== null && (
                <circle
                  cx={splineSample.x}
                  cy={splineSample.y}
                  r={9.5}
                  fill="none"
                  stroke="#D13B3B"
                  strokeOpacity="0.45"
                  strokeWidth={1.5}
                  className="pointer-events-none"
                />
              )}
              <circle
                cx={splineSample.x}
                cy={splineSample.y}
                r={isDragging ? 7.2 : 6.2}
                fill="#D13B3B"
                stroke="#FFFBF4"
                strokeWidth={2.5}
                className="pointer-events-none"
              />
              <g
                transform={`translate(${calloutX.toFixed(2)}, ${calloutY.toFixed(2)})`}
                className="pointer-events-none"
              >
                <rect
                  x="0"
                  y="0"
                  width={calloutW}
                  height={calloutH}
                  rx="13"
                  fill="#2B2118"
                  fillOpacity="0.94"
                />
                {pinnedFraction !== null && (
                  <circle
                    cx={14}
                    cy={calloutH / 2}
                    r={3.5}
                    fill="#EF4444"
                  />
                )}
                <text
                  x={pinnedFraction !== null ? calloutW / 2 + 5 : calloutW / 2}
                  y={16.5}
                  textAnchor="middle"
                  className="fill-[#FAF4EA] text-[10.5px] font-mono font-semibold tabular-nums"
                >
                  {calloutLabel}
                </text>
              </g>
            </g>
          )}
        </svg>
      </div>
    </section>
  );
}
