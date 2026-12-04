import { describe, expect, it } from 'vitest';
import type { HourCard } from './hourly';
import { todaySentence } from './today';

const card = (h: number, temp: number, mm = 0, p: number | null = 0): HourCard => ({
  time: `2026-12-04T${String(h % 24).padStart(2, '0')}:00`,
  label: '',
  icon: 'cloud',
  temp,
  rainProbability: p,
  rainMm: mm,
  source: 'modelle',
  index: h,
});
const day = (f: (h: number) => [number, number, number]) => Array.from({ length: 25 }, (_, k) => card(14 + k, ...f(14 + k)));

describe('today sentence', () => {
  it('dry day with night frost', () => {
    expect(todaySentence(day((h) => [h % 24 < 9 ? -5 : 1, 0, 0]))).toBe('Die nächsten 24 Stunden trocken. Nachts Frost bis −5°.');
  });
  it('rain later', () => {
    expect(todaySentence(day((h) => [6, h >= 18 && h <= 21 ? 0.8 : 0, h >= 18 && h <= 21 ? 0.7 : 0]))).toBe('Trocken bis 18 Uhr, danach Regen.');
  });
  it('snow now, dry later', () => {
    const cards = day((h) => [0, h < 16 ? 0.2 : 0, h < 16 ? 0.9 : 0]);
    expect(todaySentence(cards)).toBe('Leichter Schneefall, trocken ab etwa 16 Uhr.');
  });
  it('gusts', () => {
    expect(todaySentence(day(() => [8, 0, 0]), { gustMax: 64 })).toBe('Die nächsten 24 Stunden trocken. Böen bis 64 km/h.');
  });
});
