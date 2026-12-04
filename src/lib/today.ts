import type { HourCard } from './hourly';
import { fmt0 } from './format';

/** A card counts as wet from this amount (mm/h) or probability. */
const WET_MM = 0.1;
const WET_P = 0.5;

const isWet = (c: HourCard) => (c.rainMm ?? 0) >= WET_MM || (c.rainProbability ?? 0) >= WET_P;
const hour = (c: HourCard) => `${Number(c.time.slice(11, 13))} Uhr`;

/** Kind and strength of precipitation for a run of wet hours. */
function precip(cards: HourCard[]): string {
  const temps = cards.map((c) => c.temp).filter((v): v is number => v != null);
  const t = temps.length ? Math.min(...temps) : 5;
  const mm = Math.max(...cards.map((c) => c.rainMm ?? 0));
  const kind = t <= 0.5 ? 'Schneefall' : t <= 2 ? 'Schneeregen' : 'Regen';
  const strength = mm >= 2 ? 'kräftiger ' : mm < 0.3 ? 'leichter ' : '';
  return strength + kind;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * One or two sentences answering „Brauche ich heute etwas?“ for the next 24 hours:
 * when precipitation starts or ends (first hour from the radar nowcast, then model median),
 * frost in the coming night and strong gusts.
 */
export function todaySentence(cards: HourCard[], opts: { gustMax?: number | null } = {}): string | null {
  if (cards.length < 3) return null;
  const parts: string[] = [];

  const firstWet = cards.findIndex(isWet);
  if (firstWet < 0) {
    parts.push(`Die nächsten ${cards.length - 1} Stunden trocken.`);
  } else if (firstWet === 0) {
    const dry = cards.findIndex((c) => !isWet(c));
    const run = cards.slice(0, dry < 0 ? cards.length : dry);
    parts.push(dry < 0 ? `${cap(precip(run))}, die nächsten Stunden anhaltend.` : `${cap(precip(run))}, trocken ab etwa ${hour(cards[dry])}.`);
  } else {
    let end = cards.slice(firstWet).findIndex((c) => !isWet(c));
    end = end < 0 ? cards.length : firstWet + end;
    const run = cards.slice(firstWet, end);
    parts.push(
      firstWet === 1 ? `Ab etwa ${hour(cards[1])} ${precip(run)}.` : `Trocken bis ${hour(cards[firstWet])}, danach ${precip(run)}.`,
    );
  }

  // Coming night: 20–8 h within the next 24 hours.
  const night = cards.filter((c) => {
    const h = Number(c.time.slice(11, 13));
    return h >= 20 || h <= 8;
  });
  const nightTemps = night.map((c) => c.temp).filter((v): v is number => v != null);
  if (nightTemps.length) {
    const min = Math.min(...nightTemps);
    if (min <= -0.5) parts.push(`Nachts Frost bis ${fmt0(min)}°.`);
  }

  if (opts.gustMax != null && opts.gustMax >= 50) parts.push(`Böen bis ${fmt0(opts.gustMax)} km/h.`);
  return parts.join(' ');
}
