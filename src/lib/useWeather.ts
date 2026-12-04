import { useCallback, useEffect, useState } from 'react';
import {
  fetchCurrentObservation,
  fetchEcmwf,
  fetchEnsemble,
  fetchFoehn,
  fetchHiresModels,
  setBypassCache,
  takeOfflineDataAt,
  fetchAifs,
  fetchEuEnsemble,
  type CurrentObservation,
  type EcmwfForecast,
  type FoehnSeries,
  type MemberSet,
  type ModelSeries,
} from './api';

export interface Loadable<T> {
  data: T | null;
  error: string | null;
}

export interface WeatherState {
  loading: boolean;
  updatedAt: Date | null;
  /** Set when the network was unreachable and stored answers were shown: their time. */
  offlineDataAt: Date | null;
  ecmwf: Loadable<EcmwfForecast>;
  hires: Loadable<MemberSet>;
  eps: Loadable<MemberSet>;
  current: Loadable<CurrentObservation>;
  foehn: Loadable<{ munich: FoehnSeries; bozen: FoehnSeries }>;
  euEps: Loadable<MemberSet>;
  aifs: Loadable<ModelSeries>;
}

const empty = { data: null, error: null };

function settle<T>(r: PromiseSettledResult<T>): Loadable<T> {
  return r.status === 'fulfilled'
    ? { data: r.value, error: null }
    : { data: null, error: r.reason instanceof Error ? r.reason.message : String(r.reason) };
}

const REFRESH_MS = 30 * 60 * 1000;

export function useWeather() {
  const [state, setState] = useState<WeatherState>({
    loading: true,
    updatedAt: null,
    offlineDataAt: null,
    ecmwf: empty,
    hires: empty,
    eps: empty,
    current: empty,
    foehn: empty,
    euEps: empty,
    aifs: empty,
  });

  /** fresh: ignore cached answers (button „Aktualisieren“); timed reloads may use the cache. */
  const load = useCallback(async (fresh = false) => {
    setState((s) => ({ ...s, loading: true }));
    setBypassCache(fresh);
    const [ecmwf, hires, eps, current, foehn, euEps, aifs] = await Promise.allSettled([
      fetchEcmwf(),
      fetchHiresModels(),
      fetchEnsemble(),
      fetchCurrentObservation(),
      fetchFoehn(),
      fetchEuEnsemble(),
      fetchAifs(),
    ]);
    setBypassCache(false);
    const offline = takeOfflineDataAt();
    setState({
      loading: false,
      updatedAt: offline ? new Date(offline) : new Date(),
      offlineDataAt: offline ? new Date(offline) : null,
      ecmwf: settle(ecmwf),
      hires: settle(hires),
      eps: settle(eps),
      current: settle(current),
      foehn: settle(foehn),
      euEps: settle(euEps),
      aifs: settle(aifs),
    });
  }, []);

  useEffect(() => {
    load();
    const id = setInterval(() => load(false), REFRESH_MS);
    return () => clearInterval(id);
  }, [load]);

  return { ...state, reload: () => load(true) };
}
