// @vitest-environment jsdom
import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vitest';
import { act, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import ChartContainer from './ChartContainer';
import {
  HoverPointProvider,
  useHoverPointController,
} from './context/HoverPointProvider';
import { useChartController } from './hooks/useChartController';
import Circle from './plotComponents/Circle';

const canvasContext = vi.hoisted(() =>
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null),
);
vi.mock('./plotComponents/Circle', async (importOriginal) => ({
  default: vi.fn((await importOriginal()).default),
}));

const hour = 60 * 60 * 1000;
const dateAt = (offset) => new Date(Date.UTC(2026, 0, 1) + offset * hour);
const numericData = [
  { time: 0, value: 20 },
  { time: 10, value: 80 },
];
const timeData = numericData.map(({ time, value }) => ({
  time: dateAt(time),
  value,
}));
const margin = { left: 20, right: 20, top: 20, bottom: 20 };
const circleSeries = { type: 'circle', xKey: 'time', yKey: 'value' };
const localChart = { name: 'local', data: numericData, width: 280 };
let host;
let root;
let svgRect;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  svgRect = vi
    .spyOn(SVGElement.prototype, 'getBoundingClientRect')
    .mockImplementation(function () {
      return new DOMRect(
        0,
        0,
        +this.getAttribute('width'),
        +this.getAttribute('height'),
      );
    });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  svgRect.mockRestore();
  vi.clearAllMocks();
  vi.unstubAllGlobals();
});

afterAll(() => canvasContext.mockRestore());

function mountCharts(configs, beforeMount) {
  const controllers = {};
  let groupController;

  function TestChart({ config, mounted }) {
    const { name, data, width, timeAxis, readout } = config;
    const { controller } = useChartController();
    useLayoutEffect(() => {
      controllers[name] = controller;
    }, [name, controller]);

    if (!mounted) return null;
    return (
      <ChartContainer
        className={name}
        controller={controller}
        width={width}
        height={160}
        margin={margin}
        data={data}
        options={{
          animationDuration: 0,
          legend: { enabled: false },
          axes: timeAxis ? { [timeAxis]: { type: 'time' } } : {},
          series: [{ ...circleSeries, isSecondaryXAxis: timeAxis === 'x2' }],
          readout: {
            hoverMode: timeAxis ? 'global' : 'local',
            showTooltip: false,
            snapTo: timeAxis ? 'nearestPoint' : 'none',
            ...readout,
          },
        }}
      />
    );
  }

  function Harness({ mountedCharts }) {
    const controller = useHoverPointController();
    useLayoutEffect(() => {
      groupController = controller;
    }, [controller]);

    return (
      <HoverPointProvider controller={controller}>
        {configs.map((config) => (
          <TestChart
            key={config.name}
            config={config}
            mounted={mountedCharts.includes(config.name)}
          />
        ))}
      </HoverPointProvider>
    );
  }

  const showCharts = (...names) => {
    act(() => root.render(<Harness mountedCharts={names} />));
  };
  if (beforeMount) {
    showCharts();
    act(() => beforeMount(controllers, groupController));
  }
  showCharts(...configs.map(({ name }) => name));

  return {
    controllers,
    groupController,
    showCharts,
    guide: (name) =>
      host.querySelector(`.${name} .wizard-charts-readout-vertical-line`),
  };
}

