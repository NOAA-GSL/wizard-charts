import { memo, useEffect, useState } from 'react';
import {
  ChartContainer,
  useChartController,
  utcTimeFormatter,
} from '@noaa-gsl/wizard-charts';
import tempData from '../data/tempData';

const variableName = 'precipitation_accumulation_6_hour_percentiles';
const percentiles = tempData.coords[`percentile_${variableName}`].data;
const forecastTimes = tempData.coords[`time_${variableName}`].data;
const precipitation = tempData.data_vars[variableName];
const forecastData = precipitation.data.map((amounts) =>
  percentiles.map((percentile, index) => ({
    amount: amounts[index],
    percentile,
  })),
);

const p90Index = percentiles.indexOf(90);
const timeSeriesData = forecastTimes.map((time, index) => ({
  // The source timestamps are UTC but have no time zone suffix.
  time: new Date(`${time.slice(0, 23)}Z`),
  amount: precipitation.data[index][p90Index],
}));

const options = {
  animationDuration: 0,
  legend: { enabled: false },
  series: [
    {
      id: 'precipitation-cdf',
      type: 'line',
      name: 'Cumulative Probability',
      xKey: 'amount',
      yKey: 'percentile',
      units: '%',
      readoutPrecision: 0,
      stroke: '#0fb5ae',
      className: 'cdf-line',
    },
  ],
  axes: {
    x: {
      type: 'linear',
      domainMin: 0,
      nice: true,
      hasGridLines: true,
      units: precipitation.attrs.units,
      label: { text: '6-Hour Precipitation' },
      ticks: { amount: 6 },
    },
    y: {
      type: 'linear',
      domainMin: 0,
      domainMax: 100,
      hasGridLines: true,
      units: '%',
      label: { text: 'Cumulative Probability' },
    },
  },
  readout: {
    hoverMode: 'local',
    titleFormatter: (value) =>
      `${Number(value).toFixed(3)} ${precipitation.attrs.units}`,
  },
};

const timeSeriesOptions = {
  animationDuration: 0,
  legend: { enabled: false },
  series: [
    {
      type: 'line',
      name: '90th Percentile',
      xKey: 'time',
      yKey: 'amount',
      units: precipitation.attrs.units,
      stroke: '#0fb5ae',
    },
  ],
  axes: {
    x: {
      type: 'time',
      label: { text: 'Forecast Time (UTC)' },
      ticks: { amount: 4, formatter: utcTimeFormatter('%m-%d %HZ') },
    },
    y: {
      domainMin: 0,
      hasGridLines: true,
      units: precipitation.attrs.units,
      label: { text: 'Precipitation' },
    },
  },
  readout: { titleFormatter: utcTimeFormatter() },
};

const ForecastTimeSeries = memo(function ForecastTimeSeries({ controller }) {
  return (
    <ChartContainer
      controller={controller}
      data={timeSeriesData}
      options={timeSeriesOptions}
      height={260}
      className="cdf-time-series-chart"
    />
  );
});

export default function Cdf() {
  const [forecastIndex, setForecastIndex] = useState(0);
  const [snapTo, setSnapTo] = useState('nearestPoint');
  const { controller } = useChartController();

  useEffect(() => {
    controller.setLineMarkers('x', [
      {
        id: 'selected-forecast-time',
        value: timeSeriesData[forecastIndex].time,
        className: 'cdf-time-marker',
        label: 'Selected time',
        stroke: '#f68511',
        strokeWidth: 2,
        strokeDasharray: '4 4',
      },
    ]);
  }, [controller, forecastIndex]);

  return (
    <section
      className="readout-demo-chart"
      style={{ maxWidth: 960, marginBottom: 32 }}
    >
      <h2>6-Hour Precipitation CDF</h2>
      <div className="readout-demo-controls">
        <label htmlFor="cdf-forecast-time">Forecast Time (UTC)</label>
        <select
          id="cdf-forecast-time"
          value={forecastIndex}
          onChange={(event) => setForecastIndex(Number(event.target.value))}
        >
          {forecastTimes.map((time, index) => (
            <option key={time} value={index}>
              {time.slice(0, 16).replace('T', ' ')}
            </option>
          ))}
        </select>
        <label htmlFor="cdf-snap-to">Readout Position</label>
        <select
          id="cdf-snap-to"
          value={snapTo}
          onChange={(event) => setSnapTo(event.target.value)}
        >
          <option value="nearestPoint">Nearest Point</option>
          <option value="nearestXPoint">Nearest X Point</option>
          <option value="nearestYPoint">Nearest Y Point</option>
          <option value="none">Pointer</option>
        </select>
      </div>
      <ChartContainer
        data={forecastData[forecastIndex]}
        options={{ ...options, readout: { ...options.readout, snapTo } }}
        height={460}
        className="cdf-chart"
      />
      <h3>90th-Percentile Precipitation by Forecast Time</h3>
      <p>
        Changing Forecast Time resamples the CDF and moves the orange line below
        with <code>controller.setLineMarkers(axisKey, markers)</code>, without
        changing the time-series chart&apos;s data or options.
      </p>
      <ForecastTimeSeries controller={controller} />
    </section>
  );
}
