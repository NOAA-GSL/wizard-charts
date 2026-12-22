import { useRef } from 'react';
import { useChartHelpers } from '../hooks/useChartHelpers';
import useAnimation from '../hooks/useAnimation';
import { mergeDeep } from '../utilities/dataUtilities';
import { defaultCircleOptions } from '../utilities/defaultOptions';
import { getAnimationTrigger } from '../utilities/animationTrigger';

function Circle({ seriesIndex = 0, options = {} }) {
  const finalOptions = mergeDeep(defaultCircleOptions, options);
  const { fill, stroke, radius, className, sx } = finalOptions;

  const { getAccessors, getSeriesData, getSeriesScales } = useChartHelpers();

  const accessors = getAccessors(seriesIndex);
  const seriesData = getSeriesData(seriesIndex);
  const { xScale, yScale } = getSeriesScales(seriesIndex);

  const groupRef = useRef(null);

  useAnimation({
    type: 'growCircle',
    ref: groupRef,
    trigger: getAnimationTrigger(seriesData, (datum) => [
      accessors.x(datum),
      accessors.y(datum),
    ]),
  });

  if (!xScale || !yScale) return null;

  return (
    <g ref={groupRef} className={`${className}`} style={sx}>
      {seriesData.map((d, index) => (
        <circle
          // Row order is stable across scale changes and also supports duplicate x values.
          // eslint-disable-next-line react/no-array-index-key
          key={index}
          cx={xScale(accessors.x(d))}
          cy={yScale(accessors.y(d))}
          r={radius}
          fill={fill}
          stroke={stroke}
          style={{ transformOrigin: '50% 50%', transformBox: 'fill-box' }}
        />
      ))}
    </g>
  );
}

export default Circle;
