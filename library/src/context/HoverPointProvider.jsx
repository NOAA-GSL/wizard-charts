/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';

/**
 * Shared hover state for "global" readout mode.
 *
 * Why this provider exists:
 * - Charts can run in local mode (no provider) or global mode (with provider).
 * - In global mode, one chart publishes hover events and sibling charts consume them.
 *
 * Why this uses an external store:
 * - Updating React state/context on every mouse move can re-render entire chart trees.
 * - A tiny subscribe/getSnapshot store lets only hover subscribers update.
 * - Static chart marks (bars/lines/heatmap paths) are not forced to re-render.
 *
 * Why the exported contexts exist:
 * - `HoverStoreContext` exposes the store object.
 * - `HoverProviderContext` exposes provider presence as a simple boolean.
 *
 * Why `HoverProviderContext` still exists:
 * - It is a simple presence flag so consumers can detect whether a provider wraps
 *   them, independent of hover value.
 * - This avoids ambiguity between:
 *   1) "no provider present" and 2) "provider present, but current hover is null".
 */

function createNoopStore() {
  return {
    getSnapshot: () => null,
    setSnapshot: () => {},
    subscribe: () => () => {},
  };
}

export function createHoverStore() {
  let hoverPoint = null;
  const listeners = new Set();

  return {
    getSnapshot: () => hoverPoint,
    setSnapshot: (point) => {
      const nextPoint = point ?? null;
      if (Object.is(hoverPoint, nextPoint)) return;

      hoverPoint = nextPoint;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

const defaultHoverStore = createNoopStore();
const READOUT_PIN_STORE = Symbol.for('wizard-charts.readoutPin.store');

// Primary store context used by hover overlays and readouts.
export const HoverStoreContext = createContext(defaultHoverStore);
// Provider-presence flag so charts can safely fall back to local mode when unwrapped.
export const HoverProviderContext = createContext(false);
const GroupReadoutPinStoreContext = createContext(defaultHoverStore);

function useStoreSnapshot(store) {
  return useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getSnapshot,
  );
}

export function useHoverStoreSnapshot(hoverStore, enabled = true) {
  const storeFromContext = useContext(HoverStoreContext);
  return useStoreSnapshot(
    enabled ? hoverStore || storeFromContext : defaultHoverStore,
  );
}

export function createReadoutPinController() {
  const store = createHoverStore();
  const controller = {
    pinReadout(xValue) {
      if (!(xValue instanceof Date) && typeof xValue !== 'number') {
        throw new TypeError(
          '[wizard-charts] A readout pin must be a Date or number.',
        );
      }

      // Store a primitive snapshot so callers can't mutate a Date after pinning.
      const value = Number(xValue);
      if (!Number.isFinite(value)) {
        throw new RangeError('[wizard-charts] A readout pin must be finite.');
      }
      store.setSnapshot(value);
    },
    clearReadoutPin() {
      store.setSnapshot(null);
    },
  };
  Object.defineProperty(controller, READOUT_PIN_STORE, { value: store });
  return controller;
}

export function useHoverPointController() {
  const [controller] = useState(createReadoutPinController);
  return controller;
}

export function useReadoutPins(controller, mode) {
  const groupStore = useContext(GroupReadoutPinStoreContext);
  const chartPin = useStoreSnapshot(
    controller?.[READOUT_PIN_STORE] ?? defaultHoverStore,
  );
  const groupPin = useStoreSnapshot(
    mode === 'global' && chartPin == null ? groupStore : defaultHoverStore,
  );
  return { chartPin, groupPin };
}

export function HoverPointProvider({ children, controller }) {
  const hoverStore = useMemo(() => createHoverStore(), []);
  const pinStore = controller?.[READOUT_PIN_STORE] ?? defaultHoverStore;

  return (
    // This flag tells charts that global hover sync is available in this subtree.
    <HoverProviderContext.Provider value={true}>
      <HoverStoreContext.Provider value={hoverStore}>
        <GroupReadoutPinStoreContext.Provider value={pinStore}>
          {children}
        </GroupReadoutPinStoreContext.Provider>
      </HoverStoreContext.Provider>
    </HoverProviderContext.Provider>
  );
}
