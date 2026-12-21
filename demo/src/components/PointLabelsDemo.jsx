import { useState } from 'react';
import {
  ChartContainer,
  HoverPointProvider,
  useChartController,
  useChartReadoutState,
  useHoverPointController,
  utcTimeFormatter,
} from '@noaa-gsl/wizard-charts';

const start = Date.UTC(2026, 9, 15);
const timeAt = (hour) => new Date(start + hour * 60 * 60 * 1000);
const validTime = utcTimeFormatter('%H:%MZ');
const temperature = (hour) => 16 + 4 * Math.cos((hour - 15) / 5);
const forecast = (first, step, count, makeValues) =>
  Array.from({ length: count }, (_, index) => {
    const hour = first + index * step;
    return { time: timeAt(hour), ...makeValues(temperature(hour)) };
  });

const measure = { xKey: 'time', units: '°C', readoutPrecision: 1 };
const mixedSeries = [
  {
    ...measure,
    type: 'line',
    name: 'Hourly temperature',
    data: forecast(0, 1, 25, (y) => ({ y: y + 0.5 })),
    stroke: '#55d6ff',
    strokeWidth: 3,
  },
  {
    ...measure,
    type: 'circle',
    name: '3-hour mean',
    readoutRole: 'mean',
    pointLabelLabels: { mean: 'mean' },
    data: forecast(2, 3, 8, (y) => ({ y: y - 0.4 })),
    fill: '#f8db6a',
  },
  {
    ...measure,
    type: 'boxPlot',
    name: '6-hour ensemble',
    data: forecast(0, 6, 5, (y) => ({
      p10: y - 1.4,
      p25: y - 0.6,
      p50: y,
      p75: y + 0.6,
      p90: y + 1.4,
    })),
    q1YKey: 'p25',
    q3YKey: 'p75',
    minYKey: 'p10',
    maxYKey: 'p90',
    medianYKey: 'p50',
    pointLabelLabels: {
      min: '10%',
      q1: '25%',
      median: '50%',
      q3: '75%',
      max: '90%',
    },
    fill: '#c084fc55',
    stroke: '#c084fc',
    strokeWhisker: '#c084fc',
    paddingFactor: 0.35,
  },
];

const bandSeries = [
  {
    ...measure,
    type: 'areaStacked',
    name: '4-hour ensemble',
    data: forecast(3, 4, 6, (y) => ({
      p10: y - 2,
      p25: y - 0.7,
      p50: y,
      p75: y + 0.7,
      p90: y + 2,
    })),
    bands: [
      { lowerKey: 'p10', upperKey: 'p90', fill: '#2dd4bf33' },
      { lowerKey: 'p25', upperKey: 'p75', fill: '#2dd4bf66' },
    ],
    medianKey: 'p50',
    pointLabelLabels: {
      p10: '10%',
      p25: '25%',
      p50: '50%',
      p75: '75%',
      p90: '90%',
    },
    medianStroke: '#2dd4bf',
  },
];

const fieldControls = {
  value: 'Values',
  mean: 'Mean',
  median: 'Median',
  bounds: 'Box / band bounds',
  whiskers: 'Whiskers',
};

function SampleTimes({ controller }) {
  const readout = useChartReadoutState(controller);
  if (!readout) return <p>Hover the plot or pin a valid time.</p>;
  return (
    <p>
      <strong>Guide: {validTime(readout.xValue)}.</strong>{' '}
      {readout.rows
        .filter((row) => row.status === 'available')
        .map(
          (row) =>
            `${row.label}: ${validTime(row.sampleX)}${row.sampling === 'interpolate' ? ' (interpolated)' : ''}`,
        )
        .join(' | ')}
    </p>
  );
}

function ForecastChart({
  title,
  controller,
  series,
  readout,
  narrow,
  interpolate,
}) {
  return (
    <section className="readout-demo-chart">
      <h2>{title}</h2>
      <div style={{ maxWidth: narrow ? 225 : undefined }}>
        <ChartContainer
          controller={controller}
          height={narrow ? 98 : 260}
          margin={{ left: 36, right: 12, top: 8, bottom: 32 }}
          options={{
            animationDuration: 0,
            legend: { enabled: false },
            axes: {
              x: {
                type: 'time',
                timeZone: 'utc',
                nice: false,
                ticks: { count: narrow ? 3 : 6 },
              },
              y: { type: 'linear', domainMin: 8, domainMax: 24, nice: false },
            },
            series: interpolate
              ? series.map((entry) =>
                  entry.type === 'boxPlot'
                    ? entry
                    : { ...entry, readoutSamplingMode: 'interpolate' },
                )
              : series,
            readout,
          }}
        />
      </div>
      <SampleTimes controller={controller} />
    </section>
  );
}

