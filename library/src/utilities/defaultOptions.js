import { DEFAULT_TICK_COLLISION_MIN_GAP } from './constants';

export const dataVizColors = {
  seaGreen: '#0FB5AE',
  palatinateBlue: '#4046CA',
  tangerine: '#F68511',
  magenta: '#DE3D82',
  tropicalIndigo: '#7E84FA',
  malachite: '#72E06A',
  azure: '#147AF3',
  violet: '#7326D3',
  yellow: '#E8C600',
  alloyOrange: '#CB5D00',
  green: '#008F5D',
  lime: '#BCE931',
};

export const defaultAxisOptions = {
  type: 'linear', // band, linear, log, time
  timeZone: 'local', // only used by time axes
  // default domain will compute max and min from data
  domainMin: undefined, // optionally provide a min domain
  domainMax: undefined, // optionally provide a max domain
  isReversed: false, // reverse the scale direction (e.g. right-to-left or top-to-bottom)
  displayUnits: true,
  units: '',
  label: {
    text: '',
    fontSize: 14,
    fontWeight: 700,
    fontFamily: 'inherit',
    fontColor: 'currentColor',
  },
  hasAxisLine: true,
  hasGridLines: false,
  includeLineMarkersInDomain: false,
  nice: false,
  className: '',
  strokeAxis: '#404040',
  strokeGrid: '#404040',
  strokeWidth: 1,
  sx: {},
  lineMarkers: [],
  // tick props
  ticks: {
    values: [],
    labels: [],
    amount: 10, // hint for generated continuous tick count when values is empty
    angle: 0,
    reduceLabels: true,
    collisionMinGap: DEFAULT_TICK_COLLISION_MIN_GAP,
    length: 5,
    labelPadding: 5,
    fontFamily: 'inherit',
    fontSize: 12,
    fontWeight: 400,
    fontColor: 'currentColor',
    formatter: null, // optional formatting function for ticks
  },
};

export const defaultLineMarkerOptions = {
  isVisible: true,
  stroke: '#404040',
  strokeWidth: 1,
  strokeDasharray: null,
  className: '',
  sx: {},
  label: '',
  labelAngle: 0,
  placement: 'top-right',
  padding: 8,
  fontFamily: 'inherit',
  fontSize: 12,
  fontWeight: 700,
  fontColor: 'currentColor',
  labelBackgroundFill: '',
  labelBackgroundOpacity: 1,
  labelBackgroundStroke: '',
  labelBackgroundStrokeWidth: 1,
  labelCornerRadius: 4,
  labelPadding: 4,
};

export const defaultOptions = {
  clipToChartArea: false,
  series: [],
  textPlots: [],
  axes: {
    x: defaultAxisOptions,
    y: defaultAxisOptions,
    x2: defaultAxisOptions,
    y2: defaultAxisOptions,
  },
  legend: {
    enabled: true,
    gap: 8,
    rowGap: 8,
    itemGap: 16,
    markerSize: 12,
    fontFamily: 'inherit',
    fontSize: 12,
    fontWeight: 500,
    fontColor: 'currentColor',
    colorbar: {
      width: 120,
      height: 10,
      tickGap: 4,
      tickFontSize: 10,
      tickFontWeight: 400,
    },
    className: '',
    sx: {},
  },
  zoom: {
    enabled: true,
    wheelEnabled: true,
    dragEnabled: true,
    panEnabled: true,
    rightClickResetEnabled: true,
    modifierKey: 'ctrl', // 'ctrl' | 'shift' | 'alt' | 'meta'
    panCursor: 'move',
    wheelZoomSpeed: 0.1,
    minWindow: 0,
    minDragPixels: 4,
    dragBox: {
      fill: '#147AF333',
      stroke: '#147AF3',
      strokeWidth: 1,
    },
  },
  readout: {
    presentation: 'tooltip', // 'tooltip' | 'pointLabels'
    hoverMode: 'local',
    snapTo: 'none', // 'none' | 'nearestPoint' | 'nearestXPoint' | 'nearestYPoint'
    showVerticalLine: true,
    showTooltip: true,
    className: '',
    sx: {},
    tooltip: {
      fill: '#171717',
      fillOpacity: 0.95,
      stroke: '#404040',
      strokeWidth: 1,
      cornerRadius: 6,
      zIndex: 1000,
      className: '',
      sx: {},
    },
    pointLabels: {
      show: true,
      fields: {
        value: true,
        median: true,
        mean: true,
        bounds: false,
        whiskers: false,
      },
      font: {
        fontFamily: 'inherit',
        fontSize: 12,
        fontWeight: 400,
        fontColor: 'currentColor',
        haloColor: '#ffffff',
        haloWidth: 3,
      },
      styles: {},
      collisionFallback: 'omit', // 'omit' | 'overlap' | 'nudge'
      minGap: 2,
      maxDrift: 24,
    },
    displayUnits: true,
    rowOrder: 'seriesIndex', // 'seriesIndex' | 'distance'
    xEligibility: 'withinBounds', // 'withinBounds' | 'withinTolerance' | 'anyDistance'
    xTolerance: undefined, // data-domain units; Date/time axes use milliseconds
    missingSeries: 'placeholder', // 'placeholder' | 'omit'
    missingText: '---',
    boxPlotFields: 'auto', // 'auto' | key | key[]
    areaFields: 'auto', // area + areaStacked: 'auto' | field id | field id[] (area also supports legacy y/q1/q3/min/max aliases)
    titleFormatter: null, // optional formatting function for title x value
    valueFormatter: null, // optional formatting function for row values
    padding: { x: 8, y: 8 },
    rowGap: 4,
    title: {
      fontSize: 12,
      fontWeight: 700,
      fontFamily: 'inherit',
      fontColor: 'currentColor',
    },
    row: {
      fontSize: 12,
      fontWeight: 400,
      fontFamily: 'inherit',
      fontColor: 'currentColor',
    },
    showPointMarkers: true,
    tooltipOffset: 12,
    markerRadius: 4,
    markerStroke: '#ffffff',
    markerStrokeWidth: 1.25,
    markerFill: 'none',
    debug: false,
  },
  animationDuration: 1000, // in ms
};

