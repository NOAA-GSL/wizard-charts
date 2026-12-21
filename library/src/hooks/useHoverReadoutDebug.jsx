import { useEffect, useMemo, useRef } from 'react';
import { useChartHelpers } from './useChartHelpers';
import {
  createAccessor,
  normalizePaddingFactor,
} from '../utilities/dataUtilities';
import {
  buildContinuousXMap,
  buildPreparedHeatmapPoints,
  getDistanceToCellRect,
  getMatrixCellRect,
  interpolateIdwValueAtPoint,
  invertScaleAtPixel,
  isPointInsideScaleRanges,
} from '../utilities/heatmapMatrixHelpers';
import {
  buildStructuredGrid,
  sampleStructuredGridValue,
} from '../utilities/contourGrid';
import {
  getPointSnapDistanceKey,
  resolveSeriesReadoutEntries,
  resolveSeriesValue,
} from '../utilities/readoutHelpers';
import {
  getSeriesXAvailability,
  getSeriesXExtent,
  resolveHoverXValue,
  resolveMissingSeriesMode,
  resolveReadoutXEligibility,
  resolveReadoutXTolerance,
} from '../utilities/readoutEligibility';
import { toComparable } from '../utilities/valueUtilities';
import {
  getBoxPlotBounds,
  getBoxPlotWidth,
} from '../utilities/boxPlotGeometry';
import { getPlotBoundsFromChartValues } from '../utilities/measurements';
import {
  defaultBarOptions,
  defaultBoxPlotOptions,
} from '../utilities/defaultOptions';
import {
  getPointLabelAnchors,
  isPointLabelValue,
  supportsPointLabels,
} from '../readout/pointLabelFields';
import {
  findPointLabelInterpolation,
  supportsPointLabelInterpolation,
} from '../readout/pointLabelInterpolation';

const SUPPORTED_SERIES_TYPES = new Set([
  'area',
  'areaStacked',
  'bar',
  'boxPlot',
  'circle',
  'heatmap',
  'contourGrid',
  'line',
  'matrix',
  'windBarbs',
]);

function toNumberOrNull(value) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

function normalizeUnitsText(value) {
  if (typeof value !== 'string') return '';

  const units = value.trim();
  return units.length > 0 ? units : '';
}

function resolveSeriesReadoutUnits({ series, axisKeys, chartValues }) {
  const explicitSeriesUnits = normalizeUnitsText(series?.units);
  if (explicitSeriesUnits) return explicitSeriesUnits;

  // Matrix and heatmap values are value-field based, not y-axis quantity based.
  if (
    series?.type === 'matrix' ||
    series?.type === 'heatmap' ||
    series?.type === 'contourGrid' ||
    series?.type === 'windBarbs'
  ) {
    return '';
  }

  const yAxisKey = axisKeys?.y;
  if (!yAxisKey) return '';

  return normalizeUnitsText(chartValues?.options?.axes?.[yAxisKey]?.units);
}

function getAlignmentMode(rawAlignment) {
  const alignment =
    typeof rawAlignment === 'string' ? rawAlignment.toLowerCase() : 'center';

  if (alignment === 'left' || alignment === 'start') return 'left';
  if (alignment === 'right' || alignment === 'end') return 'right';
  return 'center';
}

function getSeriesRectWidth({
  accessors,
  innerWidth,
  series,
  seriesIndex,
  seriesData,
  xScale,
}) {
  const seriesType = series?.type;
  if (
    (seriesType !== 'bar' && seriesType !== 'boxPlot') ||
    !Array.isArray(seriesData)
  ) {
    return null;
  }

  if (seriesType === 'boxPlot') {
    const { paddingFactor = defaultBoxPlotOptions.paddingFactor } = series;
    return getBoxPlotWidth({
      xAccessor: accessors.x,
      innerWidth,
      paddingFactor,
      seriesData,
      seriesIndex,
      xScale,
    });
  }

  const positions = seriesData
    .map((datum) => xScale(accessors.x?.(datum)))
    .filter((pixel) => Number.isFinite(pixel))
    .sort((a, b) => a - b);

  let step = 0;
  if (positions.length > 1) {
    const diffs = positions
      .slice(1)
      .map((value, index) => value - positions[index]);
    step = Math.max(0, Math.min(...diffs));
  }

  const fallback = (Number(innerWidth) || 0) / Math.max(1, seriesData.length);
  const { paddingFactor = defaultBarOptions.paddingFactor } = series;
  const safePaddingFactor = normalizePaddingFactor(paddingFactor, {
    context: `${seriesType} series at index ${seriesIndex} paddingFactor`,
  });

  let rectWidth = (step || fallback) * safePaddingFactor;

  if (typeof xScale.bandwidth === 'function') {
    rectWidth = xScale.bandwidth() * safePaddingFactor;
  }

  return Number.isFinite(rectWidth) && rectWidth > 0 ? rectWidth : null;
}

function getXCenter(xScale, xValue) {
  const x = xScale?.(xValue);
  if (!Number.isFinite(x)) return null;

  // Band scales report bucket starts; use bucket centers for distance comparisons.
  if (typeof xScale.bandwidth === 'function') {
    const bandwidth = xScale.bandwidth();
    if (Number.isFinite(bandwidth)) {
      return x + bandwidth / 2;
    }
  }

  return x;
}

function getBarCenterX({ alignment, rectWidth, xScale, xValue }) {
  const scaleCenter = getXCenter(xScale, xValue);
  if (!Number.isFinite(scaleCenter)) return null;

  if (!Number.isFinite(rectWidth)) return scaleCenter;

  if (typeof xScale.bandwidth === 'function') {
    const bandStart = xScale(xValue);
    const band = xScale.bandwidth();

    if (!Number.isFinite(bandStart) || !Number.isFinite(band)) return null;

    if (alignment === 'left') return bandStart + rectWidth / 2;
    if (alignment === 'right') return bandStart + band - rectWidth / 2;
    return bandStart + band / 2;
  }

  if (alignment === 'left') return scaleCenter - rectWidth / 2;
  if (alignment === 'right') return scaleCenter + rectWidth / 2;
  return scaleCenter;
}

