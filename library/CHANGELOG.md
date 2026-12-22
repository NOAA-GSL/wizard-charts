# Changelog

All notable user-facing changes to this package are documented in this file.

## 1.4.0

### Added

- Opt in to SVG point labels with `readout.presentation: 'pointLabels'`. Each series labels its own nearest visible sample, with configurable fields, fonts, and collision fallback. The Point Labels demo shows mixed valid-time cadences and linked charts.
- SVG point labels support per-series text overrides and opt-in linear interpolation for lines, circles, and area bands.
- Point labels accept `minGap` and `maxDrift` to control vertical spacing and limit movement from their anchors.
- SVG point labels attempt to stay beside their x anchors with several options for collisions. Use `omit` to nudge and hide unresolved collisions, `overlap` to draw at the anchor without nudging, or `nudge` to reduce collisions without hiding labels that still overlap.
- Nudge shares vertical spacing between colliding point labels, even across plot series and sampled x values. The stack follows the plotted y positions without moving x anchors or markers.

### Changed

- `readout.snapTo: 'nearestXPoint'` shows one row per eligible series at the exact snapped x-value on the same axis. Repeated x-values within a series still use the first visible sample.

### Fixed

- Plot animations play on first draw and when plotted values change, without replaying on style edits, resize, or zoom. Each axis now fades only when its full, unzoomed domain changes after first draw.

### 1.3.5

- Line markers accept `labelAngle` to rotate their text and optional background while keeping the marker line fixed.

## 1.3.4

### Added

- Pin a readout to an x-axis value with `pinReadout()` and return to normal hover with `clearReadoutPin()`. Use a chart controller for one chart or `useHoverPointController()` with `HoverPointProvider` for a synchronized group.

## 1.3.3

### Added

- Time axes accept `timeZone: 'utc'` for UTC-aligned generated ticks, default labels, and base-domain nicening. The default is still `'local'`, and explicit tick positions and custom formatters continue to take precedence.

## 1.3.2

### Added

- `useChartController` can set or clear visual-only line markers on any axis without updating chart options or rerendering the series. The CDF demo uses a forecast time selector to move a marker on a companion time-series chart.

## 1.3.1

### Added

- Tick labels on all four axes (`x`, `x2`, `y`, `y2`) support newline-separated strings in `ticks.formatter` and `ticks.labels`. The entire label rotates as a block and is measured for automatic margins and collision detection.
- Added `readout.snapTo` modes `'nearestXPoint'` and `'nearestYPoint'` to select one visible line or circle point by horizontal or vertical pixel distance alone. Both modes are available in the CDF demo.

### Fixed

- On evenly spaced `x` and `x2` axes, overlapping labels are now thinned at a regular cadence without hiding tick marks or grid lines. Irregular x-axis ticks and y-axis label selection are unchanged.

## 1.3.0

### Added

- New opt-in `options.textPlots` renders persistent SVG labels for line/circle series and manual annotations, with requested-x sampling, fixed source-index cadence, screen-space collision handling, offsets, formatting, and secondary-axis support. Automatic selection optionally prioritizes visible extremes and local peaks/troughs without treating gaps or zoom boundaries as local extrema.
- Text plots now support `selection.mode: 'extrema'` to label only local peaks/troughs, with no intermediate-point or endpoint fallback. Existing automatic extrema priority remains unchanged. The Text Plots demo includes an Extrema Only selection option.
- Added a Text Plots demo page with forecast, noisy, and plateau/gap datasets, live label controls, manual annotations, uniform/extrema comparisons, and zoom/reset controls.
- New `readout.snapTo: 'nearestPoint'` selects a single visible source point across line/circle series by x/y pixel distance and snaps the title, guide, marker, and tooltip anchor to it. The default `'none'` preserves existing pointer-following behavior and per-series rows. Snapped models expose `anchor` and `pointerXValue` while preserving raw hover coordinates in `local` and `sourceClient`.
- Added a CDF demo with selectable precipitation forecast times, preserving repeated precipitation amounts and using the existing line renderer and local readout.
- The CDF demo now defaults to nearest-point snapping and offers a Readout Position selector for comparison with pointer-following behavior.

### Changed

- **Intentional breaking change:** tick collisions now hide labels only. All valid in-view tick marks and grid lines remain, including explicit and matrix data-aligned positions. Label selection uses formatted, rotated screen-space bounds instead of index-stride tick removal.
- Replaced `axes.*.ticks.isAngled` and `collisionStrategy` with `angle` (finite numeric degrees from `-90` to `90`, default `0`) and `reduceLabels` (default `true`). Rotation is consumer-controlled, with outward-facing anchors/pivots on all four axes and matching margin measurement.
- Generated continuous ticks use D3's scale-aware default formatting. Custom formatters still override defaults. Empty labels consistently hide only their text on both x and y axes.
- Indexed `ticks.labels` now applies only alongside explicit `ticks.values`; labels are paired before viewport filtering. Generated ticks continue adapting to the current zoom domain using the `amount` hint, while matrix-only x axes retain data-aligned column positions.
- Added Testing Playground presets for generated/all-axis rotated ticks and irregular explicit tick labels.
- Drag-select zoom now stays active through chart margins and outside the chart until left-button release, with the selection clamped to the plot edges. Leaving and re-entering the chart no longer cancels a selection; panning retains its existing chart-leave behavior.
- Active drag selections now cancel without applying zoom on Escape, window focus loss, a hidden tab, a missed button release, or disabling zoom/drag-select. Reset and unmount also discard selection tracking.

