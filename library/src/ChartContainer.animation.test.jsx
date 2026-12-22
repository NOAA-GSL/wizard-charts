// @vitest-environment jsdom
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import ChartContainer from './ChartContainer';
import { useChartController } from './hooks/useChartController';

const canvasContext = vi.hoisted(() =>
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null),
);
const margin = { top: 10, right: 10, bottom: 20, left: 20 };
const numericAxes = { x: { type: 'linear' }, y: { type: 'linear' } };
const lineSeries = (id, data) => ({
  id,
  className: id,
  type: 'line',
  xKey: 'x',
  yKey: 'y',
  data,
});
const first = lineSeries('first', [
  { x: 0, y: 1 },
  { x: 1, y: 3 },
]);
const second = lineSeries('second', [
  { x: 0, y: 2 },
  { x: 1, y: 4 },
]);

let host;
let root;
let width;
let resize;
let svgRect;
let controller;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback) {
        resize = callback;
      }

      observe() {}
      disconnect() {}
    },
  );
  svgRect = vi
    .spyOn(SVGSVGElement.prototype, 'getBoundingClientRect')
    .mockImplementation(() => new DOMRect(0, 0, width, 180));
  width = 300;
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  svgRect.mockRestore();
  vi.unstubAllGlobals();
});

afterAll(() => canvasContext.mockRestore());

function ControlledChart(props) {
  const { controller: chartController } = useChartController();
  useLayoutEffect(() => {
    controller = chartController;
  }, [chartController]);
  return <ChartContainer {...props} controller={chartController} />;
}

function renderChart(series, axes = numericAxes, animationOptions = {}) {
  act(() => {
    root.render(
      <ControlledChart
        width="auto"
        height={180}
        margin={margin}
        options={{
          axes,
          series,
          legend: { enabled: false },
          ...animationOptions,
        }}
      />,
    );
  });
}

function finishAnimation(path) {
  expect(path.style.animation).not.toBe('');
  const event = new Event('animationend');
  Object.defineProperty(event, 'animationName', {
    value: path.style.animation.split(' ')[0],
  });
  path.dispatchEvent(event);
}

test('resizes a line in place without restarting its active animation', () => {
  renderChart([{ ...first, sx: { strokeDasharray: '4 4' } }]);
  const path = host.querySelector('path.first');
  const originalGeometry = path.getAttribute('d');
  expect(path.style.animation).not.toBe('');

  const styleChanges = new MutationObserver(() => {});
  styleChanges.observe(path, { attributes: true, attributeFilter: ['style'] });
  act(() => {
    width = 440;
    resize();
  });

  expect(host.querySelector('path.first')).toBe(path);
  expect(path.getAttribute('d')).not.toBe(originalGeometry);
  expect(styleChanges.takeRecords()).toHaveLength(0);
  styleChanges.disconnect();

  finishAnimation(path);
  expect(path.style.animation).toBe('');
  expect(path.hasAttribute('pathLength')).toBe(false);
  expect(path.style.strokeDasharray).toBe('4 4');
});

test('expands the domain when appending a line but animates only the new line, once', () => {
  renderChart([first, second]);
  const existing = ['first', 'second'].map((id) =>
    host.querySelector(`path.${id}`),
  );
  const originalGeometry = existing.map((path) => path.getAttribute('d'));
  existing.forEach(finishAnimation);

  const styleChanges = new MutationObserver(() => {});
  styleChanges.observe(host, {
    subtree: true,
    attributes: true,
    attributeFilter: ['style'],
    attributeOldValue: true,
  });
  const third = lineSeries('third', [
    { x: 0, y: 20 },
    { x: 2, y: 25 },
  ]);
  renderChart([first, second, third]);

  existing.forEach((path, i) => {
    expect(host.querySelector(`path.${path.getAttribute('class')}`)).toBe(path);
    expect(path.getAttribute('d')).not.toBe(originalGeometry[i]);
    expect(path.style.animation).toBe('');
  });
  const newPath = host.querySelector('path.third');
  expect(newPath.style.animation).not.toBe('');
  expect(
    styleChanges
      .takeRecords()
      .filter(
        ({ target, oldValue }) =>
          target === newPath && oldValue?.includes('animation: none;'),
      ),
  ).toHaveLength(1);
  styleChanges.disconnect();
});