export const defaultTextPlotOptions = {
  isVisible: true,
  selection: { mode: 'auto', priority: 'uniform' },
  offset: [0, -10],
  collision: 'hide',
  overflow: 'hide',
  minGap: 6,
  precision: undefined,
  units: undefined,
  displayUnits: true,
  valueFormatter: null,
  fontFamily: 'inherit',
  fontSize: 12,
  fontWeight: 700,
  fontColor: 'currentColor',
  haloColor: '#ffffff',
  haloWidth: 3,
  className: '',
  sx: {},
};

export const defaultSeriesOptions = {
  type: 'line', // line, bar, boxPlot, circle, area, areaStacked, matrix, heatmap, contourGrid
  name: undefined,
  xKey: 'x',
  yKey: 'y',
  units: '',
  displayUnits: true,
  readoutPrecision: undefined,
  readoutRole: undefined, // 'mean' for scalar point labels
  pointLabelLabels: undefined, // per-field text overrides for SVG point labels
  readoutXEligibility: undefined, // 'withinBounds' | 'withinTolerance' | 'anyDistance'
  readoutXTolerance: undefined, // data-domain units; Date/time axes use milliseconds
  // optional per-series dataset; falls back to root-level data when omitted
  data: undefined,
  // if these are true, it will pull from the secondary x2 or y2 axis options
  // instead of the primary x and y
  isSecondaryYAxis: false,
  isSecondaryXAxis: false,
  isVisible: true,
  showInLegend: true,
  showInReadout: true,
  stroke: null,
  fill: null,
  className: '',
  sx: {},
};

// this gets utilized by the getAccessors function in dataUtilities to determine
// which keys to pull from the data for each series
export const seriesAccessorProps = {
  x: ['xKey', 'minXKey', 'q1XKey', 'medianXKey', 'q3XKey', 'maxXKey'],
  y: ['yKey', 'minYKey', 'q1YKey', 'medianYKey', 'q3YKey', 'maxYKey'],
  value: ['valueKey', 'labelKey', 'speedKey', 'directionKey'],
};

/**
 * defaults for the different plots -----------------------------------
 * These get options get appended to the default series options
 */
export const defaultLineOptions = {
  className: '',
  fill: 'none',
  isVisible: true,
  stroke: dataVizColors.tropicalIndigo,
  strokeWidth: 2,
  sx: {},
};

export const defaultBarOptions = {
  alignment: 'center',
  cornerRadius: 2,
  className: '',
  fill: dataVizColors.tropicalIndigo,
  isVisible: true,
  paddingFactor: 0.8,
  // set true to stack bars that share the same x values
  stacked: false,
  // when stacked=true, set true to cumulatively sum bar values
  isCumulative: false,
  stroke: 'none',
  strokeWidth: 2,
  sx: {},
};

