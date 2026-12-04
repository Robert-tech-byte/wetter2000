import { useMemo } from 'react';
import { median } from '../lib/agreement';
import type { EcmwfForecast, MemberSet } from '../lib/api';
import { nextHours } from '../lib/hourly';
import type { RadarData } from '../lib/radar';
import { localHourKey } from '../lib/time';
import { todaySentence } from '../lib/today';

interface Props {
  hires: MemberSet | null;
  ecmwf: EcmwfForecast | null;
  radar: RadarData | null;
  currentTemp: number | null;
}

/** „Antwort zuerst“: one sentence for the next 24 hours, above the current reading. */
export function TodayLine({ hires, ecmwf, radar, currentTemp }: Props) {
  const nowKey = localHourKey();
  const text = useMemo(() => {
    if (!hires) return null;
    const cards = nextHours(hires, nowKey, ecmwf, radar, currentTemp, 24);
    const start = hires.time.indexOf(nowKey);
    let gustMax: number | null = null;
    if (start >= 0) {
      for (let i = start; i < Math.min(hires.time.length, start + 24); i++) {
        const g = hires.members.map((m) => m.extra?.wind_gusts_10m?.[i]).filter((v): v is number => v != null);
        if (g.length) gustMax = Math.max(gustMax ?? 0, median(g));
      }
    }
    return todaySentence(cards, { gustMax });
  }, [hires, nowKey, ecmwf, radar, currentTemp]);
  if (!text) return null;
  return (
    <p className="today-line" aria-live="polite">
      {text}
    </p>
  );
}