### Fixed

- Explicit and matrix-derived tick positions outside the visible domain no longer render or affect label reduction and margins. Invalid and duplicate positions are discarded before formatting.
- Active x/x2 zoom overrides preserve their exact bounds even with `nice: true`; base-domain nicening is restored on reset.
- Hidden labels no longer reserve tick-label padding or text space in auto margins. Marks still reserve their own space.

### Migration Notes

- Replace `isAngled: true` with `angle: -45`. Remove `collisionStrategy`; use `reduceLabels: false` to disable collision filtering or the default `true` to hide overlapping labels. There are no backward-compatible aliases or automatic rotations.
- Pair `labels` with explicit `values`, or use a formatter with generated positions. Missing explicit labels still fall back to the formatter and then the string value.
- More marks/grid lines can remain visible than before. Default continuous labels can change because they now use D3 formatting rather than raw string conversion.

## 1.2.2

### Added

- New `readout.tooltip.zIndex` option controls the body-level tooltip portal boundary for default and custom tooltips. It defaults to the existing `1000`, supports explicit `0` and negative values, and leaves `tooltip.sx` scoped to the inner content surface. Application stacking-context constraints still apply.
- New root-level `options.clipToChartArea` boolean controls inner-chart clipping for series layers and axis reference markers.
- New per-series `showInReadout` boolean defaults to `true`. Set it to `false` to skip sampling and omit a series from default/custom tooltip models, external readout state, and hover point markers without affecting plot rendering, legend inclusion, axis domains, zoom, or hover synchronization.
- When all series opt out of the readout, no tooltip, vertical guide, or point markers render, and external readout state is `null`.

### Changed

- **Default behavior change:** `clipToChartArea` defaults to `false`, allowing edge glyphs such as circles and box plots to extend into chart margins in the original view.
- Zoomed views always enforce inner-chart clipping, regardless of `clipToChartArea`. This applies to wheel, drag-select, programmatic zoom, and panning on either `x` or `x2`; merely enabling zoom does not enable clipping.
- Returning to the starting zoom extents now clears the corresponding domain overrides. Resetting or fully zooming out restores the configured clipping preference.
- Animation reveal clips and heatmap/contour-grid local clips remain unchanged. Hover/zoom interaction bounds and tooltip containment are also unchanged.
- README terminology now distinguishes the complete readout feature from its floating HTML tooltip. Existing option names and the tooltip-only behavior of `readout.showTooltip` are unchanged.

### Fixed

- Box-plot readouts now recognize the rendered horizontal bounds of endpoint boxes under the default x eligibility policy, including their alignment and padding. Visible portions inside the plot no longer require `anyDistance`; chart margins remain non-interactive.
- X-axis grid and axis lines now respect `strokeGrid`, `strokeAxis`, and `strokeWidth` instead of being overridden by the package stylesheet. This applies to both `x` and `x2` axes.

### Migration Notes

- Set `options.clipToChartArea: true` to retain the previous always-clipped behavior. With the new default, explicit axis domain limits do not prevent plot geometry from extending into axis or legend space.

## 1.2.1

### Added

- `ChartContainer.ReadoutComponent` accepts a custom React HTML readout component with sampled values and optional formatted rows.
- New `useChartReadoutState(controller)`, `controller.getReadoutState()`, and `controller.subscribeReadout(listener)` APIs support readouts anywhere in the consuming application, independently of zoom subscriptions.
- Default and custom HTML tooltips share dependency-free measured-box placement, chart/viewport containment, resize/scroll updates, and oversized-content wrapping/clipping.
- Readout x eligibility options for mixed-cadence series: `readout.xEligibility`, `readout.xTolerance`, `readout.missingSeries`, `readout.missingText`, plus per-series `readoutXEligibility` and `readoutXTolerance` overrides.
- Readout rows now expose `status`, `sampleX`, `xDistanceValue`, and `xExtent` metadata for custom out-of-range displays.

### Changed

- `areaStacked` readouts using the default `readout.areaFields: 'auto'` now list configured fields from high to low, placing upper bounds first, then the median, then lower bounds.
- Nearest-style readouts now default to `xEligibility: 'withinBounds'`. When a hovered x-value is outside a series' own x extent, the default readout keeps a stable placeholder row using `missingText: '---'` instead of showing a far-away nearest value.
- Unavailable placeholder rows no longer render SVG point markers/circles.
- Default readout tooltips now render with HTML/CSS through a body portal instead of measured SVG text. Vertical guides and point markers remain SVG.
- Tooltip position clamps to the total chart rectangle intersected with the visible viewport. The tooltip holds at edges while sampled values continue updating. Oversized content is clipped without scrollbars; hosted tooltips remain non-interactive.
- `readout.tooltip.className` and `readout.tooltip.sx` now style the HTML content surface. Practical appearance options, field selection, units, precision, and formatters remain supported.

