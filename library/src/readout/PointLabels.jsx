import { useLayoutEffect, useRef, useState } from 'react';
import { defaultOptions } from '../utilities/defaultOptions';
import { getTextDimensions } from '../utilities/measurements';
import {
  clamp,
  resolveReadoutFontOptions,
  toFontString,
} from '../utilities/readoutHelpers';
import { layoutPointLabels } from './pointLabelLayout';

const defaultFont = defaultOptions.readout.pointLabels.font;

function measureLabel(point, options, inheritedFont) {
  const style = {
    ...options?.font,
    ...options?.styles?.[point.role],
    ...options?.styles?.[point.fieldKey],
  };
  const font = resolveReadoutFontOptions(style, defaultFont);
  if (font.fontFamily === 'inherit') font.fontFamily = inheritedFont;
  const haloWidth = Number(style.haloWidth ?? defaultFont.haloWidth);
  const halo =
    Number.isFinite(haloWidth) && haloWidth >= 0
      ? haloWidth
      : defaultFont.haloWidth;
  const { width, height } = getTextDimensions(point.text, toFontString(font));
  return {
    ...point,
    font,
    halo,
    haloColor: style.haloColor ?? defaultFont.haloColor,
    width: Math.ceil(width + halo + 2),
    height: Math.ceil(height + halo + 2),
  };
}

function Leader({ label, offset }) {
  const { box, xPixel, yPixel, font } = label;
  const x = clamp(xPixel, box.left, box.right);
  const y = clamp(yPixel, box.top, box.bottom);
  if (Math.hypot(x - xPixel, y - yPixel) <= offset + 2) return null;
  return (
    <line
      className="wizard-charts-point-label-leader"
      x1={xPixel}
      y1={yPixel}
      x2={x}
      y2={y}
      stroke={font.fontColor}
      strokeOpacity={0.65}
    />
  );
}

export default function PointLabels({ points, bounds, options, offset }) {
  const groupRef = useRef(null);
  const [fontContext, setFontContext] = useState({ family: 'sans-serif' });
  useLayoutEffect(() => {
    const group = groupRef.current;
    const view = group.ownerDocument.defaultView;
    if (!view) return undefined;
    const fonts = group.ownerDocument.fonts;
    const update = () => {
      const family = view.getComputedStyle(group).fontFamily || 'sans-serif';
      setFontContext({ family });
    };
    update();
    fonts?.addEventListener('loadingdone', update);
    view.addEventListener('resize', update);
    return () => {
      fonts?.removeEventListener('loadingdone', update);
      view.removeEventListener('resize', update);
    };
  }, [options]);

  const labels = layoutPointLabels(
    points
      .filter((point) => point.text)
      .map((point) => measureLabel(point, options, fontContext.family)),
    bounds,
    { offset, collisionFallback: options?.collisionFallback },
  );
  return (
    <g className="wizard-charts-point-labels" ref={groupRef}>
      {labels.map((label) => (
        <Leader key={label.id} label={label} offset={offset} />
      ))}
      {labels.map((label) => (
        <text
          key={label.id}
          className="wizard-charts-point-label"
          data-series-index={label.seriesIndex}
          data-field={label.fieldKey}
          x={(label.box.left + label.box.right) / 2}
          y={(label.box.top + label.box.bottom) / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={label.font.fontSize}
          fontWeight={label.font.fontWeight}
          fontFamily={label.font.fontFamily}
          fill={label.font.fontColor}
          stroke={label.haloColor}
          strokeWidth={label.halo}
          strokeLinejoin="round"
          paintOrder="stroke"
        >
          {label.text}
        </text>
      ))}
    </g>
  );
}
