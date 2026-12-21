import { afterAll, beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { scaleLinear, scaleLog, scaleTime } from 'd3';
import { buildReadoutModel, placeReadout } from './readoutModel.js';
import {
  getSeriesXAvailability,
  getSeriesXExtent,
} from '../utilities/readoutEligibility.js';
import { resolveSeriesReadoutEntries } from '../utilities/readoutHelpers.js';

const bounds = { left: 100, top: 50, right: 500, bottom: 350 };

describe('series readout participation uses the shared sampler and renderer', () => {
  let server;
  let ChartContext;
  let useHoverReadoutDebug;
  let Readout;
  let BoxPlot;
  let defaultOptions;
  let defaultSeriesOptions;

  beforeAll(async () => {
    server = await createServer({
      root: fileURLToPath(new URL('../../../', import.meta.url)),
      configFile: false,
      plugins: [react()],
      server: { middlewareMode: true, hmr: false },
      optimizeDeps: { noDiscovery: true, include: [], entries: [] },
    });

    ({ ChartContext } = await server.ssrLoadModule(
      '/library/src/context/ChartProvider.jsx',
    ));
    ({ useHoverReadoutDebug } = await server.ssrLoadModule(
      '/library/src/hooks/useHoverReadoutDebug.jsx',
    ));
    ({ default: Readout } = await server.ssrLoadModule(
      '/library/src/readout/Readout.jsx',
    ));
    ({ default: BoxPlot } = await server.ssrLoadModule(
      '/library/src/plotComponents/BoxPlot.jsx',
    ));
    ({ defaultOptions, defaultSeriesOptions } = await server.ssrLoadModule(
      '/library/src/utilities/defaultOptions.js',
    ));
  });

  afterAll(async () => {
    await server?.close();
  });

  const data = [
    { x: 2, y: 3 },
    { x: 8, y: 7 },
  ];

  function sample(
    series,
    {
      mode = 'local',
      xValue = 2,
      options = {},
      xScale = scaleLinear().domain([0, 10]).range([0, 100]),
      x2Scale,
      yScale = scaleLinear().domain([0, 10]).range([100, 0]),
      y2Scale,
      innerWidth = 100,
      localX = (x2Scale || xScale)(xValue),
      localY = 70,
    } = {},
  ) {
    const readoutOptions = { ...defaultOptions.readout, ...options };
    const hoverEvent = { xValue, localX, localY };
    const value = {
      chartValues: {
        data,
        options: { series },
        margin: { left: 0, right: 0, top: 0, bottom: 0 },
        innerWidth,
        innerHeight: 100,
      },
      computedScales: {
        x: { scale: xScale },
        x2: { scale: x2Scale },
        y: { scale: yScale },
        y2: { scale: y2Scale },
      },
      accessorsBySeries: series.map((entry, index) => ({
        id: entry.id ?? index,
        x: (datum) => datum.x,
        y: (datum) => datum.y,
        ...Object.fromEntries(
          ['minYKey', 'q1YKey', 'medianYKey', 'q3YKey', 'maxYKey']
            .filter((key) => entry[key])
            .map((key) => [key, (datum) => datum[entry[key]]]),
        ),
        meta: entry,
      })),
    };
    function Probe() {
      const payload = useHoverReadoutDebug({
        chartId: 'test-chart',
        hoverEvent,
        mode,
        readoutOptions,
      });
      const model = buildReadoutModel({
        hoverEvent,
        readoutData: payload,
        options: readoutOptions,
        series,
        getSeriesData: (index) => series[index].data ?? data,
      });
      return createElement('script', {
        type: 'application/json',
        dangerouslySetInnerHTML: { __html: JSON.stringify({ payload, model }) },
      });
    }

    const serialized = renderToStaticMarkup(
      createElement(ChartContext.Provider, { value }, createElement(Probe)),
    );
    const { payload, model } = JSON.parse(
      serialized.slice(
        '<script type="application/json">'.length,
        -'</script>'.length,
      ),
    );
    const markup = renderToStaticMarkup(
      createElement(
        ChartContext.Provider,
        { value },
        createElement(Readout, { model, options: readoutOptions }),
      ),
    );
    const boxMarkup =
      series[0]?.type === 'boxPlot' && series[0]?.showInReadout !== false
        ? renderToStaticMarkup(
            createElement(
              ChartContext.Provider,
              { value },
              createElement(BoxPlot, { options: series[0] }),
            ),
          )
        : '';
    return { payload, model, markup, boxMarkup };
  }

  test.each(['local', 'global'])(
    'point labels sample mixed Date cadences independently in %s mode',
    (mode) => {
      const time = (hour) => new Date(Date.UTC(2026, 0, 1, hour));
      const xScale = scaleTime()
        .domain([time(0), time(12)])
        .range([0, 100]);
      const series = [
        {
          type: 'line',
          data: [
            { x: time(2), y: 3 },
            { x: time(8), y: 0 },
            { x: time(8), y: 8 },
            { x: time(9), y: null },
            { x: time(12), y: 80 },
          ],
        },
        {
          type: 'circle',
          readoutRole: 'mean',
          data: [
            { x: time(5), y: 5 },
            { x: time(10), y: 7 },
            { x: time(12), y: 5 },
          ],
        },
        { type: 'line', isVisible: false },
        { type: 'circle', showInReadout: false },
        { type: 'heatmap' },
        { type: 'bar', stacked: true, isCumulative: true },
      ];
      const { model, markup } = sample(series, {
        mode,
        xValue: time(9),
        xScale,
        localY: 15,
        options: { presentation: 'pointLabels', snapTo: 'nearestXPoint' },
      });

      assert.equal(model.anchor, undefined);
      assert.equal(model.xValue, time(9).toISOString());
      assert.deepEqual(
        model.rows.map(({ sampleX, dataIndex }) => [sampleX, dataIndex]),
        [
          [time(8).toISOString(), 1],
          [time(10).toISOString(), 1],
        ],
      );
      assert.deepEqual(
        model.rows.map(({ markerPoints }) => markerPoints[0].text),
        ['0', 'Mean: 7'],
      );
      assert.match(markup, /data-field="y"[^>]*>0<\/text>/);
      assert.match(markup, /data-field="mean"[^>]*>Mean: 7<\/text>/);
    },
  );

  test('point labels use actual box and area fields and mapped axes without changing the sample on field toggles', () => {
    const x2Scale = scaleLinear().domain([20, 0]).range([0, 100]);
    const y2Scale = scaleLinear().domain([0, 20]).range([100, 0]);
    const series = [
      {
        type: 'boxPlot',
        isSecondaryXAxis: true,
        isSecondaryYAxis: true,
        alignment: 'right',
        paddingFactor: 0.4,
        q1YKey: 'q1',
        q3YKey: 'q3',
        medianYKey: 'median',
        minYKey: 'min',
        maxYKey: 'max',
        pointLabelLabels: { q1: '25%', median: '50%', q3: '75%' },
        data: [{ x: 10, q1: 5, q3: 10, median: 7, min: 0, max: null }],
      },
      { type: 'area', data: [{ x: 7, y: 8 }] },
    ];
    const { model, markup, boxMarkup } = sample(series, {
      x2Scale,
      y2Scale,
      localX: 70,
      xValue: 7,
      options: {
        presentation: 'pointLabels',
        pointLabels: { fields: { bounds: true, whiskers: true } },
      },
    });
    const { model: hidden } = sample(series, {
      x2Scale,
      y2Scale,
      localX: 70,
      xValue: 7,
      options: {
        presentation: 'pointLabels',
        pointLabels: {
          fields: { bounds: false, whiskers: false, median: false },
        },
      },
    });

    assert.deepEqual(
      model.rows[0].markerPoints.map(({ fieldKey, yPixel }) => [
        fieldKey,
        yPixel,
      ]),
      [
        ['median', 65],
        ['q1', 75],
        ['q3', 50],
        ['min', 100],
      ],
    );
    assert.match(boxMarkup, new RegExp(`x1="${model.rows[0].xPixel}"`));
    assert.deepEqual(
      model.rows[0].markerPoints.map(({ text }) => text),
      ['50%: 7', '25%: 5', '75%: 10', 'Min: 0'],
    );
    assert.deepEqual(
      model.rows[1].markerPoints.map(({ text }) => text),
      ['8'],
    );
    assert.deepEqual(hidden.rows[0].markerPoints, []);
    assert.equal(hidden.rows[0].sampleX, model.rows[0].sampleX);
    assert.doesNotMatch(markup, /data-field="max"/);
    assert.doesNotMatch(markup, /wizard-charts-point-label-leader/);
  });

  test('point label visibility does not disable sampled state or its markers', () => {
    const { model, markup } = sample([{ type: 'line' }], {
      options: { presentation: 'pointLabels', pointLabels: { show: false } },
    });
    assert.equal(model.rows[0].sampleX, 2);
    assert.match(markup, /<circle/);
    assert.doesNotMatch(markup, /<text/);
  });

  test('missing x values do not extend point-label eligibility', () => {
    const series = [
      {
        type: 'line',
        data: [
          { x: null, y: 1 },
          { x: ' ', y: 1 },
          { x: 4, y: 2 },
          { x: 9, y: 3 },
        ],
      },
    ];
    const { model } = sample(series, {
      xValue: 1,
      options: { presentation: 'pointLabels', missingSeries: 'omit' },
    });

    assert.equal(model, null);
  });

  test('point labels use actual stacked band edges and ordinary bar anchors', () => {
    const series = [
      {
        type: 'areaStacked',
        bands: [
          { lowerKey: 'p10', upperKey: 'p90' },
          { lowerKey: 'p10', upperKey: 'p75' },
          { lowerKey: 'p25', upperKey: 'p95' },
        ],
        medianKey: 'p50',
        medianIsVisible: false,
        data: [{ x: 2, p10: 1, p90: 8, p75: 6, p25: null, p95: 9, p50: 4 }],
      },
      {
        type: 'bar',
        alignment: 'right',
        paddingFactor: 0.2,
        readoutSamplingMode: 'interpolate',
        data: [
          { x: 2, y: 1 },
          { x: 8, y: 8 },
        ],
      },
    ];
    const { model } = sample(series, {
      options: {
        presentation: 'pointLabels',
        pointLabels: { fields: { bounds: true } },
      },
    });

    assert.deepEqual(
      model.rows[0].markerPoints.map(({ fieldKey }) => fieldKey),
      ['p10', 'p90', 'p75'],
    );
    assert.equal(model.rows[1].markerPoints[0].xPixel, 26);
    assert.equal(model.rows[1].markerPoints[0].yPixel, 90);
    assert.equal(model.rows[1].markerPoints[0].sampling, 'nearest');
  });

  test.each(['line', 'circle'])(
    'opted-in %s labels interpolate time samples on a reversed secondary axis',
    (type) => {
      const time = (hour) => new Date(Date.UTC(2026, 0, 1, hour));
      const x2Scale = scaleTime()
        .domain([time(0), time(12)])
        .range([100, 0]);
      const points = [
        { x: time(2), y: 1 },
        { x: time(6), y: 7 },
      ];
      const series = [
        {
          type,
          isSecondaryXAxis: true,
          readoutSamplingMode: 'interpolate',
          data: points,
        },
        { type, isSecondaryXAxis: true, data: points },
      ];
      const options = { presentation: 'pointLabels' };
      const { model } = sample(series, { x2Scale, xValue: time(4), options });
      const [interpolated, nearest] = model.rows;
      assert.equal(interpolated.sampleX, time(4).toISOString());
      assert.equal(interpolated.sampling, 'interpolate');
      assert.equal(interpolated.dataIndex, null);
      assert.equal(interpolated.datum, null);
      assert.equal(interpolated.values.y, 4);
      assert.equal(interpolated.markerPoints[0].xPixel, x2Scale(time(4)));
      assert.equal(interpolated.markerPoints[0].yPixel, 60);
      assert.equal(nearest.sampling, 'nearest');

      const { model: exact } = sample(series, {
        x2Scale,
        xValue: time(6),
        options,
      });
      assert.equal(exact.rows[0].sampling, 'nearest');
      assert.equal(exact.rows[0].dataIndex, 1);
      assert.equal(exact.rows[0].datum.y, 7);
    },
  );

  test('interpolation draws visible results even when neither endpoint is in the viewport', () => {
    const series = [
      {
        type: 'line',
        readoutSamplingMode: 'interpolate',
        data: [
          { x: 0, y: 0 },
          { x: 10, y: 10 },
        ],
      },
    ];
    const { model } = sample(series, {
      xScale: scaleLinear().domain([4, 6]).range([0, 100]),
      xValue: 5,
      options: { presentation: 'pointLabels' },
    });
    assert.equal(model.rows[0].values.y, 5);
    assert.equal(model.rows[0].markerPoints[0].sampling, 'interpolate');
  });

  test('interpolation does not extrapolate or fill missing data, and log axes stay nearest', () => {
    const series = [
      {
        type: 'line',
        readoutSamplingMode: 'interpolate',
        data: [
          { x: 2, y: 0 },
          { x: 4, y: null },
          { x: 8, y: 8 },
        ],
      },
    ];
    const options = {
      presentation: 'pointLabels',
      xEligibility: 'anyDistance',
    };
    for (const xValue of [1, 3, 4, 6, 9]) {
      const { model } = sample(series, { xValue, options });
      assert.equal(model, null);
    }

    const { model } = sample(series, {
      xValue: 3,
      xScale: scaleLog().domain([1, 10]).range([0, 100]),
      options,
    });
    assert.equal(model.rows[0].sampleX, 2);
    assert.equal(model.rows[0].markerPoints[0].text, '0');
  });

  test('area bands interpolate only valid fields and keep whiskers on their own samples', () => {
    const series = [
      {
        type: 'area',
        readoutSamplingMode: 'interpolate',
        q1YKey: 'q1',
        q3YKey: 'q3',
        medianYKey: 'median',
        minYKey: 'min',
        maxYKey: 'max',
        data: [
          { x: 2, q1: 3, q3: 5, median: 4, min: 2, max: 6 },
          { x: 6, q1: 5, q3: 7, median: 6, min: 3, max: 8 },
        ],
      },
      {
        type: 'areaStacked',
        readoutSamplingMode: 'interpolate',
        bands: [
          { lowerKey: 'p10', upperKey: 'p90' },
          { lowerKey: 'p25', upperKey: 'p75' },
        ],
        medianKey: 'p50',
        data: [
          { x: 2, p10: 1, p90: 7, p25: 2, p75: 6, p50: 4 },
          { x: 6, p10: 3, p90: 9, p25: null, p75: 8, p50: 6 },
        ],
      },
    ];
    const { model } = sample(series, {
      xValue: 4,
      options: {
        presentation: 'pointLabels',
        pointLabels: { fields: { bounds: true, whiskers: true } },
      },
    });

    const [area, stacked] = model.rows;
    assert.deepEqual(
      area.markerPoints.map(({ text, sampleX, xPixel, sampling }) => [
        text,
        sampleX,
        xPixel,
        sampling,
      ]),
      [
        ['Median: 5', 4, 40, 'interpolate'],
        ['Q1: 4', 4, 40, 'interpolate'],
        ['Q3: 6', 4, 40, 'interpolate'],
        ['Min: 2', 2, 20, 'nearest'],
        ['Max: 6', 2, 20, 'nearest'],
      ],
    );
    assert.deepEqual(
      stacked.markerPoints.map(({ text }) => text),
      ['Median: 5', 'p10: 2', 'p90: 8'],
    );
  });

  for (const snapTo of [undefined, 'none', 'unsupported']) {
    test(`snapTo ${snapTo} preserves pointer-following multi-series readouts`, () => {
      assert.equal(defaultOptions.readout.snapTo, 'none');
      const { model, markup } = sample([{ type: 'line' }, { type: 'circle' }], {
        xValue: 3,
        options: { snapTo },
      });
      assert.equal(model.rows.length, 2);
      assert.equal(model.xValue, 3);
      assert.deepEqual(model.local, { x: 30, y: 70 });
      assert.equal(model.anchor, undefined);
      assert.match(markup, /x1="30" x2="30"/);
    });
  }

  for (const mode of ['local', 'global']) {
    test(`${mode} nearestPoint snaps duplicate x values to the nearest y`, () => {
      const points = [0, 3, 6, 9].map((y) => ({ x: 0, y }));
      const { model, markup } = sample([{ type: 'line', data: points }], {
        mode,
        xValue: 0.2,
        localY: 41,
        options: { snapTo: 'nearestPoint', titleFormatter: (x) => `x=${x}` },
      });
      assert.deepEqual(model.rows[0].datum, points[2]);
      assert.equal(model.rows.length, 1);
      assert.equal(model.title, 'x=0');
      assert.equal(model.xValue, 0);
      assert.equal(model.pointerXValue, 0.2);
      assert.deepEqual(model.local, { x: 2, y: 41 });
      assert.deepEqual(model.anchor, { x: 0, y: 40 });
      assert.match(markup, /x1="0" x2="0"/);
      assert.match(markup, /cx="0" cy="40"/);
    });
  }

  test('nearestPoint ranks by full point distance rather than x distance', () => {
    const series = [
      {
        type: 'line',
        data: [
          { x: 2, y: 0 },
          { x: 4, y: 6 },
        ],
      },
    ];
    const pointer = { xValue: 2.1, localY: 40 };
    assert.equal(sample(series, pointer).model.rows[0].values.x, 2);
    const { model } = sample(series, {
      ...pointer,
      options: { snapTo: 'nearestPoint' },
    });
    assert.equal(model.rows[0].values.x, 4);
    assert.deepEqual(model.anchor, { x: 40, y: 40 });
  });

  for (const mode of ['local', 'global']) {
    test.each([
      [
        'nearestXPoint',
        [
          [31, 25],
          [31, 90],
        ],
        { x: 6, y: 10 },
        { x: 30, y: 90 },
      ],
      [
        'nearestYPoint',
        [
          [40, 41],
          [80, 41],
        ],
        { x: 16, y: 60 },
        { x: 80, y: 40 },
      ],
    ])(
      `%s ignores the other coordinate in ${mode} mode`,
      (snapTo, positions, datum, anchor) => {
        const series = [
          { type: 'line', data: [{ x: 4, y: 7.5 }] },
          {
            type: 'circle',
            isSecondaryXAxis: true,
            isSecondaryYAxis: true,
            data: [
              { x: 6, y: 10 },
              { x: 8, y: 75 },
              { x: 16, y: 60 },
            ],
          },
        ];

        for (const [localX, localY] of positions) {
          const { model, markup } = sample(series, {
            mode,
            xValue: localX / 10,
            localX,
            localY,
            x2Scale: scaleLinear().domain([0, 20]).range([0, 100]),
            y2Scale: scaleLinear().domain([0, 100]).range([100, 0]),
            options: {
              snapTo,
              titleFormatter: (x, context) => `${context.axisKey}:${x}`,
            },
          });
          assert.equal(model.rows.length, 1);
          assert.equal(model.rows[0].seriesIndex, 1);
          assert.deepEqual(model.rows[0].datum, datum);
          assert.equal(model.title, `x2:${datum.x}`);
          assert.deepEqual(model.local, { x: localX, y: localY });
          assert.deepEqual(model.anchor, anchor);
          assert.ok(markup.includes(`x1="${anchor.x}" x2="${anchor.x}"`));
          assert.ok(markup.includes(`cx="${anchor.x}" cy="${anchor.y}"`));
        }
      },
    );
  }

  test.each(['local', 'global'])(
    'nearestXPoint shows one visible point per series at the shared time in %s mode',
    (mode) => {
      const start = Date.UTC(2026, 10, 4);
      const hour = 3600000;
      const time = new Date(start + 2 * hour);
      const xScale = scaleTime()
        .domain([new Date(start), new Date(start + 10 * hour)])
        .range([0, 100]);
      const series = [
        {
          type: 'line',
          data: [
            { x: time, y: 2 },
            { x: time, y: 7 },
          ],
        },
        { type: 'circle', data: [{ x: new Date(+time), y: 5 }] },
        { type: 'line', data: [{ x: new Date(+time + hour), y: 2 }] },
        { type: 'line', data: [{ x: time, y: 11 }] },
        { type: 'line', isVisible: false, data: [{ x: time, y: 3 }] },
        { type: 'line', showInReadout: false, data: [{ x: time, y: 4 }] },
      ];

      for (const localY of [20, 80]) {
        const { model, markup } = sample(series, {
          mode,
          xScale,
          xValue: new Date(+time + hour / 4),
          localY,
          options: { snapTo: 'nearestXPoint' },
        });
        assert.equal(model.xValue, time.toISOString());
        assert.deepEqual(model.anchor, { x: 20, y: 80 });
        assert.deepEqual(
          model.rows.map((row) => [
            row.seriesIndex,
            row.dataIndex,
            row.values.y,
          ]),
          [
            [0, 0, 2],
            [1, 0, 5],
          ],
        );
        assert.match(markup, /x1="20" x2="20"/);
        assert.match(markup, /cx="20" cy="80"/);
        assert.match(markup, /cx="20" cy="50"/);
      }
    },
  );

  test('nearestXPoint uses the winning x-value and axis even at a midpoint', () => {
    const { model } = sample(
      [
        { type: 'line', data: [{ x: 3, y: 7 }] },
        { type: 'line', data: [{ x: 4, y: 2 }] },
        {
          type: 'circle',
          data: [
            { x: 6, y: 1 },
            { x: 4, y: 5 },
          ],
        },
        { type: 'line', data: [{ x: 6, y: 3 }] },
        { type: 'line', isSecondaryXAxis: true, data: [{ x: 4, y: 4 }] },
      ],
      {
        xValue: 5,
        x2Scale: scaleLinear().domain([0, 10]).range([0, 100]),
        options: { snapTo: 'nearestXPoint' },
      },
    );
    assert.equal(model.xValue, 4);
    assert.equal(model.axisKey, 'x');
    assert.deepEqual(model.anchor, { x: 40, y: 80 });
    assert.deepEqual(
      model.rows.map((row) => [row.seriesIndex, row.dataIndex, row.sampleX]),
      [
        [1, 0, 4],
        [2, 1, 4],
      ],
    );
  });

  test('nearestYPoint keeps one row and uses source order to break ties', () => {
    const first = { x: 1, y: 6 };
    const closerOnIgnoredAxis = { x: 2, y: 6 };
    const { model } = sample(
      [
        { type: 'line', data: [first, closerOnIgnoredAxis] },
        { type: 'circle', data: [closerOnIgnoredAxis] },
      ],
      { xValue: 2, localY: 40, options: { snapTo: 'nearestYPoint' } },
    );
    assert.equal(model.rows.length, 1);
    assert.equal(model.rows[0].seriesIndex, 0);
    assert.deepEqual(model.rows[0].datum, first);
  });

  test('nearestPoint selects one series and ignores hidden or opted-out points', () => {
    const { model } = sample(
      [
        { type: 'line', data: [{ x: 2, y: 0 }] },
        { type: 'circle', id: 'selected', data: [{ x: 4, y: 6 }] },
        { type: 'line', isVisible: false, data: [{ x: 2.1, y: 6 }] },
        { type: 'line', showInReadout: false, data: [{ x: 2.1, y: 6 }] },
      ],
      { xValue: 2.1, localY: 40, options: { snapTo: 'nearestPoint' } },
    );
    assert.equal(model.rows.length, 1);
    assert.equal(model.rows[0].id, 'selected');
    assert.equal(model.rows[0].seriesIndex, 1);
  });

  test('nearestPoint uses each selected series secondary x/y scales', () => {
    const { model } = sample(
      [
        { type: 'line', data: [{ x: 2, y: 0 }] },
        {
          type: 'circle',
          data: [{ x: 6, y: 75 }],
          isSecondaryXAxis: true,
          isSecondaryYAxis: true,
        },
      ],
      {
        xValue: 3.1,
        localX: 31,
        localY: 26,
        x2Scale: scaleLinear().domain([0, 20]).range([0, 100]),
        y2Scale: scaleLinear().domain([0, 100]).range([100, 0]),
        options: {
          snapTo: 'nearestPoint',
          titleFormatter: (x, context) => `${context.axisKey}:${x}`,
        },
      },
    );
    assert.equal(model.rows[0].seriesIndex, 1);
    assert.equal(model.axisKey, 'x2');
    assert.equal(model.xValue, 6);
    assert.equal(model.title, 'x2:6');
    assert.deepEqual(model.anchor, { x: 30, y: 25 });
    assert.ok(Math.abs(model.rows[0].xDistanceValue - 0.2) < 1e-10);
  });

  test('nearestPoint retains Date values for secondary-axis title formatters', () => {
    const start = Date.UTC(2026, 10, 4);
    const hour = 3600000;
    const selectedDate = new Date(start + 6 * hour);
    const { model } = sample(
      [
        {
          type: 'line',
          isSecondaryXAxis: true,
          data: [
            { x: new Date(start + 2 * hour), y: 0 },
            { x: selectedDate, y: 6 },
          ],
        },
      ],
      {
        xValue: new Date(start + 3 * hour),
        localY: 40,
        x2Scale: scaleTime()
          .domain([new Date(start), new Date(start + 10 * hour)])
          .range([0, 100]),
        options: {
          snapTo: 'nearestPoint',
          titleFormatter: (x, context) =>
            `${context.axisKey}:${x instanceof Date ? x.toISOString() : 'not-date'}`,
        },
      },
    );
    assert.equal(model.xValue, selectedDate.toISOString());
    assert.equal(model.title, `x2:${selectedDate.toISOString()}`);
    assert.deepEqual(model.anchor, { x: 60, y: 40 });
  });

  for (const width of [100, 200]) {
    for (const reversed of [false, true]) {
      test(`nearestPoint excludes clipped points at width ${width}, reversed ${reversed}`, () => {
        const xScale = scaleLinear()
          .domain([4, 6])
          .range(reversed ? [width, 0] : [0, width]);
        const { model } = sample(
          [
            {
              type: 'line',
              data: [
                { x: 3.99, y: 6 },
                { x: 5, y: 9 },
              ],
            },
          ],
          {
            xValue: 4.01,
            localY: 40,
            innerWidth: width,
            xScale,
            options: { snapTo: 'nearestPoint' },
          },
        );
        assert.equal(model.rows[0].values.x, 5);
        assert.equal(model.anchor.x, width / 2);
      });
    }
  }

  test('nearestPoint uses source order to resolve equal-distance ties', () => {
    const { model } = sample(
      [
        {
          type: 'line',
          data: [
            { x: 4, y: 4 },
            { x: 6, y: 4 },
          ],
        },
        { type: 'circle', data: [{ x: 4, y: 4 }] },
      ],
      { xValue: 5, localY: 60, options: { snapTo: 'nearestPoint' } },
    );
    assert.equal(model.rows[0].seriesIndex, 0);
    assert.equal(model.rows[0].dataIndex, 0);
  });

  test.each(['nearestPoint', 'nearestXPoint', 'nearestYPoint'])(
    '%s returns no readout when no visible valid point exists',
    (snapTo) => {
      for (const points of [
        [],
        [{ x: 2, y: null }],
        [{ x: 2 }],
        [{ x: 2, y: NaN }],
        [{ x: null, y: 3 }],
        [{ x: Infinity, y: 3 }],
        [{ x: 2, y: 11 }],
        [
          { x: -1, y: 3 },
          { x: 11, y: 3 },
        ],
      ]) {
        const { model, markup } = sample([{ type: 'line', data: points }], {
          options: { snapTo },
        });
        assert.equal(model, null);
        assert.equal(markup, '');
      }
    },
  );

  test('nearestPoint skips grid and summary series before accessing their data', () => {
    const { model } = sample(
      [
        'bar',
        'boxPlot',
        'area',
        'areaStacked',
        'matrix',
        'heatmap',
        'contourGrid',
        'windBarbs',
      ].map((type) => ({
        type,
        get data() {
          return assert.fail('unsupported snapping series must not be sampled');
        },
      })),
      { options: { snapTo: 'nearestPoint' } },
    );
    assert.equal(model, null);
  });

  test('nearestPoint can hide the tooltip without disabling the snapped guide', () => {
    const { model, markup } = sample([{ type: 'line' }], {
      xValue: 3,
      options: { snapTo: 'nearestPoint', showTooltip: false },
    });
    assert.deepEqual(model.anchor, { x: 20, y: 70 });
    assert.match(markup, /x1="20" x2="20"/);
  });

  test('nearestPoint remains inactive outside the inner plot', () => {
    const { model, markup } = sample([{ type: 'line' }], {
      xValue: -1,
      options: { snapTo: 'nearestPoint' },
    });
    assert.equal(model, null);
    assert.equal(markup, '');
  });

  test('only explicit false opts out; the default is true', () => {
    assert.equal(defaultSeriesOptions.showInReadout, true);
    const { model } = sample(
      [undefined, true, null, 0].map((showInReadout) => ({
        type: 'line',
        showInReadout,
      })),
    );
    assert.deepEqual(
      model.rows.map((row) => row.seriesIndex),
      [0, 1, 2, 3],
    );
  });

  for (const mode of ['local', 'global']) {
    test(`${mode} exclusion preserves series indices and markers`, () => {
      const ownData = [{ x: 2, y: 9 }];
      const { model, markup } = sample(
        [
          { type: 'line', id: 'first', showInLegend: false },
          {
            type: 'heatmap',
            showInReadout: false,
            get data() {
              return assert.fail('opted-out series must not be sampled');
            },
          },
          { type: 'circle', id: 'third', data: ownData },
        ],
        { mode },
      );
      assert.deepEqual(
        model.rows.map((row) => row.seriesIndex),
        [0, 2],
      );
      assert.deepEqual(
        model.rows.map((row) => row.id),
        ['first', 'third'],
      );
      assert.deepEqual(model.rows[1].datum, ownData[0]);
      assert.equal((markup.match(/<circle /g) || []).length, 2);
      assert.ok(markup.includes('wizard-charts-readout-vertical-line'));
    });
  }

  test('opt-out never leaves an unavailable placeholder row', () => {
    const { model } = sample(
      [{ type: 'line' }, { type: 'line', showInReadout: false }],
      { xValue: 9, options: { missingSeries: 'placeholder' } },
    );
    assert.deepEqual(
      model.rows.map((row) => row.seriesIndex),
      [0],
    );
    assert.equal(model.rows[0].status, 'outOfRange');
    assert.equal(model.rows[0].text, '---');
  });

  test('hiding the tooltip still publishes included series', () => {
    const { model, markup } = sample([{ type: 'line' }], {
      options: { showTooltip: false },
    });
    assert.equal(model.rows.length, 1);
    assert.ok(markup.includes('wizard-charts-readout-vertical-line'));
    assert.equal((markup.match(/<circle /g) || []).length, 1);
  });

  test('all supported series can opt out with no active readout', () => {
    const series = [
      'area',
      'areaStacked',
      'bar',
      'boxPlot',
      'circle',
      'heatmap',
      'contourGrid',
      'line',
      'matrix',
      'windBarbs',
    ].map((type) => ({
      type,
      showInReadout: false,
      get data() {
        return assert.fail('opted-out series must not be sampled');
      },
    }));
    for (const mode of ['local', 'global']) {
      const { payload, model, markup } = sample(series, { mode });
      assert.equal(payload, null);
      assert.equal(model, null);
      assert.equal(markup, '');
    }
  });

  const boxData = [
    { x: 4, y: 4, q1: 3, median: 4, q3: 5 },
    { x: 6, y: 6, q1: 5, median: 6, q3: 7 },
  ];
  const boxSeries = {
    type: 'boxPlot',
    data: boxData,
    q1YKey: 'q1',
    medianYKey: 'median',
    q3YKey: 'q3',
    paddingFactor: 0.8,
  };
  const boxReadoutOptions = { boxPlotFields: ['q1', 'q3'] };

  function getRenderedBoxBounds(boxMarkup) {
    return [
      ...boxMarkup.matchAll(/<rect x="([^"]+)"[^>]* width="([^"]+)"/g),
    ].map(([, x, width]) => ({
      left: Number(x),
      right: Number(x) + Number(width),
    }));
  }

  for (const mode of ['local', 'global']) {
    for (const [alignment, expectedBounds] of [
      [
        'center',
        [
          { left: 32, right: 48 },
          { left: 52, right: 68 },
        ],
      ],
      [
        'left',
        [
          { left: 24, right: 40 },
          { left: 44, right: 60 },
        ],
      ],
      [
        'right',
        [
          { left: 40, right: 56 },
          { left: 60, right: 76 },
        ],
      ],
    ]) {
      test(`box-plot ${alignment} endpoint readouts include rendered edges in ${mode} mode`, () => {
        const series = [{ ...boxSeries, alignment }];
        const settings = { mode, options: boxReadoutOptions };
        const { boxMarkup } = sample(series, { ...settings, xValue: 4 });
        assert.deepEqual(getRenderedBoxBounds(boxMarkup), expectedBounds);

        for (const [dataIndex, edge, offset] of [
          [0, expectedBounds[0].left, 0],
          [0, expectedBounds[0].left, 0.01],
          [1, expectedBounds[1].right, 0],
          [1, expectedBounds[1].right, -0.01],
        ]) {
          const { model, markup } = sample(series, {
            ...settings,
            xValue: (edge + offset) / 10,
          });
          const row = model.rows[0];
          assert.equal(row.status, 'available');
          assert.equal(row.dataIndex, dataIndex);
          assert.deepEqual(row.datum, boxData[dataIndex]);
          assert.equal(row.values.q1, boxData[dataIndex].q1);
          assert.equal(row.values.q3, boxData[dataIndex].q3);
          assert.deepEqual(
            row.entries.map((entry) => entry.key),
            ['q1', 'q3'],
          );
          assert.equal(row.markerPoints.length, 2);
          assert.equal((markup.match(/<circle /g) || []).length, 2);
          assert.deepEqual(row.xExtent, { min: 4, max: 6 });
        }

        for (const xPixel of [
          expectedBounds[0].left - 0.01,
          expectedBounds[1].right + 0.01,
        ]) {
          const { model, markup } = sample(series, {
            ...settings,
            xValue: xPixel / 10,
          });
          assert.equal(model.rows[0].status, 'outOfRange');
          assert.equal(model.rows[0].text, '---');
          assert.equal((markup.match(/<circle /g) || []).length, 0);
        }

        const { model } = sample(series, { ...settings, xValue: 5 });
        assert.equal(model.rows[0].status, 'available');
      });
    }
  }

  test('box-plot bounds respect padding without extending other series eligibility', () => {
    const series = [
      { ...boxSeries, paddingFactor: 0.5 },
      { type: 'line', data: boxData },
    ];
    const { model, boxMarkup } = sample(series, { xValue: 3.5 });
    assert.deepEqual(getRenderedBoxBounds(boxMarkup), [
      { left: 35, right: 45 },
      { left: 55, right: 65 },
    ]);
    assert.deepEqual(
      model.rows.map((row) => row.status),
      ['available', 'outOfRange'],
    );
    assert.equal(
      sample(series, { xValue: 3.49 }).model.rows[0].status,
      'outOfRange',
    );
  });

  test('box-plot bounds preserve tolerance, per-series overrides, and missing-row policies', () => {
    for (const options of [
      {},
      { xEligibility: 'withinTolerance', xTolerance: 0 },
      { missingSeries: 'omit' },
    ]) {
      const { model } = sample([boxSeries], { xValue: 3.5, options });
      assert.equal(model.rows[0].status, 'available');
    }
    assert.equal(
      sample([{ ...boxSeries, readoutXEligibility: 'withinBounds' }], {
        xValue: 3.5,
        options: { xEligibility: 'withinTolerance', xTolerance: 0 },
      }).model.rows[0].status,
      'available',
    );
    assert.equal(
      sample([boxSeries], {
        xValue: 3,
        options: { xEligibility: 'withinTolerance', xTolerance: 1 },
      }).model.rows[0].status,
      'available',
    );
    assert.equal(
      sample([{ ...boxSeries, readoutXEligibility: 'anyDistance' }], {
        xValue: 0,
      }).model.rows[0].status,
      'available',
    );
    assert.equal(
      sample([boxSeries], { xValue: 3, options: { missingSeries: 'omit' } })
        .model,
      null,
    );
  });

  test('box-plot endpoint readouts use Date values and secondary x scales', () => {
    const start = Date.UTC(2026, 9, 20);
    const hour = 60 * 60 * 1000;
    const timeData = boxData.map((datum) => ({
      ...datum,
      x: new Date(start + datum.x * hour),
    }));
    const x2Scale = scaleTime()
      .domain([new Date(start), new Date(start + 10 * hour)])
      .range([0, 100]);
    for (const [hours, dataIndex] of [
      [3.5, 0],
      [6.5, 1],
    ]) {
      const { model } = sample(
        [{ ...boxSeries, data: timeData, isSecondaryXAxis: true }],
        { xValue: new Date(start + hours * hour), x2Scale },
      );
      assert.equal(model.rows[0].status, 'available');
      assert.equal(model.rows[0].dataIndex, dataIndex);
      assert.equal(model.rows[0].axisKeys.x, 'x2');
      assert.equal(model.rows[0].sampleX, timeData[dataIndex].x.toISOString());
      assert.equal(model.rows[0].xDistanceValue, hour / 2);
    }
  });

  test('box-plot bounds follow current resized, zoomed, and reversed scales', () => {
    for (const xScale of [
      scaleLinear().domain([0, 10]).range([0, 240]),
      scaleLinear().domain([2, 8]).range([0, 240]),
      scaleLinear().domain([0, 10]).range([240, 0]),
    ]) {
      const settings = { xScale, innerWidth: 240 };
      const { boxMarkup } = sample([boxSeries], { ...settings, xValue: 4 });
      const boxes = getRenderedBoxBounds(boxMarkup);
      assert.equal(boxes.length, 2);
      for (const [dataIndex, edge] of [
        [0, xScale(4) < xScale(6) ? boxes[0].left : boxes[0].right],
        [1, xScale(4) < xScale(6) ? boxes[1].right : boxes[1].left],
      ]) {
        const { model } = sample([boxSeries], {
          ...settings,
          localX: edge,
          xValue: xScale.invert(edge),
        });
        assert.equal(model.rows[0].status, 'available');
        assert.equal(model.rows[0].dataIndex, dataIndex);
      }
    }
  });

  test('single and duplicate box-plot x values retain the rendered fallback width', () => {
    for (const ownData of [
      [{ ...boxData[0], x: 5 }],
      boxData.map((datum) => ({ ...datum, x: 5 })),
    ]) {
      const series = [{ ...boxSeries, data: ownData }];
      const { boxMarkup } = sample(series, { xValue: 5 });
      const [{ left, right }] = getRenderedBoxBounds(boxMarkup);
      for (const localX of [left, right]) {
        assert.equal(
          sample(series, { xValue: localX / 10, localX }).model.rows[0].status,
          'available',
        );
      }
      assert.equal(
        sample(series, { xValue: (left - 0.01) / 10 }).model.rows[0].status,
        'outOfRange',
      );
    }
  });

  test('empty, invalid, or zero-width box geometry does not add eligibility', () => {
    for (const ownData of [[], [{ x: NaN, y: 4 }]]) {
      const { model, boxMarkup } = sample([{ ...boxSeries, data: ownData }], {
        xValue: 3.5,
      });
      assert.equal(model, null);
      assert.equal(getRenderedBoxBounds(boxMarkup).length, 0);
    }
    const { model, boxMarkup } = sample([{ ...boxSeries, paddingFactor: 0 }], {
      xValue: 3.5,
    });
    assert.equal(model.rows[0].status, 'outOfRange');
    assert.equal(getRenderedBoxBounds(boxMarkup).length, 0);
  });

  test('box-plot hover remains inactive outside the inner plot', () => {
    const series = [{ ...boxSeries, data: [{ ...boxData[0], x: 0 }] }];
    const { payload, model, boxMarkup } = sample(series, { xValue: -1 });
    assert.ok(getRenderedBoxBounds(boxMarkup)[0].left < -10);
    assert.equal(payload.isInsidePlot, false);
    assert.equal(model, null);
  });
});

test('readout placement flips and holds at chart edges', () => {
  const place = (x, y) =>
    placeReadout({ anchor: { x, y }, bounds, width: 120, height: 100 });
  assert.equal(place(120, 100).left, 132);
  assert.equal(place(480, 100).left, 348);
  assert.equal(place(200, 51).top, 50);
  assert.equal(place(200, 340).top, 250);
  assert.equal(place(200, 349).top, 250);
});

test('readout box stays contained across edges and oversized content', () => {
  for (const width of [20, 250, 400, 800]) {
    for (const height of [20, 200, 300, 900]) {
      for (const x of [50, 100, 250, 500, 600]) {
        for (const y of [0, 50, 200, 350, 400]) {
          const result = placeReadout({
            anchor: { x, y },
            bounds,
            width,
            height,
          });
          assert.ok(result.left >= bounds.left);
          assert.ok(result.top >= bounds.top);
          assert.ok(
            result.left + Math.min(width, result.maxWidth) <= bounds.right,
          );
          assert.ok(
            result.top + Math.min(height, result.maxHeight) <= bounds.bottom,
          );
        }
      }
    }
  }
  assert.equal(
    placeReadout({
      anchor: { x: 0, y: 0 },
      bounds: { ...bounds, right: 0 },
      width: 10,
      height: 10,
    }),
    null,
  );
});

test('readout model preserves values, formatting, field ordering and source datum', () => {
  const datum = { x: 10, y: 12 };
  const summary = {
    seriesIndex: 0,
    seriesType: 'boxPlot',
    seriesName: 'Temperature',
    seriesUnits: 'F',
    seriesReadoutPrecision: 1,
    dataIndex: 0,
    values: { x: 10, median: 12, q1: 8, q3: 16 },
    distancePx: 20,
  };
  const model = buildReadoutModel({
    hoverEvent: { xValue: 10, localX: 100, localY: 120 },
    readoutData: { isInsidePlot: true, nearest: { bySeries: [summary] } },
    options: {
      boxPlotFields: ['q1', 'median', 'q3'],
      titleFormatter: (value) => `Hour ${value}`,
    },
    series: [{ id: 'temperature' }],
    getSeriesData: () => [datum],
  });
  assert.equal(model.title, 'Hour 10');
  assert.equal(model.rows[0].id, 'temperature');
  assert.equal(model.rows[0].datum, datum);
  assert.equal(model.rows[0].values, summary.values);
  assert.deepEqual(
    model.rows[0].detailLines.map((line) => line.key),
    ['q1', 'median', 'q3'],
  );
  assert.equal(model.rows[0].detailLines[1].text, '12.0 F');
  assert.equal(buildReadoutModel({ hoverEvent: null }), null);
});

test('interpolated samples do not claim an original datum', () => {
  const model = buildReadoutModel({
    hoverEvent: { xValue: new Date(0), localX: 100, localY: 120 },
    readoutData: {
      isInsidePlot: true,
      nearest: {
        bySeries: [
          {
            seriesIndex: 0,
            seriesType: 'heatmap',
            dataIndex: 4,
            values: { value: 2.5 },
            distancePx: 0,
          },
        ],
      },
    },
  });
  assert.ok(model.xValue instanceof Date);
  assert.equal(model.rows[0].sampling, 'interpolate');
  assert.equal(model.rows[0].datum, null);
  assert.equal(model.rows[0].dataIndex, null);
});

test('placeholder samples keep rows stable without markers or datum ownership', () => {
  const model = buildReadoutModel({
    hoverEvent: { xValue: 40, localX: 400, localY: 120 },
    readoutData: {
      isInsidePlot: true,
      nearest: {
        bySeries: [
          {
            status: 'outOfRange',
            seriesIndex: 0,
            seriesType: 'line',
            seriesName: 'Short forecast',
            dataIndex: 12,
            values: { x: 12, y: 10 },
            distancePx: 280,
            xDistanceValue: 28,
            xExtent: { min: 0, max: 12 },
            xPixel: 120,
            yPixel: 50,
            markerPoints: [{ id: 'primary', xPixel: 120, yPixel: 50 }],
          },
        ],
      },
    },
    options: { missingText: '---' },
    getSeriesData: () => [{ x: 12, y: 10 }],
  });

  assert.equal(model.rows[0].status, 'outOfRange');
  assert.equal(model.rows[0].text, '---');
  assert.equal(model.rows[0].datum, null);
  assert.equal(model.rows[0].dataIndex, null);
  assert.deepEqual(model.rows[0].markerPoints, []);
  assert.deepEqual(model.rows[0].xExtent, { min: 0, max: 12 });
});

test('x eligibility defaults to bounds and supports tolerance and any distance', () => {
  const seriesData = [{ x: 0 }, { x: 6 }, { x: 12 }];
  const xExtent = getSeriesXExtent({
    accessors: { x: (datum) => datum.x },
    seriesData,
  });
  const nearest = { values: { x: 12 } };

  assert.deepEqual(xExtent.raw, { min: 0, max: 12 });
  assert.equal(
    getSeriesXAvailability({
      hoverXValue: 10,
      nearest,
      policy: 'withinBounds',
      tolerance: null,
      xExtent,
    }).status,
    'available',
  );
  assert.equal(
    getSeriesXAvailability({
      hoverXValue: 20,
      nearest,
      policy: 'withinBounds',
      tolerance: null,
      xExtent,
    }).status,
    'outOfRange',
  );
  assert.equal(
    getSeriesXAvailability({
      hoverXValue: 14,
      nearest,
      policy: 'withinTolerance',
      tolerance: 2,
      xExtent,
    }).status,
    'available',
  );
  assert.equal(
    getSeriesXAvailability({
      hoverXValue: 20,
      nearest,
      policy: 'withinTolerance',
      tolerance: 2,
      xExtent,
    }).status,
    'outOfRange',
  );
  assert.equal(
    getSeriesXAvailability({
      hoverXValue: 40,
      nearest,
      policy: 'anyDistance',
      tolerance: null,
      xExtent,
    }).status,
    'available',
  );
});

test('x eligibility handles Date domain values in milliseconds', () => {
  const seriesData = [
    { x: new Date('2026-09-17T00:00:00Z') },
    { x: new Date('2026-09-17T12:00:00Z') },
  ];
  const xExtent = getSeriesXExtent({
    accessors: { x: (datum) => datum.x },
    seriesData,
  });
  const nearest = { values: { x: seriesData[1].x } };
  const oneHour = 60 * 60 * 1000;

  const availability = getSeriesXAvailability({
    hoverXValue: new Date('2026-09-17T13:00:00Z'),
    nearest,
    policy: 'withinTolerance',
    tolerance: oneHour,
    xExtent,
  });

  assert.equal(availability.status, 'available');
  assert.equal(availability.xDistanceValue, oneHour);
});

test('areaStacked auto fields read from high to low', () => {
  const entries = resolveSeriesReadoutEntries(
    {
      seriesType: 'areaStacked',
      values: {
        areaStackedFields: [
          { key: 'p05', label: '5th', value: 5 },
          { key: 'p95', label: '95th', value: 95 },
          { key: 'p10', label: '10th', value: 10 },
          { key: 'p90', label: '90th', value: 90 },
          { key: 'p25', label: '25th', value: 25 },
          { key: 'p75', label: '75th', value: 75 },
          { key: 'p50', label: '50th', value: 50 },
        ],
        areaStackedLowerOrder: ['p05', 'p10', 'p25'],
        areaStackedUpperOrder: ['p95', 'p90', 'p75'],
        medianField: 'p50',
      },
    },
    { areaFields: 'auto' },
  );

  assert.deepEqual(
    entries.map((entry) => entry.key),
    ['p95', 'p90', 'p75', 'p50', 'p25', 'p10', 'p05'],
  );
});
