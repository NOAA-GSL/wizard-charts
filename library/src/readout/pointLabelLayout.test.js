import { expect, test } from 'vitest';
import { layoutPointLabels } from './pointLabelLayout.js';

const point = (id, xPixel, yPixel, measure = {}) => ({
  id,
  order: id,
  seriesIndex: 0,
  role: 'value',
  axisKey: 'x',
  sampleX: xPixel,
  xPixel,
  yPixel,
  width: 52,
  height: 15,
  ...measure,
});

const center = ({ box }) => (box.top + box.bottom) / 2;

function expectContained(labels, bounds) {
  for (const { box } of labels) {
    expect(box.left).toBeGreaterThanOrEqual(bounds.left);
    expect(box.right).toBeLessThanOrEqual(bounds.right);
    expect(box.top).toBeGreaterThanOrEqual(bounds.top);
    expect(box.bottom).toBeLessThanOrEqual(bounds.bottom);
  }
}

test('nudges labels vertically but aligns only labels from the same x anchor', () => {
  const bounds = { left: 10, top: 20, right: 180, bottom: 185 };
  const points = [
    point(0, 171, 122, { sampleX: new Date(5000) }),
    point(1, 171, 130, { sampleX: new Date(5000), width: 40 }),
    point(2, 175, 140),
  ];
  const labels = layoutPointLabels(points, bounds).sort((a, b) => a.id - b.id);

  expect(labels).toHaveLength(points.length);
  expectContained(labels, bounds);
  labels.forEach((label, index) => {
    expect([label.xPixel, label.yPixel]).toEqual([
      points[index].xPixel,
      points[index].yPixel,
    ]);
    expect(label.box.right).toBe(points[index].xPixel - 8);
    expect(
      Math.abs((label.box.top + label.box.bottom) / 2 - label.yPixel),
    ).toBeLessThanOrEqual(18);
    if (index > 0)
      expect(label.box.top).toBeGreaterThan(labels[index - 1].box.bottom);
  });
  expect(layoutPointLabels([...points].reverse(), bounds)).toEqual(
    layoutPointLabels(points, bounds),
  );
});

test('flips an entire same-x column near the edge without forcing another axis to align', () => {
  const bounds = { left: 0, top: 0, right: 160, bottom: 100 };
  const points = [
    point(0, 100, 25, { width: 65 }),
    point(1, 100, 50, { width: 34 }),
    point(2, 100, 75, { width: 34, axisKey: 'x2' }),
  ];
  const labels = layoutPointLabels(points, bounds);

  expect(labels).toHaveLength(3);
  expectContained(labels, bounds);
  expect(labels.find(({ id }) => id === 0).box.right).toBe(92);
  expect(labels.find(({ id }) => id === 1).box.right).toBe(92);
  expect(labels.find(({ id }) => id === 2).box).toEqual({
    left: 108,
    right: 142,
    top: 67.5,
    bottom: 82.5,
  });
});

test('omit, overlap, and nudge handle impossible collisions differently', () => {
  const bounds = { left: 0, top: 0, right: 120, bottom: 42 };
  const points = [
    point(0, 55, 21, { role: 'whiskers' }),
    point(1, 55, 21, { role: 'median' }),
    point(2, 55, 21, { role: 'bounds' }),
    point(3, 55, 21, { width: 80 }),
  ];
  const omitted = layoutPointLabels(points, bounds);
  const overlap = layoutPointLabels(points, bounds, {
    collisionFallback: 'overlap',
  });
  const nudge = layoutPointLabels(points, bounds, {
    collisionFallback: 'nudge',
  });

  expect(omitted.map(({ id }) => id)).toEqual([1]);
  expect(overlap.map(({ id }) => id)).toEqual([0, 2, 1]);
  expect(nudge.map(({ id }) => id)).toEqual([0, 2, 1]);
  expect(overlap.every(({ box }) => box.top === omitted[0].box.top)).toBe(true);
  expect(nudge.map(({ box }) => box.top)).toEqual([27, 13.5, 0]);
  expectContained(nudge, bounds);
});

test('packs five same-x labels with balanced drift and leaves clear neighbors untouched', () => {
  const bounds = { left: 0, top: 0, right: 240, bottom: 210 };
  const points = [13, 14, 18, 14, 13].map((height, index) =>
    point(index, 120, 90 + index * 5, { height }),
  );
  points.push(point(5, 120, 175));
  const pack = (minGap) =>
    layoutPointLabels(points, bounds, {
      collisionFallback: 'nudge',
      minGap,
      maxDrift: 24,
    }).sort((a, b) => a.id - b.id);
  const spaced = pack(2);
  const tight = pack(0);

  expect(spaced).toHaveLength(points.length);
  expectContained(spaced, bounds);
  expect(spaced.slice(0, 5).map(center)).toEqual([66.5, 82, 100, 118, 133.5]);
  expect(spaced[5].box).toEqual(tight[5].box);
  expect(center(spaced[5])).toBe(175);
  for (let index = 1; index < 5; index++) {
    expect(spaced[index].box.top - spaced[index - 1].box.bottom).toBe(2);
    expect(tight[index].box.top - tight[index - 1].box.bottom).toBe(0);
  }
});

test('compresses within the drift budget instead of omitting colliding labels at a plot edge', () => {
  const bounds = { left: 0, top: 20, right: 160, bottom: 100 };
  const points = [22, 24, 27].map((yPixel, index) => point(index, 55, yPixel));
  const preferred = layoutPointLabels(points, bounds, {
    collisionFallback: 'overlap',
  });
  const nudged = layoutPointLabels(points, bounds, {
    collisionFallback: 'nudge',
    minGap: 2,
    maxDrift: 8,
  });

  expect(nudged).toHaveLength(3);
  expectContained(nudged, bounds);
  expect(nudged.map(center)).toEqual([35.5, 31.5, 27.5]);
  for (const label of nudged) {
    const original = preferred.find(({ id }) => id === label.id);
    expect(Math.abs(center(label) - center(original))).toBeLessThanOrEqual(8);
  }
  expect(
    layoutPointLabels(points, bounds, {
      collisionFallback: 'nudge',
      maxDrift: 0,
    }),
  ).toEqual(
    layoutPointLabels(points, bounds, {
      collisionFallback: 'overlap',
      maxDrift: 0,
    }),
  );
});

test('keeps a crowded run balanced when labels with other x anchors get in the way', () => {
  const bounds = { left: 0, top: 0, right: 240, bottom: 210 };
  const boxPoints = [90, 95, 100, 105, 110].map((yPixel, index) =>
    point(index, 120, yPixel, { role: index === 2 ? 'median' : 'bounds' }),
  );
  const neighbor = point(5, 126, 85);
  const layout = (points) =>
    layoutPointLabels(points, bounds, {
      collisionFallback: 'nudge',
      minGap: 2,
      maxDrift: 24,
    }).sort((a, b) => a.id - b.id);
  const isolated = layout(boxPoints);
  const mixed = layout([...boxPoints, neighbor]);

  expect(mixed).toHaveLength(6);
  expectContained(mixed, bounds);
  expect(center(mixed[5])).toBeLessThan(neighbor.yPixel);
  expect(mixed[5].box.left).not.toBe(mixed[0].box.left);
  for (let index = 0; index < boxPoints.length; index++) {
    expect(center(mixed[index]) - center(isolated[index])).toBeCloseTo(
      center(mixed[0]) - center(isolated[0]),
    );
    expect(
      Math.abs(center(mixed[index]) - boxPoints[index].yPixel),
    ).toBeLessThanOrEqual(24);
  }
});
