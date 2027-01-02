#!/usr/bin/env python3
"""Techo de las térmicas (capa convectiva) en una malla sobre España, hora a hora, hoy y mañana.

Lo usa la capa «Altitud segura» del mapa: por encima del techo de las térmicas es raro encontrar
buitres. Fuente: Open-Meteo (CC BY 4.0), varias celdas por petición.

Salida: app/data/techos.json
  {"t0": <época UTC de la primera hora>, "step": 3600, "n": <horas>,
   "cells": [[lat, lon, tamaño°, elevación m, [techo m sobre el terreno por hora, 0 = sin térmicas]], ...]}
Si el fichero publicado tiene menos de MAX_AGE horas, no se vuelve a pedir (ver pages.yml).
"""
import json, os, sys, time, urllib.request, urllib.parse
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'app', 'data', 'techos.json')
CHUNK = 100

def load_land():
    polys = []
    for n in ('provincias.json', 'provincias_fr.json'):      # España y Portugal; Francia en fichero aparte
        d = json.load(open(os.path.join(ROOT, 'app', 'data', n), encoding='utf-8'))
        polys += [p for f in d['features'] for p in f['geometry']['coordinates']]
    boxes = [(min(x for x, _ in p[0]), min(y for _, y in p[0]), max(x for x, _ in p[0]), max(y for _, y in p[0])) for p in polys]
    return polys, boxes

def inside(x, y, ring):
    c = False
    for i in range(len(ring)):
        x1, y1 = ring[i]; x2, y2 = ring[i-1]
        if (y1 > y) != (y2 > y) and x < (x2-x1)*(y-y1)/(y2-y1) + x1:
            c = not c
    return c

def on_land(x, y, polys, boxes):
    for p, (a, b, c, d) in zip(polys, boxes):
        if a <= x <= c and b <= y <= d and inside(x, y, p[0]):
            return True
    return False

def grid():
    polys, boxes = load_land()
    cells = []
    # península, Baleares, Ceuta, Melilla, Francia y Córcega a 0,5°; Canarias a 0,25° (islas pequeñas)
    for (lo0, lo1, la0, la1, s) in [(-9.5, 10.0, 35.0, 51.5, 0.5), (-18.5, -13.25, 27.5, 29.5, 0.25)]:
        la = la0
        while la < la1:
            lo = lo0
            while lo < lo1:
                cx, cy = lo + s / 2, la + s / 2
                probe = [(cx, cy)] + [(lo + s * i / 4, la + s * j / 4) for i in range(5) for j in range(5)]
                if any(on_land(x, y, polys, boxes) for x, y in probe):
                    cells.append((round(cy, 3), round(cx, 3), s))
                lo += s
            la += s
    return cells

def tops(h):
    out = []
    for i in range(len(h['time'])):
        sun = (h.get('shortwave_radiation') or [0])[i] or 0
        blh = (h.get('boundary_layer_height') or [None] * (i + 1))[i]
        t = h['temperature_2m'][i] or 0
        td = (h.get('dew_point_2m') or [t] * (i + 1))[i]
        raw = blh if blh is not None else max(0, 125 * (t - (td if td is not None else t)))
        on = (sun >= 200 and raw >= 400) or (sun >= 80 and raw >= 200)
        out.append(int(round(raw / 10.0)) * 10 if on else 0)
    return out

def fetch(chunk):
    q = urllib.parse.urlencode({
        'latitude': ','.join(str(c[0]) for c in chunk), 'longitude': ','.join(str(c[1]) for c in chunk),
        'hourly': 'temperature_2m,dew_point_2m,boundary_layer_height,shortwave_radiation',
        'timezone': 'GMT', 'timeformat': 'unixtime', 'forecast_days': 2})
    url = 'https://api.open-meteo.com/v1/forecast?' + q
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'pista-libre'}), timeout=60) as r:
                d = json.load(r)
            return d if isinstance(d, list) else [d]
        except Exception as e:
            print('  reintento', k + 1, e, file=sys.stderr)
            time.sleep(5 * (k + 1))
    raise RuntimeError('Open-Meteo no responde')

def main():
    cells = grid()
    print('celdas', len(cells))
    out, t0, n = [], None, None
    for i in range(0, len(cells), CHUNK):
        chunk = cells[i:i + CHUNK]
        for c, d in zip(chunk, fetch(chunk)):
            h = d['hourly']
            t0 = t0 or h['time'][0]; n = n or len(h['time'])
            out.append([c[0], c[1], c[2], round(d.get('elevation') or 0), tops(h)])
        time.sleep(1)
    json.dump({'generado': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'fuente': 'Open-Meteo (CC BY 4.0)',
               't0': t0, 'step': 3600, 'n': n, 'cells': out}, open(OUT, 'w'), separators=(',', ':'))
    print('techos.json', len(out), 'celdas,', os.path.getsize(OUT) // 1024, 'KB')

if __name__ == '__main__':
    main()
