# Wetter2000

Föhnomenal genial. Wetter für München. – React + TypeScript + Vite, gehostet auf GitHub Pages.

## Aufbau

Auf dem Handy eine Spalte, ab 900 px zwei Spalten (links Jetzt, Stunden, Radar; rechts 15 Tage und Tage). Drei Ebenen: Auf einen Blick steht die Antwort, Antippen zeigt die Begründung, ganz unten liegen die Details.

- **Satz für heute (ganz oben):** fasst die nächsten 24 Stunden zusammen: wann Regen/Schnee kommt oder aufhört, Nachtfrost, Böen ab 50 km/h.
- **Markenleiste:** schmale blaue Leiste mit Logo, „Wetter2000“ (Hauptüberschrift), Slogan und Aktualisieren (↻, lädt alles frisch).
- **Jetzt:** Temperatur der DWD-Station München-Stadt (Bright Sky) mit Tendenzpfeil der letzten Stunde (↑/↓ ab ±0,5 °C, sonst →; Antippen zeigt die Änderung), Wettersymbol, Wetter, Hoch/Tief. Darunter „Komme ich trocken an?“ sowie GroWeLa und „Mehr zu jetzt“ nebeneinander; ihre Inhalte klappen unterhalb auf.
- **Komme ich trocken an?:** Arbeitsort (U Schwanthalerhöhe, U Westfriedhof oder U Universität), Hin oder Heim, Richtung des Zuhauses per Kompass, Fahrzeit 10/20/30/40 min (20 km/h, direkte Linie). Prüft die Fahrt mit Radar + Nowcast entlang der Strecke, zeigt Gegen-/Rücken-/Seitenwind mit Böen und grober Zeitwirkung und schlägt sonst die trockenste Abfahrt vor; nach dem Nowcast mit ICON-D2-15-Minuten-Werten. Es wird nichts gespeichert; jeder Aufruf beginnt mit der Auswahl.
- **GroWeLa:** erklärt die Großwetterlage und das Warum (Herkunft der Luft, auf- oder absinkende Luft, Drucktendenz, Wind, Föhn-Mechanismus; Anströmrichtung, zyklonal/antizyklonal, Lage von Hoch und Tief, Bedeutung für München, Trend 3 Tage) aus dem ECMWF-Luftdruck.
- **Nächste 24 Stunden:** seitlich wischbare Leiste mit Symbol, Temperatur und Regenwahrscheinlichkeit (Median der 7 Modelle), Trennung bei Mitternacht. Die erste Karte „Jetzt“ nutzt Messwert und Radar-Nowcast. Antippen zeigt Details inkl. Regenmenge; per Tastatur ein Tab-Stopp, innen Pfeiltasten.
- **Regenradar:** DWD-Radarkomposit (1 km, zwischen den Messpunkten weich interpoliert, unter 0,3 mm/h ausgeblendet, 5 min) der letzten Stunde plus DWD-Nowcast für 60 Minuten, mit Überblendung. Übersicht ±15 km breit und ±12 km hoch; darunter ein Satz und ein Streifen mit 12 Fünf-Minuten-Werten. „Mein Standort“ zeigt die eigene Position und bezieht Satz und Streifen darauf (nur für diesen Besuch, nichts gespeichert). Antippen öffnet ±40 km, zoombar bis ±6 km (Zwei-Finger-Zoom, Ziehen, Doppeltipp, Mausrad, +/−).
- **Grundkarte:** eigene Vektorkarte ohne Kartenkacheln (Stadtgrenze, Stadtteile, Hauptstraßen, Autobahnen, Isar, Seen, Orte, Entfernungsringe); wird als eigenes Paket erst mit dem Radar geladen.
- **15 Tage:** ab heute, ECMWF-Ensemble (51 Läufe), nach Dieter Rams reduziert: Höchstwert (rot, gefüllt) und Tiefstwert (blau, offen) als Median mit Zahl am Punkt, Bewölkungsband in 3-Stunden-Abschnitten (gelb sonnig bis dunkelgrau bedeckt, nachts dunkelblau bis grau), Regenmenge als Säule mit mm-Angabe, darunter Regenwahrscheinlichkeit in %; ein Satz fasst den Trend zusammen, „Stand“ zeigt das Alter der Daten. Der letzte, abgeschnittene Ensemble-Tag entfällt, meist sind es 14 Tage. Antippen öffnet den Tag unten.
- **Tage:** 15 Tage als Liste, zuerst 7, darunter „weitere Tage“; „Was bedeuten die Punkte?“ erklärt die Treffsicherheit direkt dort. Regen-Spalte: Wahrscheinlichkeit und Menge der Modelle für heute bis übermorgen, danach solange es reicht ICON-EU-EPS, dann ECMWF-Menge. Antippen zeigt den stündlichen Verlauf von Temperatur und Regen; liegt der Tageswert der Zeile deutlich über oder unter der Kurve (späte Tage, 6-stündliche Modellwerte), ist er gestrichelt markiert. Treffsicherheit: heute bis übermorgen 7 Modelle ≤ 7 km; danach ICON-EU-EPS (40 Läufe) mit Regenwahrscheinlichkeit; ab dann ECMWF-Hauptlauf (IFS) gegen ECMWF AIFS (KI-Modell, 2 Modelle). „Details“ für Power-User: Luftdruckkarte Europa um 12 Uhr (Isobaren, Hochs/Tiefs), Böen, Sonne, Modellspannen, Einzelmodelle, Ensemble.
- **Föhn:** Kennzeichen an Tagen, an denen laut ECMWF Föhn wahrscheinlich ist (Druck Bozen − München ≥ 4 hPa, Höhenwind S–SW, Luftfeuchte < 55 %).

