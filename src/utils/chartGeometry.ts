export interface Point2D {
  x: number;
  y: number;
}

/**
 * Generates ultra-smooth Fritsch-Carlson monotone cubic Hermite Bezier SVG paths
 * (line + area). Guarantees C1 continuity, zero kinks, zero overshoot outside [minY, baselineY],
 * and fluid iOS Health-style organic curves with sub-pixel precision.
 */
export function buildSmoothSplinePaths(
  points: Point2D[],
  baselineY: number,
  minY = 0
): { linePath: string; areaPath: string } {
  if (points.length === 0) {
    return { linePath: '', areaPath: '' };
  }

  if (points.length === 1) {
    const p = points[0];
    const linePath = `M ${p.x.toFixed(2)} ${p.y.toFixed(2)}`;
    const areaPath = `${linePath} L ${p.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;
    return { linePath, areaPath };
  }

  const clampY = (val: number) => Math.max(minY, Math.min(baselineY, val));
  const n = points.length;

  // Compute secant slopes between adjacent points
  const dx: number[] = [];
  const dy: number[] = [];
  const slopes: number[] = [];

  for (let i = 0; i < n - 1; i++) {
    const deltaX = Math.max(0.001, points[i + 1].x - points[i].x);
    const deltaY = points[i + 1].y - points[i].y;
    dx.push(deltaX);
    dy.push(deltaY);
    slopes.push(deltaY / deltaX);
  }

  // Compute smooth Fritsch-Carlson tangents (m_i)
  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    const mPrev = slopes[i - 1];
    const mNext = slopes[i];
    if (mPrev * mNext <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w1 + w2) / (w1 / mPrev + w2 / mNext);
    }
  }

  // Softly blend tangents for extra-flowing iOS feel while keeping strict monotonicity
  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slopes[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const alpha = tangents[i] / slopes[i];
      const beta = tangents[i + 1] / slopes[i];
      const norm = Math.hypot(alpha, beta);
      if (norm > 3) {
        const scale = 3 / norm;
        tangents[i] = scale * alpha * slopes[i];
        tangents[i + 1] = scale * beta * slopes[i];
      }
    }
  }

  let linePath = `M ${points[0].x.toFixed(2)} ${points[0].y.toFixed(2)}`;

  for (let i = 0; i < n - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    const segDx = dx[i] / 3;

    const cp1x = p1.x + segDx;
    const cp1y = clampY(p1.y + tangents[i] * segDx);
    const cp2x = p2.x - segDx;
    const cp2y = clampY(p2.y - tangents[i + 1] * segDx);

    linePath += ` C ${cp1x.toFixed(2)} ${cp1y.toFixed(2)}, ${cp2x.toFixed(2)} ${cp2y.toFixed(2)}, ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
  }

  const last = points[n - 1];
  const first = points[0];
  const areaPath = `${linePath} L ${last.x.toFixed(2)} ${baselineY.toFixed(2)} L ${first.x.toFixed(2)} ${baselineY.toFixed(2)} Z`;

  return { linePath, areaPath };
}

/**
 * Evaluates the exact Fritsch-Carlson monotone cubic Bezier spline at any normalized
 * horizontal fraction in [0, 1], keeping the draggable marker dot locked pixel-for-pixel
 * on the rendered curve anywhere across the chart.
 */
export function sampleSmoothSplineAtFraction(
  points: Point2D[],
  baselineY: number,
  minY: number,
  fraction: number
): { x: number; y: number } {
  const f = Math.max(0, Math.min(1, fraction));
  if (points.length === 0) return { x: 0, y: baselineY };
  if (points.length === 1) {
    return {
      x: points[0].x,
      y: Math.max(minY, Math.min(baselineY, points[0].y)),
    };
  }

  const clampY = (val: number) => Math.max(minY, Math.min(baselineY, val));
  const n = points.length;

  const dx: number[] = [];
  const slopes: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const deltaX = Math.max(0.001, points[i + 1].x - points[i].x);
    const deltaY = points[i + 1].y - points[i].y;
    dx.push(deltaX);
    slopes.push(deltaY / deltaX);
  }

  const tangents: number[] = new Array(n).fill(0);
  tangents[0] = slopes[0];
  tangents[n - 1] = slopes[n - 2];

  for (let i = 1; i < n - 1; i++) {
    const mPrev = slopes[i - 1];
    const mNext = slopes[i];
    if (mPrev * mNext <= 0) {
      tangents[i] = 0;
    } else {
      const w1 = 2 * dx[i] + dx[i - 1];
      const w2 = dx[i] + 2 * dx[i - 1];
      tangents[i] = (w1 + w2) / (w1 / mPrev + w2 / mNext);
    }
  }

  for (let i = 0; i < n - 1; i++) {
    if (Math.abs(slopes[i]) < 1e-6) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
    } else {
      const alpha = tangents[i] / slopes[i];
      const beta = tangents[i + 1] / slopes[i];
      const norm = Math.hypot(alpha, beta);
      if (norm > 3) {
        const scale = 3 / norm;
        tangents[i] = scale * alpha * slopes[i];
        tangents[i + 1] = scale * beta * slopes[i];
      }
    }
  }

  const startX = points[0].x;
  const endX = points[n - 1].x;
  const targetX = startX + f * (endX - startX);

  let seg = n - 2;
  for (let i = 0; i < n - 1; i++) {
    if (targetX <= points[i + 1].x || i === n - 2) {
      seg = i;
      break;
    }
  }

  const p1 = points[seg];
  const p2 = points[seg + 1];
  const segDx = dx[seg] / 3;
  const cp1x = p1.x + segDx;
  const cp1y = clampY(p1.y + tangents[seg] * segDx);
  const cp2x = p2.x - segDx;
  const cp2y = clampY(p2.y - tangents[seg + 1] * segDx);

  // Solve cubic Bezier X(t) = targetX via fast bisection (monotonic in X)
  let lo = 0;
  let hi = 1;
  let t = 0.5;
  for (let iter = 0; iter < 16; iter++) {
    t = 0.5 * (lo + hi);
    const mt = 1 - t;
    const xAtT =
      mt * mt * mt * p1.x +
      3 * mt * mt * t * cp1x +
      3 * mt * t * t * cp2x +
      t * t * t * p2.x;
    if (xAtT < targetX) {
      lo = t;
    } else {
      hi = t;
    }
  }

  const mt = 1 - t;
  const yAtT =
    mt * mt * mt * p1.y +
    3 * mt * mt * t * cp1y +
    3 * mt * t * t * cp2y +
    t * t * t * p2.y;

  return { x: targetX, y: clampY(yAtT) };
}