function getSeriesCenterX({ rectWidth, series, xScale, xValue, rendered }) {
  if (series?.type === 'bar') {
    return getBarCenterX({
      alignment: rendered
        ? series.alignment
        : getAlignmentMode(series.alignment),
      rectWidth,
      xScale,
      xValue,
    });
  }

  if (series?.type === 'boxPlot') {
    const x = xScale?.(xValue);
    return (
      getBoxPlotBounds({
        x,
        width: rectWidth,
        alignment: series?.alignment,
      })?.center ?? x
    );
  }

  return rendered ? xScale(xValue) : getXCenter(xScale, xValue);
}

function buildValueSummary(seriesType, accessors, x, read, interpolation) {
  // Preserve plot-specific value structures so debug output resembles the rendered glyph semantics.
  if (seriesType === 'boxPlot') {
    const baseY = read(accessors.y);
    const q1 = accessors.q1YKey ? read(accessors.q1YKey) : baseY;
    const q3 = accessors.q3YKey ? read(accessors.q3YKey) : baseY;
    const median = accessors.medianYKey ? read(accessors.medianYKey) : baseY;
    const min = read(accessors.minYKey);
    const max = read(accessors.maxYKey);

    return {
      x,
      q1,
      q3,
      median,
      min,
      max,
    };
  }

  if (seriesType === 'area') {
    const baseY = read(accessors.y);
    const median = accessors.medianYKey ? read(accessors.medianYKey) : baseY;
    const resolvedY = baseY ?? median;
    const bandY = interpolation ? baseY : resolvedY;
    const lower = accessors.q1YKey ? read(accessors.q1YKey) : bandY;
    const upper = accessors.q3YKey ? read(accessors.q3YKey) : bandY;
    const min = interpolation ? undefined : read(accessors.minYKey);
    const max = interpolation ? undefined : read(accessors.maxYKey);

    return {
      x,
      y: resolvedY,
      lower,
      upper,
      min,
      max,
    };
  }

  return {
    x,
    y: read(accessors.y),
  };
}

function buildWindBarbsValueSummary(accessors, datum) {
  return {
    x: accessors.x?.(datum),
    y: accessors.y?.(datum),
    speed: accessors.speedKey?.(datum),
    direction: accessors.directionKey?.(datum),
  };
}

function buildUnavailableSeriesSummary({
  availability,
  axisKeys,
  nearest,
  series,
  seriesIndex,
  seriesUnits,
}) {
  return {
    axisKeys,
    dataIndex: null,
    distancePx: nearest?.distancePx ?? Infinity,
    readoutColor: resolveSeriesReadoutColor(series),
    sampleX: availability.sampleX,
    seriesUnits,
    seriesDisplayUnits: series?.displayUnits,
    seriesReadoutPrecision: series?.readoutPrecision,
    seriesIndex,
    seriesName: series?.name || `Series ${seriesIndex + 1}`,
    seriesType: series?.type,
    status: availability.status,
    values: {
      x: null,
      sampleX: availability.sampleX,
      missing: true,
    },
    xDistancePx: nearest?.xDistancePx ?? Infinity,
    xDistanceValue: availability.xDistanceValue,
    xExtent: availability.xExtent,
    xPixel: null,
    yDistancePx: null,
    yPixel: null,
    markerPoints: [],
  };
}

function getRepresentativeYPixel(seriesType, yScale, summary, readoutOptions) {
  if (!yScale) return null;

  // For windBarbs, always use the actual y coordinate, not the speed value
  if (seriesType === 'windBarbs') {
    const y = toNumberOrNull(summary.y);
    return y != null ? yScale(y) : null;
  }

  const configuredValue = toNumberOrNull(
    resolveSeriesValue({ seriesType, values: summary }, readoutOptions),
  );
  if (configuredValue != null) {
    const configuredY = yScale(configuredValue);
    if (Number.isFinite(configuredY)) return configuredY;
  }

  if (seriesType === 'boxPlot') {
    // Prefer median for nearest-point ranking; fall back to box midpoint when median is unavailable.
    const median = toNumberOrNull(summary.median);
    if (median != null) return yScale(median);

    const q1 = toNumberOrNull(summary.q1);
    const q3 = toNumberOrNull(summary.q3);
    if (q1 != null && q3 != null) return yScale((q1 + q3) / 2);

    return null;
  }

  if (seriesType === 'area' || seriesType === 'areaStacked') {
    const lower = toNumberOrNull(summary.lower);
    const upper = toNumberOrNull(summary.upper);
    if (lower != null && upper != null) {
      return yScale((lower + upper) / 2);
    }

    const y = toNumberOrNull(summary.y);
    return y != null ? yScale(y) : null;
  }

  const y = toNumberOrNull(summary.y);
  return y != null ? yScale(y) : null;
}

function resolveSeriesReadoutColor(series) {
  const fill =
    typeof series?.fill === 'string' && series.fill !== 'none'
      ? series.fill
      : null;
  const stroke =
    typeof series?.stroke === 'string' && series.stroke !== 'none'
      ? series.stroke
      : null;
  const whisker =
    typeof series?.strokeWhisker === 'string' && series.strokeWhisker !== 'none'
      ? series.strokeWhisker
      : null;

  if (series?.type === 'line') return stroke || fill || '#d4d4d4';
  if (series?.type === 'area') return whisker || stroke || fill || '#d4d4d4';
  if (series?.type === 'areaStacked') {
    const resolveStyleColor = (value) => {
      const candidate = Array.isArray(value) ? value[value.length - 1] : value;
      if (typeof candidate !== 'string') return null;
      const trimmed = candidate.trim();
      return trimmed && trimmed !== 'none' ? trimmed : null;
    };

    const medianLineColor = resolveStyleColor(series?.medianStroke);
    const bandColors = Array.isArray(series?.bands)
      ? series.bands
          .map((band) => resolveStyleColor(band?.stroke ?? band?.fill))
          .filter(Boolean)
      : [];
    const topBandColor = bandColors.length
      ? bandColors[bandColors.length - 1]
      : null;

    const fallbackFill = fill ?? resolveStyleColor(series?.fill);
    const fallbackStroke = stroke ?? resolveStyleColor(series?.stroke);

    return (
      medianLineColor ||
      topBandColor ||
      fallbackStroke ||
      fallbackFill ||
      '#d4d4d4'
    );
  }
  if (series?.type === 'boxPlot') {
    return whisker || stroke || fill || '#d4d4d4';
  }
  if (series?.type === 'windBarbs') {
    const barbColor =
      typeof series?.color === 'string' && series.color !== 'none'
        ? series.color
        : null;
    return barbColor || fill || stroke || '#d4d4d4';
  }

  return fill || stroke || '#d4d4d4';
}