describe('programmatic readout pins', () => {
  test('aligns a group by valid time, with an independent override on one chart', () => {
    const charts = [
      { name: 'first', data: timeData, width: 280, timeAxis: 'x' },
      { name: 'second', data: timeData, width: 480, timeAxis: 'x2' },
      localChart,
    ];
    const { controllers, groupController, guide, showCharts } = mountCharts(
      charts,
      (_controllers, group) => {
        const validTime = dateAt(3);
        group.pinReadout(validTime);
        validTime.setTime(0);
      },
    );

    expect(controllers.first.getReadoutState()).toMatchObject({
      source: 'programmatic',
      sourceChartId: null,
      sourceClient: { x: null, y: null },
      mode: 'global',
      xValue: dateAt(3),
      axisKey: 'x',
      local: { x: 92, y: 80 },
    });
    expect(controllers.first.getReadoutState().rows[0].sampleX).toEqual(
      dateAt(0),
    );
    expect(controllers.second.getReadoutState()).toMatchObject({
      xValue: dateAt(3),
      axisKey: 'x2',
      local: { x: 152, y: 80 },
    });
    expect(guide('first').getAttribute('x1')).toBe('92');
    expect(guide('second').getAttribute('x1')).toBe('152');
    expect(controllers.local.getReadoutState()).toBeNull();

    const renderCount = Circle.mock.calls.length;
    act(() => controllers.first.pinReadout(+dateAt(7)));
    act(() => groupController.pinReadout(dateAt(4)));
    expect(controllers.first.getReadoutState().xValue).toEqual(dateAt(7));
    expect(controllers.second.getReadoutState().xValue).toEqual(dateAt(4));
    expect(Circle).toHaveBeenCalledTimes(renderCount);

    act(() => controllers.first.clearReadoutPin());
    expect(controllers.first.getReadoutState().xValue).toEqual(dateAt(4));
    showCharts('second', 'local');
    expect(controllers.first.getReadoutState()).toBeNull();
    expect(controllers.second.getReadoutState().xValue).toEqual(dateAt(4));

    act(() => groupController.clearReadoutPin());
    expect(guide('second')).toBeNull();
    expect(controllers.second.getReadoutState()).toBeNull();
  });

  test('keeps a numeric pin across zoom without clamping it to the viewport', () => {
    const { controllers, guide } = mountCharts([localChart], ({ local }) =>
      local.pinReadout(0),
    );
    const { local } = controllers;

    expect(local.getReadoutState().xValue).toBe(0);
    expect(guide('local').getAttribute('x1')).toBe('20');
    expect(() => local.pinReadout('5')).toThrow(TypeError);
    expect(() => local.pinReadout(new Date(NaN))).toThrow(RangeError);
    expect(() => local.pinReadout(Infinity)).toThrow(RangeError);
    expect(local.getReadoutState().xValue).toBe(0);

    act(() => local.setZoomWindow({ center: 7, windowSize: 2 }));
    expect(local.getReadoutState()).toBeNull();
    expect(guide('local')).toBeNull();

    act(() => local.resetZoom());
    expect(local.getReadoutState().xValue).toBe(0);
    expect(guide('local').getAttribute('x1')).toBe('20');
  });

  test('linked point labels follow the same hover or pin and keep their own samples', async () => {
    const readout = { presentation: 'pointLabels' };
    const charts = [
      { name: 'first', data: timeData, width: 280, timeAxis: 'x', readout },
      {
        name: 'second',
        data: [
          { time: dateAt(2), value: 30 },
          { time: dateAt(8), value: 75 },
        ],
        width: 380,
        timeAxis: 'x2',
        readout,
      },
    ];
    const { controllers, groupController, guide } = mountCharts(charts);
    const first = host.querySelector('.first');

    const hoverAt = (clientX) =>
      act(async () => {
        first.dispatchEvent(
          new MouseEvent('mousemove', { bubbles: true, clientX, clientY: 80 }),
        );
        await new Promise((resolve) => window.requestAnimationFrame(resolve));
      });
    await hoverAt(92);
    expect(controllers.first.getReadoutState().rows[0].sampleX).toEqual(
      dateAt(0),
    );
    expect(controllers.second.getReadoutState().rows[0].sampleX).toEqual(
      dateAt(2),
    );
    expect(guide('first').getAttribute('x1')).toBe('92');
    expect(Number(guide('second').getAttribute('x1'))).toBeCloseTo(76.6667);

    const renderCount = Circle.mock.calls.length;
    await hoverAt(176);
    expect(controllers.second.getReadoutState().rows[0].sampleX).toEqual(
      dateAt(8),
    );
    act(() => groupController.pinReadout(dateAt(7)));
    expect(controllers.first.getReadoutState().rows[0].sampleX).toEqual(
      dateAt(10),
    );
    expect(controllers.second.getReadoutState().rows[0].sampleX).toEqual(
      dateAt(8),
    );
    expect(
      host.querySelector('.second .wizard-charts-point-label').textContent,
    ).toBe('75');
    expect(Circle).toHaveBeenCalledTimes(renderCount);
  });

  test('ignores pointer changes until cleared, then uses the current hover', async () => {
    const { controllers } = mountCharts([localChart]);
    const { local } = controllers;
    const chart = host.querySelector('.local');

    act(() => local.pinReadout(2));
    act(() => {
      chart.dispatchEvent(
        new MouseEvent('mouseout', { bubbles: true, relatedTarget: host }),
      );
    });
    expect(local.getReadoutState().xValue).toBe(2);

    await act(async () => {
      chart.dispatchEvent(
        new MouseEvent('mousemove', {
          bubbles: true,
          clientX: 140,
          clientY: 80,
        }),
      );
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
    });
    expect(local.getReadoutState().xValue).toBe(2);

    act(() => local.clearReadoutPin());
    expect(local.getReadoutState()).toMatchObject({
      xValue: 5,
      sourceClient: { x: 140, y: 80 },
    });
  });
});
