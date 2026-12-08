import { Platform } from 'react-native';
import type { Site } from '@/lib/sites';

export interface SiteMapProps {
  sites: Site[];
  selected: string | null;
  onSelect: (key: string | null) => void;
  /** Space kept clear at the bottom for the floating tab bar. */
  underTabs: number;
}

/** Height of the floating iOS tab bar, kept clear under the map. */
export const UNDER_TABS = Platform.OS === 'ios' ? 96 : 0;
