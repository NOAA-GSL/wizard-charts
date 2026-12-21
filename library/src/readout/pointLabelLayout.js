import { clamp } from '../utilities/readoutHelpers.js';

const LABEL_GAP = 3;

function boxAt(left, top, width, height) {
  return { left, top, right: left + width, bottom: top + height };
}

function overlapArea(a, b, gap = 0) {
  const width =
    Math.min(a.right, b.right + gap) - Math.max(a.left, b.left - gap);
  const height =
    Math.min(a.bottom, b.bottom + gap) - Math.max(a.top, b.top - gap);
  return Math.max(0, width) * Math.max(0, height);
}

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

function groupCrowdedLabels(labels, bounds, offset) {
  const groups = [];
  for (const label of labels) {
    const rightX = label.xPixel + offset;
    const leftX = label.xPixel - offset - label.width;
    const preferredX = rightX + label.width <= bounds.right ? rightX : leftX;
    const box = boxAt(
      clamp(preferredX, bounds.left, bounds.right - label.width),
      clamp(
        label.yPixel - label.height / 2,
        bounds.top,
        bounds.bottom - label.height,
      ),
      label.width,
      label.height,
    );
    const group = [{ label, box }];
    for (let index = groups.length - 1; index >= 0; index--) {
      if (
        groups[index].some(
          (other) => overlapArea(box, other.box, LABEL_GAP) > 0,
        )
      ) {
        group.push(...groups[index]);
        groups.splice(index, 1);
      }
    }
    groups.push(group);
  }
  return groups
    .map((group) => group.map(({ label }) => label).sort(byPriority))
    .sort((a, b) => byPriority(a[0], b[0]));
}

function placeStack(stack, occupied, bounds, offset, allowOverlap = false) {
  const width = Math.max(...stack.map((label) => label.width));
  const height =
    stack.reduce((sum, label) => sum + label.height, 0) +
    LABEL_GAP * (stack.length - 1);
  if (height > bounds.bottom - bounds.top) return null;

  const minX = Math.min(...stack.map((label) => label.xPixel));
  const maxX = Math.max(...stack.map((label) => label.xPixel));
  const minY = Math.min(...stack.map((label) => label.yPixel));
  const maxY = Math.max(...stack.map((label) => label.yPixel));
  const rightX = maxX + offset;
  const leftX = minX - offset - width;
  const idealY = (minY + maxY - height) / 2;
  const maxLeft = bounds.right - width;
  const maxTop = bounds.bottom - height;

  const leftOptions = new Set([
    clamp(rightX, bounds.left, maxLeft),
    clamp(leftX, bounds.left, maxLeft),
  ]);
  // A free placement can start at its preferred position or against an edge.
  for (const box of occupied) {
    leftOptions.add(clamp(box.right + LABEL_GAP, bounds.left, maxLeft));
    leftOptions.add(clamp(box.left - LABEL_GAP - width, bounds.left, maxLeft));
  }

  let best = null;
  for (const left of leftOptions) {
    const sameColumn = occupied.filter(
      (box) =>
        left < box.right + LABEL_GAP && left + width > box.left - LABEL_GAP,
    );
    const topOptions = new Set([clamp(idealY, bounds.top, maxTop)]);
    for (const box of sameColumn) {
      topOptions.add(clamp(box.bottom + LABEL_GAP, bounds.top, maxTop));
      topOptions.add(clamp(box.top - LABEL_GAP - height, bounds.top, maxTop));
    }
    for (const top of topOptions) {
      const box = boxAt(left, top, width, height);
      if (
        !allowOverlap &&
        sameColumn.some((other) => overlapArea(box, other, LABEL_GAP))
      ) {
        continue;
      }
      const overlap = allowOverlap
        ? sameColumn.reduce((sum, other) => sum + overlapArea(box, other), 0)
        : 0;
      const rightDistance = Math.abs(left - rightX);
      const leftDistance = Math.abs(left - leftX);
      const distance =
        Math.min(rightDistance, leftDistance) + Math.abs(top - idealY);
      if (
        !best ||
        overlap < best.overlap ||
        (overlap === best.overlap && distance < best.distance)
      ) {
        best = {
          box,
          distance,
          overlap,
          alignRight: leftDistance < rightDistance,
        };
      }
    }
  }
  return best;
}

export function layoutPointLabels(
  labels,
  bounds,
  { offset = 8, collisionFallback } = {},
) {
  const fitting = labels.filter(
    ({ width, height }) =>
      width > 0 &&
      width <= bounds.right - bounds.left &&
      height > 0 &&
      height <= bounds.bottom - bounds.top,
  );
  const placed = [];
  const occupied = [];

  const place = (stack, allowOverlap) => {
    const result = placeStack(stack, occupied, bounds, offset, allowOverlap);
    if (!result) return false;

    occupied.push(result.box);
    let top = result.box.top;
    for (const label of [...stack].sort(
      (a, b) => a.yPixel - b.yPixel || byPriority(a, b),
    )) {
      const left = result.alignRight
        ? result.box.right - label.width
        : result.box.left;
      const box = boxAt(left, top, label.width, label.height);
      placed.push({ ...label, box });
      top = box.bottom + LABEL_GAP;
    }
    return true;
  };

  if (
    !groupCrowdedLabels(fitting, bounds, offset).every((group) =>
      place(group, false),
    )
  ) {
    // Repack by field priority so a whisker in a successful stack cannot
    // take the only available slot from a primary value in a failed stack.
    placed.length = 0;
    occupied.length = 0;
    const unplaced = fitting
      .sort(byPriority)
      .filter((label) => !place([label], false));
    if (collisionFallback === 'overlap') {
      unplaced.forEach((label) => place([label], true));
    }
  }

  // Paint primary values last so they stay readable when overlap is allowed.
  return placed.sort((a, b) => byPriority(b, a));
}