function toAreaStackedFieldIdFromKey(key) {
  if (typeof key !== 'string') return '';

  const trimmed = key.trim();
  if (!trimmed) return '';

  const segments = trimmed.split('.');
  const lastSegment = segments[segments.length - 1] || trimmed;
  return lastSegment.toLowerCase();
}

function buildSeriesMarkerPoints({
  seriesType,
  values,
  xPixel,
  yScale,
  readoutOptions,
}) {
  if (!Number.isFinite(xPixel) || !yScale) return [];

  const entries = resolveSeriesReadoutEntries(
    { seriesType, values },
    readoutOptions,
  );

  return entries
    .map((entry, index) => {
      const yValue = toNumberOrNull(entry?.value);
      if (yValue == null) return null;

      const yPixel = yScale(yValue);
      if (!Number.isFinite(yPixel)) return null;

      const key =
        typeof entry?.key === 'string' && entry.key.length > 0
          ? entry.key
          : `value-${index}`;

      return {
        id: `${key}-${index}`,
        xPixel,
        yPixel,
      };
    })
    .filter(Boolean);
}

function summarizeSeriesPoint({
  accessors,
  seriesUnits,
  dataIndex,
  datum,
  hoverX,
  hoverY,
  rectWidth,
  readoutOptions,
  series,
  seriesIndex,
  xScale,
  yScale,
  axisKeys,
  pointLabelBounds,
  nearestXDistance = Infinity,
  interpolation,
}) {
  const seriesType = series?.type;
  if (seriesType === 'heatmap' || seriesType === 'matrix') return null;

  const xValue = interpolation?.sampleX ?? accessors.x?.(datum);
  if (xValue == null) return null;

  const isRect = seriesType === 'bar' || seriesType === 'boxPlot';
  const xPixel = getSeriesCenterX({
    rectWidth,
    series,
    xScale,
    xValue,
    rendered: Boolean(pointLabelBounds),
  });
  if (!Number.isFinite(xPixel)) return null;
  const xDistancePx = Math.abs(xPixel - hoverX);
  if (
    pointLabelBounds &&
    ((typeof xValue === 'string' && xValue.trim() === '') ||
      (isRect && !rectWidth) ||
      xDistancePx >= nearestXDistance ||
      xPixel < pointLabelBounds.left ||
      xPixel > pointLabelBounds.right)
  ) {
    return null;
  }

  const read = interpolation?.read ?? ((accessor) => accessor?.(datum));
  const values =
    seriesType === 'windBarbs'
      ? buildWindBarbsValueSummary(accessors, datum)
      : buildValueSummary(seriesType, accessors, xValue, read, interpolation);

  if (seriesType === 'area') {
    const resolveSeriesKey = (key) =>
      typeof key === 'string' && key.trim().length > 0 ? key.trim() : null;
    const resolveFieldId = (explicitField, fromKey, fallback) => {
      if (
        typeof explicitField === 'string' &&
        explicitField.trim().length > 0
      ) {
        return explicitField.trim().toLowerCase();
      }
      if (fromKey) return toAreaStackedFieldIdFromKey(fromKey);
      return fallback;
    };
    const resolveFieldLabel = (explicitLabel, fallback) => {
      if (
        typeof explicitLabel === 'string' &&
        explicitLabel.trim().length > 0
      ) {
        return explicitLabel.trim();
      }
      return fallback;
    };

    const q1Key = resolveSeriesKey(series?.q1YKey);
    const q3Key = resolveSeriesKey(series?.q3YKey);
    const yKey = resolveSeriesKey(series?.yKey);
    const medianKey = resolveSeriesKey(series?.medianYKey);
    const minKey = resolveSeriesKey(series?.minYKey);
    const maxKey = resolveSeriesKey(series?.maxYKey);

    const lowerField = resolveFieldId(series?.lowerField, q1Key, 'lower');
    const upperField = resolveFieldId(series?.upperField, q3Key, 'upper');
    const medianField = resolveFieldId(
      series?.medianField,
      medianKey || yKey,
      'y',
    );
    const minField = resolveFieldId(series?.minField, minKey, 'min');
    const maxField = resolveFieldId(series?.maxField, maxKey, 'max');

    values.areaFields = [
      {
        key: lowerField,
        label: resolveFieldLabel(series?.lowerLabel, 'Q1'),
        value: values.lower,
        aliases: ['lower', 'q1', ...(q1Key ? [q1Key.toLowerCase()] : [])],
      },
      {
        key: medianField,
        label: resolveFieldLabel(series?.medianLabel, 'Median'),
        value: values.y,
        aliases: [
          'y',
          'median',
          ...(yKey ? [yKey.toLowerCase()] : []),
          ...(medianKey ? [medianKey.toLowerCase()] : []),
        ],
      },
      {
        key: upperField,
        label: resolveFieldLabel(series?.upperLabel, 'Q3'),
        value: values.upper,
        aliases: ['upper', 'q3', ...(q3Key ? [q3Key.toLowerCase()] : [])],
      },
      {
        key: minField,
        label: resolveFieldLabel(series?.minLabel, 'Min'),
        value: values.min,
        aliases: ['min', ...(minKey ? [minKey.toLowerCase()] : [])],
      },
      {
        key: maxField,
        label: resolveFieldLabel(series?.maxLabel, 'Max'),
        value: values.max,
        aliases: ['max', ...(maxKey ? [maxKey.toLowerCase()] : [])],
      },
    ];
  }

  if (seriesType === 'areaStacked') {
    const bands = Array.isArray(series?.bands) ? series.bands : [];
    const fields = [];
    const lowerOrder = [];
    const upperOrder = [];

    bands.forEach((band, bandIndex) => {
      const lowerKey =
        typeof band?.lowerKey === 'string' && band.lowerKey.trim().length > 0
          ? band.lowerKey.trim()
          : null;
      const upperKey =
        typeof band?.upperKey === 'string' && band.upperKey.trim().length > 0
          ? band.upperKey.trim()
          : null;

      if (!lowerKey || !upperKey) return;

      const lowerAccessor = createAccessor(lowerKey);
      const upperAccessor = createAccessor(upperKey);

      const lowerField = toAreaStackedFieldIdFromKey(lowerKey);
      const upperField = toAreaStackedFieldIdFromKey(upperKey);

      const lowerLabel =
        typeof band?.lowerLabel === 'string' &&
        band.lowerLabel.trim().length > 0
          ? band.lowerLabel.trim()
          : lowerField;
      const upperLabel =
        typeof band?.upperLabel === 'string' &&
        band.upperLabel.trim().length > 0
          ? band.upperLabel.trim()
          : upperField;

      const lowerValue = read(lowerAccessor);
      const upperValue = read(upperAccessor);

      if (
        pointLabelBounds &&
        (!isPointLabelValue(lowerValue) || !isPointLabelValue(upperValue))
      ) {
        return;
      }

      fields.push({
        key: lowerField,
        label: lowerLabel,
        value: lowerValue,
        aliases: [lowerKey.toLowerCase()],
      });
      fields.push({
        key: upperField,
        label: upperLabel,
        value: upperValue,
        aliases: [upperKey.toLowerCase()],
      });

      lowerOrder.push(lowerField);
      upperOrder.push(upperField);

      if (bandIndex === bands.length - 1) {
        values.lower = lowerValue;
        values.upper = upperValue;
      }
    });

    const medianKey =
      typeof series?.medianKey === 'string' &&
      series.medianKey.trim().length > 0
        ? series.medianKey.trim()
        : null;
    const medianAccessor = medianKey
      ? createAccessor(medianKey)
      : accessors.medianYKey;
    const medianField =
      typeof series?.medianField === 'string' &&
      series.medianField.trim().length > 0
        ? series.medianField.trim().toLowerCase()
        : medianKey
          ? toAreaStackedFieldIdFromKey(medianKey)
          : 'median';
    const medianLabel =
      typeof series?.medianLabel === 'string' &&
      series.medianLabel.trim().length > 0
        ? series.medianLabel.trim()
        : 'Median';

    if (typeof medianAccessor === 'function') {
      const medianValue = read(medianAccessor);
      values.y = medianValue;
      fields.push({
        key: medianField,
        label: medianLabel,
        value: medianValue,
        aliases: medianKey ? [medianKey.toLowerCase()] : [],
      });
      values.medianField = medianField;
    }

    values.areaStackedFields = fields;
    values.areaStackedLowerOrder = lowerOrder;
    values.areaStackedUpperOrder = upperOrder;
  }

  // Apply readout precision rounding to windBarbs values (default to whole numbers)
  if (seriesType === 'windBarbs') {
    const precision = series?.readoutPrecision;
    values.speed = applyReadoutPrecision(values.speed, precision);
    values.direction = applyReadoutPrecision(values.direction, precision);
  }

  const pointLabelAnchors = pointLabelBounds
    ? getPointLabelAnchors({
        series,
        accessors,
        read,
        values,
        xPixel,
        yScale,
        bounds: pointLabelBounds,
      })
    : null;
  if (pointLabelAnchors && !pointLabelAnchors.length) return null;

  const yPixel = pointLabelAnchors
    ? pointLabelAnchors[0].yPixel
    : getRepresentativeYPixel(seriesType, yScale, values, readoutOptions);

  // For windBarbs, position marker based on readoutSamplingMode:
  // 'nearest' = marker at data point, 'interpolate' = marker at mouse position
  let markerPoints;
  if (pointLabelAnchors) {
    markerPoints = [];
  } else if (seriesType === 'windBarbs') {
    const rawMode = series?.readoutSamplingMode;
    const samplingMode = rawMode === 'interpolate' ? 'interpolate' : 'nearest';
    const markerXPixel =
      samplingMode === 'nearest' && Number.isFinite(xPixel) ? xPixel : hoverX;
    const markerYPixel =
      samplingMode === 'nearest' && Number.isFinite(yPixel) ? yPixel : hoverY;
    markerPoints = [
      {
        id: 'windBarb',
        xPixel: markerXPixel,
        yPixel: markerYPixel,
      },
    ];
  } else {
    markerPoints = buildSeriesMarkerPoints({
      seriesType,
      values,
      xPixel,
      yScale,
      readoutOptions,
    });
  }

  const yDistancePx = Number.isFinite(yPixel)
    ? Math.abs(yPixel - hoverY)
    : null;
  const distancePx =
    yDistancePx == null ? xDistancePx : Math.hypot(xDistancePx, yDistancePx);

  return {
    axisKeys,
    dataIndex,
    distancePx,
    readoutColor: resolveSeriesReadoutColor(series),
    seriesUnits,
    seriesDisplayUnits: series?.displayUnits,
    seriesReadoutPrecision: series?.readoutPrecision,
    seriesIndex,
    seriesName: series?.name || `Series ${seriesIndex + 1}`,
    seriesType,
    values,
    xDistancePx,
    xPixel,
    yDistancePx,
    yPixel: Number.isFinite(yPixel) ? yPixel : null,
    markerPoints,
    ...(pointLabelAnchors && { pointLabelAnchors }),
    ...(interpolation && { sampling: 'interpolate' }),
  };
}

