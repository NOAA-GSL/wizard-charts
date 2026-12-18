// @vitest-environment jsdom
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import ChartContainer from './ChartContainer';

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

function renderChart(series, axes = numericAxes) {
  act(() => {
    root.render(
      <ChartContainer
        width="auto"
        height={180}
        margin={margin}
        options={{ axes, series, legend: { enabled: false } }}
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
