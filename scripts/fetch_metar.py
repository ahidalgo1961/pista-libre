"""Descarga los METAR y TAF de las estaciones de España, Portugal y Francia (aviationweather.gov, emitidos por AEMET, IPMA y Météo-France)
y los guarda en app/data/metar.json. Lo ejecuta GitHub Actions cada 30 minutos.
Uso: python3 scripts/fetch_metar.py"""
import json, os, urllib.request, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
data = json.load(open(os.path.join(ROOT, 'app', 'data', 'aerodromos.json'), encoding='utf-8'))['aerodromos']
if os.path.exists(os.path.join(ROOT, 'app', 'data', 'aerodromos_fr.json')):
    data += json.load(open(os.path.join(ROOT, 'app', 'data', 'aerodromos_fr.json'), encoding='utf-8'))['aerodromos']
ids = sorted({a['icao'] for a in data if a.get('icao', '')[:2] in ('LE', 'GC', 'GE', 'LP', 'LF')})
out = []
for i in range(0, len(ids), 120):
    url = 'https://aviationweather.gov/api/data/metar?format=json&taf=true&ids=' + ','.join(ids[i:i + 120])
    req = urllib.request.Request(url, headers={'User-Agent': 'pista-libre/1.0'})
    for m in json.load(urllib.request.urlopen(req, timeout=60)):
        out.append({k: v for k, v in {
            'id': m['icaoId'], 'n': m.get('name', ''), 'lat': m.get('lat'), 'lon': m.get('lon'),
            't': m.get('obsTime'), 'wdir': m.get('wdir'), 'wspd': m.get('wspd'), 'wgst': m.get('wgst'),
            'temp': m.get('temp'), 'q': m.get('altim'), 'cat': m.get('fltCat'),
            'metar': m.get('rawOb'), 'taf': m.get('rawTaf')}.items() if v not in (None, '')})
json.dump({'generado': datetime.datetime.now(datetime.timezone.utc).isoformat(timespec='minutes'),
           'fuente': 'METAR/TAF de AEMET, IPMA y Météo-France vía aviationweather.gov (NOAA)', 'estaciones': out},
          open(os.path.join(ROOT, 'app', 'data', 'metar.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'estaciones')