function isBetterByXThenDistance(summary, previous) {
  if (!previous) return true;
  if (summary.xDistancePx < previous.xDistancePx) return true;

  return (
    summary.xDistancePx === previous.xDistancePx &&
    summary.distancePx < previous.distancePx
  );
}

function summarizeMatrixSeriesPoint({
  accessors,
  axisKeys,
  seriesUnits,
  hoverX,
  hoverY,
  series,
  seriesData,
  seriesIndex,
  xScale,
  yScale,
}) {
  const xIsBand = typeof xScale?.bandwidth === 'function';
  const useContinuousX = !xIsBand;

  const continuousXMap =
    useContinuousX && typeof accessors?.x === 'function'
      ? buildContinuousXMap(seriesData, accessors.x, xScale)
      : new Map();

  let nearest = null;

  for (let dataIndex = 0; dataIndex < seriesData.length; dataIndex += 1) {
    const datum = seriesData[dataIndex];
    const xValue = accessors.x?.(datum);
    const yValue = accessors.y?.(datum);
    if (xValue == null || yValue == null) continue;

    const cellRect = getMatrixCellRect({
      xValue,
      yValue,
      xScale,
      yScale,
      xIsBand,
      useContinuousX,
      continuousXMap,
      timeAnchor: series?.timeAnchor,
      cellWidthFactor: series?.cellWidthFactor,
      cellPadding: series?.cellPadding,
    });
    if (!cellRect) continue;

    const metrics = getDistanceToCellRect(hoverX, hoverY, cellRect);
    if (!metrics) continue;

    const value = accessors.valueKey?.(datum);
    const label = accessors.labelKey ? accessors.labelKey(datum) : value;

    const summary = {
      axisKeys,
      dataIndex,
      distancePx: metrics.distancePx,
      readoutColor: resolveSeriesReadoutColor(series),
      seriesUnits,
      seriesDisplayUnits: series?.displayUnits,
      seriesReadoutPrecision: series?.readoutPrecision,
      seriesIndex,
      seriesName: series?.name || `Series ${seriesIndex + 1}`,
      seriesType: 'matrix',
      values: {
        x: xValue,
        y: yValue,
        value,
        label,
        containsHover: metrics.containsPoint,
        cellBounds: metrics.bounds,
      },
      xDistancePx: metrics.xDistancePx,
      xPixel: metrics.xCenter,
      yDistancePx: metrics.yDistancePx,
      yPixel: metrics.yCenter,
    };

    // Matrix has explicit rectangular cells; if we're inside one, that's the readout target.
    if (metrics.containsPoint) {
      return summary;
    }

    if (isBetterByXThenDistance(summary, nearest)) {
      nearest = summary;
    }
  }

  return nearest;
}

