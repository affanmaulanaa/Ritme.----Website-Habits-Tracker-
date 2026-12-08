import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  motion,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from 'motion/react';
import {
  computeDragFraction,
  computeSquishScale,
  snapIndexFromDrag,
} from '../utils/liquidGlass';

export interface LiquidGlassOption<T extends string> {
  id: T;
  label: string;
  icon?: ComponentType<{ className?: string }>;
  badgeCount?: number;
}

interface LiquidGlassSliderProps<T extends string> {
  items: Array<LiquidGlassOption<T>>;
  value: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  variant?: 'dock' | 'segmented';
  className?: string;
}

export function LiquidGlassSlider<T extends string>({
  items,
  value,
  onChange,
  ariaLabel,
  variant = 'dock',
  className = '',
}: LiquidGlassSliderProps<T>) {
  const prefersReduced = useReducedMotion();
  const trackRef = useRef<HTMLDivElement>(null);

  const activeIndex = useMemo(() => {
    const idx = items.findIndex((item) => item.id === value);
    return idx >= 0 ? idx : 0;
  }, [items, value]);

  const [isDragging, setIsDragging] = useState(false);
  const [hoverDragIdx, setHoverDragIdx] = useState<number | null>(null);

  const dragStateRef = useRef<{
    pointerId: number | null;
    startX: number;
    lastX: number;
    lastTime: number;
    velocityX: number;
    hasMoved: boolean;
    latestFraction: number;
  }>({
    pointerId: null,
    startX: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    hasMoved: false,
    latestFraction: activeIndex,
  });

  // Suppress accidental click right after a drag gesture finishes
  const suppressClickUntilRef = useRef(0);

  const rawIndex = useMotionValue(activeIndex);
  const rawScaleX = useMotionValue(1);
  const rawScaleY = useMotionValue(1);
  const rawLift = useMotionValue(1);

  const springConfig = prefersReduced
    ? { stiffness: 1000, damping: 100, mass: 0.5 }
    : { stiffness: 420, damping: 32, mass: 0.78 };

  const smoothIndex = useSpring(rawIndex, springConfig);
  const smoothScaleX = useSpring(rawScaleX, {
    stiffness: 460,
    damping: 26,
    mass: 0.65,
  });
  const smoothScaleY = useSpring(rawScaleY, {
    stiffness: 460,
    damping: 26,
    mass: 0.65,
  });
  const smoothLift = useSpring(rawLift, {
    stiffness: 480,
    damping: 30,
  });

  // Sync lens when activeIndex changes from outside (scroll-spy or click)
  useEffect(() => {
    if (!isDragging) {
      rawIndex.set(activeIndex);
      rawScaleX.set(1);
      rawScaleY.set(1);
      rawLift.set(1);
    }
  }, [activeIndex, isDragging, rawIndex, rawLift, rawScaleX, rawScaleY]);

  const xPercent = useMotionTemplate`calc(${smoothIndex} * 100%)`;

  const handlePointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      const now = performance.now();
      dragStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        lastX: e.clientX,
        lastTime: now,
        velocityX: 0,
        hasMoved: false,
        latestFraction: activeIndex,
      };
    },
    [activeIndex]
  );

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const state = dragStateRef.current;
      if (state.pointerId !== e.pointerId) return;
      const track = trackRef.current;
      if (!track) return;

      const totalDx = e.clientX - state.startX;
      if (!state.hasMoved && Math.abs(totalDx) < 5) {
        return;
      }

      if (!state.hasMoved) {
        state.hasMoved = true;
        setIsDragging(true);
        rawLift.set(prefersReduced ? 1 : 1.055);
        try {
          track.setPointerCapture(e.pointerId);
        } catch {
          // Ignore pointer capture restriction in synthetic tests
        }
      }

      const now = performance.now();
      const dt = Math.max(8, now - state.lastTime);
      const instantVelocity = ((e.clientX - state.lastX) / dt) * 1000;
      state.velocityX = state.velocityX * 0.55 + instantVelocity * 0.45;
      state.lastX = e.clientX;
      state.lastTime = now;

      const rect = track.getBoundingClientRect();
      const fraction = computeDragFraction(
        e.clientX,
        rect.left,
        rect.width,
        items.length
      );
      state.latestFraction = fraction;

      rawIndex.set(fraction);
      if (!prefersReduced) {
        const squish = computeSquishScale(state.velocityX);
        rawScaleX.set(squish.scaleX);
        rawScaleY.set(squish.scaleY);
      }

      const nearest = Math.max(
        0,
        Math.min(items.length - 1, Math.round(fraction))
      );
      setHoverDragIdx(nearest);
    },
    [items.length, prefersReduced, rawIndex, rawLift, rawScaleX, rawScaleY]
  );

  const finishDrag = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const state = dragStateRef.current;
      if (state.pointerId !== e.pointerId) return;

      const wasDragged = state.hasMoved;
      const track = trackRef.current;
      if (track && wasDragged) {
        try {
          if (track.hasPointerCapture(e.pointerId)) {
            track.releasePointerCapture(e.pointerId);
          }
        } catch {
          // Ignore
        }
      }

      state.pointerId = null;
      state.hasMoved = false;
      setIsDragging(false);
      setHoverDragIdx(null);
      rawScaleX.set(1);
      rawScaleY.set(1);
      rawLift.set(1);

      if (wasDragged) {
        suppressClickUntilRef.current = performance.now() + 180;
        const snapped = snapIndexFromDrag(
          state.latestFraction,
          state.velocityX,
          items.length
        );
        rawIndex.set(snapped);
        const targetItem = items[snapped];
        if (targetItem) {
          onChange(targetItem.id);
        }
      }
    },
    [items, onChange, rawIndex, rawLift, rawScaleX, rawScaleY]
  );

  const handleSelectItem = useCallback(
    (id: T, idx: number) => {
      if (performance.now() < suppressClickUntilRef.current) return;
      if (!prefersReduced && idx !== activeIndex) {
        const dir = idx > activeIndex ? 1 : -1;
        rawScaleX.set(1.065);
        rawScaleY.set(0.955);
        rawLift.set(1.03);
        window.setTimeout(() => {
          rawScaleX.set(1);
          rawScaleY.set(1);
          rawLift.set(1);
        }, 120);
        void dir;
      }
      rawIndex.set(idx);
      onChange(id);
    },
    [activeIndex, onChange, prefersReduced, rawIndex, rawLift, rawScaleX, rawScaleY]
  );

  const handleKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        const next = (activeIndex + 1) % items.length;
        onChange(items[next].id);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const prev = (activeIndex - 1 + items.length) % items.length;
        onChange(items[prev].id);
      }
    },
    [activeIndex, items, onChange]
  );

  const isDock = variant === 'dock';
  const highlightedIdx = hoverDragIdx !== null ? hoverDragIdx : activeIndex;

  return (
    <div
      ref={trackRef}
      role="tablist"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onKeyDown={handleKeyDown}
      data-dragging={isDragging ? 'true' : 'false'}
      data-active-id={value}
      className={`relative select-none touch-none grid p-1 transition-shadow duration-200 ${
        isDock
          ? 'ritme-liquid-glass rounded-full cursor-grab active:cursor-grabbing'
          : 'ritme-liquid-glass-subtle rounded-full cursor-grab active:cursor-grabbing'
      } ${className}`}
      style={{
        gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
      }}
    >
      {/* Refractive Sliding Liquid Glass Lens */}
      <motion.div
        aria-hidden="true"
        data-testid={`liquid-lens-${variant}`}
        className={`pointer-events-none absolute top-1 bottom-1 left-1 rounded-full ritme-liquid-lens ${
          isDragging ? 'brightness-[1.03]' : ''
        }`}
        style={{
          width: `calc((100% - 8px) / ${items.length})`,
          x: xPercent,
          scaleX: smoothScaleX,
          scaleY: smoothScaleY,
          scale: smoothLift,
        }}
      >
        {/* Inner optical specular sheen */}
        <div
          className="absolute inset-x-2.5 top-[2px] h-[38%] rounded-full pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0) 100%)',
          }}
        />
      </motion.div>

      {items.map((item, idx) => {
        const Icon = item.icon;
        const isSelected = highlightedIdx === idx;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={value === item.id}
            onClick={() => handleSelectItem(item.id, idx)}
            className={`relative z-10 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#9C4D25] ${
              isDock
                ? 'px-4 sm:px-5 py-2.5 text-xs sm:text-[13px] font-semibold min-h-[42px]'
                : 'px-3.5 py-1.5 text-xs font-semibold min-h-[32px]'
            } ${
              isSelected
                ? 'text-[#9C4D25]'
                : 'text-[#6F5E4E] hover:text-[#2B2118]'
            }`}
          >
            {Icon && (
              <Icon
                className={`shrink-0 transition-colors duration-150 ${
                  isDock ? 'w-4 h-4' : 'w-3.5 h-3.5'
                } ${isSelected ? 'text-[#9C4D25]' : 'text-[#8C7A68]'}`}
              />
            )}
            <span>{item.label}</span>
            {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
              <span className="font-mono tabular-nums text-[11px] font-semibold text-[#9C4D25]">
                {item.badgeCount}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