test('replays only the line with changed values, ignoring equivalent dates and non-plotted rows', () => {
  const at = (hours) => new Date(Date.UTC(2026, 0, 1, hours));
  const axes = { ...numericAxes, x: { type: 'time' } };
  const firstRows = [
    { x: at(0), y: 1 },
    { x: at(1), y: 3 },
  ];
  const secondColumns = { x: [at(0), at(1)], y: [2, 4] };
  renderChart(
    [lineSeries('first', firstRows), lineSeries('second', secondColumns)],
    axes,
  );
  const firstPath = host.querySelector('path.first');
  const secondPath = host.querySelector('path.second');
  finishAnimation(firstPath);
  finishAnimation(secondPath);

  renderChart(
    [
      lineSeries('first', [
        { x: at(0), y: 1 },
        { x: at(1), y: 3 },
        { x: at(1), y: 'missing' },
      ]),
      lineSeries('second', { ...secondColumns, y: [2, 5] }),
    ],
    axes,
  );

  expect(firstPath.style.animation).toBe('');
  expect(secondPath.style.animation).not.toBe('');
});

const pointRows = [0, 1, 2].map((x) => ({
  x,
  y: x + 3,
  lower: x + 2,
  upper: x + 4,
  min: x + 1,
  max: x + 5,
  speed: 15,
  direction: 90,
}));
const gridRows = [
  { x: 0, y: 0, value: 1 },
  { x: 0, y: 1, value: 2 },
  { x: 1, y: 0, value: 3 },
  { x: 1, y: 1, value: 4 },
];
const rangeKeys = {
  q1YKey: 'lower',
  q3YKey: 'upper',
  minYKey: 'min',
  maxYKey: 'max',
};

test.each([
  { type: 'line', target: '.subject', field: 'y' },
  { type: 'circle', target: '.subject circle', field: 'y' },
  { type: 'bar', target: '.subject rect', field: 'y' },
  {
    type: 'boxPlot',
    target: '.subject rect, .subject line, .subject + g .median',
    field: 'min',
    options: { ...rangeKeys, medianYKey: 'y' },
  },
  {
    type: 'area',
    target: '.subject defs rect, .subject line',
    field: 'upper',
    options: rangeKeys,
  },
  {
    type: 'areaStacked',
    target: '.subject defs rect, .subject g > path:last-child',
    field: 'upper',
    options: {
      bands: [{ lowerKey: 'lower', upperKey: 'upper' }],
      medianKey: 'y',
    },
  },
  {
    type: 'matrix',
    target: '.subject',
    field: 'value',
    options: { valueKey: 'value' },
    data: gridRows,
    axes: { ...numericAxes, y: { type: 'band' } },
  },
  {
    type: 'heatmap',
    target: '.subject',
    field: 'value',
    options: { valueKey: 'value' },
    data: gridRows,
  },
  {
    type: 'contourGrid',
    target: '.subject',
    field: 'value',
    options: { valueKey: 'value' },
    data: gridRows,
  },
  {
    type: 'windBarbs',
    target: '.subject',
    field: 'direction',
    options: { speedKey: 'speed', directionKey: 'direction' },
  },
])(
  '$type restyles in place and only replays for changed plotted values',
  ({ type, target, field, options, data = pointRows, axes = numericAxes }) => {
    const series = {
      id: 'subject',
      type,
      className: 'subject',
      ...options,
      data,
    };
    renderChart([series], axes);
    const animated = Array.from(host.querySelectorAll(target));
    expect(animated.length).toBeGreaterThan(0);
    const activeAnimations = animated.map((element) => element.style.animation);
    activeAnimations.forEach((animation) => expect(animation).not.toBe(''));

    const mutations = new MutationObserver(() => {});
    mutations.observe(host, {
      subtree: true,
      attributes: true,
      attributeFilter: ['style'],
      attributeOldValue: true,
    });
    const restyle = (color) =>
      renderChart(
        [
          {
            ...series,
            data: data.map((row) => ({ ...row, note: color })),
            stroke: color,
            fill: color,
            color,
            sx: { '--series-color': color },
          },
        ],
        axes,
      );
    restyle('#123456');
    expect(
      host.querySelector('.subject').style.getPropertyValue('--series-color'),
    ).toBe('#123456');
    const restyled = host.querySelectorAll(target);
    expect(restyled).toHaveLength(animated.length);
    animated.forEach((element, index) => {
      expect(restyled[index]).toBe(element);
      expect(element.style.animation).toBe(activeAnimations[index]);
    });
    expect(
      mutations
        .takeRecords()
        .filter(
          ({ target, oldValue }) =>
            animated.includes(target) && oldValue?.includes('animation: none;'),
        ),
    ).toHaveLength(0);
    mutations.disconnect();

    animated.forEach(finishAnimation);
    restyle('#654321');
    animated.forEach((element) => expect(element.style.animation).toBe(''));

    const changed = data.map((row, i) =>
      i === 1 ? { ...row, [field]: row[field] + 1 } : row,
    );
    renderChart([{ ...series, data: changed }], axes);
    expect(host.querySelector(target).style.animation).not.toBe('');
  },
);