function summarizeHeatmapSeriesPoint({
  accessors,
  axisKeys,
  seriesUnits,
  hoverX,
  hoverY,
  series,
  seriesData,
  seriesIndex,
  xScale,
  yScale,
}) {
  if (!isPointInsideScaleRanges(hoverX, hoverY, xScale, yScale)) {
    return null;
  }

  const xValue = invertScaleAtPixel(xScale, hoverX);
  const yValue = invertScaleAtPixel(yScale, hoverY);
  const comparableX = toComparable(xValue);
  const comparableY = toComparable(yValue);

  if (comparableX == null || comparableY == null) {
    return null;
  }

  const preparedPoints = buildPreparedHeatmapPoints(
    seriesData,
    accessors,
    xScale,
    yScale,
  );
  if (preparedPoints.length === 0) return null;

  const xDomain = typeof xScale.domain === 'function' ? xScale.domain() : [];
  const yDomain = typeof yScale.domain === 'function' ? yScale.domain() : [];
  const xDomainMin = toComparable(xDomain[0]);
  const xDomainMax = toComparable(xDomain[1]);
  const yDomainMin = toComparable(yDomain[0]);
  const yDomainMax = toComparable(yDomain[1]);

  const interpolatedValue = interpolateIdwValueAtPoint({
    points: preparedPoints,
    x: comparableX,
    y: comparableY,
    xSpan:
      xDomainMin != null && xDomainMax != null
        ? Math.abs(xDomainMax - xDomainMin)
        : null,
    ySpan:
      yDomainMin != null && yDomainMax != null
        ? Math.abs(yDomainMax - yDomainMin)
        : null,
    power: series?.idwPower,
    neighbors: series?.idwNeighbors,
  });

  if (!Number.isFinite(interpolatedValue)) {
    return null;
  }

  let nearestSample = null;
  preparedPoints.forEach((point) => {
    const distancePx = Math.hypot(point.xPixel - hoverX, point.yPixel - hoverY);

    if (!nearestSample || distancePx < nearestSample.distancePx) {
      nearestSample = {
        dataIndex: point.dataIndex,
        distancePx,
        x: point.xRaw,
        y: point.yRaw,
        value: point.value,
      };
    }
  });

  return {
    axisKeys,
    dataIndex: nearestSample?.dataIndex ?? null,
    distancePx: 0,
    readoutColor: resolveSeriesReadoutColor(series),
    seriesUnits,
    seriesDisplayUnits: series?.displayUnits,
    seriesReadoutPrecision: series?.readoutPrecision,
    seriesIndex,
    seriesName: series?.name || `Series ${seriesIndex + 1}`,
    seriesType: 'heatmap',
    values: {
      x: xValue,
      y: yValue,
      value: interpolatedValue,
      interpolationMethod: series?.interpolationMethod || 'idw',
      nearestSample: nearestSample
        ? {
            x: nearestSample.x,
            y: nearestSample.y,
            value: nearestSample.value,
            distancePx: nearestSample.distancePx,
          }
        : null,
    },
    xDistancePx: 0,
    xPixel: hoverX,
    yDistancePx: 0,
    yPixel: hoverY,
  };
}

function normalizeContourGridSamplingMode(rawMode) {
  return rawMode === 'nearest' ? 'nearest' : 'interpolate';
}

function applyReadoutPrecision(value, precision) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return numeric;

  // If precision is undefined, default to 0 (whole number)
  const decimalPlaces = Number.isFinite(precision) ? Math.max(0, precision) : 0;

  if (decimalPlaces === 0) {
    return Math.round(numeric);
  }

  const factor = Math.pow(10, decimalPlaces);
  return Math.round(numeric * factor) / factor;
}