### Migration Notes

- Update CSS selectors targeting SVG tooltip `g`, `rect`, or `text` elements for the new HTML markup. Use CSS `color` rather than SVG `fill` for text styling.
- Set `readout.xEligibility: 'anyDistance'` or `series.readoutXEligibility: 'anyDistance'` to restore the previous behavior where nearest readouts could show a series value regardless of x distance.
- Set `readout.missingSeries: 'omit'` if you prefer unavailable mixed-cadence rows to disappear instead of rendering `---`.
- `readout.className` and `readout.sx` continue to target SVG annotations; tooltip styling belongs under `readout.tooltip`. The body portal copies chart font family/color but does not inherit ancestor-specific selectors or other custom properties.
- There is no legacy SVG tooltip renderer. Serialized SVG output does not include the HTML tooltip. Default text layout may differ from previous SVG measurements.
- Import the package stylesheet for default HTML layout. Custom hosted content is clipped to chart bounds; use an external readout for full-size or interactive UI.

## 1.2.0

### Added

- New `utcTimeFormatter` and `simpleDateHourUTC` utility exports for UTC date/time tick and readout formatting.
- Plot rendering now applies an inner-chart SVG clip area so series layers and axis line markers are visually constrained to the plot region.
- New stage-1 chart zoom support via `options.zoom`.
- Wheel zoom is now supported with configurable controls:
  - `enabled`
  - `wheelEnabled`
  - `dragEnabled`
  - `panEnabled`
  - `rightClickResetEnabled`
  - `modifierKey` (`ctrl` default)
  - `panCursor`
  - `wheelZoomSpeed`
  - `minWindow`
- Drag-select zoom-in is now supported with configurable controls:
  - `minDragPixels`
  - `dragBox.fill`
  - `dragBox.stroke`
  - `dragBox.strokeWidth`
- Wheel zoom focuses around the pointer position on the x-axis and updates x-domains only (`y`/`y2` remain fixed).
- Drag-select zoom applies the selected horizontal window to x-domains (`y`/`y2` remain fixed).
- Modifier-drag panning is now supported on the x-axis using the same `modifierKey` as wheel zoom.
- Right-click inside the inner plot area now resets zoom to the starting x-domain extent (x/x2).
- Zoom interaction is gated to continuous x-axis types (`linear` and `time`).
- New `useChartController` and `useChartZoomState` hooks expose external zoom controls and reactive zoom state for consuming applications.
- Chart zoom can now be reset or positioned programmatically with `controller.resetZoom()`, `controller.setZoomWindow({ center, windowSize })`, `controller.setZoomCenter(center)`, `controller.setZoomStart(value)` and `controller.setZoomEnd(value)`.
- Zoom state now exposes `start`, `startValue`, `end`, and `endValue` fields in addition to `center` and `centerValue`.
- Zoom state changes now publish telemetry context through `useChartController({ onZoomStateChange })`.

### Changed

- `axes.*.ticks.amount` is now treated as a hint rather than an exact count for `linear` and `time` axes. D3 tick generation uses the value as a target and will adjust the count to produce evenly spaced ticks that span the full axis domain. Labels that still collide after generation are rotated or reduced using the configured `collisionStrategy`.
- README documentation now clarifies local versus UTC date display for time-axis tick and readout formatters.
- `bar` and `boxPlot` `paddingFactor` is now clamped to the range `0..1`.
- When an out-of-range or non-numeric `paddingFactor` is provided, the chart logs a `console.warn` message and uses the clamped/fallback value.
- Internal x-domain padding and hover readout bar/box center calculations now use the same normalized `paddingFactor` behavior as plot rendering.
- While modifier-wheel zoom is active over a chart, the chart now captures wheel events to prevent page/document scrolling.
- Wheel zoom domain expansion is now clamped to the chart's starting x-domain extent, preventing zoom-out beyond the initial data window.
- X-axis panning is clamped to the chart's starting x-domain extent and cannot pan beyond data bounds.

## 1.1.0

### Added

- New `areaStacked` chart added. This allows multiple area charts to be layered for displaying percentile data. Only requires one series, where previous creation of this chart required multiple `area` series.
- Area readout now supports custom field ids and labels to align with areaStacked patterns.
- New optional `area` series options for readout metadata:
  - `lowerField`, `lowerLabel`
  - `medianField`, `medianLabel`
  - `upperField`, `upperLabel`
  - `minField`, `minLabel`
  - `maxField`, `maxLabel`

### Changed

- `readout.areaFields` now accepts flexible field ids for both `area` and `areaStacked`.
- `readout.areaFields` remains backward compatible with existing `area` aliases (`y`, `q1`, `q3`, `lower`, `upper`, `min`, `max`, `median`).
- Area readout value selection now uses `medianYKey` when `yKey` is not present.

### Migration Notes

- No migration required for existing configs.
- If you want percentile-style readout naming in `area`, define field ids/labels on the series and reference those ids in `readout.areaFields`.
