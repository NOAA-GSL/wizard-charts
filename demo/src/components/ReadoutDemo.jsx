import { useId, useState } from 'react';
import {
  ChartContainer,
  HoverPointProvider,
  useChartController,
  useChartReadoutState,
  useHoverPointController,
  utcTimeFormatter,
} from '@noaa-gsl/wizard-charts';

const shortForecastData = Array.from({ length: 13 }, (_, index) => ({
  hour: index,
  temperature: 15 + 8 * Math.sin(index / 4),
  q10: 12 + 8 * Math.sin(index / 4),
  q90: 18 + 8 * Math.sin(index / 4),
}));

const longForecastData = Array.from({ length: 49 }, (_, index) => ({
  hour: index,
  temperature: 11 + 5 * Math.cos(index / 7),
  q10: 8 + 5 * Math.cos(index / 7),
  q90: 14 + 5 * Math.cos(index / 7),
}));

const forecastStart = Date.UTC(2026, 0, 1);
const addValidTime = (data) =>
  data.map((sample) => ({
    ...sample,
    validTime: new Date(forecastStart + sample.hour * 60 * 60 * 1000),
  }));
const shortTimeForecast = addValidTime(shortForecastData);
const longTimeForecast = addValidTime(longForecastData);
const formatValidTime = utcTimeFormatter('%H:%MZ');
const pinnedForecastOptions = {
  animationDuration: 0,
  axes: {
    x: { type: 'time', timeZone: 'utc', nice: true },
    y: { type: 'linear', nice: true },
  },
  series: [
    {
      type: 'line',
      name: 'Temperature',
      xKey: 'validTime',
      yKey: 'temperature',
      units: '°C',
    },
    {
      type: 'line',
      name: '90th percentile',
      xKey: 'validTime',
      yKey: 'q90',
      units: '°C',
    },
  ],
  readout: {
    hoverMode: 'global',
    titleFormatter: formatValidTime,
    snapTo: 'nearestXPoint',
  },
};

function formatForecastValue(value) {
  return Number.isFinite(Number(value))
    ? `${Number(value).toFixed(1)}°C`
    : '---';
}

function CustomReadout({ readout }) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="custom-forecast-readout">
      <strong style={{ borderBottom: '1px solid #ccc', fontStyle: 'italic' }}>
        This Is A Custom Readout
      </strong>
      <strong>T+{readout.xValue.toFixed(1)}hrs</strong>
      {readout.rows.map((row) => (
        <div key={row.seriesIndex}>
          <span style={{ color: row.color }}>{row.label}</span>
          <div>Median: {formatForecastValue(row.values.y)}</div>
          <div>
            Range: {formatForecastValue(row.values.lower)} to{' '}
            {formatForecastValue(row.values.upper)}
          </div>
        </div>
      ))}
    </section>
  );
}

