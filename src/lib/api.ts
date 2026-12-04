import type { PastWeather } from './tendency';
import { AGREEMENT_DAYS, AIFS_MODEL, EPS_MODEL, EU_EPS_MODEL, FOEHN, FORECAST_DAYS, HIRES_MODELS, LOCATION } from './config';
import { EXTRA_VARS, type Member } from './agreement';

const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';
const OPEN_METEO_ENSEMBLE = 'https://ensemble-api.open-meteo.com/v1/ensemble';
const BRIGHT_SKY = 'https://api.brightsky.dev';

/** Open-Meteo answers are kept for this long (per browser tab) to spare the shared quota. */
const CACHE_MS = 15 * 60 * 1000;
const CACHE_PREFIX = 'w2k:';
let bypassCache = false;
/** Oldest time (ms) of an answer the service worker served from its store (offline), or null. */
let offlineDataAt: number | null = null;

/** Returns and clears the age marker of offline answers since the last call. */
export function takeOfflineDataAt(): number | null {
  const v = offlineDataAt;
  offlineDataAt = null;
  return v;
}

/** The next loads ignore the cache (the user pressed „Aktualisieren“). */
export function setBypassCache(v: boolean) {
  bypassCache = v;
}

function cacheGet<T>(url: string): T | null {
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + url);
    if (!raw) return null;
    const { t, v } = JSON.parse(raw) as { t: number; v: T };
    return Date.now() - t < CACHE_MS ? v : null;
  } catch {
    return null;
  }
}

function cachePut(url: string, v: unknown) {
  try {
    sessionStorage.setItem(CACHE_PREFIX + url, JSON.stringify({ t: Date.now(), v }));
  } catch {
    /* storage full or blocked: just don't cache */
  }
}

