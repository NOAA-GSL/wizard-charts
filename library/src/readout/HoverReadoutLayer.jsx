import { useEffect, useMemo } from 'react';
import {
  useHoverStoreSnapshot,
  useReadoutPins,
} from '../context/HoverPointProvider';
import { useChartHelpers } from '../hooks/useChartHelpers';
import { useHoverReadoutDebug } from '../hooks/useHoverReadoutDebug';
import { axisHasMappedSeries } from '../utilities/dataUtilities';
import { getPlotBoundsFromChartValues } from '../utilities/measurements';
import Readout from './Readout';
import { buildReadoutModel } from './readoutModel';
import { getChartControllerInternal } from '../hooks/useChartController';

function resolveBandValueAtPixel(scale, pixel) {
  const domain = scale?.domain?.() || [];
  if (!Array.isArray(domain) || domain.length === 0) return null;

  const bandwidth = scale.bandwidth();
  if (!Number.isFinite(bandwidth) || bandwidth <= 0) return null;

  let nearestValue = null;
  let nearestDistance = Infinity;

  domain.forEach((value) => {
    const start = scale(value);
    if (!Number.isFinite(start)) return;

    const center = start + bandwidth / 2;
    const distance = Math.abs(center - pixel);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestValue = value;
    }
  });

  return nearestValue;
}

function resolveScaleValueAtPixel(scale, pixel) {
  if (!scale || !Number.isFinite(pixel)) return null;

  if (typeof scale.invert === 'function') {
    const value = scale.invert(pixel);
    return value == null ? null : value;
  }

  if (typeof scale.bandwidth === 'function') {
    return resolveBandValueAtPixel(scale, pixel);
  }

  return null;
}

function resolveScalePixelForValue(scale, value) {
  if (!scale || value == null) return null;

  const basePixel = scale(value);
  if (!Number.isFinite(basePixel)) return null;

  if (typeof scale.bandwidth === 'function') {
    const bandwidth = scale.bandwidth();
    if (Number.isFinite(bandwidth)) {
      return basePixel + bandwidth / 2;
    }
  }

  return basePixel;
}

function resolvePinnedHoverEvent(
  pinValue,
  scale,
  plotBounds,
  axisKey,
  sourceChartId,
) {
  if (!scale || plotBounds.width <= 0 || plotBounds.height <= 0) return null;

  const domain = scale.domain();
  if (typeof scale.invert === 'function') {
    const first = Number(domain[0]);
    const last = Number(domain.at(-1));
    if (
      !(pinValue >= Math.min(first, last) && pinValue <= Math.max(first, last))
    ) {
      return null;
    }
  } else if (typeof scale.bandwidth !== 'function') {
    return null;
  }

  const xValue = domain[0] instanceof Date ? new Date(pinValue) : pinValue;
  const localX = resolveScalePixelForValue(scale, xValue);
  if (localX == null || localX < plotBounds.left || localX > plotBounds.right) {
    return null;
  }

  return {
    source: 'programmatic',
    sourceChartId,
    axisKey,
    localX,
    localY: plotBounds.top + plotBounds.height / 2,
    xValue,
  };
}

