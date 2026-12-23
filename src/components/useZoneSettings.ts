import { useSyncExternalStore } from 'react';
import { subscribeZoneSettings, zoneSettings } from '../equations/zoneSettings';

/** The zone settings (options and names), redrawn when they change. */
export const useZoneSettings = () => useSyncExternalStore(subscribeZoneSettings, zoneSettings, zoneSettings);
