import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { ChartContainer } from '@noaa-gsl/wizard-charts';
import tempData from '../data/tempData';
import Cdf from './Cdf';

const setLineMarkers = vi.hoisted(() => vi.fn());
vi.mock('@noaa-gsl/wizard-charts', () => {
  const controller = { setLineMarkers };
  return {
    ChartContainer: vi.fn(() => null),
    useChartController: () => ({ controller }),
    utcTimeFormatter: () => () => '',
  };
});

const getChartProps = (className) =>
  ChartContainer.mock.calls.findLast(
    ([props]) => props.className === className,
  )[0];

let container;
let root;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  act(() => root.render(createElement(Cdf)));
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.clearAllMocks();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

describe('CDF demo', () => {
  test.each([0, 1, 2, 3])(
    'preserves every percentile and duplicate amount for forecast %s',
    (forecastIndex) => {
      const selector = container.querySelector('select');
      act(() => {
        selector.value = String(forecastIndex);
        selector.dispatchEvent(new Event('change', { bubbles: true }));
      });

      const { data, options } = getChartProps('cdf-chart');
      const variableName = 'precipitation_accumulation_6_hour_percentiles';
      const amounts = tempData.data_vars[variableName].data[forecastIndex];
      const percentiles = tempData.coords[`percentile_${variableName}`].data;

      expect(data).toHaveLength(21);
      expect(data.map((point) => point.amount)).toEqual(amounts);
      expect(data.map((point) => point.percentile)).toEqual(percentiles);
      expect(data.filter((point) => point.amount === 0)).toHaveLength(
        amounts.filter((amount) => amount === 0).length,
      );
      expect(options.series[0]).toMatchObject({
        type: 'line',
        xKey: 'amount',
        yKey: 'percentile',
        units: '%',
      });
      expect(options.axes.y).toMatchObject({ domainMin: 0, domainMax: 100 });
      expect(options.readout.hoverMode).toBe('local');
      expect(options.readout.snapTo).toBe('nearestPoint');
    },
  );

  test('labels all four forecast times in UTC and starts with the first', () => {
    const selector = container.querySelector('select');
    expect(container.querySelector('label').htmlFor).toBe(selector.id);
    expect(selector.value).toBe('0');
    expect(Array.from(selector.options, (option) => option.text)).toEqual([
      '2026-11-04 00:00',
      '2026-11-04 18:00',
      '2026-11-05 00:00',
      '2026-11-05 06:00',
    ]);
  });

  test('switches between snapped and pointer-following readouts without changing data', () => {
    const originalData = getChartProps('cdf-chart').data;
    const selector = container.querySelector('#cdf-snap-to');
    for (const mode of [
      'none',
      'nearestXPoint',
      'nearestYPoint',
      'nearestPoint',
    ]) {
      act(() => {
        selector.value = mode;
        selector.dispatchEvent(new Event('change', { bubbles: true }));
      });
      const { data, options } = getChartProps('cdf-chart');
      expect(options.readout.snapTo).toBe(mode);
      expect(data).toBe(originalData);
    }
  });

  test('changes the UTC marker without rerendering the time-series chart', () => {
    expect(setLineMarkers).toHaveBeenLastCalledWith('x', [
      expect.objectContaining({ value: new Date('2026-11-04T00:00:00Z') }),
    ]);

    const renderCount = ChartContainer.mock.calls.length;
    const selector = container.querySelector('#cdf-forecast-time');
    act(() => {
      selector.value = '2';
      selector.dispatchEvent(new Event('change', { bubbles: true }));
    });

    expect(setLineMarkers).toHaveBeenLastCalledWith('x', [
      expect.objectContaining({ value: new Date('2026-11-05T00:00:00Z') }),
    ]);
    expect(
      ChartContainer.mock.calls
        .slice(renderCount)
        .map(([props]) => props.className),
    ).toEqual(['cdf-chart']);
  });
});