Open-Meteo-Antworten werden 15 Minuten im Browser zwischengespeichert (pro Tab), abgewiesene Anfragen (4xx, z. B. Tageslimit) nicht wiederholt. Ganz oben nach unten ziehen lädt neu. Ein Service Worker (`public/sw.js`) lässt die App sofort starten und ohne Netz mit den zuletzt geladenen Daten laufen (Hinweis mit deren Uhrzeit). Tippflächen mindestens 44 px. Zahlen einheitlich mit echtem Minus (−), nie „−0“.

Parameter (Toleranz, Schwellen, Modellliste) stehen in [`src/lib/config.ts`](src/lib/config.ts).

## Widget

- **iOS:** `public/widget/Wetter2000.js`, ein Skript für die App „Scriptable“ (veröffentlicht unter `…/wetter2000/widget/Wetter2000.js`). Zeigt Temperatur der DWD-Station mit Wetter, Hoch/Tief (ECMWF) und den Regen der nächsten Stunde (DWD-Radar, Bright Sky); ohne Netz die letzte Antwort.
- **Android:** `android/`, kleine App mit Widget (Kotlin, ohne Zusatzbibliotheken, Android 8+). Der Workflow „Android widget“ baut die APK und legt sie als Release `widget-latest` ab. Signiert mit einem Debug-Schlüssel, der bei jedem Bau neu entsteht: Für ein Update die alte Version vorher deinstallieren (ein fester Schlüssel als GitHub-Secret würde das beheben).

## Marke

- **Logo:** Münchner Skyline (Frauenkirche, Olympiaturm) mit dezenter Zugspitze im Wettersteingebirge, auf Tiefblau. Quelle: `scripts/brand/logo.cjs` (`node scripts/brand/logo.cjs <ordner>` erzeugt `icon.svg`), App-Icons per `node scripts/brand/app-icons.cjs <ordner> public` (benötigt Playwright).
- **Farben:** Tiefblau `#0F2D4A` (Marke), Isar `#1C7C8C` (Akzent; als Text auf hellem Grund `#1A7887` für 4,5:1 Kontrast), Föhn `#F2B33D` (Signal); Blau `#2364D2` bleibt Regen vorbehalten.
- **Schrift:** Inter Tight / Inter, IBM Plex Mono für Messwerte.
- **Claim:** „Föhnomenal genial.“

## Icons

Eigene flache, farbige SVG-Icons (`src/components/Icon.tsx`): gelbe Sonne, graue Wolken, blauer Regen.

## Luftdruckkarte

`public/pressure.json` wird im Veröffentlichungs-Workflow alle 6 Stunden von [`scripts/build-pressure.py`](scripts/build-pressure.py) erzeugt: ECMWF-Luftdruck auf Meereshöhe (Open-Meteo) im 2,5°-Raster über Europa, je Tag um 12 Uhr. Isobaren (5 hPa) und Hochs/Tiefs berechnet die App. Ländergrenzen: Natural Earth 1:50m (gemeinfrei), `src/data/europe.json`. Wetterfronten werden nicht dargestellt.

## Trenddaten

`public/trend.json` erzeugt [`scripts/build-trend.py`](scripts/build-trend.py) im Veröffentlichungs-Workflow aus dem ECMWF-Ensemble (geplant alle 6 Stunden über zwei versetzte Zeitpläne, weil GitHub geplante Läufe oft ausfallen lässt) (Open-Meteo Ensemble-API, `ecmwf_ifs025`). Schlägt der Abruf fehl, bleibt die zuletzt veröffentlichte Datei erhalten.

## Kartendaten

`src/data/basemap.json` wird von [`scripts/build-basemap.py`](scripts/build-basemap.py) aus OpenStreetMap (Overpass-API) erzeugt und vereinfacht.
Neu erzeugen: GitHub → Actions → **Update basemap** → *Run workflow*. Der Workflow legt die Datei auf dem Branch `basemap-data` ab; von dort wird sie nach `main` übernommen (oder lokal `python3 scripts/build-basemap.py`).
Daten © OpenStreetMap-Mitwirkende, ODbL.

## Datenquellen

- [Open-Meteo](https://open-meteo.com/) – Forecast- und Ensemble-API (CC BY 4.0)
- [Bright Sky](https://brightsky.dev/) – DWD-Messwerte und Radar
- [OpenStreetMap](https://www.openstreetmap.org/copyright) – Grundkarte (ODbL)

## Entwicklung

```bash
npm install
npm run dev      # lokal starten
npm test         # Tests
npm run build    # Produktions-Build nach dist/
```

Jeder Push auf `main` baut die App per GitHub Actions und veröffentlicht sie auf GitHub Pages.
