export interface LiquidSquish {
  scaleX: number;
  scaleY: number;
}

/**
 * Applies soft iOS-like rubber-band resistance when dragging outside [0, max].
 */
export function rubberBandValue(value: number, min: number, max: number, damping = 0.28): number {
  if (value < min) {
    return min - (min - value) * damping;
  }
  if (value > max) {
    return max + (value - max) * damping;
  }
  return value;
}

/**
 * Converts pointer clientX within a segmented track into a clamped/rubber-banded
 * fractional item index in [0, itemCount - 1].
 */
export function computeDragFraction(
  clientX: number,
  trackLeft: number,
  trackWidth: number,
  itemCount: number
): number {
  if (itemCount <= 1 || trackWidth <= 0) return 0;
  const padding = 4;
  const usableWidth = Math.max(1, trackWidth - padding * 2);
  const slotWidth = usableWidth / itemCount;
  // Center the dragged glass lens around the pointer
  const relativeX = clientX - trackLeft - padding - slotWidth / 2;
  const maxIndex = itemCount - 1;
  const rawIndex = relativeX / slotWidth;
  return rubberBandValue(rawIndex, -0.35, maxIndex + 0.35, 0.32);
}

/**
 * Computes subtle volume-preserving liquid stretch from horizontal pointer velocity.
 */
export function computeSquishScale(velocityPxPerSec: number): LiquidSquish {
  const absV = Math.abs(velocityPxPerSec);
  // Normalize velocity up to ~1800 px/s -> max +8% horizontal stretch
  const intensity = Math.min(1, absV / 1800);
  const scaleX = 1 + intensity * 0.085;
  const scaleY = 1 / Math.sqrt(scaleX);
  return {
    scaleX: Number(scaleX.toFixed(4)),
    scaleY: Number(scaleY.toFixed(4)),
  };
}

/**
 * Picks the snapped discrete index from current drag fraction and flick velocity.
 */
export function snapIndexFromDrag(
  fractionalIndex: number,
  velocityPxPerSec: number,
  itemCount: number
): number {
  if (itemCount <= 1) return 0;
  const maxIndex = itemCount - 1;
  // Flick boost in direction of motion
  const flickBias = Math.max(-0.42, Math.min(0.42, velocityPxPerSec / 1400));
  const biased = fractionalIndex + flickBias;
  return Math.max(0, Math.min(maxIndex, Math.round(biased)));
}

/**
 * Scroll-spy helper: picks the active section ID whose top edge has crossed
 * or is closest above the viewport focus offset.
 */
export function resolveActiveSectionByScroll<T extends string>(
  sections: Array<{ id: T; top: number }>,
  focusOffset = 180
): T | null {
  if (sections.length === 0) return null;
  let active = sections[0].id;
  for (const sec of sections) {
    if (sec.top <= focusOffset) {
      active = sec.id;
    }
  }
  return active;
}