class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function getJson<T>(url: string, retries = 2): Promise<T> {
  const cacheable = url.includes('open-meteo.com');
  if (cacheable && !bypassCache) {
    const hit = cacheGet<T>(url);
    if (hit) return hit;
  }
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url);
      if (!res.ok) {
        let detail = '';
        try {
          const body = await res.json();
          detail = body.reason ?? body.detail ?? '';
        } catch {
          /* ignore */
        }
        throw new HttpError(`HTTP ${res.status}${detail ? `: ${detail}` : ''}`, res.status);
      }
      const stored = Number(res.headers.get('x-w2k-cached-at'));
      if (stored > 0) offlineDataAt = Math.min(offlineDataAt ?? stored, stored);
      const data = (await res.json()) as T;
      if (cacheable) cachePut(url, data);
      return data;
    } catch (err) {
      lastError = err;
      // A 4xx answer (e.g. 429 "limit exceeded", 400 bad request) will not change on retry.
      if (err instanceof HttpError && err.status >= 400 && err.status < 500) break;
      if (attempt < retries) await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function params(extra: Record<string, string | number>): string {
  const p = new URLSearchParams({
    latitude: String(LOCATION.lat),
    longitude: String(LOCATION.lon),
    timezone: LOCATION.timezone,
  });
  for (const [k, v] of Object.entries(extra)) p.set(k, String(v));
  return p.toString();
}

// ---------- ECMWF 15-day forecast ----------

export interface EcmwfForecast {
  daily: {
    time: string[];
    weather_code: (number | null)[];
    temperature_2m_max: (number | null)[];
    temperature_2m_min: (number | null)[];
    precipitation_sum: (number | null)[];
    wind_speed_10m_max: (number | null)[];
    wind_gusts_10m_max: (number | null)[];
    sunrise: string[];
    sunset: string[];
  };
  hourly: {
    time: string[];
    temperature_2m: (number | null)[];
    precipitation: (number | null)[];
  };
  current?: {
    time: string;
    temperature_2m: number;
    apparent_temperature: number;
    weather_code: number;
    relative_humidity_2m: number;
    wind_speed_10m: number;
    precipitation: number;
  };
}

export function fetchEcmwf(): Promise<EcmwfForecast> {
  return getJson(
    `${OPEN_METEO}?${params({
      models: 'ecmwf_ifs',
      forecast_days: FORECAST_DAYS,
      daily:
        'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,sunrise,sunset',
      hourly: 'temperature_2m,precipitation',
      current: 'temperature_2m,apparent_temperature,weather_code,relative_humidity_2m,wind_speed_10m,precipitation',
    })}`,
  );
}

// ---------- High-resolution multi-model + ensemble ----------

interface HourlyResponse {
  hourly: Record<string, (number | null)[] | string[]>;
}

export interface MemberSet {
  time: string[];
  members: Member[];
}

export async function fetchHiresModels(): Promise<MemberSet> {
  const data = await getJson<HourlyResponse>(
    `${OPEN_METEO}?${params({
      models: HIRES_MODELS.map((m) => m.id).join(','),
      forecast_days: AGREEMENT_DAYS,
      hourly: ['temperature_2m', 'precipitation', 'cloud_cover', ...EXTRA_VARS].join(','),
    })}`,
  );
  const h = data.hourly;
  return {
    time: h.time as string[],
    members: HIRES_MODELS.map((m) => ({
      id: m.id,
      label: m.name,
      temperature: (h[`temperature_2m_${m.id}`] as (number | null)[]) ?? [],
      precipitation: (h[`precipitation_${m.id}`] as (number | null)[]) ?? [],
      cloud: (h[`cloud_cover_${m.id}`] as (number | null)[]) ?? [],
      extra: Object.fromEntries(EXTRA_VARS.map((v) => [v, (h[`${v}_${m.id}`] as (number | null)[]) ?? []])),
    })),
  };
}

export interface ModelSeries {
  time: string[];
  temperature: (number | null)[];
  precipitation: (number | null)[];
}

/** ECMWF AIFS (AI model), compared with the IFS main run after ICON-EU-EPS ends. */
export async function fetchAifs(): Promise<ModelSeries> {
  const data = await getJson<HourlyResponse>(
    `${OPEN_METEO}?${params({
      models: AIFS_MODEL.id,
      forecast_days: FORECAST_DAYS,
      hourly: 'temperature_2m,precipitation',
    })}`,
  );
  const h = data.hourly;
  return {
    time: h.time as string[],
    temperature: (h.temperature_2m as (number | null)[]) ?? [],
    precipitation: (h.precipitation as (number | null)[]) ?? [],
  };
}

export const fetchEnsemble = (): Promise<MemberSet> => fetchEps(EPS_MODEL.id, AGREEMENT_DAYS);
export const fetchEuEnsemble = (): Promise<MemberSet> => fetchEps(EU_EPS_MODEL.id, EU_EPS_MODEL.fetchDays);

async function fetchEps(model: string, days: number): Promise<MemberSet> {
  const data = await getJson<HourlyResponse>(
    `${OPEN_METEO_ENSEMBLE}?${params({
      models: model,
      forecast_days: days,
      hourly: 'temperature_2m,precipitation',
    })}`,
  );
  const h = data.hourly;
  const members: Member[] = [];
  for (let i = 0; i < 100; i++) {
    const suffix = i === 0 ? '' : `_member${String(i).padStart(2, '0')}`;
    const t = h[`temperature_2m${suffix}`] as (number | null)[] | undefined;
    if (!t) {
      if (i === 0) continue;
      break;
    }
    members.push({
      id: `eps${i}`,
      label: i === 0 ? 'Kontrolllauf' : `Lauf ${i}`,
      temperature: t,
      precipitation: (h[`precipitation${suffix}`] as (number | null)[]) ?? [],
    });
  }
  return { time: h.time as string[], members };
}

// ---------- Bright Sky (DWD) ----------

export interface CurrentObservation {
  weather: {
    timestamp: string;
    temperature: number | null;
    relative_humidity: number | null;
    wind_speed_10: number | null;
    wind_gust_speed_10: number | null;
    precipitation_60: number | null;
    pressure_msl: number | null;
    cloud_cover: number | null;
    icon: string | null;
    source_id?: number;
  };
  sources: { id: number; station_name: string; distance: number; dwd_station_id?: string | null }[];
}

export function fetchCurrentObservation(): Promise<CurrentObservation> {
  return getJson(
    `${BRIGHT_SKY}/current_weather?lat=${LOCATION.lat}&lon=${LOCATION.lon}&tz=${encodeURIComponent(LOCATION.timezone)}`,
  );
}

/** Hourly observations between two timestamps (ISO with offset), for the temperature tendency. */
export function fetchPastWeather(from: string, to: string): Promise<PastWeather> {
  const q = new URLSearchParams({ lat: String(LOCATION.lat), lon: String(LOCATION.lon), date: from, last_date: to, tz: LOCATION.timezone });
  return getJson(`${BRIGHT_SKY}/weather?${q}`);
}

export interface RadarResponse {
  radar: { timestamp: string; source: string; precipitation_5: number[][] }[];
  /** Corner coordinates [lon, lat] of the clipped grid: top-left, bottom-left, bottom-right, top-right. */
  geometry: { type: 'Polygon'; coordinates: [number, number][] };
  bbox: [number, number, number, number];
  latlon_position: { x: number; y: number };
}

export function fetchRadar(distanceMeters = 80000): Promise<RadarResponse> {
  return getJson(
    `${BRIGHT_SKY}/radar?lat=${LOCATION.lat}&lon=${LOCATION.lon}&distance=${distanceMeters}&format=plain`,
  );
}

// ---------- 15-minute model precipitation (ICON-D2) ----------

export interface Minutely15 {
  minutely_15: {
    time: string[];
    precipitation: (number | null)[];
    wind_speed_10m?: (number | null)[];
    wind_direction_10m?: (number | null)[];
    wind_gusts_10m?: (number | null)[];
  };
}

/** ICON-D2 precipitation in 15-minute steps (mm per 15 min), local time keys. */
export function fetchMinutely15(lat: number, lon: number): Promise<Minutely15> {
  const p = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    timezone: LOCATION.timezone,
    models: 'icon_d2',
    minutely_15: 'precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m',
    past_minutely_15: '1',
    forecast_minutely_15: '16',
  });
  return getJson(`${OPEN_METEO}?${p}`);
}

