import {
  formatReadoutEntryValue,
  formatReadoutXValue,
  formatSeriesReadoutText,
  getPointSnapDistanceKey,
  resolveSeriesReadoutDetailLines,
  resolveSeriesReadoutEntries,
} from '../utilities/readoutHelpers.js';
import { defaultOptions } from '../utilities/defaultOptions.js';

function getPointLabelMarkers(summary, options, series) {
  const defaultFields = defaultOptions.readout.pointLabels.fields;
  return (summary.pointLabelAnchors ?? [])
    .filter(
      ({ role }) => options.pointLabels?.fields?.[role] ?? defaultFields[role],
    )
    .map((entry) => {
      const override = series.pointLabelLabels?.[entry.key];
      const label = typeof override === 'string' ? override : entry.label;
      const valueText = formatReadoutEntryValue(
        summary,
        { ...entry, label },
        label ? 'detail' : 'row',
        options,
      );
      return {
        id: entry.id,
        xPixel: entry.xPixel,
        yPixel: entry.yPixel,
        fieldKey: entry.key,
        role: entry.role,
        text: label ? `${label}: ${valueText}` : valueText,
        sampleX: entry.sampleX ?? summary.sampleX ?? summary.values?.x,
        sampling: entry.sampling ?? summary.sampling ?? 'nearest',
      };
    });
}

export function buildReadoutModel({
  hoverEvent,
  readoutData,
  options = {},
  axisKey = 'x',
  series = [],
  getSeriesData,
}) {
  if (!hoverEvent || !readoutData?.isInsidePlot) return null;

  const summaries = readoutData.nearest?.bySeries || [];
  const pointLabelMode = options.presentation === 'pointLabels';
  const snapDistanceKey = pointLabelMode
    ? null
    : getPointSnapDistanceKey(options.snapTo);
  let selectedSummaries = summaries;
  let nearestPoint = null;
  if (snapDistanceKey === 'xDistancePx') {
    selectedSummaries = readoutData.nearest?.atSnappedX ?? [];
    nearestPoint = selectedSummaries[0] ?? null;
  } else if (snapDistanceKey) {
    nearestPoint = summaries.reduce((nearest, summary) => {
      if (
        (summary.seriesType !== 'line' && summary.seriesType !== 'circle') ||
        (summary.status && summary.status !== 'available') ||
        summary.dataIndex == null ||
        summary.values?.x == null ||
        !Number.isFinite(summary[snapDistanceKey]) ||
        !Number.isFinite(summary.xPixel) ||
        !Number.isFinite(summary.yPixel)
      ) {
        return nearest;
      }
      return !nearest || summary[snapDistanceKey] < nearest[snapDistanceKey]
        ? summary
        : nearest;
    }, null);
    selectedSummaries = nearestPoint ? [nearestPoint] : [];
  }

  const rows = selectedSummaries.map((summary) => {
    const config = series[summary.seriesIndex] || {};
    const status = summary.status || 'available';
    const isAvailable = status === 'available';
    const isInterpolated =
      (isAvailable && pointLabelMode && summary.sampling === 'interpolate') ||
      (isAvailable && summary.seriesType === 'heatmap') ||
      (isAvailable &&
        summary.seriesType === 'contourGrid' &&
        summary.values?.samplingMode !== 'nearest') ||
      (isAvailable &&
        summary.seriesType === 'windBarbs' &&
        summary.dataIndex == null);

    return {
      id: config.id ?? summary.seriesIndex,
      status,
      seriesIndex: summary.seriesIndex,
      seriesType: summary.seriesType,
      axisKeys: summary.axisKeys,
      label: summary.seriesName,
      color: summary.readoutColor || '#d4d4d4',
      units: summary.seriesUnits,
      values: summary.values,
      sampling: isInterpolated ? 'interpolate' : 'nearest',
      dataIndex:
        isAvailable && !isInterpolated ? (summary.dataIndex ?? null) : null,
      datum:
        isAvailable && !isInterpolated && summary.dataIndex != null
          ? (getSeriesData?.(summary.seriesIndex)?.[summary.dataIndex] ?? null)
          : null,
      entries: resolveSeriesReadoutEntries(summary, options),
      text: formatSeriesReadoutText(summary, options),
      detailLines: resolveSeriesReadoutDetailLines(summary, options),
      distancePx: summary.distancePx,
      xDistanceValue: summary.xDistanceValue ?? null,
      xExtent: summary.xExtent ?? null,
      sampleX: summary.sampleX ?? summary.values?.x ?? null,
      xPixel: summary.xPixel,
      yPixel: summary.yPixel,
      markerPoints: !isAvailable
        ? []
        : pointLabelMode
          ? getPointLabelMarkers(summary, options, config)
          : summary.markerPoints || [],
    };
  });

  rows.sort((first, second) => {
    if (
      options.rowOrder === 'distance' &&
      first.distancePx !== second.distancePx
    ) {
      return first.distancePx - second.distancePx;
    }
    return first.seriesIndex - second.seriesIndex;
  });

  if (!rows.length) return null;

  const xValue = nearestPoint ? nearestPoint.values.x : hoverEvent.xValue;
  const selectedAxisKey = nearestPoint ? nearestPoint.axisKeys.x : axisKey;

  return {
    chartId: readoutData.chartId,
    sourceChartId: readoutData.sourceChartId,
    mode: readoutData.mode,
    ...(hoverEvent.source === 'programmatic' && { source: hoverEvent.source }),
    xValue,
    axisKey: selectedAxisKey,
    title: formatReadoutXValue(xValue, options.titleFormatter, {
      axisKey: selectedAxisKey,
    }),
    local: { x: hoverEvent.localX, y: hoverEvent.localY },
    ...(nearestPoint && {
      anchor: { x: nearestPoint.xPixel, y: nearestPoint.yPixel },
      pointerXValue: hoverEvent.xValue,
    }),
    sourceClient: {
      x: hoverEvent.clientX ?? null,
      y: hoverEvent.clientY ?? null,
    },
    rows,
  };
}

export function placeReadout({ anchor, bounds, width, height, offset = 12 }) {
  const availableWidth = Math.max(0, bounds.right - bounds.left);
  const availableHeight = Math.max(0, bounds.bottom - bounds.top);
  if (!availableWidth || !availableHeight) return null;

  const boxWidth = Math.min(Math.max(0, width), availableWidth);
  const boxHeight = Math.min(Math.max(0, height), availableHeight);
  const gap = Number.isFinite(offset) ? Math.max(0, offset) : 12;
  const rightSpace = bounds.right - anchor.x - gap;
  const leftSpace = anchor.x - gap - bounds.left;
  const useLeft = rightSpace < boxWidth && leftSpace > rightSpace;
  const desiredLeft = useLeft ? anchor.x - gap - boxWidth : anchor.x + gap;

  return {
    left: Math.max(bounds.left, Math.min(desiredLeft, bounds.right - boxWidth)),
    top: Math.max(
      bounds.top,
      Math.min(anchor.y - boxHeight / 2, bounds.bottom - boxHeight),
    ),
    maxWidth: availableWidth,
    maxHeight: availableHeight,
  };
}