export default function PointLabelsDemo() {
  const { controller: mixed } = useChartController();
  const { controller: band } = useChartController();
  const group = useHoverPointController();
  const [linked, setLinked] = useState(true);
  const [narrow, setNarrow] = useState(false);
  const [show, setShow] = useState(true);
  const [interpolate, setInterpolate] = useState(false);
  const [collisionFallback, setCollisionFallback] = useState('omit');
  const [minGap, setMinGap] = useState(2);
  const [maxDrift, setMaxDrift] = useState(24);
  const [fields, setFields] = useState({
    value: true,
    mean: true,
    median: true,
    bounds: true,
    whiskers: true,
  });
  const clearPins = () => {
    mixed.clearReadoutPin();
    group.clearReadoutPin();
  };
  const pin = (hour) => (linked ? group : mixed).pinReadout(timeAt(hour));
  const readout = {
    presentation: 'pointLabels',
    hoverMode: linked ? 'global' : 'local',
    xEligibility: 'withinTolerance',
    xTolerance: 2 * 60 * 60 * 1000,
    missingSeries: 'omit',
    pointLabels: {
      show,
      fields,
      collisionFallback,
      minGap,
      maxDrift,
      font: { fontColor: '#f7f7f7', haloColor: '#171717' },
      styles: {
        median: { fontWeight: 700 },
        bounds: { fontSize: 11 },
        whiskers: { fontSize: 10 },
      },
    },
  };

  return (
    <main>
      <h2>Point labels</h2>
      <p>
        Pin 10:30Z to compare interpolation with the nearest visible samples.
        With interpolation and Nudge on, compare 17:45Z and 23:00Z to see the
        mean move between different box percentiles. Try the narrow charts to
        compare collision policies.
      </p>
      <div className="readout-demo-controls">
        <label>
          <input
            type="checkbox"
            checked={show}
            onChange={(event) => setShow(event.target.checked)}
          />{' '}
          Labels
        </label>
        <label>
          <input
            type="checkbox"
            checked={linked}
            onChange={(event) => {
              clearPins();
              setLinked(event.target.checked);
            }}
          />{' '}
          Link charts
        </label>
        <label>
          <input
            type="checkbox"
            checked={narrow}
            onChange={(event) => setNarrow(event.target.checked)}
          />{' '}
          Narrow charts
        </label>
        <label>
          <input
            type="checkbox"
            checked={interpolate}
            onChange={(event) => setInterpolate(event.target.checked)}
          />{' '}
          Interpolate lines, dots, and bands
        </label>
        <label>
          Collision fallback{' '}
          <select
            value={collisionFallback}
            onChange={(event) => setCollisionFallback(event.target.value)}
          >
            <option value="omit">Omit</option>
            <option value="overlap">Overlap</option>
            <option value="nudge">Nudge</option>
          </select>
        </label>
        <label>
          Min gap: {minGap}px{' '}
          <input
            type="range"
            min="0"
            max="12"
            value={minGap}
            disabled={collisionFallback === 'overlap'}
            onChange={(event) => setMinGap(Number(event.target.value))}
          />
        </label>
        <label>
          Max drift: {maxDrift}px{' '}
          <input
            type="range"
            min="0"
            max="80"
            value={maxDrift}
            disabled={collisionFallback === 'overlap'}
            onChange={(event) => setMaxDrift(Number(event.target.value))}
          />
        </label>
        {Object.entries(fieldControls).map(([field, label]) => (
          <label key={field}>
            <input
              type="checkbox"
              checked={fields[field]}
              onChange={(event) =>
                setFields({ ...fields, [field]: event.target.checked })
              }
            />{' '}
            {label}
          </label>
        ))}
        <button type="button" onClick={() => pin(10.5)}>
          Pin 10:30Z
        </button>
        <button type="button" onClick={() => pin(17.75)}>
          Pin 17:45Z
        </button>
        <button type="button" onClick={() => pin(23)}>
          Pin 23:00Z
        </button>
        <button type="button" onClick={clearPins}>
          Clear pin
        </button>
      </div>
      <HoverPointProvider controller={group}>
        <div className="readout-demo-grid">
          <ForecastChart
            title="Mixed temperature forecast"
            controller={mixed}
            series={mixedSeries}
            readout={readout}
            narrow={narrow}
            interpolate={interpolate}
          />
          <ForecastChart
            title="Temperature probability bands"
            controller={band}
            series={bandSeries}
            readout={readout}
            narrow={narrow}
            interpolate={interpolate}
          />
        </div>
      </HoverPointProvider>
    </main>
  );
}