// ---------- Föhn indicators (ECMWF, München + Bozen) ----------

export interface FoehnSeries {
  time: string[];
  pressure: (number | null)[];
  humidity?: (number | null)[];
  dir700?: (number | null)[];
  speed700?: (number | null)[];
}

export async function fetchFoehn(): Promise<{ munich: FoehnSeries; bozen: FoehnSeries }> {
  const p = new URLSearchParams({
    latitude: `${LOCATION.lat},${FOEHN.bozen.lat}`,
    longitude: `${LOCATION.lon},${FOEHN.bozen.lon}`,
    timezone: LOCATION.timezone,
    models: 'ecmwf_ifs025',
    forecast_days: String(FORECAST_DAYS),
    hourly: 'pressure_msl,relative_humidity_2m,wind_direction_700hPa,wind_speed_700hPa',
  });
  const data = await getJson<{ hourly: Record<string, (number | null)[] | string[]> }[]>(`${OPEN_METEO}?${p}`);
  const series = (h: Record<string, (number | null)[] | string[]>): FoehnSeries => ({
    time: h.time as string[],
    pressure: (h.pressure_msl as (number | null)[]) ?? [],
    humidity: h.relative_humidity_2m as (number | null)[] | undefined,
    dir700: h.wind_direction_700hPa as (number | null)[] | undefined,
    speed700: h.wind_speed_700hPa as (number | null)[] | undefined,
  });
  return { munich: series(data[0].hourly), bozen: series(data[1].hourly) };
}
