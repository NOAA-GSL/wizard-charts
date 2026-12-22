function toTriggerPart(value) {
  if (value == null) return 'null';
  if (value instanceof Date) return `date:${value.getTime()}`;
  if (typeof value === 'number') return `num:${value}`;
  if (typeof value === 'string') return `str:${value}`;
  if (typeof value === 'boolean') return `bool:${value}`;
  if (typeof value === 'bigint') return `bigint:${value}`;
  return `str:${String(value)}`;
}

export function getAnimationTrigger(data, getValues = (values) => values) {
  const rows = [];
  for (const datum of data) {
    const values = getValues(datum);
    if (values) {
      rows.push(values.map(toTriggerPart));
    } else if (
      values === null &&
      rows.length &&
      rows[rows.length - 1] !== null
    ) {
      // Only a gap between plotted points changes the shape of a path.
      rows.push(null);
    }
  }
  if (rows[rows.length - 1] === null) rows.pop();
  return rows.length ? JSON.stringify(rows) : null;
}