test('axes replay only when their own unzoomed domain changes', () => {
  const axes = {
    x: { type: 'linear', nice: true, lineMarkers: [{ value: 1 }] },
    y: { type: 'linear' },
    y2: { type: 'linear', domainMin: 0, domainMax: 10 },
  };
  const series = lineSeries('first', [
    { x: 0, y: 0 },
    { x: 5, y: 5 },
    { x: 10, y: 10 },
  ]);
  const fixed = { ...lineSeries('fixed', series.data), isSecondaryYAxis: true };
  renderChart([series, fixed], axes);
  const [x, y, y2] = ['x', 'y', 'y2'].map((key) =>
    host.querySelector(`[data-axis="${key}"]`),
  );
  const path = host.querySelector('path.first');
  const marker = host.querySelector('.gsl-chart-line-markers');
  const originalGeometry = path.getAttribute('d');
  [x, y, y2, marker, path].forEach(finishAnimation);

  act(() =>
    expect(controller.setZoomWindow({ center: 5, windowSize: 4 })).toBe(true),
  );
  expect(controller.getZoomState().domain.x).toEqual([3, 7]);
  expect(path.getAttribute('d')).not.toBe(originalGeometry);
  expect(host.querySelector('.gsl-chart-line-markers')).toBeNull();
  [x, y, y2, path].forEach((element) =>
    expect(element.style.animation).toBe(''),
  );

  const moved = {
    ...series,
    data: [series.data[0], { x: 5, y: 7 }, series.data[2]],
  };
  const extendedFixed = {
    ...fixed,
    data: [fixed.data[0], fixed.data[1], { x: 10, y: 25 }],
  };
  renderChart([moved, extendedFixed], axes);
  finishAnimation(path);
  [x, y, y2].forEach((axis) => expect(axis.style.animation).toBe(''));

  const extended = {
    ...moved,
    data: [...moved.data.slice(0, 2), { x: 20, y: 10 }],
  };
  renderChart([extended, extendedFixed], axes);
  expect(controller.getZoomState().domain.x).toEqual([3, 7]);
  finishAnimation(x);
  finishAnimation(path);
  [y, y2].forEach((axis) => expect(axis.style.animation).toBe(''));

  act(() => expect(controller.resetZoom()).toBe(true));
  expect(host.querySelector('.gsl-chart-line-markers').style.animation).toBe(
    '',
  );
  [x, y, y2, path].forEach((element) =>
    expect(element.style.animation).toBe(''),
  );
});

test('changing duration does not replay; zero cancels and leaves bars visible', () => {
  const series = {
    id: 'bars',
    className: 'bars',
    type: 'bar',
    data: pointRows,
  };
  const render = (animationDuration, data = pointRows) =>
    renderChart([{ ...series, data }], numericAxes, { animationDuration });
  render(400);
  const bar = host.querySelector('.bars rect:nth-of-type(2)');
  expect(bar.style.animation).toContain('400ms');

  render(900);
  expect(bar.style.animation).toContain('400ms');
  render(0);
  expect(bar.style.animation).toBe('');
  expect(bar.style.transform).toBe('');
  expect(bar.getAttribute('height')).not.toBe('0');

  render(900);
  expect(bar.style.animation).toBe('');
  render(
    900,
    pointRows.map((row) => ({ ...row, y: row.y * 2 })),
  );
  expect(bar.style.animation).toContain('900ms');
});
