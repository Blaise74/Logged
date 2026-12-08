import { useEffect, useState } from 'react';
import { usePro } from '../pro';
import { cloudFeatures } from './client';
import type { CloudFeature } from './config';

/**
 * Whether a Pro cloud feature can be used now.
 * state: 'ready' (Pro and switched on), 'pro' (needs Pro), 'soon' (server not set up yet).
 */
export function useCloudFeature(f: CloudFeature): 'ready' | 'pro' | 'soon' | 'loading' {
  const { pro } = usePro();
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { cloudFeatures().then((x) => setOn(x[f])); }, [f]);
  if (on === null) return 'loading';
  if (!on) return 'soon';
  return pro ? 'ready' : 'pro';
}
