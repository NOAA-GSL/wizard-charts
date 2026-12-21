export function isPointLabelValue(value) {
  return (
    (typeof value === 'number' ||
      (typeof value === 'string' && value.trim() !== '')) &&
    Number.isFinite(Number(value))
  );
}

export function supportsPointLabels(series) {
  switch (series.type) {
    case 'line':
    case 'circle':
    case 'boxPlot':
    case 'area':
    case 'areaStacked':
      return true;
    case 'bar':
      return !(series.stacked && series.isCumulative);
    default:
      return false;
  }
}

function getFields(series, accessors, datum, values) {
  if (series.type === 'boxPlot') {
    const hasBox = isPointLabelValue(values.q1) && isPointLabelValue(values.q3);
    return [
      {
        key: 'median',
        role: 'median',
        label: 'Median',
        value: accessors.medianYKey?.(datum),
      },
      ...(hasBox
        ? [
            {
              key: 'q1',
              role: 'bounds',
              label: 'Q1',
              value: accessors.q1YKey?.(datum),
            },
            {
              key: 'q3',
              role: 'bounds',
              label: 'Q3',
              value: accessors.q3YKey?.(datum),
            },
            { key: 'min', role: 'whiskers', label: 'Min', value: values.min },
            { key: 'max', role: 'whiskers', label: 'Max', value: values.max },
          ]
        : []),
    ];
  }

  if (series.type === 'area') {
    if (!isPointLabelValue(values.lower) || !isPointLabelValue(values.upper)) {
      return [];
    }

    const [lower, center, upper, min, max] = values.areaFields;
    const hasMedian = Boolean(accessors.medianYKey);
    return [
      {
        ...center,
        role: hasMedian ? 'median' : 'value',
        label: hasMedian ? center.label : null,
        value: hasMedian ? accessors.medianYKey(datum) : values.y,
      },
      ...(accessors.q1YKey ? [{ ...lower, role: 'bounds' }] : []),
      ...(accessors.q3YKey ? [{ ...upper, role: 'bounds' }] : []),
      { ...min, role: 'whiskers' },
      { ...max, role: 'whiskers' },
    ];
  }

  if (series.type === 'areaStacked') {
    const fields = values.areaStackedFields;
    const median = values.medianField ? fields.at(-1) : null;
    const bounds = median ? fields.slice(0, -1) : fields;
    return [
      ...(median && series.medianIsVisible !== false
        ? [{ ...median, role: 'median' }]
        : []),
      ...bounds.map((entry) => ({ ...entry, role: 'bounds' })),
    ];
  }

  return series.readoutRole === 'mean'
    ? [{ key: 'mean', role: 'mean', label: 'Mean', value: values.y }]
    : [{ key: 'y', role: 'value', label: null, value: values.y }];
}

export function getPointLabelAnchors({
  series,
  accessors,
  datum,
  values,
  xPixel,
  yScale,
  bounds,
}) {
  const seen = new Set();
  return getFields(series, accessors, datum, values).flatMap((field, index) => {
    if (!isPointLabelValue(field.value)) return [];
    const yPixel = yScale(Number(field.value));
    if (
      !Number.isFinite(yPixel) ||
      yPixel < bounds.top ||
      yPixel > bounds.bottom
    ) {
      return [];
    }

    // Adjacent bands may share the same edge.
    const identity = JSON.stringify([field.role, field.key, yPixel]);
    if (seen.has(identity)) return [];
    seen.add(identity);
    return [{ ...field, id: `${field.key}-${index}`, xPixel, yPixel }];
  });
}