function ReadoutPanel({ controller }) {
  const readout = useChartReadoutState(controller);
  return (
    <div className="external-readout" data-hover-y={readout?.local.y ?? ''}>
      <strong>{readout?.title || 'Forecast'}</strong>
      <dl>
        {readout?.rows.map((row) => (
          <div key={row.seriesIndex}>
            <dt>{row.label}</dt>
            <dd>{row.text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function ReadoutChart({
  mode,
  showTooltip,
  tooltipZIndex,
  xEligibility,
  missingSeries,
}) {
  const { controller, zoomState } = useChartController();
  const options = {
    animationDuration: 0,
    series: [
      {
        id: 'short-temperature',
        type: 'area',
        name: 'Short forecast',
        data: shortForecastData,
        xKey: 'hour',
        yKey: 'temperature',
        q1YKey: 'q10',
        q3YKey: 'q90',
        fill: '#0fb5ae55',
        stroke: '#0fb5ae',
        units: 'C',
        readoutPrecision: 1,
      },
      {
        id: 'long-temperature',
        type: 'area',
        name: 'Long forecast',
        data: longForecastData,
        xKey: 'hour',
        yKey: 'temperature',
        q1YKey: 'q10',
        q3YKey: 'q90',
        fill: '#f6851144',
        stroke: '#f68511',
        units: 'C',
        readoutPrecision: 1,
      },
    ],
    axes: { x: { type: 'linear' }, y: { type: 'linear', nice: true } },
    readout: {
      hoverMode: 'local',
      showTooltip,
      xEligibility,
      xTolerance: 2,
      missingSeries,
      areaFields: ['upper', 'y', 'lower'],
      titleFormatter: (value) => `Forecast hour ${Number(value).toFixed(1)}`,
      tooltip: {
        zIndex: tooltipZIndex,
        className: 'forecast-tooltip',
        sx: { color: '#f5f5f5', backgroundColor: '#202020' },
      },
    },
  };
  return (
    <section className="readout-demo-chart">
      <h2>Forecast Readout</h2>
      <div className="readout-demo-controls">
        <button
          type="button"
          onClick={() =>
            controller.setZoomWindow({ center: 12, windowSize: 8 })
          }
        >
          Zoom
        </button>
        <button
          type="button"
          disabled={!zoomState.isZoomed}
          onClick={() => controller.resetZoom()}
        >
          Reset Zoom
        </button>
      </div>
      <div className="forecast-readout-layout">
        <div className="forecast-readout-plot">
          <ChartContainer
            data={longForecastData}
            options={options}
            controller={controller}
            height={420}
            className="readout-demo-svg"
            sx={{
              border: '2px solid #737373',
              padding: 8,
              boxSizing: 'border-box',
            }}
            ReadoutComponent={mode === 'custom' ? CustomReadout : undefined}
          />
        </div>
        <ReadoutPanel controller={controller} />
      </div>
    </section>
  );
}

function PinnedReadoutDemo() {
  const { controller: chartController } = useChartController();
  const groupController = useHoverPointController();
  const [validTime, setValidTime] = useState(+shortTimeForecast[6].validTime);
  const [showLinkedChart, setShowLinkedChart] = useState(true);

  return (
    <section className="readout-demo-chart">
      <h2>Pinned forecast readouts</h2>
      <p>
        Hover to compare temperature and its 90th percentile at the same
        forecast time. Show the linked chart to compare pins. A short forecast
        pin overrides the group pin until cleared.
      </p>
      <div className="readout-demo-controls">
        <label>
          Valid time{' '}
          <select
            value={validTime}
            onChange={(event) => setValidTime(Number(event.target.value))}
          >
            {shortTimeForecast.map(({ validTime }) => (
              <option key={+validTime} value={+validTime}>
                {formatValidTime(validTime)}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={() => chartController.pinReadout(new Date(validTime))}
        >
          Pin on short forecast
        </button>
        <button
          type="button"
          onClick={() => groupController.pinReadout(new Date(validTime))}
        >
          Pin on group
        </button>
        <button
          type="button"
          onClick={() => {
            chartController.clearReadoutPin();
            groupController.clearReadoutPin();
          }}
        >
          Clear pins
        </button>
        <label>
          <input
            type="checkbox"
            checked={showLinkedChart}
            onChange={(event) => setShowLinkedChart(event.target.checked)}
          />{' '}
          Show linked chart
        </label>
      </div>
      <HoverPointProvider controller={groupController}>
        <div className="readout-demo-grid">
          <div className="readout-demo-chart">
            <h3>Short forecast</h3>
            <ChartContainer
              controller={chartController}
              data={shortTimeForecast}
              options={pinnedForecastOptions}
              height={270}
            />
          </div>
          {showLinkedChart && (
            <div className="readout-demo-chart">
              <h3>Long forecast</h3>
              <ChartContainer
                data={longTimeForecast}
                options={pinnedForecastOptions}
                height={270}
              />
            </div>
          )}
        </div>
      </HoverPointProvider>
    </section>
  );
}

export default function ReadoutDemo() {
  const [mode, setMode] = useState('default');
  const [showTooltip, setShowTooltip] = useState(true);
  const [tooltipZIndex, setTooltipZIndex] = useState(1000);
  const [xEligibility, setXEligibility] = useState('withinBounds');
  const [missingSeries, setMissingSeries] = useState('placeholder');
  return (
    <>
      <div className="readout-demo-controls">
        <label>
          Readout{' '}
          <select
            value={mode}
            onChange={(event) => setMode(event.target.value)}
          >
            <option value="default">Default</option>
            <option value="custom">Custom HTML</option>
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={showTooltip}
            onChange={(event) => setShowTooltip(event.target.checked)}
          />{' '}
          Tooltip
        </label>
        <label>
          Tooltip z-index{' '}
          <select
            value={tooltipZIndex}
            onChange={(event) => setTooltipZIndex(Number(event.target.value))}
          >
            <option value={1000}>1000 (default)</option>
            <option value={30}>30</option>
            <option value={0}>0</option>
          </select>
        </label>
        <label>
          X eligibility{' '}
          <select
            value={xEligibility}
            onChange={(event) => setXEligibility(event.target.value)}
          >
            <option value="withinBounds">Within bounds</option>
            <option value="withinTolerance">Within tolerance</option>
            <option value="anyDistance">Any distance</option>
          </select>
        </label>
        <label>
          Missing rows{' '}
          <select
            value={missingSeries}
            onChange={(event) => setMissingSeries(event.target.value)}
          >
            <option value="placeholder">Show ---</option>
            <option value="omit">Omit</option>
          </select>
        </label>
      </div>
      <div className="readout-demo-grid">
        <ReadoutChart
          mode={mode}
          showTooltip={showTooltip}
          tooltipZIndex={tooltipZIndex}
          xEligibility={xEligibility}
          missingSeries={missingSeries}
        />
      </div>
      <PinnedReadoutDemo />
    </>
  );
}
