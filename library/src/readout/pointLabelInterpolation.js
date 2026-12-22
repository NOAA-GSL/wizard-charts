import { isPointLabelValue } from './pointLabelFields.js';

export function supportsPointLabelInterpolation(seriesType, xScale, yScale) {
  return (
    (seriesType === 'line' ||
      seriesType === 'circle' ||
      seriesType === 'area' ||
      seriesType === 'areaStacked') &&
    typeof xScale.invert === 'function' &&
    typeof xScale.base !== 'function' &&
    typeof yScale.invert === 'function' &&
    typeof yScale.base !== 'function' &&
    typeof yScale.domain()[0] === 'number'
  );
}

function toNumericX(raw) {
  const value = raw instanceof Date ? raw.getTime() : raw;
  return isPointLabelValue(value) ? Number(value) : null;
}

export function findPointLabelInterpolation(seriesData, xAccessor, sampleX) {
  const target = toNumericX(sampleX);
  if (target == null) return null;

  let start = null;
  let end = null;
  let previous = null;
  for (const datum of seriesData) {
    const x = toNumericX(xAccessor(datum));
    if (x === target) return null;

    // Keep source adjacency: sorting would join points across gaps or pick
    // an arbitrary segment when an unordered path crosses the guide twice.
    if (
      x != null &&
      previous &&
      target > Math.min(previous.x, x) &&
      target < Math.max(previous.x, x)
    ) {
      if (start) return null;
      start = previous;
      end = { x, datum };
    }
    previous = x == null ? null : { x, datum };
  }
  if (!start) return null;

  const fraction = (target - start.x) / (end.x - start.x);
  if (!(fraction > 0 && fraction < 1)) return null;

  return {
    sampleX,
    read(accessor) {
      const first = accessor?.(start.datum);
      const second = accessor?.(end.datum);
      if (!isPointLabelValue(first) || !isPointLabelValue(second))
        return undefined;
      return (1 - fraction) * Number(first) + fraction * Number(second);
    },
  };
}