function summarizeWindBarbsInterpolatedPoint({
  accessors,
  axisKeys,
  seriesUnits,
  hoverX,
  hoverY,
  series,
  seriesData,
  seriesIndex,
  xScale,
  yScale,
}) {
  // Collect all windBarb points with their distances from hover position
  const neighbors = [];

  seriesData.forEach((datum, dataIndex) => {
    const xValue = accessors.x?.(datum);
    const yValue = accessors.y?.(datum);

    if (xValue == null || yValue == null) return;

    const xPixel = xScale(xValue);
    const yPixel = yScale(yValue);

    if (!Number.isFinite(xPixel) || !Number.isFinite(yPixel)) return;

    const distance = Math.hypot(xPixel - hoverX, yPixel - hoverY);
    neighbors.push({
      datum,
      dataIndex,
      distance,
      xPixel,
      yPixel,
      xValue,
      yValue,
    });
  });

  if (neighbors.length === 0) return null;

  // Sort by distance and use k-nearest for interpolation
  neighbors.sort((a, b) => a.distance - b.distance);
  const k = Math.min(8, neighbors.length);
  const kNearest = neighbors.slice(0, k);

  // Interpolate speed and direction using IDW (inverse distance weighting)
  let totalWeight = 0;
  let weightedSpeed = 0;
  let weightedDirX = 0; // for circular mean: sum of cos(direction)
  let weightedDirY = 0; // for circular mean: sum of sin(direction)

  kNearest.forEach(({ datum, distance }) => {
    // If extremely close to a point, just use that point's values
    if (distance < 0.5) {
      const speed = toNumberOrNull(accessors.speedKey?.(datum)) ?? 0;
      const direction = toNumberOrNull(accessors.directionKey?.(datum)) ?? 0;
      return {
        interpolated: true,
        speed,
        direction: ((direction % 360) + 360) % 360,
      };
    }

    // IDW weight: 1 / distance^2
    const weight = 1 / (distance * distance);
    const speed = toNumberOrNull(accessors.speedKey?.(datum)) ?? 0;
    const direction = toNumberOrNull(accessors.directionKey?.(datum)) ?? 0;

    totalWeight += weight;
    weightedSpeed += weight * speed;

    // Convert direction to unit vector for circular interpolation
    const dirRadians = (direction * Math.PI) / 180;
    weightedDirX += weight * Math.cos(dirRadians);
    weightedDirY += weight * Math.sin(dirRadians);
  });

  // Interpolated speed is simple average
  const interpolatedSpeed = totalWeight > 0 ? weightedSpeed / totalWeight : 0;

  // Interpolated direction is circular mean (atan2 of averaged vectors)
  const interpolatedDirRadians = Math.atan2(
    weightedDirY / totalWeight,
    weightedDirX / totalWeight,
  );
  const interpolatedDirection =
    ((((interpolatedDirRadians * 180) / Math.PI) % 360) + 360) % 360;

  // Apply readout precision rounding
  const precision = series?.readoutPrecision;
  const roundedSpeed = applyReadoutPrecision(interpolatedSpeed, precision);
  const roundedDirection = applyReadoutPrecision(
    interpolatedDirection,
    precision,
  );

  // Try to invert scales to get data coordinates at hover point
  let xValue = hoverX;
  let yValue = hoverY;
  if (typeof xScale.invert === 'function') {
    try {
      xValue = xScale.invert(hoverX);
    } catch {
      // keep original
    }
  }
  if (typeof yScale.invert === 'function') {
    try {
      yValue = yScale.invert(hoverY);
    } catch {
      // keep original
    }
  }

  return {
    axisKeys,
    dataIndex: null,
    distancePx: 0,
    readoutColor: resolveSeriesReadoutColor(series),
    seriesUnits,
    seriesDisplayUnits: series?.displayUnits,
    seriesReadoutPrecision: series?.readoutPrecision,
    seriesIndex,
    seriesName: series?.name || `Series ${seriesIndex + 1}`,
    seriesType: 'windBarbs',
    values: {
      x: xValue,
      y: yValue,
      speed: roundedSpeed,
      direction: roundedDirection,
    },
    xDistancePx: 0,
    xPixel: hoverX,
    yDistancePx: 0,
    yPixel: hoverY,
    markerPoints: [
      {
        id: 'windBarb',
        xPixel: hoverX,
        yPixel: hoverY,
      },
    ],
  };
}

function summarizeContourGridSeriesPoint({
  accessors,
  axisKeys,
  seriesUnits,
  hoverX,
  hoverY,
  series,
  seriesData,
  seriesIndex,
  xScale,
  yScale,
}) {
  if (!isPointInsideScaleRanges(hoverX, hoverY, xScale, yScale)) {
    return null;
  }

  if (
    typeof xScale?.bandwidth === 'function' ||
    typeof yScale?.bandwidth === 'function'
  ) {
    return null;
  }

  const xValue = invertScaleAtPixel(xScale, hoverX);
  const yValue = invertScaleAtPixel(yScale, hoverY);
  const comparableX = toComparable(xValue);
  const comparableY = toComparable(yValue);

  if (comparableX == null || comparableY == null) return null;

  const grid = buildStructuredGrid({ seriesData, accessors });
  if (!grid) return null;

  const samplingMode = normalizeContourGridSamplingMode(
    series?.readoutSamplingMode,
  );
  const sampled = sampleStructuredGridValue({
    grid,
    xComparable: comparableX,
    yComparable: comparableY,
    mode: samplingMode,
  });

  if (!sampled || !Number.isFinite(sampled.value)) return null;

  const nearestXComparable = sampled.nearestNode?.xComparable;
  const nearestYComparable = sampled.nearestNode?.yComparable;

  const nearestXRaw =
    nearestXComparable != null
      ? (grid.xRawByComparable.get(nearestXComparable) ?? nearestXComparable)
      : null;
  const nearestYRaw =
    nearestYComparable != null
      ? (grid.yRawByComparable.get(nearestYComparable) ?? nearestYComparable)
      : null;
  const nearestXPixel = nearestXRaw != null ? xScale(nearestXRaw) : null;
  const nearestYPixel = nearestYRaw != null ? yScale(nearestYRaw) : null;

  const markerXPixel =
    samplingMode === 'nearest' && Number.isFinite(nearestXPixel)
      ? nearestXPixel
      : hoverX;
  const markerYPixel =
    samplingMode === 'nearest' && Number.isFinite(nearestYPixel)
      ? nearestYPixel
      : hoverY;

  return {
    axisKeys,
    dataIndex: null,
    distancePx: 0,
    readoutColor: resolveSeriesReadoutColor(series),
    seriesUnits,
    seriesDisplayUnits: series?.displayUnits,
    seriesReadoutPrecision: series?.readoutPrecision,
    seriesIndex,
    seriesName: series?.name || `Series ${seriesIndex + 1}`,
    seriesType: 'contourGrid',
    values: {
      x: xValue,
      y: yValue,
      value: sampled.value,
      samplingMode,
      nearestNode:
        nearestXRaw != null && nearestYRaw != null
          ? {
              x: nearestXRaw,
              y: nearestYRaw,
            }
          : null,
    },
    xDistancePx: 0,
    xPixel: markerXPixel,
    yDistancePx: 0,
    yPixel: markerYPixel,
    markerPoints: [
      {
        id: 'sample',
        xPixel: markerXPixel,
        yPixel: markerYPixel,
      },
    ],
  };
}

