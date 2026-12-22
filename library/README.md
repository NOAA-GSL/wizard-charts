# WIZARD Charts

WIZARD Charts is a React charting library built on top of D3 for weather and forecast-oriented visualizations.

## Table of Contents

- [Installation](#installation)
- [Release Notes](#release-notes)
- [Quick Start](#quick-start)
- [ChartContainer Props](#chartcontainer-props)
- [Dynamic Margins](#dynamic-margins)
- [Data Model](#data-model)
- [Options Overview](#options-overview)
- [Plot Clipping](#plot-clipping)
- [Zoom](#zoom)
- [Text Plots](#text-plots)
- [Hover Readout](#hover-readout)
- [Series Configuration](#series-configuration)
- [Legend](#legend)
- [Combining Multiple Plot Types](#combining-multiple-plot-types)
- [Per-Plot Defaults](#per-plot-defaults)
- [Axis Configuration](#axis-configuration)
- [Secondary Axes](#secondary-axes)
- [Utility Exports](#utility-exports)
- [Notes and Gotchas](#notes-and-gotchas)

## Installation

`d3` is a peer dependency and must be installed alongside WIZARD Charts.

```bash
npm install @noaa-gsl/wizard-charts d3
```

## Release Notes

See [CHANGELOG.md](https://github.com/NOAA-GSL/wizard-charts/blob/main/library/CHANGELOG.md) for user-facing updates by release.

## Quick Start

Import the stylesheet once in your app entrypoint or global styles location:

```jsx
import '@noaa-gsl/wizard-charts/styles.css';
```

Render a `ChartContainer` with `data` and `options`:

```jsx
import { ChartContainer } from '@noaa-gsl/wizard-charts';

const data = [
  {
    date: new Date('2026-01-01'),
    temp: { mean: 30, p90: 38 },
  },
  {
    date: new Date('2026-01-02'),
    temp: { mean: 27, p90: 35 },
  },
];

const options = {
  series: [
    {
      type: 'line',
      xKey: 'date',
      yKey: 'temp.mean',
      stroke: '#147AF3',
    },
  ],
  axes: {
    x: { type: 'time' },
    y: { type: 'linear', nice: true },
  },
};

<ChartContainer
  margin={{ left: 40, top: 'auto', right: 'auto', bottom: 'auto' }}
  data={data}
  options={options}
  sx={{ border: '1px solid #737373' }}
/>;
```

## ChartContainer Props

```tsx
type ChartContainerProps = {
  height?: number | 'auto';
  width?: number | 'auto';
  margin?: {
    top?: number | 'auto';
    right?: number | 'auto';
    bottom?: number | 'auto';
    left?: number | 'auto';
  };
  data: unknown[] | Record<string, unknown[]>;
  options: ChartOptions;
  controller?: ReturnType<typeof useChartController>['controller'];
  ReadoutComponent?: React.ComponentType<{
    readout: ReadoutState;
    options: ChartOptions['readout'];
  }>;
  children?: React.ReactNode;
  className?: string;
  sx?: React.CSSProperties;
};
```

`margin` defaults to `{ top: 'auto', right: 'auto', bottom: 'auto', left: 'auto' }`.

`width` and `height` default to `'auto'` (100% of the parent container on that dimension). If you provide one or both as numbers, only those dimensions are fixed.

`width` and `height` define the chart's outer SVG box. Internal chart layout (scales, axes, and plot area) is measured from the SVG content box, so `box-sizing: border-box` with `border` and/or `padding` in `sx` is accounted for automatically.

Series and axis reference markers inside `ChartContainer` are not globally clipped by default, allowing edge glyphs such as circles and box plots to extend into the margins. Set `options.clipToChartArea: true` to constrain these layers to the computed inner plot area. Clipping is always enforced while a zoomed domain is applied. See [Plot Clipping](#plot-clipping) for details.

## Dynamic Margins

Each margin side can be either:

- a number: fixed pixel margin for that side
- `'auto'`: measured from axis rendering requirements

Auto margins are computed independently per side (`top`, `right`, `bottom`, `left`) using the axis mapped to that side:

- axis line width (when `hasAxisLine` is enabled)
- outward tick length (negative tick length is treated as inward and does not add outside space)
- tick label padding
- measured tick label text bounds
- measured axis label text bounds from `axes.*.label`

When `options.legend.enabled` is true and at least one visible series is eligible for the legend, bottom auto-margin also reserves space for the legend block below the primary x-axis.

Axis labels are sourced from `axes.x.label`, `axes.x2.label`, `axes.y.label`, and `axes.y2.label`.

Default behavior (all auto):

```jsx
<ChartContainer data={data} options={options} />
```

Mixed overrides (fixed left margin, other sides auto):

```jsx
<ChartContainer
  width={800}
  margin={{ left: 48, top: 'auto', right: 'auto', bottom: 'auto' }}
  data={data}
  options={options}
/>
```

## Data Model

WIZARD Charts supports two input data shapes:

1. Row-based arrays (default)
2. Columnar object-of-arrays (auto-normalized)

### Row-Based Data (Default)

Each array element maps to one position on the x-axis.

```js
[
  {
    date: 1775075088409,
    series1: {
      mean: 31.45,
      p10: 27.66,
      p25: 30.6,
      p50: 31.4,
      p75: 31.82,
      p90: 32.63,
    },
    series2: {
      mean: 81.28,
      p10: 81.18,
      p25: 81.17,
      p50: 81.5,
      p75: 82.0,
      p90: 81.69,
    },
  },
];
```

### Accessors and Dot Notation

Series values are read with keys like `xKey`, `yKey`, `minYKey`, etc.
Dot notation is supported:

- `xKey: 'date'`
- `yKey: 'series2.p50'`

### Columnar Data (Per-Series Override)

You can provide `data` directly on a series as an object-of-arrays. This overrides root-level `data` for that series.

```js
{
  type: 'line',
  xKey: 'date',
  yKey: 'mean',
  data: {
    date: [
      new Date('2024-01-01'),
      new Date('2024-01-02'),
      new Date('2024-01-03'),
    ],
    mean: [10, 20, 15],
  },
}
```

All column arrays must be the same length.

## Options Overview

`options` drives how series and axes are rendered:

```js
{
  clipToChartArea: false,
  series: [],
  textPlots: [],
  axes: {
    x: {
      // optional reference lines for this axis
      lineMarkers: [],
    },
    y: {
      // optional reference lines for this axis
      lineMarkers: [],
    },
    // optional secondary axes
    // x2: {},
    // y2: {},
  },
  legend: {
    enabled: true,
    gap: 8, // space above the legend
    rowGap: 8, // space between rows when the legend wraps
    itemGap: 16, // space between items
    markerSize: 12, // size of shaded line, square or circle identifier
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
    minWindow: 0, // minimum x-domain span; 0 disables clamping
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
      fill: '#111827',
      fillOpacity: 0.95,
      stroke: '#374151',
      strokeWidth: 1,
      cornerRadius: 6,
      zIndex: 1000,
      className: '',
      sx: {},
    },
    displayUnits: true,
    rowOrder: 'seriesIndex', // 'seriesIndex' | 'distance'
    xEligibility: 'withinBounds', // 'withinBounds' | 'withinTolerance' | 'anyDistance'
    xTolerance: undefined, // data-domain units; Date/time axes use milliseconds
    missingSeries: 'placeholder', // 'placeholder' | 'omit'
    missingText: '---',
    boxPlotFields: 'auto', // 'auto' | key | key[]
    areaFields: 'auto', // 'auto' | key | key[]
    titleFormatter: null, // (value, context?) => string
    valueFormatter: null, // (numericValue, context?) => string
    padding: { x: 8, y: 8 }, // number | { x, y }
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
  animationDuration: 1000, // ms (set 0 to disable animation)
}
```

## Plot Clipping

`options.clipToChartArea` is a boolean that defaults to `false`.

| Setting           | Original view                  | Zoomed view                    |
| ----------------- | ------------------------------ | ------------------------------ |
| `false` (default) | No global plot clipping        | Clipped to the inner plot area |
| `true`            | Clipped to the inner plot area | Clipped to the inner plot area |

- The inner plot area is the computed chart rectangle inside the margins.
- Clipping applies to series layers and axis reference markers, not axes, the legend, custom `children`, or readout layers.
- Zoom being enabled does not itself enable clipping. A zoomed domain on either `x` or `x2` enforces chart-wide clipping for wheel, drag-select, programmatic zoom, and subsequent panning.
- Resetting zoom or returning both axes to their starting extents restores the configured clipping preference.
- Animation reveal clips used by `area` and `areaStacked`, and local clips used by `heatmap` and `contourGrid`, are preserved regardless of this option.
- With clipping disabled, explicit axis domain limits do not guarantee visual containment. Plot geometry may overlap axis or legend space; auto margins do not expand to accommodate it.
- Hover/readout activation and zoom gesture initiation remain restricted to the inner plot area. Active drag selections can continue outside the chart; see [Zoom](#zoom). Tooltip containment is independent of this option.
- This option does not override clipping imposed by the outer SVG or ancestor CSS.

To retain the previous always-clipped behavior:

```jsx
<ChartContainer
  data={data}
  options={{
    ...options,
    clipToChartArea: true,
  }}
/>
```

## Zoom

Zoom currently supports wheel zoom, drag-select zoom-in, and modifier-drag panning, and updates x-domains only.

- Zoom is enabled by default through `options.zoom.enabled: true`.
- Wheel zoom is controlled by `options.zoom.wheelEnabled` (`true` by default).
- Drag-select zoom is controlled by `options.zoom.dragEnabled` (`true` by default).
- Modifier-drag panning is controlled by `options.zoom.panEnabled` (`true` by default).
- Y-axis domains remain fixed while zooming; only `x`/`x2` domains change.
- Plot layers are automatically clipped while a zoomed domain is applied, even when `options.clipToChartArea` is `false`. Resetting or returning to the starting extents restores the configured clipping preference.
- Zoom focus is anchored to the pointer x-position in the plot area.
- Wheel zoom requires a modifier key by default (`modifierKey: 'ctrl'`).
- Panning uses the same `modifierKey` as wheel zoom and left-drag in the plot area.
- While modifier is held over the inner plot area, cursor switches to `panCursor` (`'move'` by default).
- Drag-select zoom uses plain left-click drag in the plot area by default.
- Once a selection starts, it remains active through chart margins and outside the chart until the left mouse button is released. The selection stays clamped to the plot edges, so releasing past an edge selects through that edge without expanding the domain or automatically panning. Moving back into the chart updates the selection normally.
- Escape, window focus loss, a hidden tab, or movement reporting that the left button is no longer pressed cancels the selection without applying zoom. Disabling zoom or drag-select, resetting zoom, or unmounting the chart also discards an active selection. Chart leave still clears hover readouts and stops panning, but no longer cancels drag-select.
- Tracking outside the browser window depends on browser event delivery. Focus-loss and missed-release cancellation prevent a selection from remaining stuck if a release is not delivered.
- Right-click inside the inner plot area resets zoom back to the starting x-domain extent.
- Supported zoom axis scale types are `linear` and `time` only.

Zoom options:

- `enabled` (`boolean`, default `true`): master toggle for zoom features.
- `wheelEnabled` (`boolean`, default `true`): enables/disables wheel zoom.
- `dragEnabled` (`boolean`, default `true`): enables/disables drag-select zoom.
- `panEnabled` (`boolean`, default `true`): enables/disables modifier-drag panning.
- `rightClickResetEnabled` (`boolean`, default `true`): enables/disables right-click zoom reset in the inner plot area.
- `modifierKey` (`'ctrl' | 'shift' | 'alt' | 'meta'`, default `'ctrl'`): required key while scrolling and modifier-drag panning.
- `panCursor` (`string`, default `'move'`): cursor shown while modifier is held over the inner plot area.
- `wheelZoomSpeed` (`number`, default `0.1`): zoom sensitivity. Larger values zoom faster per wheel step.
- `minWindow` (`number`, default `0`): minimum x-domain span. Use `0` to disable minimum-span clamping.
- `minDragPixels` (`number`, default `4`): minimum horizontal drag distance in pixels before drag zoom is applied.
- `dragBox.fill` (`string`, default `'#147AF333'`): fill color for the drag selection rectangle.
- `dragBox.stroke` (`string`, default `'#147AF3'`): stroke color for the drag selection rectangle.
- `dragBox.strokeWidth` (`number`, default `1`): stroke width in pixels for the drag selection rectangle.

Examples:

```jsx
<ChartContainer
  data={data}
  options={{
    ...options,
    zoom: {
      enabled: true,
      wheelEnabled: true,
      dragEnabled: true,
      panEnabled: true,
      rightClickResetEnabled: true,
      modifierKey: 'ctrl',
      panCursor: 'move',
      wheelZoomSpeed: 0.08,
      minWindow: 0,
      minDragPixels: 4,
      dragBox: {
        fill: '#147AF333',
        stroke: '#147AF3',
        strokeWidth: 1,
      },
    },
  }}
/>
```

Disable zoom:

```jsx
<ChartContainer
  data={data}
  options={{
    ...options,
    zoom: {
      enabled: false,
    },
  }}
/>
```

### Programmatic Zoom Control

Use `useChartController` when controls outside the SVG need to read or change
zoom state.

```jsx
import { ChartContainer, useChartController } from '@noaa-gsl/wizard-charts';

function ForecastChart({ data, options }) {
  const { controller, zoomState } = useChartController({
    onZoomStateChange: (nextZoomState, context) => {
      console.log('zoom changed', context.source, nextZoomState);
    },
  });

  return (
    <>
      <button type="button" onClick={() => controller.resetZoom()}>
        Reset Zoom
      </button>
      <button
        type="button"
        onClick={() =>
          controller.setZoomWindow({
            center: new Date('2026-01-01T12:00:00Z'),
            windowSize: 6 * 60 * 60 * 1000,
          })
        }
      >
        Center Six-Hour Window
      </button>
      <ChartContainer controller={controller} data={data} options={options} />
      <output>{zoomState.center?.toString() || 'Full extent'}</output>
    </>
  );
}
```

Controller commands:

- `controller.resetZoom()`: reset `x`/`x2` zoom domains to the starting extent.
- `controller.setZoomWindow({ center, windowSize })`: center the zoom window on
  a data value. For time axes, `center` can be a `Date` or timestamp and
  `windowSize` is milliseconds. For linear axes, both values are numeric domain
  units.
- `controller.setZoomCenter(center)`: move the current zoom window while keeping
  the current `windowSize`.
- `controller.setZoomStart(start)`: move the current zoom window so it starts at
  `start` while keeping the current `windowSize`.
- `controller.setZoomEnd(end)`: move the current zoom window so it ends at `end`
  while keeping the current `windowSize`.
- `controller.getZoomState()`: read the latest zoom state outside render.

Reactive zoom state is available from the hook return value and from
`controller.zoomState`. Use the hook return value when rendering UI so React
updates when zoom changes.

```jsx
const { controller, zoomState } = useChartController();

<input
  type="range"
  min={zoomState.bounds.x?.[0]?.valueOf() ?? 0}
  max={zoomState.bounds.x?.[1]?.valueOf() ?? 0}
  value={zoomState.centerValue ?? 0}
  onChange={(event) => controller.setZoomCenter(Number(event.target.value))}
/>;
```

For zoom state fields, values without the `Value` suffix use the chart domain
type: `Date` objects for time axes and numbers for linear axes. Fields ending
in `Value` are always numeric, so they are usually the best fit for sliders,
math, comparisons, and telemetry. For time axes, numeric values are JavaScript
timestamps in milliseconds.

| Property      | Meaning                                                                                                                    | Linear-axis example         | Time-axis example                                                         | Recommended use                                                                              |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `domain`      | Active zoom domains by axis. `x` and/or `x2` contain `[start, end]`; axes without an active override are `null`.           | `{ x: [20, 80], x2: null }` | `{ x: [Date('2026-01-01T00:00Z'), Date('2026-01-01T06:00Z')], x2: null }` | Low-level access to exact active domains.                                                    |
| `start`       | Typed start of the primary active zoom domain (`x`, then `x2`).                                                            | `20`                        | `Date('2026-01-01T00:00Z')`                                               | Display, formatting, and passing a domain value back to controller methods.                  |
| `startValue`  | Numeric start of the primary active zoom domain.                                                                           | `20`                        | `1767225600000`                                                           | Sliders, range math, comparisons, and telemetry.                                             |
| `center`      | Typed center of the primary active zoom domain.                                                                            | `50`                        | `Date('2026-01-01T03:00Z')`                                               | Display, formatting, and `controller.setZoomCenter(center)`.                                 |
| `centerValue` | Numeric center of the primary active zoom domain.                                                                          | `50`                        | `1767236400000`                                                           | Slider values and numeric positioning controls.                                              |
| `end`         | Typed end of the primary active zoom domain.                                                                               | `80`                        | `Date('2026-01-01T06:00Z')`                                               | Display, formatting, and passing a domain value back to controller methods.                  |
| `endValue`    | Numeric end of the primary active zoom domain.                                                                             | `80`                        | `1767247200000`                                                           | Sliders, range math, comparisons, and telemetry.                                             |
| `windowSize`  | Numeric span of the primary active zoom domain.                                                                            | `60`                        | `21600000`                                                                | Preserving, displaying, or calculating zoom window size. For time axes this is milliseconds. |
| `bounds`      | Starting zoomable domain bounds by axis. These are the clamp limits for programmatic zoom, wheel zoom, drag zoom, and pan. | `{ x: [0, 100], x2: null }` | `{ x: [Date('2026-01-01T00:00Z'), Date('2026-01-02T00:00Z')], x2: null }` | Setting control min/max values and understanding clamp limits.                               |
| `isZoomed`    | Whether any x-axis zoom domain override is active.                                                                         | `true`                      | `true`                                                                    | Enabling reset controls or showing zoomed state.                                             |
| `source`      | Last zoom update source: `'wheel'`, `'drag'`, `'pan'`, `'reset'`, `'programmatic'`, or `null`.                             | `'programmatic'`            | `'wheel'`                                                                 | Telemetry, debugging, and UI labels.                                                         |

When no zoom window is active, `start`, `startValue`, `center`, `centerValue`,
`end`, `endValue`, and `windowSize` are `null`.

Programmatic zoom control applies to mapped zoomable x-axes automatically (`x`
and/or `x2`). Supported scale types are `linear` and `time`.

## Text Plots

`options.textPlots` adds persistent, single-line SVG labels above plot marks and
below the hover readout. Unlike tooltips, these labels remain visible without a
pointer, are included in serialized SVG, and do not subscribe to hover state.
They do not change domains, margins, legend entries, or readout rows.

Series-backed labels currently support `line` and `circle`. Reference a series
using `seriesId` or `seriesIndex` (default `0`); an unknown reference renders
nothing. Labels inherit the series' accessors, dataset overrides, secondary axes,
visibility, units, and readout precision. `showInReadout: false` does not hide text
plots. Manual annotations use existing chart scales rather than creating scales.

```js
const options = {
  series: [
    {
      id: 'temperature',
      type: 'line',
      xKey: 'time',
      yKey: 'temperature',
      units: 'F',
    },
  ],
  axes: { x: { type: 'time' } },
  textPlots: [
    {
      seriesId: 'temperature',
      selection: { mode: 'auto', priority: 'extrema' },
      precision: 0,
      displayUnits: false,
      offset: [0, -12],
      minGap: 8,
    },
    {
      seriesId: 'temperature',
      selection: {
        mode: 'xValues',
        values: [new Date('2026-08-02T12:00:00Z')],
        sampling: 'nearest',
        xTolerance: 30 * 60 * 1000,
      },
    },
    {
      axisKeys: { x: 'x', y: 'y' },
      data: [
        {
          x: new Date('2026-08-02T12:00:00Z'),
          y: 82,
          text: 'Front arrives',
          offset: [8, -16],
        },
      ],
    },
  ],
};
```

### Selection and Zoom

- `selection.mode: 'auto'` (default): all valid points are candidates; measured
  screen-space bounds and `minGap` determine which labels fit. Zooming and resizing
  recompute layout, revealing more detail as spacing increases.
- `selection.priority: 'uniform'` (default, used only in `'auto'` mode): process candidates from left to right.
  `'extrema'` prioritizes the visible minimum/maximum, then local peaks/troughs,
  then remaining points. Collisions and boundaries can still suppress extrema.
- `selection.mode: 'extrema'`: only local peaks and troughs are candidates,
  ranked by turn strength. Never fill remaining space with ordinary points or
  add source/viewport endpoints just because they are minimum/maximum values.
  Collision and boundary rules still apply. Flat or monotonic series, and zoomed
  stretches with no qualifying turns, can have no labels. `selection.priority`
  is ignored in this mode.
- `selection.mode: 'all'`: every valid visible point is a candidate. Combine with
  `collision: 'allow'` to render all labels regardless of overlap.
- `selection.mode: 'everyNth'`, `selection.every: 3`: select original source
  indices `0, 3, 6, ...`. Missing data and zoom do not renumber the cadence.
- `selection.mode: 'xValues'`: sample `selection.values` using `'nearest'` (default)
  or `'exact'`. Numeric/Date requests outside the series' valid x extent are
  omitted; `selection.xTolerance` optionally limits nearest matching in domain
  units (milliseconds for Dates). Categorical requests match exactly. Ties use
  the first valid source point; repeated requests for that point produce one label.
  Labels anchor to the sampled point's actual x/y, not to an interpolated value.

Use the selection mode to restrict labels, or the automatic priority to prefer
extrema while still filling available space:

```js
selection: { mode: 'extrema' }
// Alternatively: selection: { mode: 'auto', priority: 'extrema' }
```

Extrema detection follows source/render order, considers neighbors outside the
viewport, and never crosses missing/invalid-value gaps. A flat local peak/trough
uses the middle source point (the earlier middle for even-length plateaus).
Local turns rank by the smaller vertical screen-space excursion to adjacent
turns or segment endpoints. This is a deterministic noise-ranking heuristic,
not smoothing or a full statistical prominence calculation. It does not modify
the underlying data. In automatic extrema-priority mode, flat non-turning runs
use a stable first point for global minimum/maximum priority. Extrema-only mode
has no global-minimum/maximum fallback.

All groups share one collision layout. Manual annotations and requested-x
selections precede automatic candidates and extrema-only labels. Equal priorities use turn strength,
then screen x, source index, and configuration order. Layout is deterministic
for unchanged data/options/viewport but does not promise identical selections
while panning or resizing.

### Label Options

| Option                                              | Default                                    | Behavior                                                                                                                                      |
| --------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `isVisible`                                         | `true`                                     | Hide the whole label group when false.                                                                                                        |
| `offset`                                            | `[0, -10]`                                 | SVG screen-unit `[x, y]` displacement; positive y is downward. Text is centered horizontally with its bottom at the displaced anchor.         |
| `collision`                                         | `'hide'`                                   | Hide labels overlapping previously accepted label bounds; `'allow'` permits overlaps. It does not avoid chart marks or axis reference labels. |
| `minGap`                                            | `6`                                        | Minimum screen-unit gap between label bounds. Each pair uses the larger configured gap.                                                       |
| `overflow`                                          | `'hide'`                                   | Hide labels whose text bounds cross plot edges. `'allow'` permits overflow, subject to chart clipping. Offscreen anchors are always omitted.  |
| `precision`                                         | series precision                           | Override `series.readoutPrecision`; otherwise use adaptive number formatting.                                                                 |
| `units`                                             | series/y-axis units                        | Override the series' units, or its y-axis units when series units are empty.                                                                  |
| `displayUnits`                                      | `true`                                     | Append units unless this or the source series' `displayUnits` is false.                                                                       |
| `valueFormatter`                                    | `null`                                     | `(value, context) => text`; null/undefined returns and exceptions fall back to default formatting. An empty string hides the label.           |
| `fontFamily`, `fontSize`, `fontWeight`, `fontColor` | `'inherit'`, `12`, `700`, `'currentColor'` | Label typography.                                                                                                                             |
| `haloColor`, `haloWidth`                            | `'#ffffff'`, `3`                           | Outline behind text for legibility; use the chart background color on dark charts, or width `0` for no halo.                                  |
| `className`, `sx`                                   | `''`, `{}`                                 | Per-label SVG class/style. Use the font/offset options rather than CSS font/transform overrides for accurate collision measurement.           |

Formatter context includes `datum`, `dataIndex`, `xValue`, `seriesType`, `units`,
`displayUnits`, `readoutPrecision`, and `defaultText`. Label formatting is
independent of `options.readout` formatter settings.

Providing `data` selects manual mode instead of sampling a series. Each row
requires domain coordinates `x` and `y`, plus either `text` or a numeric `value`
(defaults to `y`). Rows can override label options and set `isVisible: false`;
optional row IDs should be unique within the group. `axisKeys` defaults to
`{ x: 'x', y: 'y' }` and supports `x2`/`y2`. Explicit text is rendered literally
and bypasses number formatting. Missing/non-finite sampled y values and invalid
anchors are omitted; numeric zero is preserved.

Text plots do not reserve automatic margin space, move labels to alternate
locations, or draw leader lines. Zoomed views always enforce chart-area clipping,
even with `overflow: 'allow'`. Web font or inherited CSS changes may require a
chart layout update to refresh text measurements.

The demo's **Text Plots** page includes forecast/noise/plateau datasets, selection
and styling controls, manual annotations, a uniform/extrema comparison, and
programmatic zoom/reset.

## Hover Readout

The **readout** is the complete hover-data feature: sampled series values,
external readout state, vertical guides, and point markers. The **tooltip** is
the floating HTML box that displays readout values. Hiding the tooltip does not
disable the rest of the readout. Existing option names retain these meanings.

Tooltips render as HTML/CSS through a React portal into `document.body`.
The default tooltip and a custom `ReadoutComponent` share the same measured-box
positioning and containment. Vertical guide lines and point markers remain SVG.
Import the package stylesheet as shown in Quick Start; it includes the default
HTML layout and styling hooks.

`series.showInReadout` controls whether a series participates in the readout.

- `true` (default): include the series. Only explicit `false` opts out.
- `false`: skip sampling and omit the series from default and custom tooltip
  models, external readout state, and hover point markers. No placeholder row is
  retained, regardless of `readout.missingSeries`.
- Plot rendering, legend inclusion, axis domains, zoom, and hover synchronization
  are unchanged. This setting is independent of `series.showInLegend`.
- Remaining rows retain their original `seriesIndex` values.
- When all series opt out, there is no active readout: no tooltip, vertical guide,
  or point markers, and external readout state is `null`.

For example, keep a reference curve visible without including it in the readout:

```js
{
  series: [
    { type: 'line', name: 'Temperature', yKey: 'temperature' },
    { type: 'line', name: 'Reference', yKey: 'reference', showInReadout: false },
  ],
}
```

`options.readout.hoverMode` supports two modes:

- `'local'` (default): hover tracking is local to each chart and does not require any wrapper.
- `'global'`: charts synchronize hover readout events through `HoverPointProvider`.

### Point Labels

Set `readout.presentation: 'pointLabels'` to label samples directly in the SVG
instead of rendering the default or custom HTML tooltip. The default,
`'tooltip'`, preserves existing behavior.

By default, each visible, participating series selects its own nearest visible sample by
horizontal plot distance, with ties resolved in series data order. The guide
stays at the hovered or pinned x; text and markers are anchored at the actual
sample positions. This works in local and global mode, including with
programmatic pins and secondary axes. `snapTo` does not apply to point labels.
Continuous axes honor `xEligibility`, including the rendered span of a box
plot. The eligibility tolerance extends a series' endpoints; it does not cap
distance within its extent. The controller's readout model still exposes each
row's `sampleX` and sampled data.

Set `series.readoutSamplingMode: 'interpolate'` on a `line`, `circle`, `area`,
or `areaStacked` series to linearly interpolate at the guide's x on that series'
axis. This requires a linear or time x-axis and a linear y-axis; other axes
keep nearest sampling. Exact matches use a source sample. Interpolation only
uses adjacent rows in source order; it does not extrapolate, bridge missing
field values, or choose between multiple segments crossing the guide. Discrete
bars, box plots, and plain area whiskers stay anchored to real samples,
including the rendered center of each bar or box. A circle label can appear
between two drawn dots.

```js
readout: {
  presentation: 'pointLabels',
  hoverMode: 'global',
  pointLabels: {
    show: true,
    fields: {
      value: true,
      mean: true,
      median: true,
      bounds: showBoxOrBandBounds,
      whiskers: showWhiskers,
    },
    font: { fontFamily: 'inherit', fontSize: 12, fontWeight: 400 },
    styles: { median: { fontWeight: 700 }, whiskers: { fontSize: 10 } },
    collisionFallback: 'omit',
    minGap: 2,
    maxDrift: 24,
  },
}
```

- Scalar `line`, `circle`, and `bar` series label their y values; set
  `series.readoutRole: 'mean'` for a series that represents an existing mean.
  `boxPlot`, `area`, and `areaStacked` can label their configured median and
  bounds. `whiskers` applies only to actual min/max endpoints on box plots
  and plain areas. Bounds and whiskers default to off; values, means, and
  medians default to on. Missing or invalid fields are ignored. Cumulative
  stacked bars, grids, and wind barbs remain supported in tooltip mode only.
- Point labels reuse readout precision, units, and `valueFormatter`.
  `series.pointLabelLabels` overrides the displayed prefix by field ID without
  changing the data key or HTML tooltip. For example, a box plot can use
  `{ q1: '25%', median: '50%', q3: '75%' }`. Use `min` and `max` overrides
  only if your whisker data actually represents those labeled percentiles.
  An empty string hides just the prefix.
  `pointLabels.font` accepts `fontFamily`, `fontSize`, `fontWeight`, `fontColor`,
  `haloColor`, and `haloWidth`. `styles` overrides these by role and then by
  field ID (for example `bounds` and then `p90`). The tooltip-only
  `boxPlotFields` and `areaFields` lists do not control SVG label visibility.
- Labels stay beside their own x anchors. Only labels with the same sample x,
  axis, and rendered x share a column; labels can flip sides near the plot edge.
  In `'nudge'` mode, labels whose boxes overlap horizontally share vertical
  spacing across columns and series. Placement follows the plotted y positions,
  so an interpolated line value can move between box percentiles as you hover
  without being aligned to the box's x anchor.
  `pointLabels.collisionFallback` controls vertical collision handling:
  - `'omit'` (default) tries small vertical nudges, then drops labels that still
    collide. Values, means, and medians take priority over bounds and whiskers.
  - `'overlap'` draws labels at their preferred positions, without nudging.
  - `'nudge'` tries small vertical moves to reduce overlap but does not hide a
    label just because it still collides.
  All three omit labels that cannot fit beside their point within the plot.
  Placement never moves a marker or changes the sampled data.
- `pointLabels.minGap` (default `2`) is the desired vertical gap between measured
  label boxes, including their halos. `0` lets those boxes touch. This does not
  pull already-spaced labels closer together. `pointLabels.maxDrift` (default
  `24`) caps how far a label can move vertically from its normal in-bounds
  position. Both use SVG pixels. `'nudge'` can use tighter gaps or leave some
  overlap when the requested spacing does not fit within the plot and drift
  budget. `'overlap'` ignores both settings.
- `pointLabels.show: false` hides only the text. Field switches hide
  the corresponding labels and readout markers. `showVerticalLine` and
  `showPointMarkers` remain independent. `showTooltip` controls only the HTML
  tooltip and has no effect in point-label mode.

The **Point Labels** demo includes different valid-time cadences, field
switches, an interpolation toggle, linked charts, and a narrow preset for
comparing collision policies, gap, and drift.

### Tooltip Point Snapping

`options.readout.snapTo` controls readout point selection and positioning:

- `'none'` (default): retain existing per-series sampling and rows. The title,
  vertical guide, and tooltip anchor follow the pointer's x/y position. This does
  not enable interpolation; each plot retains its existing sampling behavior.
- `'nearestPoint'`: select the closest point by Euclidean distance in plot pixels.
- `'nearestXPoint'`: snap to the closest point by horizontal distance in plot
  pixels, ignoring pointer y-position. Show one row and point marker per
  participating series with a visible point at that exact x-value on the same
  x-axis (`x` or `x2`). Dates match by timestamp. If a series has multiple
  visible points at that x-value, use the first in source-data order.
- `'nearestYPoint'`: select the closest point by vertical distance in plot
  pixels, ignoring pointer x-position.
- Omitting the option or providing an unrecognized value behaves as `'none'`.
- All three snap modes anchor to one visible source point across participating
  `line` and `circle` series. The title uses its actual x-value and mapped
  x-axis, and the vertical guide and tooltip anchor snap to that point.
  `'nearestPoint'` and `'nearestYPoint'` show only the anchor point's series.
- Exact ties when choosing the anchor use series order, then source-data order.
  For `'nearestXPoint'`, being equally close to two distinct x-values does not
  include both: only points at the winning x-value appear.
- Only valid points within the current inner plot bounds can be selected,
  including while zoomed. Hidden series and `showInReadout: false` are excluded.
  Other plot types do not participate in point snapping.
  With no eligible points, the readout is inactive rather than a placeholder.
- Snapping selects the nearest visible point even when the pointer lies outside
  that series' own x extent; `xEligibility`, `xTolerance`, and missing-row policies
  continue to apply to the existing `'none'` behavior.
- Global hover events remain unchanged. Each receiving chart independently snaps
  using its own points, scales, and mapped hover coordinates; charts need not
  select the same x-value. Snapped positions are not republished to other charts.
- `showTooltip`, `showVerticalLine`, and `showPointMarkers` remain independent.

For example, compare series at a shared x-value based only on the pointer's
x-position:

```js
readout: { snapTo: 'nearestXPoint' }
```

Use `readout: { snapTo: 'none' }` or omit `snapTo` to preserve pointer following.
The CDF demo provides all four modes under **Readout Position**.

`options.readout.showVerticalLine` controls whether a dashed vertical guide line renders at the hovered x position.

- `true` (default): show vertical guide line.
- `false`: hide vertical guide line.

`options.readout.showTooltip` controls whether a tooltip box renders with readout values.

- `true` (default): show tooltip.
- `false`: hide the default or custom hosted tooltip. Sampling, external readout
  subscriptions, vertical guides, and point markers remain independent.

`options.readout.className` and `options.readout.sx` apply to the readout overlay root `<g>` element.

- Use `className` for CSS-based overrides.
- Use `sx` for inline style overrides.

`options.readout.tooltip` controls the HTML content surface and portal layer for
both default and custom tooltips. The library owns a separate
positioning/clipping container.

- `fill`: background color.
- `fillOpacity`: background-only opacity (`0..1`), without fading text.
- `stroke`: border color.
- `strokeWidth`: border width in pixels.
- `cornerRadius`: border radius in pixels.
- `zIndex`: numeric CSS z-index applied to the outer portal boundary (default
  `1000`). Explicit `0` and negative values are supported.
- `className`: class applied to the HTML tooltip surface.
- `sx`: inline CSS style object applied to the HTML tooltip surface.

Use `zIndex`, not `sx.zIndex`, to coordinate the tooltip with application overlays:

```js
{
  readout: {
    tooltip: {
      zIndex: 30,
    },
  },
}
```

The tooltip remains portaled into `document.body`. Its z-index participates in
that stacking context; it is not directly comparable to every nested component's
z-index. For example, a sidebar with `z-index: 50` inside an ancestor stacking
context at `0` can still render below a body-level tooltip at `30`.
The option does not move the tooltip into a chart ancestor or above native modal
dialogs in the browser's top layer. `sx.zIndex` only styles the inner content
surface and cannot change the portal boundary's stacking order.

Default appearance uses low-specificity CSS so consumer classes can override it;
`sx` takes precedence over ordinary stylesheet rules. Use `backgroundColor` to
override the background directly, or `--readout-background` and
`--readout-background-opacity` to reuse the default background-only alpha blending
(CSS `color-mix()`, supported by current browsers). Use CSS `color` for text, not SVG `fill`.
Default title/row font options still apply; custom components own their internal
typography and can use the supplied `options` to reuse those settings.

The portal copies the SVG's computed font family and color, but it does not
inherit ancestor-specific CSS selectors or other custom properties from the
chart's DOM ancestors. Put theme rules on the tooltip class or pass `sx`.
Position, clipping, and pointer transparency remain library-controlled.

`options.readout.displayUnits` controls whether series units are appended to readout values.

- `true` (default): append units when available.
- `false`: suppress unit suffixes in readout rows.
- Readout units use series `units` first.
- If a series `units` is empty, axis-linked series (`line`, `bar`, `boxPlot`, `area`, `areaStacked`, `circle`) fall back to their mapped y-axis `axes.y.units` or `axes.y2.units`.
- `matrix`, `heatmap`, and `contourGrid` values do not fall back to axis units; provide `series.units` when you want value units in those readouts.
- Units only render when both `readout.displayUnits` and `series.displayUnits` are true.
- If no series units are provided, nothing is appended.

`options.readout.rowOrder` controls readout row ordering, including external readout state.

- `'seriesIndex'` (default): order rows by series index in `options.series`.
- `'distance'`: order rows by distance from the hover pointer.

`options.readout.rowGap` controls vertical spacing in pixels between tooltip rows and between the title and first row.

- `4` (default).

`options.readout.xEligibility` controls whether a nearest-style series is eligible to show a real value at the hovered x-value.

- `'withinBounds'` (default): show a real value when the hovered x-value is within that series' own x extent, or within the rendered horizontal bounds of the nearest box for a `boxPlot` series.
- `'withinTolerance'`: show a real value when the hovered x-value is within the series x extent or the nearest sample is within `xTolerance`.
- `'anyDistance'`: always show the nearest point, matching the previous behavior.
- `series.readoutXEligibility` overrides the readout-level setting for one series.

For `boxPlot`, both `'withinBounds'` and `'withinTolerance'` include the nearest
box's rendered horizontal span, accounting for alignment, `paddingFactor`, and
the current scale. The first box's left side and last box's right side can show
readouts without enabling `'anyDistance'`. This remains x-based sampling; the
pointer does not need to be inside the box vertically. The original `sampleX`
and `xExtent` metadata are unchanged. Hover tracking remains limited to the inner
plot area; portions of unclipped boxes in chart margins are not interactive.

`options.readout.xTolerance` sets the tolerance for `'withinTolerance'`.

- The value uses data-domain units. For linear forecast-hour axes, `2` means two hours when your x values are hours.
- For `Date`/time axes, use milliseconds, for example `2 * 60 * 60 * 1000` for two hours.
- `series.readoutXTolerance` overrides the readout-level setting for one series.

`options.readout.missingSeries` controls unavailable rows when a series is outside its x eligibility.

- `'placeholder'` (default): keep the row and render `missingText`, preserving tooltip height as series become unavailable.
- `'omit'`: remove unavailable rows from the readout.

`options.readout.missingText` controls placeholder text for unavailable rows.

- `'---'` (default).

Unavailable placeholder rows do not render SVG point markers/circles, because no value is being shown for that series at the hovered x-value.

`options.readout.boxPlotFields` controls which box-plot values render in the readout row.

- `'auto'` (default): uses median when available, then falls back to box midpoint.
- `string` or `string[]`: choose from `'median'`, `'q1'`, `'q3'`, `'min'`, `'max'`.
- aliases: `'lower'` -> `'q1'`, `'upper'` -> `'q3'`.

`options.readout.areaFields` controls which area values render in the readout row.

- `'auto'` (default): uses `y` when available, then falls back to band midpoint.
- `string` or `string[]`: accepts field ids.
- built-in aliases: `'median'` -> `'y'`, `'q1'` -> `'lower'`, `'q3'` -> `'upper'`.
- for plain `area`, you can keep using legacy ids (`'y'`, `'lower'`, `'upper'`, `'min'`, `'max'`) or define custom ids/labels on the series via `lowerField`, `lowerLabel`, `medianField`, `medianLabel`, `upperField`, `upperLabel`, `minField`, `minLabel`, `maxField`, `maxLabel`.
- for custom area ids derived from data keys, full accessor keys are accepted as aliases (for example `series1.p25`).

For `areaStacked`, `areaFields` accepts field ids derived from each band key plus optional `medianField`.

- Band field ids are inferred from key suffixes: `series1.p05` -> `p05`, `series1.p95` -> `p95`.
- Full keys are also accepted as aliases in `areaFields` (for example `series1.p05`).

- `'auto'` (default): orders fields from high to low: upper bounds in configured band order, then median, then lower bounds in reverse order.
- `string` or `string[]`: explicit field id order (for example `['p05', 'p10', 'p25', 'p50', 'p75', 'p90', 'p95']`).

When multiple fields are configured for `boxPlot`/`area`/`areaStacked`, the tooltip renders labeled values on indented sub-lines with an aligned value column.
The first valid configured field also drives marker y-position and distance ranking.

`options.readout.titleFormatter` optionally formats the x-value in the readout title, including the title supplied to custom and external readouts.

- `null` (default): uses built-in formatting.
- `(value, context) => string`: custom formatter.
- `context`: `{ axisKey: 'x' | 'x2', isDate: boolean }`.

Series readout controls:

- `series.showInReadout`: include the series in sampling, readout models, and hover point markers (`true` by default).
- `series.readoutPrecision`: optional fixed decimal precision used by default readout formatting.
- `series.readoutXEligibility`: optional per-series override for `readout.xEligibility`.
- `series.readoutXTolerance`: optional per-series override for `readout.xTolerance`.
- `series.units`: optional unit suffix for readout values.
- `series.displayUnits`: per-series unit toggle in readout (`true` by default).

`options.readout.valueFormatter` optionally formats numeric readout row values, including formatted text supplied to custom and external readouts.

- `null` (default): uses built-in numeric formatting.
- `(value, context) => string`: custom formatter.
- `value`: numeric value after parsing.
- `context`: `{ seriesType, fieldKey, fieldLabel, variant, units, displayUnits, readoutDisplayUnits, seriesDisplayUnits, readoutPrecision, defaultText, summary }` where `variant` is `'row'` or `'detail'`.
- If a formatter throws or returns `null`/`undefined`, readout falls back to default formatting.

Default readout formatting uses `series.readoutPrecision` when provided; otherwise it uses the built-in adaptive formatter.

Example formatter usage:

```js
{
  readout: {
    titleFormatter: timeFormatter('%m-%d %Hz'),
    valueFormatter: (value, { fieldKey, defaultText }) => {
      if (fieldKey === 'value') {
        return `${value.toFixed(0)}%`;
      }
      return defaultText;
    },
  },
}
```

`options.readout.padding` controls outer padding around the tooltip title and rows.

- `number`: applies same padding to x and y.
- `{ x, y }`: sets horizontal and vertical padding independently.
- default: `{ x: 8, y: 8 }`.

`options.readout.title` and `options.readout.row` controls tooltip title and row text styling.

- `fontSize`
- `fontWeight`
- `fontFamily`
- `fontColor`

Row labels and values share the same `row` font settings.

`options.readout.showPointMarkers` controls point marker circles at readout points.

- `true` (default): show marker circles.
- `false`: hide marker circles.
- For `boxPlot`, `area`, and `areaStacked`, markers follow configured readout fields: when multiple fields are selected (for example `['q1', 'q3']`), one marker is rendered per field.
- For `area` and `line` series on continuous x-scales, marker x-position follows the raw x-scale value.
- For `bar`/`boxPlot` series, marker x-position follows the rendered rectangle center (including alignment and width).
- Unavailable placeholder rows do not render markers.

`options.readout.tooltipOffset` sets the horizontal pixel distance from pointer to tooltip anchor.

Marker style options:

- `markerRadius`
- `markerStroke`
- `markerStrokeWidth`
- `markerFill`

Readout overlays are constrained to chart/SVG bounds:

- Readout rendering only occurs while the pointer is inside the plot area.
- Tooltip containment uses the total SVG rectangle, including chart margins,
  intersected with the visible viewport when the chart is partially offscreen.
- Tooltip prefers the right of the pointer, flips left when appropriate, and
  clamps to all four edges. Near an edge, the box stops following the pointer
  while its sampled values continue updating.
- HTML/CSS lays out the content; only the final box is measured. Bounds and
  placement update on hover, chart/content resize, zoom, and scrolling.
- Long text wraps. Content larger than the available chart area is clipped;
  hosted tooltips are non-interactive and do not have scrollbars. Use an external
  readout for full-size or interactive content.
- Custom content is subject to the same limits. Separate portals created by a
  custom component are outside this containment contract.
- The body portal uses fixed positioning. Arbitrarily rotated charts, transformed
  `html`/`body` containing blocks, and top-layer dialogs require application-level
  handling (for example an external readout); there is no portal-target prop.

### Custom HTML Tooltip

Pass a component, not its rendered element, to `ChartContainer.ReadoutComponent`.
It receives `{ readout, options }` and may use React hooks. Define the component
outside the chart's render function to preserve its identity between updates.
Returning `null` renders no tooltip content. The component is mounted only while
there is an active sample and `showTooltip` is true; no portal is rendered during SSR.

```jsx
function ForecastReadout({ readout }) {
  return (
    <section>
      <strong>{readout.title}</strong>
      {readout.rows.map((row) => (
        <div key={row.seriesIndex}>
          <span style={{ color: row.color }}>{row.label}</span>: {row.text}
        </div>
      ))}
    </section>
  );
}

<ChartContainer
  data={data}
  options={{
    ...options,
    readout: {
      ...options.readout,
      tooltip: {
        className: 'forecast-readout',
        sx: { color: '#fff', borderRadius: 4, padding: 12 },
      },
    },
  }}
  ReadoutComponent={ForecastReadout}
/>;
```

### External Readout

`useChartReadoutState(controller)` subscribes to the same model without requiring
an SVG descendant or a portal. Keep the subscription in the component that renders
the readout, rather than the component that owns the chart. Hover updates do not
notify the controller's zoom subscribers.

```jsx
import {
  ChartContainer,
  useChartController,
  useChartReadoutState,
} from '@noaa-gsl/wizard-charts';

function ForecastPanel({ controller }) {
  const readout = useChartReadoutState(controller);
  if (!readout) return null;

  return (
    <aside>
      <h3>{readout.title}</h3>
      {readout.rows.map((row) => (
        <p key={row.seriesIndex}>
          {row.label}: {row.text}
        </p>
      ))}
    </aside>
  );
}

function ForecastChart({ data, options }) {
  const { controller } = useChartController();
  return (
    <>
      <ChartContainer
        controller={controller}
        data={data}
        options={{
          ...options,
          readout: { ...options.readout, showTooltip: false },
        }}
      />
      <ForecastPanel controller={controller} />
    </>
  );
}
```

Use one controller per chart. `controller.getReadoutState()` reads the latest
snapshot outside render. `controller.subscribeReadout(listener)` subscribes to
changes and returns an unsubscribe function. Readout and zoom subscriptions are
separate; `useChartController()` does not implicitly subscribe to readout updates.

### Programmatic Readout Pins

Call `pinReadout(xValue)` to show a readout without a pointer. Pass a `Date` or
an epoch timestamp in milliseconds for a time axis, or a finite number in
domain units for a numeric axis. Invalid types and non-finite values throw.

- A chart controller pins only its attached chart, even in a synchronized group.
- `useHoverPointController()` returns a group controller. Pass it to
  `HoverPointProvider` to pin all charts in that provider with
  `readout.hoverMode: 'global'`. Charts in local mode ignore group pins.

```jsx
import {
  ChartContainer,
  HoverPointProvider,
  useChartController,
  useHoverPointController,
} from '@noaa-gsl/wizard-charts';

function ForecastCharts({ dataA, dataB, options, validTime }) {
  const { controller: chart } = useChartController();
  const group = useHoverPointController();
  const linkedOptions = {
    ...options,
    readout: { ...options.readout, hoverMode: 'global' },
  };

  return (
    <>
      <button onClick={() => chart.pinReadout(validTime)}>Pin first chart</button>
      <button onClick={() => group.pinReadout(validTime)}>Pin both charts</button>
      <button onClick={() => chart.clearReadoutPin()}>Clear chart pin</button>
      <button onClick={() => group.clearReadoutPin()}>Clear group pin</button>
      <HoverPointProvider controller={group}>
        <ChartContainer controller={chart} data={dataA} options={linkedOptions} />
        <ChartContainer data={dataB} options={linkedOptions} />
      </HoverPointProvider>
    </>
  );
}
```

A chart pin takes precedence over a group pin, which takes precedence over live
hover. Clearing a pin restores the next available source. A pin can be set
before the charts mount and stays active through pointer movement, pointer leave,
and zoom. If the pinned value is outside a chart's visible domain, that chart
shows no readout until the value is in view again or the pin is cleared.

Each chart maps the value through its own readout axis and samples its own data.
Pins keep the guide and title at the requested value, ignoring pointer-only
`readout.snapTo` while preserving per-series sampling and display options. The
midpoint of the plot is the vertical anchor and the sampling height for
two-dimensional series such as heatmaps, matrices, and contours.

### Readout Model

`ReadoutComponent` receives this non-null model as `readout`. The hook returns the
model or `null` when inactive, outside the receiving chart's plot, without samples,
or after the chart unmounts. In global mode each chart samples its own series and
uses its own mapped coordinates. Treat snapshots and referenced data as read-only.

| Property                   | Meaning                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `chartId`, `sourceChartId` | Receiving chart and originating chart identifiers. A group pin has no originating chart (`null`).                                          |
| `mode`                     | Effective `'local'` or `'global'` mode.                                                                                                    |
| `source`                   | `'programmatic'` for a pinned readout; absent for live hover.                                                                               |
| `xValue`, `axisKey`        | Displayed domain value and x-axis (`'x'` or `'x2'`): the pointer, selected snap point, or pinned value. Time axes use `Date` values.         |
| `title`                    | Title formatted using `readout.titleFormatter`.                                                                                            |
| `local`                    | `{ x, y }` in the receiving SVG coordinate system, not tooltip position.                                                                   |
| `anchor`                   | Optional `{ x, y }` guide/tooltip anchor in receiving SVG coordinates, present when snapped. `local` retains the unsnapped hover position. |
| `pointerXValue`            | Original hovered x-value on the original readout axis, present when snapped; `xValue` is the selected point's x-value instead.             |
| `sourceClient`             | `{ x, y }` browser coordinates of the originating pointer; both are `null` for a pin. Not a target-chart portal anchor.                      |
| `rows`                     | Per-series samples ordered by `readout.rowOrder`.                                                                                          |

Each row contains:

| Property                                         | Meaning                                                                                                                                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `seriesIndex`, `seriesType`, `axisKeys`    | Configured series id (index fallback), index, plot type, and mapped axes.                                                                                                                                     |
| `label`, `color`, `units`                        | Resolved series name, readout color, and units.                                                                                                                                                               |
| `values`                                         | Plot-specific sampled values, such as `y`, area bounds, `value`, or wind `speed`/`direction`. These are not necessarily original raw data; existing wind precision rounding is preserved.                     |
| `status`                                         | `'available'` for rows with a real sampled value, or `'outOfRange'` when the series is outside its x eligibility and rendered as a placeholder.                                                               |
| `sampling`                                       | `'nearest'` or `'interpolate'`. Matrix uses nearest cell selection.                                                                                                                                           |
| `datum`, `dataIndex`                             | Selected normalized source row/index where available; `null` for interpolated values and grid samples without a source index. A heatmap's nearest supporting sample is not claimed as its interpolated datum. |
| `entries`                                        | Selected fields as `{ key, label, value }`, before display formatting.                                                                                                                                        |
| `text`, `detailLines`                            | Formatted summary and `{ key, label, text }` detail lines, honoring existing formatters, units, precision and field selection.                                                                                |
| `sampleX`, `xDistanceValue`, `xExtent`           | Domain-space sampling metadata for x eligibility and custom out-of-range displays.                                                                                                                            |
| `distancePx`, `xPixel`, `yPixel`, `markerPoints` | Sample distance and SVG marker geometry; not HTML positioning coordinates. Placeholder rows have no marker geometry.                                                                                          |

Axis-only snapping changes point selection, not the row's `distancePx`, which
still measures the full point-to-pointer distance in plot pixels.

In point-label mode, marker points also carry `fieldKey`, `role`, formatted
`text`, `sampleX`, and `sampling`. These are anchored at the sample and do not
include text displacement from collision handling. An interpolated row has no
source `datum` or `dataIndex`; its individual markers can report a different
sample x and sampling mode when the row also includes discrete area whiskers.

Consumers may ignore all formatted fields and use `values`, `entries`, or `datum`
to build their own presentation. The public model is separate from debug payloads.

### SVG Tooltip Migration

The default tooltip is now HTML; there is no legacy SVG tooltip mode.
`readout.className`/`sx` still target the SVG annotation group, while
`readout.tooltip.className`/`sx` target the HTML surface. Update selectors that
previously targeted tooltip `g`, `rect`, or `text` elements and replace SVG-only
style properties with their CSS equivalents. Practical appearance options and
formatters remain supported, but browser text layout is not pixel-identical to
the previous SVG layout. Serializing the chart SVG no longer includes its tooltip.

`options.readout.debug` controls console debug payload logging.

- `false` (default): no readout debug logging.
- `true`: emit throttled `console.debug` payloads (roughly every 100ms while hovering).

### Local Mode

```jsx
<ChartContainer
  data={data}
  options={{ ...options, readout: { hoverMode: 'local' } }}
/>
```

### Global Mode

Wrap charts that should share hover state in one `HoverPointProvider` group:

```jsx
import { ChartContainer, HoverPointProvider } from '@noaa-gsl/wizard-charts';

<HoverPointProvider>
  <ChartContainer
    data={dataA}
    options={{ ...optionsA, readout: { hoverMode: 'global' } }}
  />
  <ChartContainer
    data={dataB}
    options={{ ...optionsB, readout: { hoverMode: 'global' } }}
  />
</HoverPointProvider>;
```

If `hoverMode` is `'global'` but no provider is present, charts fall back to local mode.

When `readout.debug` is enabled, debug payloads include hover coordinates plus nearest values per chart. Supported series for nearest-value debug output are `line`, `bar`, `circle`, `area`, `areaStacked`, `boxPlot`, `matrix`, `heatmap`, `contourGrid`, and `windBarbs`.

## Series Configuration

Each entry in `options.series` renders one plot layer.

Lines animate when first added to the chart or when their ordered x/y values
change. Resizing, zooming, or adding another series can reposition existing
lines without replaying them. If you insert or reorder series, give them stable
`id` values so each line keeps its identity.

### Common Series Options

```js
{
  type: 'line', // 'line' | 'bar' | 'boxPlot' | 'circle' | 'area' | 'areaStacked' | 'matrix' | 'heatmap' | 'contourGrid' | 'windBarbs'
  name: undefined, // legend label; falls back to yKey
  xKey: 'x',
  yKey: 'y',
  units: '', // optional readout unit suffix for this series
  displayUnits: true, // toggle unit suffix in readout for this series
  readoutPrecision: undefined, // optional fixed decimal precision for readout values
  data: undefined, // optional per-series dataset
  // set true to map this series to x2 / y2 instead of x / y
  isSecondaryYAxis: false,
  isSecondaryXAxis: false,
  isVisible: true,
  showInLegend: true,
  showInReadout: true,
  stroke: null,
  fill: null,
  className: '',
  sx: {},
}
```

## Legend

Legend behavior is enabled by default.

- The legend renders beneath the primary x-axis when at least one series is visible and `showInLegend` is not false.
- Set `options.legend.enabled: false` to hide legend rendering and skip legend auto-margin reservation.
- Set `series.showInLegend: false` to hide a single series from legend output.
- Series labels use `name` first, then fall back to `yKey`.
- Matrix, heatmap, and contourGrid series render a per-series colorbar legend entry instead of a marker.

Example:

```js
{
  legend: {
    enabled: true,
  },
  series: [
    {
      type: 'line',
      name: 'Mean Temperature',
      xKey: 'date',
      yKey: 'temp.mean',
    },
  ],
}
```

### Matrix Data Shape (Long Form)

Use one row per cell for matrix charts.

```js
[
  { date: new Date('2026-01-01'), category: 'model1', value: 62.3 },
  { date: new Date('2026-01-01'), category: 'model2', value: 58.1 },
  { date: new Date('2026-01-02'), category: 'model1', value: 64.8 },
];
```

Suggested matrix series config:

```js
{
  type: 'matrix',
  xKey: 'date',
  yKey: 'category',
  valueKey: 'value',
  thresholds: [50, 58, 66, 74],
  colors: ['#1f3b66', '#245f8f', '#2c8f9f', '#5ac18e', '#d4e77a'],
}
```

Threshold bins are applied in ascending order using `value <= threshold`.
The color array should usually contain `thresholds.length + 1` colors.

### Stacked Bar Behavior

For bar series:

- `stacked: true` enables stacking with compatible bar series.
- `isCumulative: true` sums stacked values on the y-domain.
- Stacking is computed by matching x positions and compatible bar-series settings.

```js
{
  type: 'bar',
  xKey: 'date',
  yKey: 'precip',
  stacked: true,
  isCumulative: true,
}
```

## Combining Multiple Plot Types

You can render multiple plot types in one chart by adding multiple entries to `options.series`.

- Each series entry renders one layer.
- You can mix `line`, `bar`, `boxPlot`, `area`, `areaStacked`, `circle`, `matrix`, and `heatmap` in the same chart.
- `contourGrid` is currently validated for mixing with `line`, `area`, `areaStacked`, `circle`, and `windBarbs` in v1.
- Render order follows array order: later series draw on top of earlier series.

Example:

```js
const options = {
  series: [
    {
      type: 'bar',
      xKey: 'date',
      yKey: 'hourlyPrecip.mean',
      fill: '#72E06A88',
      alignment: 'center',
    },
    {
      type: 'line',
      xKey: 'date',
      yKey: 'accumulatedPrecip.mean',
      fill: '#71da6e',
      strokeWidth: 4,
    },
    {
      type: 'circle',
      xKey: 'date',
      yKey: 'windDir.mean',
      stroke: '#147AF3',
      isSecondaryYAxis: true,
    },
  ],
  axes: {
    x: { type: 'time' },
    y: { type: 'linear' },
    y2: { type: 'linear' },
  },
};
```

Tip: if mixed series use very different units, map one group to `y2` using `isSecondaryYAxis: true`.

## Per-Plot Defaults

Use these as references when building options.

### Area

```js
{
  xKey: 'date',
  minYKey: 'series1.p10',
  q1YKey: 'series1.p25',
  medianYKey: 'series1.p50',
  q3YKey: 'series1.p75',
  maxYKey: 'series1.p90',
  lowerField: 'p25',
  lowerLabel: '25th',
  medianField: 'p50',
  medianLabel: '50th',
  upperField: 'p75',
  upperLabel: '75th',
  minField: 'p10',
  minLabel: '10th',
  maxField: 'p90',
  maxLabel: '90th',
  className: '',
  fill: `${dataVizColors.tropicalIndigo}88`,
  isVisible: true,
  stroke: 'none',
  strokeWhisker: dataVizColors.tropicalIndigo,
  strokeWidth: 2,
  sx: {},
}
```

### AreaStacked

`areaStacked` is designed for layered probabilistic bands in a single series.

```js
{
  xKey: 'date',
  bands: [
    {
      lowerKey: 'series1.p05',
      upperKey: 'series1.p95',
      lowerLabel: '5th',
      upperLabel: '95th',
      fill: '#F6851122',
    },
    {
      lowerKey: 'series1.p10',
      upperKey: 'series1.p90',
      lowerLabel: '10th',
      upperLabel: '90th',
      fill: '#F6851133',
    },
    {
      lowerKey: 'series1.p25',
      upperKey: 'series1.p75',
      lowerLabel: '25th',
      upperLabel: '75th',
      fill: '#F6851155',
    },
  ],
  medianKey: 'series1.p50',
  medianField: 'p50',
  medianLabel: '50th',
  medianStroke: dataVizColors.palatinateBlue,
  medianStrokeWidth: 2,
  medianIsVisible: true,
  className: '',
  isVisible: true,
  fill: `${dataVizColors.tropicalIndigo}33`, // can also be per-band array
  stroke: 'none', // can also be per-band array
  strokeWidth: 1,
  sx: {},
}
```

Recommended band order is outer-to-inner (for example `5-95`, `10-90`, `25-75`) so the smallest interval renders on top.

### Bar

```js
{
  alignment: 'center',
  cornerRadius: 2,
  className: '',
  fill: dataVizColors.tropicalIndigo,
  isVisible: true,
  paddingFactor: 0.8, // 0-1
  stacked: false,
  isCumulative: false,
  stroke: 'none',
  strokeWidth: 2,
  sx: {},
}
```

### BoxPlot

```js
{
  xKey: 'date',
  minYKey: 'series1.p10',
  q1YKey: 'series1.p25',
  medianYKey: 'series1.p50',
  q3YKey: 'series1.p75',
  maxYKey: 'series1.p90',
  alignment: 'center',
  cornerRadius: 2,
  className: '',
  fill: dataVizColors.tropicalIndigo,
  isVisible: true,
  paddingFactor: 0.8, // 0-1
  stroke: 'none',
  strokeMedian: '#ffffff88',
  strokeWhisker: dataVizColors.tropicalIndigo,
  strokeWidth: 2,
  sx: {},
}
```

### Circle

```js
{
  className: '',
  fill: dataVizColors.tropicalIndigo,
  isVisible: true,
  stroke: 'none',
  radius: 4,
  sx: {},
}
```

### Matrix

```js
{
  xKey: 'x',
  yKey: 'y',
  valueKey: 'value',
  labelKey: undefined,
  // optional; auto-generated from data range and colors.length when omitted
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
}
```

Matrix placement is inferred from the resolved x-scale:

- `axes.x.type: 'band'` => band cells
- non-band x scales (`time`, `linear`) => continuous placement

Matrix option details:

| Property          | Type                           | Default                                                   | Description                                                                                                                                                      |
| ----------------- | ------------------------------ | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `xKey`            | `string \| (row) => any`       | `'x'`                                                     | Accessor for x position. Supports dot notation (for example `forecast.validTime`).                                                                               |
| `yKey`            | `string \| (row) => any`       | `'y'`                                                     | Accessor for matrix row/category. Use categorical values when `axes.y.type` is `band`.                                                                           |
| `valueKey`        | `string \| (row) => number`    | `'value'`                                                 | Numeric value used for threshold binning and color selection.                                                                                                    |
| `labelKey`        | `string \| (row) => any`       | `undefined`                                               | Optional accessor for label text. Falls back to `valueKey` when omitted.                                                                                         |
| `thresholds`      | `number[] \| undefined`        | `undefined`                                               | Optional threshold breakpoints. If omitted, thresholds are auto-generated from the matrix value extent using `colors.length - 1` evenly spaced breaks.           |
| `colors`          | `string[]`                     | `['#edf8fb', '#b2e2e2', '#66c2a4', '#2ca25f', '#006d2c']` | Fill colors for threshold bins. Recommended length is `thresholds.length + 1`.                                                                                   |
| `fill`            | `string`                       | `dataVizColors.tropicalIndigo`                            | Fallback fill color when value is non-numeric or colors/thresholds are not usable.                                                                               |
| `timeAnchor`      | `'start' \| 'center' \| 'end'` | `'center'`                                                | Anchor for non-band x scales. `start`: tick at left edge of cell. `center`: tick at center. `end`: tick at right edge. Aliases `left`/`right` are also accepted. |
| `cellPadding`     | `number`                       | `1`                                                       | Inner pixel padding on each side of each cell. Larger values create visible gaps between cells.                                                                  |
| `cellWidthFactor` | `number`                       | `1`                                                       | Width multiplier for non-band x cells. Effective range is clamped to `0.05..1`.                                                                                  |
| `stroke`          | `string`                       | `'#20202055'`                                             | Cell border color.                                                                                                                                               |
| `strokeWidth`     | `number`                       | `0`                                                       | Cell border width in pixels.                                                                                                                                     |
| `showLabels`      | `boolean`                      | `false`                                                   | Whether to render text labels centered in each cell.                                                                                                             |
| `labelFormatter`  | `(labelValue, row) => string`  | `null`                                                    | Optional formatter for label text. Ignored when `showLabels` is `false`.                                                                                         |
| `labelColor`      | `string`                       | `'#f2f2f2'`                                               | Label text color.                                                                                                                                                |
| `labelFontSize`   | `number`                       | `10`                                                      | Label text size in pixels.                                                                                                                                       |
| `labelFontWeight` | `number \| string`             | `600`                                                     | Label text weight.                                                                                                                                               |
| `className`       | `string`                       | `''`                                                      | Class applied to the matrix `<g>` container.                                                                                                                     |
| `sx`              | `object`                       | `{}`                                                      | Inline style object applied to the matrix `<g>` container.                                                                                                       |
| `isVisible`       | `boolean`                      | `true`                                                    | Toggles matrix visibility while preserving layout/scales.                                                                                                        |
| `missingCellMode` | `string`                       | `'sparse'`                                                | Reserved for future behavior. Current implementation renders only cells present in data.                                                                         |

Additional notes:

- Matrix currently requires a band y-axis (`axes.y.type: 'band'`) for uniform row heights.
- For non-band x scales, cell widths are based on local spacing between neighboring x-values and then adjusted by `timeAnchor` and `cellWidthFactor`.
- Matrix x-axis ticks for `time` and `linear` scales use matrix data x-values by default unless `axes.x.ticks.values` is explicitly provided.
- When `thresholds` is omitted, matrix computes evenly spaced thresholds across the data value range based on `colors.length - 1`.

### Heatmap

Heatmap renders continuous contour bands plus optional contour lines from scattered x/y/value points.

```js
{
  xKey: 'x',
  yKey: 'y',
  valueKey: 'value',
  // optional; auto-generated from data range and colors.length when omitted
  thresholds: undefined,
  colors: ['#edf8fb', '#b2e2e2', '#66c2a4', '#2ca25f', '#006d2c'],
  fill: '#d6e6f2',
  resolution: 64,
  interpolationMethod: 'idw',
  idwPower: 2,
  idwNeighbors: 16,
  showContourFill: true,
  fillOpacity: 0.85,
  showContourLines: true,
  contourLineColor: null,
  contourLineWidth: 1,
  contourLineOpacity: 0.85,
  isVisible: true,
  sx: {},
}
```

Heatmap option details:

| Property              | Type                        | Default                                                   | Description                                                                                                                              |
| --------------------- | --------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `xKey`                | `string \| (row) => any`    | `'x'`                                                     | Accessor for x coordinates. Supports dot notation.                                                                                       |
| `yKey`                | `string \| (row) => any`    | `'y'`                                                     | Accessor for y coordinates. Supports dot notation.                                                                                       |
| `valueKey`            | `string \| (row) => number` | `'value'`                                                 | Numeric value used for interpolation and contour thresholds.                                                                             |
| `thresholds`          | `number[] \| undefined`     | `undefined`                                               | Optional contour levels. If omitted, thresholds are auto-generated from the value extent using `colors.length - 1` evenly spaced breaks. |
| `colors`              | `string[]`                  | `['#edf8fb', '#b2e2e2', '#66c2a4', '#2ca25f', '#006d2c']` | Color bins for threshold bands. Recommended length is `thresholds.length + 1`.                                                           |
| `fill`                | `string`                    | `'#d6e6f2'`                                               | Fallback base fill color when bins/colors are insufficient.                                                                              |
| `resolution`          | `number`                    | `16`                                                      | Interpolation grid resolution. Higher values produce smoother contours with higher cost.                                                 |
| `interpolationMethod` | `'idw'`                     | `'idw'`                                                   | Scattered-point interpolation method used before contour extraction.                                                                     |
| `idwPower`            | `number`                    | `2`                                                       | IDW distance exponent. Larger values emphasize nearby points.                                                                            |
| `idwNeighbors`        | `number`                    | `8`                                                       | Number of nearest points sampled for each interpolated grid node.                                                                        |
| `showContourFill`     | `boolean`                   | `true`                                                    | Render filled contour bands.                                                                                                             |
| `fillOpacity`         | `number`                    | `0.85`                                                    | Opacity applied to filled contour bands.                                                                                                 |
| `showContourLines`    | `boolean`                   | `true`                                                    | Render contour line overlays on top of fills.                                                                                            |
| `contourLineColor`    | `string \| null`            | `null`                                                    | Line color override. When null, each line uses its threshold-bin color.                                                                  |
| `contourLineWidth`    | `number`                    | `1`                                                       | Contour line width in pixels.                                                                                                            |
| `contourLineOpacity`  | `number`                    | `0.85`                                                    | Contour line opacity.                                                                                                                    |
| `className`           | `string`                    | `''`                                                      | Class applied to the heatmap container `<g>`.                                                                                            |
| `sx`                  | `object`                    | `{}`                                                      | Inline style object applied to the heatmap container `<g>`.                                                                              |
| `isVisible`           | `boolean`                   | `true`                                                    | Toggles heatmap visibility while preserving layout/scales.                                                                               |

Heatmap notes:

- Heatmap requires continuous x/y scales. Use `axes.x.type` of `linear` or `time`, and `axes.y.type` of `linear` (log may work if your data domain is strictly positive).
- Threshold color semantics match matrix: bins are interpreted in ascending order with `value <= threshold` for boundary inclusion.
- When `thresholds` is omitted, heatmap computes evenly spaced thresholds across the data value range based on `colors.length - 1`.
- For large datasets, start with moderate resolution values (for example `16`) and increase only when you need smoother contours.

### ContourGrid

ContourGrid renders contour fills/lines from structured gridded x/y/value data. Unlike `heatmap`, it does not run scattered-point IDW interpolation and is intended for fast, spatially consistent contouring on regular grids.

```js
{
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
  readoutSamplingMode: 'interpolate', // 'interpolate' | 'nearest'
  isVisible: true,
  sx: {},
}
```

ContourGrid option details:

| Property              | Type                         | Default                                                   | Description                                                                                                                              |
| --------------------- | ---------------------------- | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `xKey`                | `string \| (row) => any`     | `'x'`                                                     | Accessor for x coordinates. Supports dot notation.                                                                                       |
| `yKey`                | `string \| (row) => any`     | `'y'`                                                     | Accessor for y coordinates. Supports dot notation.                                                                                       |
| `valueKey`            | `string \| (row) => number`  | `'value'`                                                 | Numeric field used for contour thresholds and readout values.                                                                            |
| `thresholds`          | `number[] \| undefined`      | `undefined`                                               | Optional contour levels. If omitted, thresholds are auto-generated from the value extent using `colors.length - 1` evenly spaced breaks. |
| `colors`              | `string[]`                   | `['#edf8fb', '#b2e2e2', '#66c2a4', '#2ca25f', '#006d2c']` | Color bins for threshold bands. Recommended length is `thresholds.length + 1`.                                                           |
| `fill`                | `string`                     | `'#d6e6f2'`                                               | Fallback base fill color when bins/colors are insufficient.                                                                              |
| `showContourFill`     | `boolean`                    | `true`                                                    | Render filled contour bands.                                                                                                             |
| `fillOpacity`         | `number`                     | `0.85`                                                    | Opacity applied to filled contour bands.                                                                                                 |
| `showContourLines`    | `boolean`                    | `true`                                                    | Render contour line overlays on top of fills.                                                                                            |
| `contourLineColor`    | `string \| null`             | `null`                                                    | Line color override. When null, each line uses its threshold-bin color.                                                                  |
| `contourLineWidth`    | `number`                     | `1`                                                       | Contour line width in pixels.                                                                                                            |
| `contourLineOpacity`  | `number`                     | `0.85`                                                    | Contour line opacity.                                                                                                                    |
| `readoutSamplingMode` | `'interpolate' \| 'nearest'` | `'interpolate'`                                           | Hover sampling mode for readout value lookup at pointer x/y.                                                                             |
| `className`           | `string`                     | `''`                                                      | Class applied to the contourGrid container `<g>`.                                                                                        |
| `sx`                  | `object`                     | `{}`                                                      | Inline style object applied to the contourGrid container `<g>`.                                                                          |
| `isVisible`           | `boolean`                    | `true`                                                    | Toggles contourGrid visibility while preserving layout/scales.                                                                           |

ContourGrid notes:

- ContourGrid assumes structured gridded data and currently supports continuous axes only (`linear`, `log`, `time`).
- Band scales are not supported for contourGrid.
- In mixed charts, contourGrid is currently validated for `line`, `area`, `circle`, and `windBarbs` overlays in v1.

### WindBarbs

WindBarbs renders meteorological wind barbs at each data point. It works both as a standalone scatter-style overlay (like `circle`) and as a gridded overlay paired with `contourGrid`.

Each datum requires an x position, a y position, a speed value, and a direction value. Speed maps to the barb shape in 5-unit buckets (unit-agnostic — the chart does not interpret or convert values; provide `series.units` for readout display).

Barb shapes are drawn as inline SVG paths. The `color` option controls the stroke and fill of all barb elements, so any valid CSS color value produces correctly colored barbs.

```js
{
  xKey: 'x',
  yKey: 'y',
  speedKey: 'speed',
  directionKey: 'direction',
  color: '#404040',
  size: 20,         // staff length in pixels
  strokeWidth: 1.5,
  isVisible: true,
  className: '',
  sx: {},
}
```

WindBarbs option details:

| Property       | Type                        | Default       | Description                                                                                                                             |
| -------------- | --------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `xKey`         | `string \| (row) => any`    | `'x'`         | Accessor for x position. Supports dot notation.                                                                                         |
| `yKey`         | `string \| (row) => any`    | `'y'`         | Accessor for y position. Supports dot notation.                                                                                         |
| `speedKey`     | `string \| (row) => number` | `'speed'`     | Numeric wind speed. Maps to barb shape in 5-unit buckets: each 5 units adds one flag feature. Values below 2.5 render as a calm circle. |
| `directionKey` | `string \| (row) => number` | `'direction'` | Wind direction in meteorological degrees (wind comes FROM this direction, clockwise from north). Controls the rotation of each barb.    |
| `color`        | `string`                    | `'#404040'`   | Stroke color for the staff and barb lines, and fill color for pennant triangles. Accepts any CSS color value.                           |
| `size`         | `number`                    | `20`          | Pixel length of the barb staff. All other barb geometry scales proportionally.                                                          |
| `strokeWidth`  | `number`                    | `1.5`         | Stroke width in pixels for the staff, barb lines, and pennant outlines.                                                                 |
| `isVisible`    | `boolean`                   | `true`        | Toggles barb visibility while preserving layout and scales.                                                                             |
| `className`    | `string`                    | `''`          | Class applied to the WindBarbs `<g>` container.                                                                                         |
| `sx`           | `object`                    | `{}`          | Inline style object applied to the WindBarbs `<g>` container.                                                                           |

WindBarbs data shape example:

```js
[
  {
    validTime: new Date('2026-01-01T00:00Z'),
    pressure: 500,
    speed: 35,
    direction: 270,
  },
  {
    validTime: new Date('2026-01-01T00:00Z'),
    pressure: 700,
    speed: 20,
    direction: 225,
  },
  {
    validTime: new Date('2026-01-01T06:00Z'),
    pressure: 500,
    speed: 45,
    direction: 260,
  },
];
```

Suggested series config:

```js
{
  type: 'windBarbs',
  xKey: 'validTime',
  yKey: 'pressure',
  speedKey: 'speed',
  directionKey: 'direction',
  color: '#1a1a2e',
  size: 24,
  units: 'kt',
}
```

WindBarbs notes:

- Speed values are unit-agnostic: every 5 units adds one barb feature. Use `series.units` (for example `'kt'`) if you want units shown in the hover readout.
- Calm wind (speed below 2.5) renders as a small circle at the data point instead of a staff.
- `size` is a fixed pixel value. In dense gridded charts, choose a size that keeps barbs from overlapping.
- When used with `contourGrid`, place `windBarbs` after the contourGrid entry in `series` so it renders on top.
- Hover readout shows speed on the primary row and direction (rounded to nearest degree) as an indented detail line.
- Secondary axes are supported: use `isSecondaryXAxis` and `isSecondaryYAxis` as with other series types.

### WindBarbs with ContourGrid

Pair `windBarbs` with `contourGrid` to overlay barbs on a contoured scalar field. List `contourGrid` first so the fill renders beneath the barbs:

```js
const options = {
  series: [
    {
      type: 'contourGrid',
      xKey: 'validTime',
      yKey: 'pressure',
      valueKey: 'temperature',
      colors: ['#313695', '#74add1', '#fed976', '#f46d43', '#a50026'],
    },
    {
      type: 'windBarbs',
      xKey: 'validTime',
      yKey: 'pressure',
      speedKey: 'windSpeed',
      directionKey: 'windDir',
      color: '#1a1a2e',
      size: 20,
      units: 'kt',
    },
  ],
  axes: {
    x: { type: 'time' },
    y: { type: 'linear', isReversed: true }, // pressure decreases upward
  },
};
```

### Line

```js
{
  className: '',
  fill: 'none',
  isVisible: true,
  stroke: dataVizColors.tropicalIndigo,
  strokeWidth: 2,
  sx: {},
}
```

## Axis Configuration

At minimum, configure `axes.x` and `axes.y`:

```js
axes: { x: {}, y: {} }
```

Axis defaults:

```js
{
  // for `time`, values must be Date objects or numeric timestamps
  type: 'linear', // 'band' | 'linear' | 'time' | 'threshold'
  timeZone: 'local', // 'local' | 'utc'; only used for 'time'
  domainMin: undefined,
  domainMax: undefined,
  isReversed: false,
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
  strokeAxis: '#404040',
  strokeGrid: '#404040',
  strokeWidth: 1,
  className: '',
  sx: {},
  lineMarkers: [
    {
      value: 32,
      label: 'Freezing Point',
      labelAngle: 0, // degrees from -90 to 90
      placement: 'top-right', // 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'
      padding: 8, // number | { edge, line }
      includeInDomain: false,
      isVisible: true,
      stroke: '#404040',
      strokeWidth: 1,
      strokeDasharray: null,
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
      className: '',
      sx: {},
    },
  ],
  ticks: {
    values: [],
    labels: [],
    amount: 10,
    angle: 0,
    reduceLabels: true,
    collisionMinGap: 5,
    length: 5,
    labelPadding: 5,
    fontFamily: 'inherit',
    fontSize: 12,
    fontWeight: 400,
    fontColor: 'currentColor',
    formatter: null,
  },
}
```

Label behavior:

- Use `axes.*.label` for axis label text and font settings.
- `label.text` is rendered on all supported axes (`x`, `x2`, `y`, `y2`) when non-empty.
- Use `axes.*.units` to provide optional axis unit text.
- `axes.*.displayUnits` controls whether axis units are appended to label text (`true` by default).
- If `label.text` is empty and units are enabled, the axis label renders just the units.
- Use `label.fontColor` to control axis label color independently of tick label color.
- Legacy `axes.*.title` is not used by axis rendering.

`axes.*.isReversed` reverses the direction of the scale for that axis.

- `false` (default): x axes ascend left-to-right; y axes ascend bottom-to-top.
- `true`: x axes ascend right-to-left; y axes ascend top-to-bottom.
- Works with all scale types: `linear`, `time`, `log`, `band`, and `threshold`.
- Applies independently per axis, so you can reverse only `y` while keeping `x` in its default direction.

Tick behavior:

- Leave `ticks.values` empty to use generated positions. Continuous axes use D3 `scale.ticks(amount)`; band axes use the resolved domain. Matrix-only `linear`/`time` x axes retain their separate data-aligned column positions, ignoring `amount`.
- `ticks.amount` defaults to `10` and is a hint, not an exact count. D3 chooses useful numeric steps or calendar intervals, so the actual count can differ. Generated positions are recalculated from the visible domain during zoom; a six-hour interval can become a 30-minute interval in a smaller window. `amount` is ignored when explicit values are supplied.
- Provide `ticks.values` to guarantee marks and grid lines at those valid, unique positions within the visible domain. Out-of-view, invalid, and duplicate positions are discarded. Explicit positions do not expand the domain or generate additional positions during zoom.
- Provide `ticks.labels` only alongside explicit `ticks.values`, pairing by index. Pairs are established before viewport filtering, so labels stay attached to their values. Missing labels fall back to `ticks.formatter(value)`, then `String(value)`. A labels array without explicit values is ignored.
- For generated continuous ticks, an omitted formatter uses D3 `scale.tickFormat(amount)` for scale-aware precision and adaptive time labels. Band and matrix data-aligned labels retain their value-string fallback. A custom `ticks.formatter(value)` overrides the default. An empty string hides only that label, consistently on all axes.
- For `time` axes, `axes.*.timeZone` controls generated tick positions, their default labels, and base-domain nicening. The default `'local'` uses the viewer's timezone (D3 `scaleTime()`); set `'utc'` to use UTC (D3 `scaleUtc()`). Set it independently on any axis. This does not reinterpret `Date` values or numeric timestamps, change readout formatting, or affect non-time axes. Other values are not supported on time axes.
- `ticks.angle` sets label rotation in degrees from `-90` through `90`, defaulting to `0`. Non-numeric, non-finite, or out-of-range values fall back to `0`. Rotation is never applied automatically. On bottom x axes, negative angles pivot at the label end and positive angles at its start; zero centers the label. Top axes mirror these anchors so labels extend outward. Y axes anchor at the end on the left and start on the right, with side-aware outward placement for every angle.
- `ticks.reduceLabels` defaults to `true`. It hides overlapping labels using their final formatted, rotated screen-space bounds, including irregular explicit positions. It never removes marks or grid lines. Selection is deterministic but does not guarantee endpoint labels. Set it to `false` to show every nonempty label, even if labels overlap.
- On evenly spaced `x` and `x2` axes, reduction keeps a regular cadence: every label, every second label, every third label, and so on. It starts at the leftmost nonempty label and uses the smallest step that fits. Empty labels do not shift the cadence, and the final tick is not forced into the pattern. Irregularly spaced x ticks and all y ticks are still checked label by label.
- `ticks.collisionMinGap` sets the minimum pixel gap between visible label bounds, defaulting to `5`. Hidden labels do not reserve margin space, but marks still do. Auto margins can change as visible labels change during zoom or resizing.
- Axis `nice` still applies to base domains, but does not expand an active zoom override. Returning to the original view restores base-domain nicening.

Tick migration for 1.3.0 (intentional breaking changes):

- Replace `ticks.isAngled: true` with `ticks.angle: -45`; replace `false` with `0` or omit it.
- Remove `ticks.collisionStrategy`. Replace `'none'` with `reduceLabels: false`. For `'rotate'`, specify `angle` and `reduceLabels: false`. For `'auto'` or `'reduce'`, use the default `reduceLabels: true` and explicitly set an angle if desired. There are no legacy-option aliases.
- Pair indexed `labels` with explicit `values`, or switch to a formatter for generated ticks.
- Expect more marks/grid lines where collisions previously removed entire ticks, and scale-aware default labels where no formatter is supplied.

The Testing Playground includes **Tick data** plus **Generated ticks (Tick data)** and **Explicit ticks (Tick data)** option presets for checking all-axis rotation, label reduction, resizing, and zoom.
Select **Time tick data** and **Local and UTC ticks (Time tick data)** to compare both calendars on the same time range.

#### Multiline tick labels

Put a newline (`\n`) in a string returned by `ticks.formatter` or in a string in `ticks.labels`. Each line is rendered as SVG text on all four axes (`x`, `x2`, `y`, `y2`). No extra option is needed. This applies to tick labels, not axis titles. HTML such as `<br>` is displayed literally, and JSX is not supported as a label value.

For example, to put the date and weekday on separate lines (`11/3` above `Sat`) and supply two explicit labels on the Y axis:

```jsx
import { ChartContainer, timeFormatter } from '@noaa-gsl/wizard-charts';

const data = [
  { date: new Date(2018, 10, 3), temperature: 0 },
  { date: new Date(2018, 10, 10), temperature: 100 },
];

const options = {
  series: [{ type: 'line', xKey: 'date', yKey: 'temperature' }],
  axes: {
    x: {
      type: 'time',
      ticks: { amount: 7, formatter: timeFormatter('%-m/%-d\n%a') },
    },
    y: {
      type: 'linear',
      ticks: {
        values: [0, 100],
        labels: ['Freezing\n0 °C', 'Boiling\n100 °C'],
      },
    },
  },
};

<ChartContainer data={data} options={options} height={300} />;
```

`timeFormatter` uses the viewer's local calendar; use `utcTimeFormatter` instead for UTC. If you want one tick at each selected date, pass those dates in `ticks.values`; otherwise the scale chooses the tick positions. Explicit ticks outside the visible domain are not shown.

Lines stay in reading order on the top axis, and Y-axis labels are vertically centered on their tick at the default angle. `ticks.angle` rotates the whole block. Auto margins and label collision detection account for the full block; fixed margins may need more space. In the Testing Playground, select **Tick data** and **Multiline ticks (Tick data)**, then resize the chart to see the x-axis label cadence change while all marks stay visible.

Line marker behavior:

- Add axis-level marker lines with `axes.*.lineMarkers`.
- `x`/`x2` markers render vertical lines; `y`/`y2` markers render horizontal lines.
- Markers render across the plot area from one side of the chart to the other.
- `label` draws text inside the plot area using `placement` (`'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'`).
- `labelAngle` rotates the label and its background, not the marker line. Use a numeric angle from `-90` to `90` degrees, such as `-90` for vertical text. The default is `0` (horizontal), and invalid angles fall back to `0`. Placement and padding use the rotated label bounds.
- `padding` controls label offset from the plot edge and from the marker line (`number` or `{ edge, line }`).
- Label text can be rendered in a boxed annotation using `labelBackgroundFill`, `labelBackgroundOpacity`, `labelBackgroundStroke`, `labelBackgroundStrokeWidth`, `labelCornerRadius`, and `labelPadding`.
- Out-of-domain markers are hidden by default.
- Set `axes.*.includeLineMarkersInDomain: true` to include all line marker values in domain calculation.
- Set `lineMarkers[].includeInDomain` to override domain inclusion for a single marker.

Example:

```js
axes: {
  x: {
    type: 'time',
    label: { text: 'Date', fontColor: '#404040' },
  },
  y: {
    type: 'linear',
    label: { text: 'Temperature', fontColor: '#147AF3' },
    units: 'F',
    ticks: {
      values: [0, 15, 30],
      labels: ['Calm', 'Breezy', 'Windy'],
    },
  },
}
```

Supported axis keys are `x`, `y`, `x2`, and `y2`.

If an unsupported axis key is provided in `options.axes` (for example `y1`), it is ignored to avoid runtime crashes.

#### Programmatic Line Markers

Use the same `useChartController` hook as for [programmatic zoom](#programmatic-zoom-control)
to move a line marker from an external control without updating chart options:

```jsx
import { useEffect } from 'react';
import { ChartContainer, useChartController } from '@noaa-gsl/wizard-charts';

function ForecastTimeSeries({ data, options, selectedTime }) {
  const { controller } = useChartController();

  useEffect(() => {
    if (selectedTime == null) {
      controller.clearLineMarkers('x');
    } else {
      controller.setLineMarkers('x', [
        { id: 'valid-time', value: selectedTime, strokeDasharray: '4 4' },
      ]);
    }
  }, [controller, selectedTime]);

  return <ChartContainer controller={controller} data={data} options={options} />;
}
```

- `controller.setLineMarkers(axisKey, markers)` replaces the controller's marker
  list on that axis (`x`, `x2`, `y`, or `y2`). Pass the same marker objects as
  in `axes.*.lineMarkers`; for time axes, use a `Date` or an epoch timestamp in
  milliseconds. Pass new objects to change marker properties.
- `controller.clearLineMarkers(axisKey)` or `setLineMarkers(axisKey, [])` clears
  that list without removing markers declared in options or affecting other axes.
- These commands throw a `RangeError` for unsupported axis keys.
  `setLineMarkers` throws a `TypeError` if `markers` is not an array.
- Controller markers never contribute to axis domains. They follow the chart's
  current scales, hide outside the visible domain, and survive zoom reset.
- Marker commands schedule an update in the marker layer only. If your control
  also updates React state, keep the unaffected charts' props stable and
  isolate or memoize those charts to avoid rerenders from their parent.

Use one controller per chart. The CDF demo shows a forecast time selector that
resamples the CDF and moves the indicator on a separate time-series chart.

## Secondary Axes

Secondary axis usage is series-driven:

- Set `isSecondaryXAxis: true` on a series to use `axes.x2`.
- Set `isSecondaryYAxis: true` on a series to use `axes.y2`.
- If these flags are `false`, the series uses primary `axes.x` and `axes.y`.

All plot types support secondary-axis mapping:

- `line`
- `bar`
- `boxPlot`
- `area`
- `areaStacked`
- `circle`
- `matrix`
- `heatmap`
- `windBarbs`

Axis rendering behavior:

- An axis only renders if it exists in `options.axes` and has at least one series mapped to it.
- Primary axis defaults: `x` renders on bottom, `y` renders on left.
- Secondary axis defaults: `x2` renders on top, `y2` renders on right.

Example:

```js
const options = {
  series: [
    {
      type: 'line',
      xKey: 'date',
      yKey: 'temperature.mean',
      stroke: '#147AF3',
    },
    {
      type: 'line',
      xKey: 'date',
      yKey: 'windspeed.mean',
      stroke: '#CB5D00',
      isSecondaryYAxis: true,
    },
  ],
  axes: {
    x: { type: 'time' },
    y: { type: 'linear', label: { text: 'Temperature (F)' } },
    y2: {
      type: 'linear',
      label: { text: 'Wind (mph)' },
    },
  },
};
```

## Utility Exports

In addition to chart components, the package exports color tokens and tick-format helpers.

### dataVizColors

`dataVizColors` is an object of named hex values you can reuse across chart styles.

```js
import { dataVizColors } from '@noaa-gsl/wizard-charts';

const options = {
  series: [
    {
      type: 'line',
      xKey: 'date',
      yKey: 'temp.mean',
      stroke: dataVizColors.azure,
    },
    {
      type: 'line',
      xKey: 'date',
      yKey: 'temp.p90',
      stroke: dataVizColors.tropicalIndigo,
    },
  ],
};
```

Available keys:

- `seaGreen`
- `palatinateBlue`
- `tangerine`
- `magenta`
- `tropicalIndigo`
- `malachite`
- `azure`
- `violet`
- `yellow`
- `alloyOrange`
- `green`
- `lime`

### Tick-Format Utilities

Tick-format utilities are exported from the package root:

```js
import {
  timeFormatter,
  utcTimeFormatter,
  numberFormatter,
  simpleDateHour,
  simpleDateHourUTC,
} from '@noaa-gsl/wizard-charts';
```

Helpers:

- `timeFormatter(spec)` returns a D3 `timeFormat` formatter function.
- `utcTimeFormatter(spec)` returns a D3 `utcFormat` formatter function.
- `numberFormatter(specifier)` returns a D3 numeric formatter function.
- `simpleDateHour()` returns a preset formatter using `%Y-%m-%d %H`.
- `simpleDateHourUTC()` returns a preset formatter using `%Y-%m-%d %HZ`.

Date/time display:

- JavaScript `Date` objects store an instant, not a local or UTC wall-clock label.
- Use `timeFormatter(...)` when tick labels and readout titles should reflect the viewer's local timezone.
- Use `utcTimeFormatter(...)` when tick labels and readout titles should reflect UTC, such as `18Z` for `new Date('2026-09-02T18:00:00.000Z')`.
- Set `axes.x` to `{ type: 'time', timeZone: 'utc' }` to use UTC for generated tick positions and default labels. A formatter alone changes labels, not tick positions. Use explicit `ticks.values` for exact positions, including boundaries in a named timezone.

Example usage in axis config:

```js
const formatUtcHour = utcTimeFormatter('%m-%d %HZ');

const options = {
  axes: {
    x: {
      type: 'time',
      timeZone: 'utc',
      ticks: {
        formatter: formatUtcHour,
      },
    },
    y: {
      type: 'linear',
      ticks: {
        formatter: numberFormatter('.1f'),
      },
    },
  },
  readout: {
    titleFormatter: (xValue) => formatUtcHour(xValue),
  },
};
```

For named timezones or fixed display rules, provide a custom formatter:

```js
const denverTimeFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Denver',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hour12: false,
  timeZoneName: 'short',
});

const options = {
  axes: {
    x: {
      type: 'time',
      ticks: {
        formatter: (value) => denverTimeFormatter.format(value),
      },
    },
  },
  readout: {
    titleFormatter: (xValue) => denverTimeFormatter.format(xValue),
  },
};
```

## Notes and Gotchas

- For `type: 'time'`, provide `Date` instances or numeric timestamps.
- Dot-notation keys are supported for nested values (for example `forecast.p50`).
- If using per-series columnar `data`, keep all arrays the same length.
- `bar` and `boxPlot` `paddingFactor` values are clamped to `0-1`; out-of-range values emit a `console.warn` message.
- Plot layers are not globally clipped by default. Set `options.clipToChartArea: true` for containment; zoomed views always enforce clipping. Animation and heatmap/contour-specific clips remain independent.
- Supported axis keys are `x`, `y`, `x2`, and `y2`; unknown keys are ignored.
- Plots animate on first draw and when their plotted values change, not when
  their styling, chart size, or zoom window changes. Axes animate independently
  when their full, unzoomed domain changes (including configured bounds and
  `nice`). Zooming, panning, or resetting zoom does not replay axis animations.
- Set `animationDuration: 0` to disable animation. Other duration changes take
  effect the next time an animation starts.
