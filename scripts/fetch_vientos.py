#!/usr/bin/env python3
"""Viento previsto a varias alturas, en una rejilla regular de 1° sobre España, Portugal, Francia y Canarias (48 h).

Lo usa la capa «Viento» del mapa (app/vientocapa.js): un fondo de color por intensidad y líneas que se mueven con el viento.
Fuente: Open-Meteo (CC BY 4.0). La rejilla incluye el mar (las líneas tienen que cruzar la costa sin cortarse).

Por qué 1° y cada 6 horas (decidido por Agustín el 28/12/2026, #33): la API gratuita admite 10.000 llamadas al día y la
meteo VFR (fetch_meteo.py) ya gasta unas 6.800. Esta rejilla son 406 puntos × 1 llamada (con 10 variables o menos)
× 4 veces al día = unas 1.600. A 0,5° no cabía (medido en la fase 0: pruebas/maqueta_vientos/).
Desde el 29/12/2026 son 15 variables (cada llamada cuenta como 1,5): unas 2.400 al día, y 9.200 con la meteo VFR.

Altitudes (29/12/2026, encargo de Agustín: más alturas por abajo): el modelo da el viento por niveles de presión, y su altitud
sube y baja con la presión (con 1.030 hPa, el nivel de 975 está a 1.480 ft y no a 1.000). Aquí se interpola a altitudes de
verdad, en pies sobre el mar, con la presión al nivel del mar de cada punto y cada hora.

Salida: un fichero por altura, para que el teléfono baje solo la que mira: app/data/vientos/{10m,a1000…a10000}.json, y
{925,850,700}.json (los niveles de presión tal cual) para las versiones anteriores a la 2.94, que aún los piden.
  {"generado": "...Z", "fuente": "...", "nivel": "850", "t0": <época UTC del primer dato>, "paso": 10800, "n": <datos>,
   "rej": [[lat0, lon0, paso°, nx, ny], ...],            # rejillas regulares; los puntos, fila a fila de sur a norte
   "uv": [[u0, v0, u1, v1, ...], ...]}                   # por dato: viento hacia el este (u) y hacia el norte (v), nudos enteros
Un dato cada 3 horas: la app interpola entre dos (medido: 1 a 2 nudos de diferencia con el dato horario).
"""
import json, math, os, sys, time, urllib.request, urllib.parse
from datetime import datetime, timezone

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'app', 'data', 'vientos')
# (lat0, lon0, paso, nx, ny): península, Baleares, Francia y Córcega; y Canarias
REJ = [(35.0, -10.0, 1.0, 21, 18), (27.0, -19.0, 1.0, 7, 4)]
HPA = [1000, 950, 925, 900, 850, 700]
VARS = ','.join(f'wind_speed_{v},wind_direction_{v}' for v in ['10m'] + [f'{p}hPa' for p in HPA]) + ',pressure_msl'
VIEJOS = [925, 850, 700]
ALTS = [1000, 1500, 2000, 2500, 3000, 4000, 5000, 10000]   # pies sobre el mar; los mismos que ORDEN en app/vientocapa.js
PASO_H = 3
CHUNK = 100


def puntos():
    return [(round(la0 + j * s, 3), round(lo0 + i * s, 3)) for la0, lo0, s, nx, ny in REJ for j in range(ny) for i in range(nx)]


def fetch(chunk):
    q = urllib.parse.urlencode({
        'latitude': ','.join(str(p[0]) for p in chunk), 'longitude': ','.join(str(p[1]) for p in chunk),
        'hourly': VARS, 'wind_speed_unit': 'kn', 'timezone': 'GMT', 'timeformat': 'unixtime', 'forecast_hours': 48})
    url = 'https://api.open-meteo.com/v1/forecast?' + q
    for k in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'pista-libre'}), timeout=90) as r:
                d = json.load(r)
            d = d if isinstance(d, list) else [d]
            if len(d) != len(chunk):
                raise RuntimeError(f'Open-Meteo ha devuelto {len(d)} puntos de {len(chunk)}')
            return d
        except Exception as e:
            print('  reintento', k + 1, e, file=sys.stderr)
            time.sleep(10 * (k + 1))
    raise RuntimeError('Open-Meteo no responde')


def altitud(p, msl):
    """Pies sobre el mar a los que está el nivel de p hPa, en atmósfera estándar corregida con la presión al nivel del mar."""
    return 145366.45 * (1 - (p / msl) ** 0.190284)


def comp(h, v, j):
    """Viento (u, v) en nudos; None si falta. La dirección es DE donde viene: el aire va hacia el lado contrario."""
    s, a = h[f'wind_speed_{v}'][j], h[f'wind_direction_{v}'][j]
    if s is None or a is None:
        return None
    r = math.radians(a)
    return -s * math.sin(r), -s * math.cos(r)


def a_altitud(h, ft, j):
    """Viento a una altitud: entre los dos niveles que la rodean. Fuera de ellos, el del más cercano: no se extrapola."""
    msl = h['pressure_msl'][j]
    if msl is None:
        return None
    N = []
    for p in HPA:
        w = comp(h, f'{p}hPa', j)
        if w is None:
            return None
        N.append((altitud(p, msl), w))
    if ft <= N[0][0]:
        return N[0][1]
    for (z0, a), (z1, c) in zip(N, N[1:]):
        if ft <= z1:
            f = (ft - z0) / (z1 - z0)
            return a[0] + (c[0] - a[0]) * f, a[1] + (c[1] - a[1]) * f
    return N[-1][1]


def main():
    P = puntos()
    print('puntos', len(P))
    res = []
    for i in range(0, len(P), CHUNK):
        res += fetch(P[i:i + CHUNK])
        if i + CHUNK < len(P):
            time.sleep(18)   # como mucho 600 llamadas por minuto, y cada punto cuenta como 1,5
    tiempos = res[0]['hourly']['time']
    idx = list(range(0, len(tiempos), PASO_H))
    os.makedirs(OUT, exist_ok=True)
    gen = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
    que = {'10m': lambda h, j: comp(h, '10m', j)}
    que.update({str(p): (lambda h, j, p=p: comp(h, f'{p}hPa', j)) for p in VIEJOS})
    que.update({f'a{a}': (lambda h, j, a=a: a_altitud(h, a, j)) for a in ALTS})
    listos = {}
    for nombre, f in que.items():
        uv, huecos = [], 0
        for j in idx:
            fila = []
            for d in res:
                w = f(d['hourly'], j)
                if w is None:
                    # sin dato: se deja en calma, pero se cuenta; si faltan muchos, no se publica nada
                    huecos += 1; w = (0, 0)
                fila += [round(w[0]), round(w[1])]
            uv.append(fila)
        if huecos > 0.02 * len(idx) * len(res):
            raise RuntimeError(f'{nombre}: faltan {huecos} datos de {len(idx) * len(res)}')
        listos[nombre] = {'generado': gen, 'fuente': 'Open-Meteo (CC BY 4.0)', 'nivel': nombre, 't0': tiempos[0],
                          'paso': PASO_H * 3600, 'n': len(idx), 'rej': [list(r) for r in REJ], 'uv': uv}
        print(f'{nombre}.json', '· huecos', huecos)
    for nombre, d in listos.items():
        json.dump(d, open(os.path.join(OUT, f'{nombre}.json'), 'w'), separators=(',', ':'))


if __name__ == '__main__':
    main()
