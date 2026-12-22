import { useLayoutEffect, useRef } from 'react';
import { useChartHelpers } from './useChartHelpers';

const targetSelectors = {
  drawLines: 'line',
  growBar: 'rect',
  growBox: 'rect',
  growCircle: 'circle',
  growMedian: 'line',
};

function startAnimation(element, type, duration) {
  const selector = targetSelectors[type];
  const targets = selector ? element.querySelectorAll(selector) : [element];
  if (!targets.length) return;

  const drawsPath = type === 'drawResponsiveLine' || type === 'drawLines';
  const name = drawsPath ? 'drawResponsiveLine' : type;
  const cleanups = Array.from(targets, (target) => {
    const { style } = target;
    const previousAnimation = style.animation;
    const previousPathLength = target.getAttribute('pathLength');
    let active = true;
    let appliedAnimation;

    function stop() {
      if (!active) return;
      active = false;
      target.removeEventListener('animationend', onAnimationEnd);
      if (drawsPath) {
        if (previousPathLength === null) target.removeAttribute('pathLength');
        else target.setAttribute('pathLength', previousPathLength);
      }
      if (style.animation === appliedAnimation) {
        style.animation = previousAnimation;
      }
    }

    function onAnimationEnd(event) {
      if (event.target === target && event.animationName === name) stop();
    }

    // Keep the draw proportional if the path changes length during playback.
    if (drawsPath) target.setAttribute('pathLength', '1');
    style.animation = 'none';
    target.addEventListener('animationend', onAnimationEnd);

    return {
      play() {
        style.animation = `${name} ${duration}ms both`;
        appliedAnimation = style.animation;
      },
      stop,
    };
  });

  element.getBoundingClientRect();
  cleanups.forEach(({ play }) => play());
  return () => cleanups.forEach(({ stop }) => stop());
}

function useAnimation({ type, ref, trigger }) {
  const { chartValues } = useChartHelpers();
  const { animationDuration } = chartValues.options;
  const playback = useRef({ duration: animationDuration, stop: null });

  // Duration configures the next playback without starting it.
  useLayoutEffect(() => {
    const current = playback.current;
    current.duration = animationDuration;
    if (animationDuration === 0) current.stop?.();
  }, [animationDuration]);

  useLayoutEffect(() => {
    const current = playback.current;
    const element = ref.current;
    if (!element || trigger == null || !(current.duration > 0)) return;

    const stop = startAnimation(element, type, current.duration);
    current.stop = stop;
    return () => {
      stop?.();
      current.stop = null;
    };
  }, [ref, trigger, type]);
}

export default useAnimation;