export function clientXToChartFraction(
  clientX: number,
  rectLeft: number,
  rectWidth: number,
  svgWidth: number,
  padLeft: number,
  padRight: number
): number {
  if (rectWidth <= 0) return 1;
  const svgX = ((clientX - rectLeft) / rectWidth) * svgWidth;
  const plotW = Math.max(1, svgWidth - padLeft - padRight);
  return Math.max(0, Math.min(1, (svgX - padLeft) / plotW));
}

export function fractionToNearestIndex(fraction: number, count: number): number {
  if (count <= 1) return 0;
  const f = Math.max(0, Math.min(1, fraction));
  return Math.max(0, Math.min(count - 1, Math.round(f * (count - 1))));
}

export function easeOutCubic(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 3);
}

export function easeOutQuint(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - clamped, 5);
}

/**
 * Linearly resamples a series to a new point count across [0..1]
 * so switching between Daily/Weekly/Monthly morphs fluidly across the full chart width.
 */
export function resampleRates(rates: number[], targetLength: number): number[] {
  if (targetLength <= 0) return [];
  if (rates.length === 0) return new Array(targetLength).fill(0);
  if (rates.length === targetLength) return [...rates];
  if (rates.length === 1) return new Array(targetLength).fill(rates[0]);
  if (targetLength === 1) return [rates[rates.length - 1]];

  const result: number[] = [];
  for (let i = 0; i < targetLength; i++) {
    const pos = (i / (targetLength - 1)) * (rates.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(rates.length - 1, lo + 1);
    const frac = pos - lo;
    result.push(rates[lo] + (rates[hi] - rates[lo]) * frac);
  }
  return result;
}

export function stepScalarSpring(
  value: number,
  velocity: number,
  target: number,
  dtSec: number,
  stiffness = 880,
  damping = 58
): { value: number; velocity: number; settled: boolean } {
  const dt = Math.max(0.001, Math.min(0.032, dtSec));
  const accel = (target - value) * stiffness - damping * velocity;
  const vNext = velocity + accel * dt;
  const xNext = value + vNext * dt;

  if (Math.abs(target - xNext) < 0.12 && Math.abs(vNext) < 0.8) {
    return { value: target, velocity: 0, settled: true };
  }
  return { value: xNext, velocity: vNext, settled: false };
}

/**
 * Advances continuous iOS-like spring physics for all chart rate points simultaneously.
 * Preserves momentum cleanly across rapid habit toggles with instant frame-0 response.
 */
export function stepSpringRates(
  current: number[],
  velocities: number[],
  targets: number[],
  dtSec: number,
  stiffness = 880,
  damping = 58
): { values: number[]; velocities: number[]; settled: boolean } {
  const n = targets.length;
  const nextValues: number[] = new Array(n);
  const nextVelocities: number[] = new Array(n);
  let allSettled = true;

  for (let i = 0; i < n; i++) {
    const curVal = i < current.length ? current[i] : targets[i];
    const curVel = i < velocities.length ? velocities[i] : 0;
    const step = stepScalarSpring(curVal, curVel, targets[i], dtSec, stiffness, damping);
    nextValues[i] = Math.max(0, Math.min(100, step.value));
    nextVelocities[i] = step.settled ? 0 : step.velocity;
    if (!step.settled) allSettled = false;
  }

  return {
    values: nextValues,
    velocities: nextVelocities,
    settled: allSettled,
  };
}

/**
 * Smoothly interpolates an array of rate values from previous values to target values
 * using a crisp cubic deceleration curve without trailing sluggishness.
 */
export function interpolateRates(
  fromRates: number[],
  toRates: number[],
  t: number
): number[] {
  const eased = easeOutCubic(t);
  return toRates.map((target, idx) => {
    const start =
      idx < fromRates.length
        ? fromRates[idx]
        : fromRates.length > 0
          ? fromRates[fromRates.length - 1]
          : 0;
    return start + (target - start) * eased;
  });
}
