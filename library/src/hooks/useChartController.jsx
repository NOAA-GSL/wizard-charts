import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { createReadoutPinController } from '../context/HoverPointProvider';
import { AXIS_KEYS } from '../utilities/constants';

// Shared symbol used as the non-public bridge between the consumer-facing
// controller object and chart layers.
const CONTROLLER_INTERNAL = Symbol.for('wizard-charts.controller.internal');
const emptyLineMarkers = Object.freeze({});
const getEmptyLineMarkers = () => emptyLineMarkers;
const subscribeToEmptyLineMarkers = () => () => {};

export const defaultZoomState = Object.freeze({
  domain: { x: null, x2: null },
  start: null,
  startValue: null,
  center: null,
  centerValue: null,
  end: null,
  endValue: null,
  windowSize: null,
  bounds: { x: null, x2: null },
  isZoomed: false,
  source: null,
});

const noopApi = {
  resetZoom: () => false,
  setZoomWindow: () => false,
  setZoomCenter: () => false,
  setZoomStart: () => false,
  setZoomEnd: () => false,
};

function cloneDomain(domain) {
  return Array.isArray(domain) && domain.length === 2
    ? [domain[0], domain[1]]
    : null;
}

function createChartControllerStore() {
  const listeners = new Set();
  const readoutListeners = new Set();
  const lineMarkerListeners = new Set();
  let readoutState = null;
  let lineMarkers = emptyLineMarkers;
  let api = noopApi;
  let onZoomStateChange = null;
  let zoomState = defaultZoomState;

  const notify = (nextZoomState, context = {}) => {
    const previousZoomState = zoomState;
    zoomState = {
      ...defaultZoomState,
      ...nextZoomState,
      domain: {
        x: cloneDomain(nextZoomState?.domain?.x),
        x2: cloneDomain(nextZoomState?.domain?.x2),
      },
      bounds: {
        x: cloneDomain(nextZoomState?.bounds?.x),
        x2: cloneDomain(nextZoomState?.bounds?.x2),
      },
    };

    if (typeof onZoomStateChange === 'function') {
      onZoomStateChange(zoomState, {
        ...context,
        previousZoomState,
      });
    }

    listeners.forEach((listener) => listener());
  };

  const setLineMarkers = (axisKey, markers) => {
    if (!AXIS_KEYS.includes(axisKey)) {
      throw new RangeError(
        `[wizard-charts] Unsupported line marker axis "${String(axisKey)}". Expected one of: ${AXIS_KEYS.join(', ')}.`,
      );
    }
    if (!Array.isArray(markers)) {
      throw new TypeError('[wizard-charts] Line markers must be an array.');
    }
    if (markers.length === 0 && !lineMarkers[axisKey]) return;

    lineMarkers = {
      ...lineMarkers,
      [axisKey]: markers.length > 0 ? markers.slice() : undefined,
    };
    lineMarkerListeners.forEach((listener) => listener());
  };

  const controller = Object.assign(createReadoutPinController(), {
    resetZoom: () => api.resetZoom(),
    setZoomWindow: (params) => api.setZoomWindow(params),
    setZoomCenter: (center) => api.setZoomCenter(center),
    setZoomStart: (start) => api.setZoomStart(start),
    setZoomEnd: (end) => api.setZoomEnd(end),
    setLineMarkers,
    clearLineMarkers: (axisKey) => setLineMarkers(axisKey, []),
    getZoomState: () => zoomState,
    getReadoutState: () => readoutState,
    subscribeReadout: (listener) => {
      readoutListeners.add(listener);
      return () => readoutListeners.delete(listener);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });

  Object.defineProperty(controller, 'zoomState', {
    get: () => zoomState,
  });

  Object.defineProperty(controller, CONTROLLER_INTERNAL, {
    value: {
      bindApi: (nextApi) => {
        api = nextApi || noopApi;
      },
      setOnZoomStateChange: (callback) => {
        onZoomStateChange = callback;
      },
      setZoomState: notify,
      setReadoutState: (nextState) => {
        if (Object.is(readoutState, nextState)) return;
        readoutState = nextState;
        readoutListeners.forEach((listener) => listener());
      },
      getLineMarkers: () => lineMarkers,
      subscribeLineMarkers: (listener) => {
        lineMarkerListeners.add(listener);
        return () => lineMarkerListeners.delete(listener);
      },
    },
  });

  return controller;
}

export function getChartControllerInternal(controller) {
  return controller?.[CONTROLLER_INTERNAL] || null;
}

export function useChartLineMarkers(controller) {
  const internal = getChartControllerInternal(controller);
  return useSyncExternalStore(
    internal?.subscribeLineMarkers || subscribeToEmptyLineMarkers,
    internal?.getLineMarkers || getEmptyLineMarkers,
    getEmptyLineMarkers,
  );
}

export function useChartZoomState(controller) {
  return useSyncExternalStore(
    controller?.subscribe || (() => () => {}),
    () => controller?.getZoomState?.() || defaultZoomState,
    () => defaultZoomState,
  );
}

export function useChartReadoutState(controller) {
  return useSyncExternalStore(
    controller?.subscribeReadout || (() => () => {}),
    () => controller?.getReadoutState?.() || null,
    () => null,
  );
}

export function useChartController({ onZoomStateChange } = {}) {
  const [controller] = useState(() => createChartControllerStore());
  const zoomState = useChartZoomState(controller);

  useEffect(() => {
    const internal = getChartControllerInternal(controller);
    internal?.setOnZoomStateChange(onZoomStateChange);

    return () => {
      internal?.setOnZoomStateChange(null);
    };
  }, [controller, onZoomStateChange]);

  return useMemo(
    () => ({
      controller,
      zoomState,
    }),
    [controller, zoomState],
  );
}
