import { useRef } from 'react';
import { line } from 'd3';
import { useChartHelpers } from '../hooks/useChartHelpers';
import useAnimation from '../hooks/useAnimation';
import { mergeDeep } from '../utilities/dataUtilities';
import { defaultLineOptions } from '../utilities/defaultOptions';
import { getAnimationTrigger } from '../utilities/animationTrigger';

function Line({ seriesIndex = 0, options = {} }) {
  const finalOptions = mergeDeep(defaultLineOptions, options);
  const { isVisible, stroke, strokeWidth, fill, className, sx } = finalOptions;

  const { getAccessors, getSeriesData, getSeriesScales } = useChartHelpers();

  const accessors = getAccessors(seriesIndex);
  const seriesData = getSeriesData(seriesIndex);
  const { xScale, yScale } = getSeriesScales(seriesIndex);
  const points = [];
  seriesData.forEach((d) => {
    const x = accessors.x(d);
    const y = accessors.y(d);
    if (x != null && Number.isFinite(Number(y))) points.push([x, y]);
  });

  const pathRef = useRef(null);

  useAnimation({
    type: 'drawResponsiveLine',
    ref: pathRef,
    trigger: xScale && yScale ? getAnimationTrigger(points) : null,
  });

  if (!xScale || !yScale) return null;

  return (
    <path
      ref={pathRef}
      className={`${className}`}
      d={line()
        .x(([x]) => xScale(x))
        .y(([, y]) => yScale(y))(points)}
      stroke={stroke}
      strokeWidth={strokeWidth}
      fill={fill}
      style={{ ...sx, visibility: isVisible ? 'visible' : 'hidden' }}
    />
  );
}

export default Line;
