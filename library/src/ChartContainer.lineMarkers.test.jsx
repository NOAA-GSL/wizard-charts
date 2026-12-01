// @vitest-environment jsdom
import { afterAll, afterEach, describe, expect, test, vi } from 'vitest';
import { act, createElement, useLayoutEffect } from 'react';
import { createRoot } from 'react-dom/client';
import ChartContainer from './ChartContainer';
import XAxis from './axisComponents/XAxis';
import YAxis from './axisComponents/YAxis';
import Circle from './plotComponents/Circle';
import { useChartController } from './hooks/useChartController';

const canvasContext = vi.hoisted(() =>
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null),
);
vi.mock('./axisComponents/XAxis', async (importOriginal) => ({
  default: vi.fn((await importOriginal()).default),
}));
vi.mock('./axisComponents/YAxis', async (importOriginal) => ({
  default: vi.fn((await importOriginal()).default),
}));
vi.mock('./plotComponents/Circle', async (importOriginal) => ({
  default: vi.fn((await importOriginal()).default),
}));

const cleanups = [];
const hour = 60 * 60 * 1000;
const dateAt = (offset) => new Date(Date.UTC(2026, 0, 1) + offset * hour);
const data = [
  { time: dateAt(0), value: 20 },
  { time: dateAt(10), value: 80 },
];
const options = {
  animationDuration: 0,
  legend: { enabled: false },
  series: [
    { type: 'circle', xKey: 'time', yKey: 'value', isSecondaryYAxis: true },
  ],
  axes: {
    x: {
      type: 'time',
      lineMarkers: [
        { className: 'reference', value: dateAt(-2), includeInDomain: true },
      ],
    },
    y2: { domainMin: 0, domainMax: 100 },
  },
};

afterEach(() => {
  cleanups.splice(0).forEach((cleanup) => cleanup());
  vi.clearAllMocks();
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});

afterAll(() => canvasContext.mockRestore());

function mountChart(beforeChartMount) {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const svgRect = vi
    .spyOn(SVGElement.prototype, 'getBoundingClientRect')
    .mockReturnValue(new DOMRect(0, 0, 280, 160));
  cleanups.push(() => {
    act(() => root.unmount());
    host.remove();
    svgRect.mockRestore();
  });
  let latestController;

  function Harness({ showChart }) {
    const { controller } = useChartController();
    useLayoutEffect(() => {
      latestController = controller;
    }, [controller]);

    return showChart
      ? createElement(ChartContainer, {
          controller,
          data,
          options,
          width: 280,
          height: 160,
          margin: { left: 20, right: 20, top: 20, bottom: 20 },
        })
      : null;
  }

  if (beforeChartMount) {
    act(() => root.render(createElement(Harness, { showChart: false })));
    act(() => beforeChartMount(latestController));
  }
  act(() => root.render(createElement(Harness, { showChart: true })));
  return {
    controller: latestController,
    find: (className) => host.querySelector(`.${className}`),
  };
}

const timeMarker = (value) => ({
  id: 'selection',
  className: 'selection',
  label: 'Selected time',
  value,
});

describe('controller line markers', () => {
  test('moves and clears the marker without rerendering axes or series', () => {
    const { controller, find } = mountChart();
    const reference = find('reference');
    const renderCounts = [XAxis, YAxis, Circle].map(
      (component) => component.mock.calls.length,
    );
    const zoomListener = vi.fn();
    const readoutListener = vi.fn();
    controller.subscribe(zoomListener);
    controller.subscribeReadout(readoutListener);

    act(() => controller.setLineMarkers('x', [timeMarker(dateAt(1))]));
    const selection = find('selection');
    const markerGroup = selection.closest('.gsl-chart-line-markers');
    expect(selection.getAttribute('x1')).toBe('80');
    expect(markerGroup.textContent).toBe('Selected time');
    expect(markerGroup.getAttribute('pointer-events')).toBe('none');
    expect(markerGroup.style.animation).toBe('');

    act(() => controller.setLineMarkers('x', [timeMarker(+dateAt(5))]));
    expect(find('selection')).toBe(selection);
    expect(Number(selection.getAttribute('x1'))).toBeCloseTo(160);

    act(() => controller.clearLineMarkers('x'));
    expect(find('selection')).toBeNull();
    expect(find('reference')).toBe(reference);
    [XAxis, YAxis, Circle].forEach((component, index) => {
      expect(renderCounts[index]).toBeGreaterThan(0);
      expect(component).toHaveBeenCalledTimes(renderCounts[index]);
    });
    expect(zoomListener).not.toHaveBeenCalled();
    expect(readoutListener).not.toHaveBeenCalled();
  });

  test('keeps pre-mount markers on separate axes and follows zoom without changing domains', () => {
    const { controller, find } = mountChart((controller) => {
      controller.setLineMarkers('x', [timeMarker(dateAt(1))]);
      controller.setLineMarkers('y2', [{ value: 75, className: 'secondary' }]);
    });
    expect(find('selection').getAttribute('x1')).toBe('80');
    const secondary = find('secondary');
    expect(secondary.getAttribute('y1')).toBe('50');
    expect(secondary.getAttribute('y2')).toBe('50');

    act(() => {
      controller.setLineMarkers('x', [
        { ...timeMarker(dateAt(12)), includeInDomain: true },
      ]);
    });
    expect(find('selection')).toBeNull();

    act(() => controller.setLineMarkers('x', [timeMarker(dateAt(1))]));
    act(() => {
      controller.setZoomWindow({ center: dateAt(7), windowSize: 2 * hour });
    });
    expect(find('selection')).toBeNull();
    expect(secondary.closest('[clip-path]')).not.toBeNull();

    act(() => {
      controller.resetZoom();
    });
    expect(find('selection').getAttribute('x1')).toBe('80');
    act(() => controller.setLineMarkers('x', []));
    expect(find('selection')).toBeNull();
    expect(find('secondary')).toBe(secondary);
  });

  test('rejects invalid axes and marker lists without applying an update', () => {
    const { controller, find } = mountChart();
    act(() => controller.setLineMarkers('x', [timeMarker(dateAt(1))]));
    expect(() => controller.clearLineMarkers('z')).toThrow(RangeError);
    expect(() => controller.setLineMarkers('x', timeMarker(dateAt(5)))).toThrow(
      TypeError,
    );
    expect(find('selection').getAttribute('x1')).toBe('80');
  });
});
