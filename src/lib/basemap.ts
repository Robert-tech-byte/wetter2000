import { toKm, type Km, type LatLon } from './geo';

/**
 * Simplified geodata for Munich and surroundings (© OpenStreetMap contributors, ODbL).
 * Generated once by scripts/build-basemap.py.
 */
interface RawBasemap {
  city: LatLon[][];
  isar: LatLon[][];
  lakes: LatLon[][];
  motorways: { ref: string; lines: LatLon[][] }[];
  roads?: LatLon[][];
  places: { name: string; lat: number; lon: number }[];
  suburbs?: { name: string; lat: number; lon: number }[];
  anchor?: { name: string; lat: number; lon: number };
  workplaces?: { name: string; lat: number; lon: number }[];
}

const proj = (lines: LatLon[][]) => lines.map((l) => l.map(toKm));

export interface Basemap {
  city: Km[][];
  isar: Km[][];
  lakes: Km[][];
  motorways: { ref: string; lines: Km[][] }[];
  roads: Km[][];
  places: { name: string; at: Km }[];
  suburbs: { name: string; at: Km }[];
}

function build(raw: RawBasemap): Basemap {
  return {
    city: proj(raw.city),
    isar: proj(raw.isar),
    lakes: proj(raw.lakes),
    motorways: raw.motorways.map((m) => ({ ref: m.ref, lines: proj(m.lines) })),
    roads: proj(raw.roads ?? []),
    places: raw.places.map((p) => ({ name: p.name, at: toKm([p.lat, p.lon]) as Km })),
    suburbs: (raw.suburbs ?? []).map((p) => ({ name: p.name, at: toKm([p.lat, p.lon]) as Km })),
  };
}

let loaded: Basemap | null = null;
let pending: Promise<Basemap> | null = null;

/**
 * The map geometry (about 200 kB) is a separate chunk, loaded only when a map is drawn,
 * so it does not delay the first screen.
 */
export function loadBasemap(): Promise<Basemap> {
  if (loaded) return Promise.resolve(loaded);
  pending ??= import('../data/basemap.json').then((m) => (loaded = build(m.default as unknown as RawBasemap)));
  return pending;
}

export const basemapNow = () => loaded;

const EMPTY: Basemap = { city: [], isar: [], lakes: [], motorways: [], roads: [], places: [], suburbs: [] };

export interface Workplace {
  id: string;
  name: string;
  lat: number;
  lon: number;
  at: Km;
  /** true if the position is an estimate (map data not yet updated). */
  approx: boolean;
}

/**
 * U-Bahn stations used as workplaces for the commute check, positions from OpenStreetMap
 * (same values as "workplaces" in src/data/basemap.json; a test keeps both in sync).
 */
export const WORKPLACES: Workplace[] = (
  [
    ['Schwanthalerhöhe', 48.13378, 11.54106],
    ['Westfriedhof', 48.17038, 11.52846],
    ['Universität', 48.15035, 11.58114],
  ] as const
).map(([name, lat, lon]) => ({ id: name.toLowerCase(), name, lat, lon, at: toKm([lat, lon]), approx: false }));

export interface MapColors {
  land: string;
  water: string;
  city: string;
  road: string;
  line: string;
  label: string;
  strong: string;
  river: string;
}

export interface View {
  /** Width in CSS px. */
  size: number;
  /** Height in CSS px (default: square). The scale is the same in both directions. */
  height?: number;
  /** Half width of the shown square in km. */
  extent: number;
  /** Centre of the view in km from Munich (default 0, 0). */
  cx?: number;
  cy?: number;
}

export function projector({ size, height = size, extent, cx = 0, cy = 0 }: View) {
  const scale = size / (2 * extent);
  return ([x, y]: Km): [number, number] => [(x - cx) * scale + size / 2, (cy - y) * scale + height / 2];
}

function trace(ctx: CanvasRenderingContext2D, line: Km[], px: (p: Km) => [number, number]) {
  line.forEach((p, i) => {
    const [x, y] = px(p);
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  });
}

