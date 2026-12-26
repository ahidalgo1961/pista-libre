"""Descarga la lista de cámaras de tráfico de la DGT (Punto de Acceso Nacional, DATEX II v3.7, licencia CC BY) y la guarda en
app/data/camaras.json: dónde está cada una, su carretera y la dirección de su foto. Las fotos no se copian: la app las pide a la DGT.
No incluye Cataluña ni el País Vasco (tienen su propio tráfico). Lo ejecuta GitHub Actions una vez al día.
Uso: python3 scripts/fetch_camaras.py [fichero.xml]"""
import datetime, json, os, re, sys, urllib.request
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = 'https://nap.dgt.es/datex2/v3/dgt/DevicePublication/camaras_datex2_v37.xml'
BASE = 'https://etraffic.dgt.es/camarasEtraffic/'
MINIMO = 800      # la lista trae unas 1.980: si salen muchas menos, ha cambiado el formato y es mejor quedarse con la anterior


def nombre(e):    # sin el prefijo del espacio de nombres, que cambia de una versión a otra
    return e.tag.rsplit('}', 1)[-1].lstrip('_') if isinstance(e.tag, str) else ''


def texto(dev, *claves):
    """El primer valor que haya, por orden de preferencia. En DATEX los textos van a veces dentro de <values><value>"""
    for c in claves:
        for e in dev.iter():
            if nombre(e) == c:
                t = ' '.join(' '.join(e.itertext()).split())
                if t:
                    return t
    return ''


def lee(xml):
    raiz, out, malas = ET.fromstring(xml), {}, 0
    for dev in (e for e in raiz.iter() if nombre(e) == 'device'):
        url = texto(dev, 'deviceUrl', 'stillImageUrl', 'urlLinkAddress')
        try:
            lat, lon = round(float(texto(dev, 'latitude')), 5), round(float(texto(dev, 'longitude')), 5)
        except ValueError:
            malas += 1
            continue
        # solo fotos de la DGT y por https, y dentro de España
        if not re.match(r'https://[a-z0-9.-]*\bdgt\.es/[^\s"\'<>]+$', url) or not (27 < lat < 44.5 and -19 < lon < 5):
            malas += 1
            continue
        km = texto(dev, 'kilometerPoint')
        try:
            km = round(float(km.replace(',', '.')), 1)
        except ValueError:
            km = None
        m = re.match(re.escape(BASE) + r'(\w+)\.jpg$', url)
        c = [m.group(1) if m else url, lat, lon, texto(dev, 'roadName', 'roadNumber'), km, texto(dev, 'roadDestination')]
        out[c[0]] = c
    return list(out.values()), malas


def main():
    if len(sys.argv) > 1:
        xml = open(sys.argv[1], 'rb').read()
    else:
        xml = urllib.request.urlopen(urllib.request.Request(URL, headers={'User-Agent': 'pista-libre/1.0'}), timeout=120).read()
    cams, malas = lee(xml)
    con = sum(1 for c in cams if c[3])
    print(f'{len(cams)} cámaras, {con} con carretera, {malas} descartadas')
    if len(cams) < MINIMO:
        sys.exit(f'Solo salen {len(cams)} cámaras (se esperan más de {MINIMO}): habrá cambiado el formato de la DGT. No se toca la lista anterior.')
    json.dump({'generado': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), 'fuente': 'DGT, Punto de Acceso Nacional (CC BY)',
               'base': BASE, 'campos': ['id o dirección', 'lat', 'lon', 'carretera', 'km', 'sentido'], 'c': cams},
              open(os.path.join(ROOT, 'app', 'data', 'camaras.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))


if __name__ == '__main__':
    main()
