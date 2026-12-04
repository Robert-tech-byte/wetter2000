import { describe, expect, it } from 'vitest';
import data from '../data/basemap.json';
import { WORKPLACES, loadBasemap } from './basemap';

describe('basemap', () => {
  it('workplace stations match the OpenStreetMap values in basemap.json', () => {
    const osm = (data as unknown as { workplaces: { name: string; lat: number; lon: number }[] }).workplaces;
    expect(WORKPLACES.map((w) => [w.name, w.lat, w.lon])).toEqual(osm.map((w) => [w.name, w.lat, w.lon]));
  });

  it('loads the map geometry on demand', async () => {
    const map = await loadBasemap();
    expect(map.city.length).toBeGreaterThan(0);
    expect(map.isar.length).toBeGreaterThan(0);
  });
});
