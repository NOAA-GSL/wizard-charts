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

function packColumn(labels, minGap) {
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
  if (spacing < 1 - EPSILON) return ordered.map((label) => [label]);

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

function collisionGroups(labels, minGap) {
  const nodes = [...labels]
    .sort((a, b) => a.yPixel - b.yPixel || byPriority(a, b))
    .map((label, index) => {
      const half = label.height / 2;
      return {
        label,
        index,
        preferred: label.preferredTop + half,
        min: label.minTop + half,
        max: label.maxTop + half,
        incoming: [],
        outgoing: [],
      };
    });

  for (const [index, above] of nodes.entries()) {
    const { box, height } = above.label;
    for (let next = index + 1; next < nodes.length; next++) {
      const below = nodes[next];
      const other = below.label.box;
      const spacing = (height + below.label.height) / 2 + minGap;
      if (
        box.right <= other.left ||
        other.right <= box.left ||
        above.max + spacing <= below.min
      )
        continue;

      const pair = { above, below, spacing, floor: 0 };
      above.outgoing.push(pair);
      below.incoming.push(pair);
    }
  }

  // A cramped stack should not reduce spacing in an independent stack.
  const pending = new Set(nodes);
  const groups = [];
  for (const first of nodes) {
    if (!pending.delete(first)) continue;
    const group = [first];
    for (const node of group) {
      for (const { above } of node.incoming)
        if (pending.delete(above)) group.push(above);
      for (const { below } of node.outgoing)
        if (pending.delete(below)) group.push(below);
    }
    groups.push(group.sort((a, b) => a.index - b.index));
  }
  return groups;
}

function separation({ spacing, floor }, fraction) {
  return floor + (spacing - floor) * fraction;
}

function fitsInOrder(group, fraction, drift) {
  for (const node of group) {
    let earliest = Math.max(node.min, node.preferred - drift);
    const limit = Math.min(node.max, node.preferred + drift);
    for (const pair of node.incoming)
      earliest = Math.max(
        earliest,
        pair.above.earliest + separation(pair, fraction),
      );
    if (earliest > limit + EPSILON) return false;
    node.earliest = Math.min(earliest, limit);
  }
  return true;
}

function leastAdjustment(max, fits) {
  let min = 0;
  for (let i = 0; i < 32 && max - min > EPSILON; i++) {
    const middle = (min + max) / 2;
    if (fits(middle)) max = middle;
    else min = middle;
  }
  return max;
}

function packCollisionGroup(group) {
  if (group.length === 1 || fitsInOrder(group, 1, 0))
    return group.map(({ label }) => label);

  const budget = group.reduce(
    (max, node) =>
      Math.max(max, node.preferred - node.min, node.max - node.preferred),
    0,
  );
  let fraction = 1;
  if (!fitsInOrder(group, 1, budget)) {
    if (!fitsInOrder(group, 0, budget)) {
      // Edge clamping can reverse two centers before nudging even starts.
      for (const node of group)
        for (const pair of node.incoming)
          pair.floor = Math.min(0, node.preferred - pair.above.preferred);
    }
    fraction -= leastAdjustment(1, (loss) =>
      fitsInOrder(group, 1 - loss, budget),
    );
  }
  const drift = leastAdjustment(budget, (limit) =>
    fitsInOrder(group, fraction, limit),
  );

  // Find how far each center can go without crowding a later label. Then
  // choose the closest available position to its point in the forward pass.
  for (let index = group.length - 1; index >= 0; index--) {
    const node = group[index];
    node.latest = Math.min(node.max, node.preferred + drift);
    for (const pair of node.outgoing)
      node.latest = Math.min(
        node.latest,
        pair.below.latest - separation(pair, fraction),
      );
  }
  return group.map((node) => {
    let earliest = Math.max(node.min, node.preferred - drift);
    for (const pair of node.incoming)
      earliest = Math.max(
        earliest,
        pair.above.center + separation(pair, fraction),
      );
    node.center = clamp(node.preferred, earliest, node.latest);
    const { label } = node;
    return moveVertically(
      label,
      clamp(node.center - label.height / 2, label.minTop, label.maxTop),
    );
  });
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
  if (
    collisionFallback === 'overlap' ||
    (collisionFallback === 'nudge' && drift === 0)
  )
    return preferred.reverse();

  if (collisionFallback === 'nudge') {
    return collisionGroups(preferred, gap)
      .flatMap(packCollisionGroup)
      .sort(byPriority)
      .reverse();
  }

  const columns = new Map();
  for (const label of preferred) {
    const column = columns.get(label.column);
    if (column) column.push(label);
    else columns.set(label.column, [label]);
  }
  const packed = [...columns.values()].map((column) => packColumn(column, gap));

  // Paint primary values last so they stay readable when labels overlap.
  return omitCollisions(packed.flat(2), gap).reverse();
}