export const defaultBoxPlotOptions = {
  alignment: 'center',
  cornerRadius: 2,
  className: '',
  fill: dataVizColors.tropicalIndigo,
  isVisible: true,
  paddingFactor: 0.8,
  // `stroke` applies to the box outline
  stroke: 'none',
  strokeMedian: '#ffffff88',
  strokeWhisker: dataVizColors.tropicalIndigo,
  strokeWidth: 2,
  sx: {},
};

export const defaultCircleOptions = {
  className: '',
  fill: dataVizColors.tropicalIndigo,
  isVisible: true,
  stroke: 'none',
  radius: 4,
  sx: {},
};

export const defaultAreaOptions = {
  className: '',
  fill: `${dataVizColors.tropicalIndigo}88`,
  isVisible: true,
  // Optional field ids/labels used by readout.areaFields selection.
  // When omitted, ids default to lower/median/upper/min/max semantics.
  lowerField: undefined,
  lowerLabel: undefined,
  medianField: undefined,
  medianLabel: undefined,
  upperField: undefined,
  upperLabel: undefined,
  minField: undefined,
  minLabel: undefined,
  maxField: undefined,
  maxLabel: undefined,
  // `stroke` applies to outline of area
  stroke: 'none',
  strokeWhisker: dataVizColors.tropicalIndigo,
  strokeWidth: 2,
  sx: {},
};

export const defaultAreaStackedOptions = {
  className: '',
  isVisible: true,
  // Supports string or per-band array values.
  fill: `${dataVizColors.tropicalIndigo}33`,
  stroke: 'none',
  strokeWidth: 1,
  // AreaStacked uses explicit band definitions rather than q1/q3 keys.
  bands: [],
  // Optional median line rendered above the stacked bands.
  medianKey: undefined,
  medianField: undefined,
  medianLabel: '50th',
  medianStroke: dataVizColors.tropicalIndigo,
  medianStrokeWidth: 2,
  medianIsVisible: true,
  sx: {},
};

export const defaultMatrixOptions = {
  className: '',
  xKey: 'x',
  yKey: 'y',
  valueKey: 'value',
  labelKey: undefined,
  thresholds: undefined,
  colors: ['#edf8fb', '#b2e2e2', '#66c2a4', '#2ca25f', '#006d2c'],
  timeAnchor: 'center', // 'start' | 'center' | 'end'
  cellPadding: 1,
  cellWidthFactor: 1,
  fill: dataVizColors.tropicalIndigo,
  stroke: '#20202055',
  strokeWidth: 0,
  showLabels: false,
  labelFormatter: null,
  labelColor: '#f2f2f2',
  labelFontSize: 10,
  labelFontWeight: 600,
  missingCellMode: 'sparse',
  isVisible: true,
  sx: {},
};

export const defaultHeatmapOptions = {
  className: '',
  xKey: 'x',
  yKey: 'y',
  valueKey: 'value',
  thresholds: undefined,
  colors: ['#edf8fb', '#b2e2e2', '#66c2a4', '#2ca25f', '#006d2c'],
  fill: '#d6e6f2',
  resolution: 16,
  interpolationMethod: 'idw',
  idwPower: 2,
  idwNeighbors: 8,
  showContourFill: true,
  fillOpacity: 0.85,
  showContourLines: true,
  contourLineColor: null,
  contourLineWidth: 1,
  contourLineOpacity: 0.85,
  isVisible: true,
  sx: {},
};

export const defaultWindBarbsOptions = {
  className: '',
  xKey: 'x',
  yKey: 'y',
  speedKey: 'speed',
  directionKey: 'direction',
  // color applies to all strokes and pennant fills
  color: '#404040',
  // pixel length of the barb staff
  size: 20,
  strokeWidth: 1.5,
  // readout sampling strategy for values at pointer x/y
  readoutSamplingMode: 'nearest', // 'interpolate' | 'nearest'
  isVisible: true,
  sx: {},
};

export const defaultContourGridOptions = {
  className: '',
  xKey: 'x',
  yKey: 'y',
  valueKey: 'value',
  thresholds: undefined,
  colors: ['#edf8fb', '#b2e2e2', '#66c2a4', '#2ca25f', '#006d2c'],
  fill: '#d6e6f2',
  showContourFill: true,
  fillOpacity: 0.85,
  showContourLines: true,
  contourLineColor: null,
  contourLineWidth: 1,
  contourLineOpacity: 0.85,
  // readout sampling strategy for values at pointer x/y
  readoutSamplingMode: 'interpolate', // 'interpolate' | 'nearest'
  isVisible: true,
  sx: {},
};