/** Layer below the rain: land, lakes, city area, motorways. */
export function drawUnder(ctx: CanvasRenderingContext2D, view: View, c: MapColors, BASEMAP: Basemap | null) {
  const px = projector(view);
  ctx.fillStyle = c.land;
  ctx.fillRect(0, 0, view.size, view.height ?? view.size);
  const map = BASEMAP ?? EMPTY;

  ctx.fillStyle = c.water;
  ctx.beginPath();
  for (const lake of map.lakes) {
    trace(ctx, lake, px);
    ctx.closePath();
  }
  ctx.fill('evenodd');

  ctx.fillStyle = c.city;
  ctx.beginPath();
  for (const ring of map.city) {
    trace(ctx, ring, px);
    ctx.closePath();
  }
  ctx.fill('evenodd');

  const zoomed = view.extent <= 25;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (zoomed) {
    ctx.strokeStyle = c.road;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (const l of map.roads) trace(ctx, l, px);
    ctx.stroke();
  }
  ctx.strokeStyle = c.road;
  ctx.lineWidth = zoomed ? 2.4 : view.size > 500 ? 1.4 : 1.1;
  ctx.beginPath();
  for (const m of map.motorways) for (const l of m.lines) trace(ctx, l, px);
  ctx.stroke();
}

/** Layer above the rain: Isar, city outline, distance rings, places. Keeps orientation readable. */
export function drawOver(ctx: CanvasRenderingContext2D, view: View, c: MapColors, BASEMAP: Basemap | null, route?: Km[] | null) {
  const map = BASEMAP ?? EMPTY;
  const px = projector(view);
  const scale = view.size / (2 * view.extent);
  const small = view.size < 420;

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = c.river;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (const l of map.isar) trace(ctx, l, px);
  ctx.stroke();

  ctx.strokeStyle = c.strong;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (const ring of map.city) {
    trace(ctx, ring, px);
    ctx.closePath();
  }
  ctx.stroke();
  ctx.globalAlpha = 1;

  const [cx, cy] = px([0, 0]);
  ctx.setLineDash([2, 4]);
  ctx.strokeStyle = c.line;
  ctx.lineWidth = 1;
  const rings = view.extent <= 20 ? [5, 10] : view.extent > 45 ? [10, 25, 50] : [10, 25];
  for (const r of rings) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * scale, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Labels are placed in priority order; a label that would overlap an earlier one is skipped.
  const taken: [number, number, number, number][] = [];
  const fits = (x0: number, y0: number, x1: number, y1: number) => {
    if (taken.some(([a, b, c2, d]) => x0 < c2 && x1 > a && y0 < d && y1 > b)) return false;
    taken.push([x0, y0, x1, y1]);
    return true;
  };
  const label = (text: string, x: number, y: number, weight: number, size: number, color: string, force = false) => {
    ctx.font = `${weight} ${size}px Inter, system-ui, sans-serif`;
    const w = ctx.measureText(text).width;
    const left = ctx.textAlign === 'center' ? x - w / 2 : x;
    if (!fits(left - 2, y - size, left + w + 2, y + 3) && !force) return false;
    ctx.lineWidth = 3;
    ctx.strokeStyle = c.land;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    return true;
  };

  if (route && route.length > 1) {
    ctx.strokeStyle = c.land;
    ctx.lineWidth = 5;
    ctx.beginPath();
    trace(ctx, route, px);
    ctx.stroke();
    ctx.strokeStyle = c.strong;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    trace(ctx, route, px);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [i, p] of [route[0], route[route.length - 1]].entries()) {
      const [x, y] = px(p);
      ctx.beginPath();
      ctx.arc(x, y, i === 0 ? 3.5 : 5, 0, Math.PI * 2);
      ctx.fillStyle = i === 0 ? c.land : c.strong;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = c.strong;
      ctx.stroke();
    }
  }
  ctx.beginPath();
  ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = c.strong;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = c.land;
  ctx.stroke();
  label('München', cx + 8, cy + 4, 600, small ? 11 : 13, c.strong, true);
  for (const p of map.places) {
    const [x, y] = px(p.at);
    if (x < 0 || y < 0 || x > view.size || y > (view.height ?? view.size)) continue;
    if (!label(p.name, x + 4, y + 3, 500, small ? 9 : 11, c.label)) continue;
    ctx.fillStyle = c.strong;
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  if (view.extent <= 25) {
    for (const p of map.suburbs) {
      const [x, y] = px(p.at);
      if (x < 10 || y < 10 || x > view.size - 10 || y > (view.height ?? view.size) - 10) continue;
      ctx.textAlign = 'center';
      label(p.name, x, y + 3, 500, small ? 9 : 10, c.label);
      ctx.textAlign = 'start';
    }
  }

  // Ring labels sit due south-west, where no place labels are drawn.
  for (const r of rings) label(`${r} km`, cx - r * scale * 0.71 - 30, cy + r * scale * 0.71 + 12, 500, 9, c.label);


}
