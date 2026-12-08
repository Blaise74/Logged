import { Platform } from 'react-native';
import type { Site } from '@/lib/sites';

export interface SiteMapProps {
  sites: Site[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  /** Space kept clear at the bottom for the floating tab bar. */
  underTabs: number;
  /** Which map to draw: dark streets, standard streets, satellite or hybrid. */
  view?: MapView;
}

export type MapView = 'dark' | 'standard' | 'satellite' | 'hybrid';

/** Apple Maps has all four. Android and Huawei draw OpenStreetMap, which has no free satellite layer. */
export const MAP_VIEWS: { id: MapView; label: string }[] = Platform.OS === 'ios'
  ? [{ id: 'dark', label: 'Dark' }, { id: 'standard', label: 'Standard' }, { id: 'satellite', label: 'Satellite' }, { id: 'hybrid', label: 'Hybrid' }]
  : [{ id: 'dark', label: 'Dark' }, { id: 'standard', label: 'Standard' }];

/** Height of the floating iOS tab bar, kept clear under the map. */
export const UNDER_TABS = Platform.OS === 'ios' ? 96 : 0;
