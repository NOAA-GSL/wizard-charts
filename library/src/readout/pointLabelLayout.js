import { defaultOptions } from '../utilities/defaultOptions.js';
import { clamp } from '../utilities/readoutHelpers.js';

const defaults = defaultOptions.readout.pointLabels;
const EPSILON = 1e-6;

function getPointLabelPriority(role) {
  return role === 'whiskers' ? 0 : role === 'bounds' ? 1 : 2;
}

function byPriority(a, b) {
  return (
    getPointLabelPriority(b.role) - getPointLabelPriority(a.role) ||
    a.seriesIndex - b.seriesIndex ||
    a.order - b.order
  );
}

function anchorKey({ axisKey, sampleX, xPixel }) {
  const x = sampleX instanceof Date ? sampleX.getTime() : sampleX;
  return JSON.stringify([axisKey, x, xPixel]);
}

function getSide(x, width, offset, bounds) {
  if (x + offset + width <= bounds.right) return 'right';
  if (x - offset - width >= bounds.left) return 'left';
  return null;
}

function preferredBoxes(labels, bounds, offset, maxDrift) {
  const widths = new Map();
  for (const label of labels) {
    const key = anchorKey(label);
    widths.set(key, Math.max(widths.get(key) ?? 0, label.width));
  }

  return labels.flatMap((label) => {
    const { width, height, xPixel, yPixel } = label;
    const group = anchorKey(label);
    const side =
      getSide(xPixel, widths.get(group), offset, bounds) ??
      getSide(xPixel, width, offset, bounds);
    if (!side) return [];

    const left = side === 'right' ? xPixel + offset : xPixel - offset - width;
    const top = clamp(yPixel - height / 2, bounds.top, bounds.bottom - height);
    return [
      {
        ...label,
        column: `${group}:${side}`,
        preferredTop: top,
        minTop: Math.max(bounds.top, top - maxDrift),
        maxTop: Math.min(bounds.bottom - height, top + maxDrift),
        box: { left, right: left + width, top, bottom: top + height },
      },
    ];
  });
}

function moveVertically(label, top) {
  return {
    ...label,
    box: { ...label.box, top, bottom: top + label.height },
  };
}

function packColumn(labels, minGap, allowOverlap) {
  if (labels.length < 2) return [labels];
  const ordered = [...labels].sort(
    (a, b) => a.yPixel - b.yPixel || byPriority(a, b),
  );
  let distance = 0;
  const slots = ordered.map((label, index) => {
    const half = label.height / 2;
    if (index > 0) distance += ordered[index - 1].height / 2 + half + minGap;
    return {
      label,
      distance,
      min: label.minTop + half,
      max: label.maxTop + half,
      center: label.preferredTop + half,
    };
  });

  // Every earlier center needs room for the requested gaps before this one.
  // For Nudge, use the largest fraction of the center spacing that fits.
  let spacing = 1;
  for (const [index, slot] of slots.entries()) {
    for (let previous = 0; previous < index; previous++) {
      const first = slots[previous];
      spacing = Math.min(
        spacing,
        (slot.max - first.min) / (slot.distance - first.distance),
      );
    }
  }
  if (spacing < 0 || (!allowOverlap && spacing < 1 - EPSILON))
    return ordered.map((label) => [label]);

  // Subtract the required spacing so that crowded neighbors can be pooled
  // into one block. Midpoint placement shares the displacement at both ends.
  const blocks = [];
  for (const [index, slot] of slots.entries()) {
    const offset = slot.distance * spacing;
    const preferred = slot.center - offset;
    const block = {
      start: index,
      end: index,
      min: slot.min - offset,
      max: slot.max - offset,
      minPreferred: preferred,
      maxPreferred: preferred,
      position: preferred,
    };
    while (blocks.length && blocks.at(-1).position > block.position) {
      const previous = blocks.pop();
      block.start = previous.start;
      block.min = Math.max(previous.min, block.min);
      block.max = Math.min(previous.max, block.max);
      block.minPreferred = Math.min(previous.minPreferred, block.minPreferred);
      block.maxPreferred = Math.max(previous.maxPreferred, block.maxPreferred);
      block.position = clamp(
        (block.minPreferred + block.maxPreferred) / 2,
        block.min,
        block.max,
      );
    }
    blocks.push(block);
  }

  return blocks.map(({ start, end, position }) =>
    slots
      .slice(start, end + 1)
      .map(({ label, distance }) =>
        moveVertically(
          label,
          clamp(
            position + distance * spacing - label.height / 2,
            label.minTop,
            label.maxTop,
          ),
        ),
      ),
  );
}

