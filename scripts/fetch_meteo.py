#!/usr/bin/env python3
"""Meteo prevista para volar en VFR, en una malla sobre España, Portugal y Francia, hora a hora (48 h).

La usa la capa «Meteo» del mapa, que colorea cada celda según lo bueno que está para volar en VFR.
Fuente: Open-Meteo (CC BY 4.0), varias celdas por petición. La malla es la misma que la del techo de
las térmicas (fetch_techos.py).

Salida: app/data/meteo.json
  {"t0": <época UTC de la primera hora>, "step": 3600, "n": <horas>,
   "cells": [[lat, lon, tamaño°, b[], v[], g[], w[], c[]], ...]}
  por hora:
    b  techo estimado en cientos de pies sobre el terreno: el nivel de presión más bajo (1000, 950, 900, 850 o 700 hPa)
       con 5/8 o más de nubes; 99 = sin nubes por debajo de unos 3000 m; 0 = niebla
    v  visibilidad en hectómetros (100 m), hasta 200 = 20 km o más; -1 = sin dato
    g  rachas de viento a 10 m en nudos
    w  código de tiempo WMO (45/48 niebla, 51-67 llovizna/lluvia, 71-77 nieve, 80-82 chubascos, 95-99 tormenta)
    c  viento medio a 10 m en nudos
Con la misma petición rehace también app/data/techos.json (techo de las térmicas, ver fetch_techos.py).
Si el fichero publicado tiene menos de unas 3 horas, no se vuelve a pedir (ver pages.yml).
"""
import json, os, sys, time, urllib.request, urllib.parse
from datetime import datetime, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fetch_techos import grid, tops   # la misma malla; de paso se rehace el techo de las térmicas (una sola petición)

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'app', 'data', 'meteo.json')
CHUNK = 100
HORAS = 48
# nubes por niveles de presión (altura típica sobre el nivel del mar): para estimar el techo
NIVELES = [(1000, 110), (950, 540), (900, 990), (850, 1460), (700, 3010)]
VARS = ('temperature_2m,dew_point_2m,visibility,wind_speed_10m,wind_gusts_10m,weather_code,boundary_layer_height,shortwave_radiation,'
        + ','.join(f'cloud_cover_{p}hPa' for p, _ in NIVELES))
OUT_TECHOS = os.path.join(ROOT, 'app', 'data', 'techos.json')


def fetch(chunk):
    q = urllib.parse.urlencode({
        'latitude': ','.join(str(c[0]) for c in chunk), 'longitude': ','.join(str(c[1]) for c in chunk),
        'hourly': VARS, 'wind_speed_unit': 'kn',
        'timezone': 'GMT', 'timeformat': 'unixtime', 'forecast_days': 3})
    url = 'https://api.open-meteo.com/v1/forecast?' + q
    for k in range(5):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'pista-libre'}), timeout=90) as r:
                d = json.load(r)
            return d if isinstance(d, list) else [d]
        except Exception as e:
            print('  reintento', k + 1, e, file=sys.stderr)
            time.sleep(10 * (k + 1))
    raise RuntimeError('Open-Meteo no responde')


def serie(h, k, i, defecto=None):
    v = (h.get(k) or [])
    return v[i] if i < len(v) and v[i] is not None else defecto


def main():
    cells = grid()
    print('celdas', len(cells))
    ahora = int(datetime.now(timezone.utc).timestamp()) // 3600 * 3600
    out, t0 = [], None
    tech, tt0 = [], None
    for i in range(0, len(cells), CHUNK):
        chunk = cells[i:i + CHUNK]
        for c, d in zip(chunk, fetch(chunk)):
            h = d['hourly']
            # techo de las térmicas: 48 h desde las 00 UTC de hoy (como fetch_techos.py)
            tt0 = tt0 or h['time'][0]
            tech.append([c[0], c[1], c[2], round(d.get('elevation') or 0), tops({k: v[:48] for k, v in h.items()})])
            idx = [j for j, t in enumerate(h['time']) if t >= ahora][:HORAS]
            t0 = t0 or h['time'][idx[0]]
            elev = d.get('elevation') or 0
            b, v, g, w, cp = [], [], [], [], []
            for j in idx:
                code = serie(h, 'weather_code', j, 0)
                # techo: el nivel más bajo (por encima del terreno) con 5/8 o más de nubes; la base se toma a medio
                # camino entre ese nivel y el de debajo (o el suelo)
                techo, abajo = 99, elev
                if code in (45, 48):
                    techo = 0
                else:
                    for p, alt in NIVELES:
                        if alt < elev + 60: continue
                        if serie(h, f'cloud_cover_{p}hPa', j, 0) >= 60:
                            techo = min(98, int(max(0, (abajo + alt) / 2 - elev) * 3.28084 / 100)); break
                        abajo = alt
                b.append(techo)
                vis = serie(h, 'visibility', j)
                v.append(-1 if vis is None else min(200, int(vis / 100)))
                g.append(int(round(serie(h, 'wind_gusts_10m', j, 0))))
                w.append(int(code))
                cp.append(int(round(serie(h, 'wind_speed_10m', j, 0))))
            out.append([c[0], c[1], c[2], b, v, g, w, cp])
        time.sleep(15)   # Open-Meteo gratis: como mucho 600 llamadas por minuto (cada celda cuenta ~1,3)
    json.dump({'generado': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'fuente': 'Open-Meteo (CC BY 4.0)',
               'v': 2, 't0': t0, 'step': 3600, 'n': HORAS, 'cells': out}, open(OUT, 'w'), separators=(',', ':'))
    print('meteo.json', len(out), 'celdas,', os.path.getsize(OUT) // 1024, 'KB')
    json.dump({'generado': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'fuente': 'Open-Meteo (CC BY 4.0)',
               't0': tt0, 'step': 3600, 'n': 48, 'cells': tech}, open(OUT_TECHOS, 'w'), separators=(',', ':'))
    print('techos.json', len(tech), 'celdas,', os.path.getsize(OUT_TECHOS) // 1024, 'KB')


if __name__ == '__main__':
    main()