export function useHoverReadoutDebug({
  chartId,
  hoverEvent,
  mode = 'local',
  throttleMs = 100,
  logToConsole = false,
  readoutOptions = {},
}) {
  const { chartValues, getAccessors, getSeriesData, getSeriesScales } =
    useChartHelpers();
  const lastLogAtRef = useRef(0);

  const debugPayload = useMemo(() => {
    if (!hoverEvent) return null;

    const localX = Number(hoverEvent.localX);
    const localY = Number(hoverEvent.localY);

    if (!Number.isFinite(localX) || !Number.isFinite(localY)) {
      return null;
    }

    const hoverXValue = resolveHoverXValue({
      hoverEvent,
      hoverX: localX,
      xScale: null,
    });

    const seriesList = chartValues.options?.series || [];
    const pointLabelMode = readoutOptions.presentation === 'pointLabels';
    const snapDistanceKey = pointLabelMode
      ? null
      : getPointSnapDistanceKey(readoutOptions.snapTo);
    const plotBounds = getPlotBoundsFromChartValues(chartValues);
    const atSnappedX = snapDistanceKey === 'xDistancePx' ? new Map() : null;
    let snappedXPoint = null;

    const bySeries = seriesList
      .map((series, seriesIndex) => {
        if (
          series?.showInReadout === false ||
          !SUPPORTED_SERIES_TYPES.has(series?.type) ||
          (pointLabelMode &&
            (series.isVisible === false || !supportsPointLabels(series))) ||
          (snapDistanceKey &&
            (series.isVisible === false ||
              (series.type !== 'line' && series.type !== 'circle')))
        ) {
          return null;
        }

        const accessors = getAccessors(seriesIndex);
        const seriesData = getSeriesData(seriesIndex);
        const { xScale, yScale, axisKeys } = getSeriesScales(seriesIndex);
        const seriesUnits = resolveSeriesReadoutUnits({
          series,
          axisKeys,
          chartValues,
        });

        if (!xScale || !yScale || !Array.isArray(seriesData)) {
          return null;
        }

        const rectWidth = getSeriesRectWidth({
          accessors,
          innerWidth: chartValues.innerWidth,
          series,
          seriesIndex,
          seriesData,
          xScale,
        });
        const isOtherPinnedAxis =
          hoverEvent.source === 'programmatic' &&
          hoverEvent.axisKey !== axisKeys.x;
        const resolvedHoverXValue =
          pointLabelMode || snapDistanceKey || isOtherPinnedAxis
            ? resolveHoverXValue({ hoverX: localX, xScale })
            : (hoverXValue ??
              resolveHoverXValue({ hoverEvent, hoverX: localX, xScale }));

        if (series.type === 'matrix') {
          return summarizeMatrixSeriesPoint({
            accessors,
            axisKeys,
            seriesUnits,
            hoverX: localX,
            hoverY: localY,
            series,
            seriesData,
            seriesIndex,
            xScale,
            yScale,
          });
        }

        if (series.type === 'heatmap') {
          return summarizeHeatmapSeriesPoint({
            accessors,
            axisKeys,
            seriesUnits,
            hoverX: localX,
            hoverY: localY,
            series,
            seriesData,
            seriesIndex,
            xScale,
            yScale,
          });
        }

        if (series.type === 'contourGrid') {
          return summarizeContourGridSeriesPoint({
            accessors,
            axisKeys,
            seriesUnits,
            hoverX: localX,
            hoverY: localY,
            series,
            seriesData,
            seriesIndex,
            xScale,
            yScale,
          });
        }

        // Special handling for windBarbs with interpolate mode
        const rawMode = series?.readoutSamplingMode;
        const windBarbsInterpolate =
          series.type === 'windBarbs' && rawMode === 'interpolate';
        if (windBarbsInterpolate) {
          const interpolated = summarizeWindBarbsInterpolatedPoint({
            accessors,
            axisKeys,
            seriesUnits,
            hoverX: localX,
            hoverY: localY,
            series,
            seriesData,
            seriesIndex,
            xScale,
            yScale,
          });
          if (interpolated) return interpolated;
        }

        let nearest = null;
        const xExtent = getSeriesXExtent({
          accessors,
          seriesData,
          ignoreMissingX: pointLabelMode,
        });

        const summarizePoint = (sample) =>
          summarizeSeriesPoint({
            accessors,
            axisKeys,
            seriesUnits,
            hoverX: localX,
            hoverY: localY,
            rectWidth,
            readoutOptions,
            series,
            seriesIndex,
            xScale,
            yScale,
            pointLabelBounds: pointLabelMode ? plotBounds : null,
            ...sample,
          });
        seriesData.forEach((datum, dataIndex) => {
          const summary = summarizePoint({
            dataIndex,
            datum,
            nearestXDistance: nearest?.xDistancePx ?? Infinity,
          });

          if (!summary) return;
          if (pointLabelMode) {
            nearest = summary;
            return;
          }
          if (
            snapDistanceKey &&
            (summary.values.y == null ||
              !Number.isFinite(Number(summary.values.y)) ||
              !Number.isFinite(summary.yPixel) ||
              summary.xPixel < plotBounds.left ||
              summary.xPixel > plotBounds.right ||
              summary.yPixel < plotBounds.top ||
              summary.yPixel > plotBounds.bottom)
          ) {
            return;
          }

          if (atSnappedX) {
            // Collect matches while scanning so a series' earlier midpoint tie
            // at a different x cannot hide its sample at the winning x.
            if (
              !snappedXPoint ||
              summary.xDistancePx < snappedXPoint.xDistancePx
            ) {
              snappedXPoint = summary;
              atSnappedX.clear();
              atSnappedX.set(seriesIndex, summary);
            } else if (
              !atSnappedX.has(seriesIndex) &&
              axisKeys.x === snappedXPoint.axisKeys.x &&
              toComparable(summary.values.x) ===
                toComparable(snappedXPoint.values.x)
            ) {
              atSnappedX.set(seriesIndex, summary);
            }
          }

          if (
            snapDistanceKey
              ? !nearest || summary[snapDistanceKey] < nearest[snapDistanceKey]
              : isBetterByXThenDistance(summary, nearest)
          ) {
            nearest = summary;
          }
        });

        if (
          pointLabelMode &&
          rawMode === 'interpolate' &&
          supportsPointLabelInterpolation(series.type, xScale, yScale) &&
          !(
            nearest &&
            (nearest.xPixel === localX ||
              toComparable(nearest.values.x) ===
                toComparable(resolvedHoverXValue))
          )
        ) {
          const interpolation = findPointLabelInterpolation(
            seriesData,
            accessors.x,
            resolvedHoverXValue,
          );
          const interpolated = interpolation
            ? summarizePoint({ dataIndex: null, interpolation })
            : null;
          // Plain area whiskers are discrete marks, even when the band's
          // edges interpolate at the guide. Keep each whisker's own sample x.
          const whiskers =
            nearest?.pointLabelAnchors
              .filter(({ role }) => role === 'whiskers')
              .map((point) => ({
                ...point,
                sampleX: nearest.values.x,
                sampling: 'nearest',
              })) ?? [];
          nearest = interpolated
            ? {
                ...interpolated,
                pointLabelAnchors: [
                  ...interpolated.pointLabelAnchors,
                  ...whiskers,
                ],
              }
            : whiskers.length
              ? { ...nearest, pointLabelAnchors: whiskers }
              : null;
        }

        if (!nearest) return null;

        const boxBounds =
          series.type === 'boxPlot'
            ? getBoxPlotBounds({
                x: xScale(nearest.values.x),
                width: rectWidth,
                alignment: series.alignment,
              })
            : null;
        const getAvailability = (point) =>
          getSeriesXAvailability({
            containsHoverX:
              (pointLabelMode && typeof xScale.bandwidth === 'function') ||
              (boxBounds != null &&
                localX >= boxBounds.left &&
                localX <= boxBounds.right),
            hoverXValue: resolvedHoverXValue,
            nearest: point,
            policy: snapDistanceKey
              ? 'anyDistance'
              : resolveReadoutXEligibility(series, readoutOptions),
            tolerance: resolveReadoutXTolerance(series, readoutOptions),
            xExtent,
          });

        const availability = getAvailability(nearest);
        if (availability.status !== 'available') {
          if (resolveMissingSeriesMode(readoutOptions) === 'omit') return null;
          return buildUnavailableSeriesSummary({
            availability,
            axisKeys,
            nearest,
            series,
            seriesIndex,
            seriesUnits,
          });
        }

        Object.assign(nearest, availability);
        const matchedPoint = atSnappedX?.get(seriesIndex);
        if (matchedPoint && matchedPoint !== nearest) {
          Object.assign(matchedPoint, getAvailability(matchedPoint));
        }

        return nearest;
      })
      .filter(Boolean);

    const distanceKey = snapDistanceKey ?? 'distancePx';
    bySeries.sort((a, b) => a[distanceKey] - b[distanceKey]);

    if (bySeries.length === 0) return null;

    const isInsidePlot =
      localX >= plotBounds.left &&
      localX <= plotBounds.right &&
      localY >= plotBounds.top &&
      localY <= plotBounds.bottom;

    return {
      mode,
      timestamp: Number.isFinite(Number(hoverEvent.timestamp))
        ? Number(hoverEvent.timestamp)
        : null,
      sourceChartId:
        hoverEvent.source === 'programmatic'
          ? hoverEvent.sourceChartId
          : hoverEvent.sourceChartId || chartId,
      chartId,
      isInsidePlot,
      coordinates: {
        local: {
          x: localX,
          y: localY,
        },
        normalized: {
          x: Number.isFinite(Number(hoverEvent.normalizedX))
            ? Number(hoverEvent.normalizedX)
            : null,
          y: Number.isFinite(Number(hoverEvent.normalizedY))
            ? Number(hoverEvent.normalizedY)
            : null,
        },
        client: {
          x: Number.isFinite(Number(hoverEvent.clientX))
            ? Number(hoverEvent.clientX)
            : null,
          y: Number.isFinite(Number(hoverEvent.clientY))
            ? Number(hoverEvent.clientY)
            : null,
        },
      },
      nearest: {
        overall: bySeries[0] || null,
        bySeries,
        ...(atSnappedX && { atSnappedX: [...atSnappedX.values()] }),
      },
      plotBounds,
    };
  }, [
    chartId,
    chartValues,
    getAccessors,
    getSeriesData,
    getSeriesScales,
    hoverEvent,
    mode,
    readoutOptions,
  ]);

  useEffect(() => {
    if (!debugPayload || !logToConsole) return;

    const now = Date.now();
    // Throttle logs to keep console output readable while hovering.
    if (now - lastLogAtRef.current < throttleMs) {
      return;
    }

    lastLogAtRef.current = now;

    if (typeof console === 'undefined' || typeof console.debug !== 'function') {
      return;
    }

    console.debug('[wizard-charts][hover-readout]', debugPayload);
  }, [debugPayload, logToConsole, throttleMs]);

  return debugPayload;
}