function bestShift(run, obstacles, minGap, min, max, preferred = 0) {
  const pairs = run.flatMap(({ box }) =>
    obstacles.flatMap(({ box: other }) => {
      const width =
        Math.min(box.right, other.right) - Math.max(box.left, other.left);
      return width > 0 ? [{ box, other, width }] : [];
    }),
  );
  const overlapAt = (shift) =>
    pairs.reduce((area, { box, other, width }) => {
      const height =
        Math.min(box.bottom + shift, other.bottom) -
        Math.max(box.top + shift, other.top) +
        minGap;
      return height > EPSILON ? area + width * height : area;
    }, 0);

  const current = clamp(0, min, max);
  let best = { shift: current, overlap: overlapAt(current) };
  if (best.overlap === 0) return best;

  const candidates = new Set([min, max, clamp(preferred, min, max)]);
  for (const { box, other } of pairs) {
    candidates.add(clamp(other.top - minGap - box.bottom, min, max));
    candidates.add(clamp(other.bottom + minGap - box.top, min, max));
  }
  for (const shift of candidates) {
    const overlap = overlapAt(shift);
    if (
      overlap < best.overlap ||
      (overlap === best.overlap &&
        Math.abs(shift - preferred) < Math.abs(best.shift - preferred))
    ) {
      best = { shift, overlap };
    }
  }
  return best;
}

function nudgeRuns(columns, minGap) {
  const runs = columns.flatMap((column) =>
    column.map((labels, index) => ({
      labels,
      previous: column[index - 1],
      next: column[index + 1],
    })),
  );
  // Give individual labels a chance to move before shifting a whole run.
  runs.sort((a, b) => a.labels.length - b.labels.length);
  for (const run of runs) {
    const { labels, previous, next } = run;
    let min = Math.max(...labels.map((label) => label.minTop - label.box.top));
    let max = Math.min(...labels.map((label) => label.maxTop - label.box.top));
    if (previous)
      min = Math.max(
        min,
        Math.min(0, previous.at(-1).box.bottom + minGap - labels[0].box.top),
      );
    if (next)
      max = Math.min(
        max,
        Math.max(0, next[0].box.top - minGap - labels.at(-1).box.bottom),
      );
    if (min === max) continue;

    const obstacles = runs.flatMap((other) =>
      other === run ? [] : other.labels,
    );
    const { shift } = bestShift(labels, obstacles, minGap, min, max);
    if (shift !== 0)
      labels.forEach((label, index) => {
        labels[index] = moveVertically(label, label.box.top + shift);
      });
  }
  return runs.flatMap(({ labels }) => labels);
}

function omitCollisions(labels, minGap) {
  const placed = [];
  for (const label of labels.sort(byPriority)) {
    const { box, column, yPixel } = label;
    let min = label.minTop - box.top;
    let max = label.maxTop - box.top;
    for (const other of placed) {
      if (column !== other.column) continue;
      const delta =
        other.box.top + other.height / 2 - (box.top + label.height / 2);
      if (other.yPixel < yPixel) min = Math.max(min, delta);
      if (other.yPixel > yPixel) max = Math.min(max, delta);
    }
    if (min > max) continue;

    const { shift, overlap } = bestShift(
      [label],
      placed,
      minGap,
      min,
      max,
      label.preferredTop - box.top,
    );
    if (overlap === 0) placed.push(moveVertically(label, box.top + shift));
  }
  return placed;
}

export function layoutPointLabels(
  labels,
  bounds,
  { offset = 8, collisionFallback, minGap, maxDrift } = {},
) {
  const fitting = labels.filter(
    ({ width, height }) =>
      width > 0 &&
      width <= bounds.right - bounds.left &&
      height > 0 &&
      height <= bounds.bottom - bounds.top,
  );
  const gap = Number.isFinite(minGap) ? Math.max(0, minGap) : defaults.minGap;
  const drift = Number.isFinite(maxDrift)
    ? Math.max(0, maxDrift)
    : defaults.maxDrift;
  const preferred = preferredBoxes(fitting, bounds, offset, drift).sort(
    byPriority,
  );
  if (collisionFallback === 'overlap') return preferred.reverse();

  const columns = new Map();
  for (const label of preferred) {
    const column = columns.get(label.column);
    if (column) column.push(label);
    else columns.set(label.column, [label]);
  }
  const allowOverlap = collisionFallback === 'nudge';
  const packed = [...columns.values()].map((column) =>
    packColumn(column, gap, allowOverlap),
  );
  const placed = allowOverlap
    ? nudgeRuns(packed, gap).sort(byPriority)
    : omitCollisions(packed.flat(2), gap);

  // Paint primary values last so they stay readable when labels overlap.
  return placed.reverse();
}