function HoverReadoutLayer({
  chartId,
  hoverStore,
  mode,
  readoutOptions,
  plotBoundsRef,
  xValueResolverRef,
  xScaleRef,
  x2ScaleRef,
  svgRef,
  controller,
  ReadoutComponent,
}) {
  const { chartValues, computedScales, getSeriesData } = useChartHelpers();
  const { chartPin, groupPin } = useReadoutPins(controller, mode);
  const pinValue = chartPin ?? groupPin;
  const isPinned = pinValue != null;
  const pinSourceChartId = chartPin != null ? chartId : null;
  const sharedHoverEvent = useHoverStoreSnapshot(hoverStore, !isPinned);
  const plotBounds = useMemo(
    () => getPlotBoundsFromChartValues(chartValues),
    [chartValues],
  );

  const primaryXScale = computedScales.x?.scale;
  const secondaryXScale = computedScales.x2?.scale;

  const readoutXScale = useMemo(() => {
    const seriesList = chartValues.options?.series || [];
    const hasPrimary = axisHasMappedSeries(seriesList, 'x');
    const hasSecondary = axisHasMappedSeries(seriesList, 'x2');

    if (hasPrimary && primaryXScale) return primaryXScale;
    if (hasSecondary && secondaryXScale) return secondaryXScale;

    return primaryXScale || secondaryXScale;
  }, [chartValues.options?.series, primaryXScale, secondaryXScale]);
  const axisKey = readoutXScale === primaryXScale ? 'x' : 'x2';

  useEffect(() => {
    plotBoundsRef.current = plotBounds;

    return () => {
      if (plotBoundsRef.current === plotBounds) {
        plotBoundsRef.current = null;
      }
    };
  }, [plotBounds, plotBoundsRef]);

  useEffect(() => {
    xValueResolverRef.current = (localX) =>
      resolveScaleValueAtPixel(readoutXScale, localX);

    return () => {
      xValueResolverRef.current = () => null;
    };
  }, [readoutXScale, xValueResolverRef]);

  useEffect(() => {
    if (xScaleRef) xScaleRef.current = primaryXScale || null;
    if (x2ScaleRef) x2ScaleRef.current = secondaryXScale || null;

    return () => {
      if (xScaleRef) xScaleRef.current = null;
      if (x2ScaleRef) x2ScaleRef.current = null;
    };
  }, [primaryXScale, secondaryXScale, xScaleRef, x2ScaleRef]);

  const hoverEvent = useMemo(() => {
    if (pinValue != null) {
      return resolvePinnedHoverEvent(
        pinValue,
        readoutXScale,
        plotBounds,
        axisKey,
        pinSourceChartId,
      );
    }
    if (!sharedHoverEvent) return null;
    if (mode !== 'global') return sharedHoverEvent;

    const xValue = sharedHoverEvent.xValue;
    if (xValue == null || !readoutXScale) return null;

    // Align cross-chart readouts by x-domain value, not raw pixel ratio.
    const localX = resolveScalePixelForValue(readoutXScale, xValue);
    if (!Number.isFinite(localX)) return null;

    if (localX < plotBounds.left || localX > plotBounds.right) {
      return null;
    }

    const normalizedPlotY = Number(sharedHoverEvent.normalizedPlotY);
    const localY = Number.isFinite(normalizedPlotY)
      ? plotBounds.top + normalizedPlotY * plotBounds.height
      : Number(sharedHoverEvent.localY);

    return Number.isFinite(localX) && Number.isFinite(localY)
      ? {
          ...sharedHoverEvent,
          localX,
          localY,
        }
      : null;
  }, [
    axisKey,
    mode,
    pinSourceChartId,
    pinValue,
    plotBounds,
    readoutXScale,
    sharedHoverEvent,
  ]);

  const samplingOptions = useMemo(
    () => (isPinned ? { ...readoutOptions, snapTo: 'none' } : readoutOptions),
    [isPinned, readoutOptions],
  );

  // Readout payload is computed in a dedicated hook so ChartContainer stays focused on routing events.
  const readoutData = useHoverReadoutDebug({
    chartId,
    hoverEvent,
    mode,
    throttleMs: 100,
    logToConsole: Boolean(readoutOptions?.debug),
    readoutOptions: samplingOptions,
  });

  const model = useMemo(
    () =>
      buildReadoutModel({
        hoverEvent,
        readoutData,
        options: samplingOptions,
        axisKey,
        series: chartValues.options?.series,
        getSeriesData,
      }),
    [
      hoverEvent,
      readoutData,
      samplingOptions,
      axisKey,
      chartValues.options?.series,
      getSeriesData,
    ],
  );
  const internal = getChartControllerInternal(controller);

  useEffect(() => {
    internal?.setReadoutState(model);
  }, [internal, model]);

  useEffect(() => () => internal?.setReadoutState(null), [internal]);

  return (
    <Readout
      model={model}
      options={readoutOptions}
      svgRef={svgRef}
      ReadoutComponent={ReadoutComponent}
    />
  );
}

export default HoverReadoutLayer;
