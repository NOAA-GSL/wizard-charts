import { expect, test } from 'vitest';
import { layoutPointLabels } from './pointLabelLayout.js';

const point = (id, xPixel, yPixel, measure = {}) => ({
  id,
  order: id,
  seriesIndex: 0,
  role: 'value',
  xPixel,
  yPixel,
  width: 52,
  height: 15,
  ...measure,
});

function expectContained(labels, bounds) {
  for (const { box } of labels) {
    expect(box.left).toBeGreaterThanOrEqual(bounds.left);
    expect(box.right).toBeLessThanOrEqual(bounds.right);
    expect(box.top).toBeGreaterThanOrEqual(bounds.top);
    expect(box.bottom).toBeLessThanOrEqual(bounds.bottom);
  }
}

test('slides a crowded stack inward and flips it away from a corner without losing values', () => {
  const bounds = { left: 10, top: 20, right: 180, bottom: 155 };
  const points = [point(0, 170, 142), point(1, 171, 146), point(2, 175, 149)];
  const labels = layoutPointLabels(points, bounds).sort((a, b) => a.id - b.id);

  expect(labels).toHaveLength(points.length);
  expectContained(labels, bounds);
  labels.forEach((label, index) => {
    expect([label.xPixel, label.yPixel]).toEqual([
      points[index].xPixel,
      points[index].yPixel,
    ]);
    expect(label.box.right).toBeLessThan(points[index].xPixel);
    expect(label.box.right).toBe(labels[0].box.right);
    if (index > 0)
      expect(label.box.top).toBeGreaterThan(labels[index - 1].box.bottom);
  });
  expect(layoutPointLabels([...points].reverse(), bounds)).toEqual(
    layoutPointLabels(points, bounds),
  );
});

test('packs separate columns without displacing labels that do not collide', () => {
  const bounds = { left: 0, top: 0, right: 240, bottom: 60 };
  const points = [point(0, 10, 28), point(1, 13, 30), point(2, 100, 30)];
  const labels = layoutPointLabels(points, bounds);

  expect(labels).toHaveLength(3);
  expectContained(labels, bounds);
  expect(labels.find(({ id }) => id === 2).box).toEqual({
    left: 108,
    right: 160,
    top: 22.5,
    bottom: 37.5,
  });
});

test('omits low-priority labels or overlaps only as necessary when the plot cannot fit them', () => {
  const bounds = { left: 0, top: 0, right: 62, bottom: 22 };
  const points = [
    point(0, 28, 8, { role: 'whiskers' }),
    point(1, 30, 11, { role: 'median' }),
    point(2, 30, 11, { width: 70 }),
  ];
  const omitted = layoutPointLabels(points, bounds);
  const overlapping = layoutPointLabels(points, bounds, {
    collisionFallback: 'overlap',
  });

  expect(omitted.map(({ id }) => id)).toEqual([1]);
  expect(overlapping.map(({ id }) => id)).toEqual([0, 1]);
  expect(overlapping[1].box).toEqual(omitted[0].box);
  expectContained(overlapping, bounds);
});
