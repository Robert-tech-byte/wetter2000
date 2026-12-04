// Wetter2000 – Widget für iOS (App „Scriptable“).
// Zeigt Temperatur der DWD-Station München-Stadt mit Wetter, Hoch/Tief heute (ECMWF)
// und den Regen der nächsten Stunde aus dem DWD-Radar. Tippen öffnet Wetter2000.
// Daten: Bright Sky (DWD) und Open-Meteo. Es wird nichts gespeichert außer der letzten
// Antwort für den Fall, dass kein Netz da ist.

const LAT = 48.137;
const LON = 11.575;
const APP_URL = 'https://robert-tech-byte.github.io/wetter2000/';
const RAIN = 0.1; // mm/h, ab hier zählt Radar als Regen

const CONDITION = {
  'clear-day': ['Klar', 'sun.max.fill'],
  'clear-night': ['Klar', 'moon.stars.fill'],
  'partly-cloudy-day': ['Teils bewölkt', 'cloud.sun.fill'],
  'partly-cloudy-night': ['Teils bewölkt', 'cloud.moon.fill'],
  cloudy: ['Bedeckt', 'cloud.fill'],
  fog: ['Nebel', 'cloud.fog.fill'],
  wind: ['Windig', 'wind'],
  rain: ['Regen', 'cloud.rain.fill'],
  sleet: ['Schneeregen', 'cloud.sleet.fill'],
  snow: ['Schnee', 'cloud.snow.fill'],
  hail: ['Hagel', 'cloud.hail.fill'],
  thunderstorm: ['Gewitter', 'cloud.bolt.rain.fill'],
};

const pad = (n) => String(n).padStart(2, '0');
const clock = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
/** Typografisches Minus, nie „−0“. */
function deg(v) {
  if (v == null || Number.isNaN(v)) return '–';
  const r = Math.round(v);
  return `${r === 0 ? 0 : String(r).replace('-', '−')}°`;
}

/** Radar (Bright Sky, format=plain): Regenrate in mm/h in der Mitte für die nächsten 60 Minuten. */
function radarSeries(radar, now = new Date()) {
  const frames = radar.radar || [];
  const y = Math.round(radar.latlon_position.y);
  const x = Math.round(radar.latlon_position.x);
  let latest = 0;
  frames.forEach((f, i) => {
    if (new Date(f.timestamp) <= now) latest = i;
  });
  return frames.slice(latest, latest + 13).map((f) => {
    const g = f.precipitation_5;
    let sum = 0;
    let n = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const v = g[y + dy] && g[y + dy][x + dx];
        if (typeof v === 'number') {
          sum += v;
          n++;
        }
      }
    return { time: new Date(f.timestamp), rate: n ? (sum / n / 100) * 12 : 0 };
  });
}

/** Ein kurzer Satz zum Regen der nächsten Stunde. */
function rainText(series) {
  if (!series.length) return 'Radar nicht verfügbar';
  const wet = (s) => s.rate >= RAIN;
  if (!series.some(wet)) return 'Nächste Stunde trocken';
  if (wet(series[0])) {
    const dry = series.find((s) => !wet(s));
    return dry ? `Regen, trocken ab ${clock(dry.time)}` : 'Regen hält an';
  }
  return `Regen ab ${clock(series.find(wet).time)}`;
}

/** Alles, was das Widget anzeigt, aus den drei Antworten. */
function summarize(current, forecast, radar, now = new Date()) {
  const w = (current && current.weather) || {};
  const cond = CONDITION[w.icon] || ['', 'cloud.fill'];
  const d = forecast && forecast.daily;
  return {
    temp: w.temperature,
    condition: cond[0],
    symbol: cond[1],
    hi: d ? d.temperature_2m_max[0] : null,
    lo: d ? d.temperature_2m_min[0] : null,
    rain: radar ? rainText(radarSeries(radar, now)) : 'Radar nicht verfügbar',
    rainNow: radar ? radarSeries(radar, now).some((s) => s.rate >= RAIN) : false,
  };
}

if (typeof module !== 'undefined') module.exports = { summarize, radarSeries, rainText, deg };

// ---------- Scriptable ----------
if (typeof config !== 'undefined') {
  await main();
}

async function load(url) {
  const r = new Request(url);
  r.timeoutInterval = 15;
  return r.loadJSON();
}

async function main() {
  const fm = FileManager.local();
  const store = fm.joinPath(fm.documentsDirectory(), 'wetter2000-widget.json');
  let data;
  let offline = false;
  try {
    const [current, forecast, radar] = await Promise.all([
      load(`https://api.brightsky.dev/current_weather?lat=${LAT}&lon=${LON}&tz=Europe/Berlin`),
      load(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&models=ecmwf_ifs&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=Europe%2FBerlin`).catch(() => null),
      load(`https://api.brightsky.dev/radar?lat=${LAT}&lon=${LON}&distance=3000&format=plain`).catch(() => null),
    ]);
    data = { ...summarize(current, forecast, radar), at: Date.now() };
    fm.writeString(store, JSON.stringify(data));
  } catch (e) {
    if (!fm.fileExists(store)) throw e;
    data = JSON.parse(fm.readString(store));
    offline = true;
  }

  const blue = new Color('#0F2D4A');
  const fg = new Color('#F3F6F8');
  const muted = new Color('#A9BCCD');
  const rainBlue = new Color('#6EA8FF');
  const family = config.widgetFamily || 'small';

  const wdg = new ListWidget();
  wdg.backgroundColor = blue;
  wdg.url = APP_URL;
  wdg.setPadding(12, 14, 12, 14);
  // Nach 15 Minuten neu laden (iOS entscheidet, wann genau).
  wdg.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

  const head = wdg.addStack();
  head.centerAlignContent();
  const brand = head.addText('Wetter2000');
  brand.font = Font.semiboldSystemFont(11);
  brand.textColor = new Color('#7FD0DC');
  head.addSpacer();
  const sym = head.addImage(SFSymbol.named(data.symbol).image);
  sym.imageSize = new Size(20, 20);
  sym.tintColor = fg;

  wdg.addSpacer(4);
  const t = wdg.addText(deg(data.temp));
  t.font = Font.lightSystemFont(family === 'small' ? 40 : 44);
  t.textColor = fg;
  t.minimumScaleFactor = 0.6;

  const c = wdg.addText(`${data.condition}${data.hi != null ? ` · H ${deg(data.hi)} T ${deg(data.lo)}` : ''}`);
  c.font = Font.systemFont(12);
  c.textColor = muted;
  c.lineLimit = 1;
  c.minimumScaleFactor = 0.7;

  wdg.addSpacer();
  const r = wdg.addText(data.rain);
  r.font = Font.semiboldSystemFont(12);
  r.textColor = data.rainNow ? rainBlue : fg;
  r.lineLimit = 2;

  const stamp = wdg.addText(`${offline ? 'Offline · ' : ''}Stand ${clock(new Date(data.at))}`);
  stamp.font = Font.systemFont(9);
  stamp.textColor = muted;

  if (config.runsInWidget) Script.setWidget(wdg);
  else await wdg.presentSmall();
  Script.complete();
}
