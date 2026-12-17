"""
Builds src/data/lombardia.json: cinemas in Lombardy from Overture Maps places (open data, CDLA/ODbL),
filtered to real screening venues, deduplicated, and without the Brescia cinemas already in theaters.ts.

  python3 -m pip install pyarrow && python3 scripts/lombardia.py
"""
import json, math, re, sys, unicodedata
import pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.compute as pc

RELEASE = '2026-12-16.0'
LOM = {'IT-25', '25', 'IT-MI', 'IT-BG', 'IT-BS', 'IT-MN', 'IT-CO', 'IT-VA', 'IT-LC', 'IT-SO', 'IT-PV', 'IT-CR', 'IT-LO', 'IT-MB'}
# looks like a place that shows films
KW = re.compile(r'\b(cinema|cine|multisala|multiplex|uci|the space|arcadia|notorious|anteo|cineplex|cinelandia|cinestar|arena|sala della comunit|cineteatro|politeama|odeon|ariston|starplex|cinecity|movie planet|spazio oberdan|cinemateatro|teatro)', re.I)
# real cinemas whose names don't say so
RESCUE = {'Arcobaleno Film Center', 'Spazio Gloria', 'Nuovo', 'Filmstudio 90', 'Multisale Garden-iride'}
# production companies, shops, festivals, clubs…
BAD = re.compile(r'srl|s\.r\.l|\bspa\b|produzion|production|video|wedding|punjabi|supermerc|shopping|libri|youtube|associaz|festival|studio|agenzia|school|scuola|noleggio|distribu|service|pizz|\bbar\b|cinematogra|lab\b|club|casting|academy|accademia|film commission|cineforum|circolo|d.estate|estiv|rassegna|fotografi|photo|drone|post.?prod|redazione|rai cinema|lampade|roma antica|\bex cinema|il fu cinema|cinefoto|cinemaora|cinecinema|cinemasada|cinemacello|fondazione|salotto|acec|cinema e arte|cinemarcord|cinescatti|algae|ragazzi e cinema|amenic|cinequanon|cinemartino|cinesubita|cinenotti|sala 9|cinematti|cinetorum|cinelogos|cinespalla|bianchini|cinema garden$|hermes|cinema gnomo', re.I)
# second listings of a cinema already kept under another name
DUP = re.compile(r'^(multisala thespace cerro maggiore|the space cinema rozzano$|regno del cinema crema|multisala iper|cinema mignon 2\.0|cinema multisala rozzano|multisala$|arena del centro|cinema tognazzi|starplex sondrio|cinema prealpi$|multiplex porte franche|cinema conca verde$)', re.I)
# Brescia cinemas already in theaters.ts (lat, lon)
KNOWN = [(45.5444, 10.21739), (45.53564, 10.21792), (45.53614, 10.22021), (45.5235, 10.1781), (45.5823, 10.2349),
         (45.51058, 10.18694), (45.54269, 10.22505), (45.53519, 10.22295), (45.49885, 9.41905)]
CITY_FIX = {'milan': 'Milano', 'mantua': 'Mantova', 'milano, lombardia': 'Milano'}
# names cleaned up by hand after reading the list (2026-12-17)
RENAME = {
    'Theater and cinema Holy Joseph': 'Cinema Teatro San Giuseppe', 'Cinema Fara Oratory': 'Cinema Fara',
    'Cinema': 'Multisala Garden Iride', 'Multisale Garden-iride': 'Multisala Garden Iride', 'Nuovo': 'Cinema Nuovo', 'Cinema Roma - Controluce Società Cooperativa a R.L.': 'Cinema Roma',
    'Cinema - Sala Della Comunità - Giovanni Paolo Ii': 'Sala della Comunità Giovanni Paolo II', 'CinemaTeatroManzoni': 'Cinema Teatro Manzoni',
    'Cinema concordia': 'Cinema Concordia', 'Cinema PioXI': 'Cinema Pio XI', 'Cinema Teatro Giovanni Paolo Ii': 'Cinema Teatro Giovanni Paolo II',
    'Teatro Salone Pio Xi': 'Teatro Salone Pio XI', 'Cinema Teatro Paolo Vi': 'Cinema Teatro Paolo VI', 'CinemateatroNuovo di Magenta': 'Cinemateatro Nuovo',
    'Cinema GARDEN Gavirate': 'Cinema Garden', 'Cinema multisala skyline': 'Multisala Skyline', 'Cinema S.zeno': 'Cinema San Zeno',
    'Sala Della Comunita': 'Sala della Comunità', 'Sala Della Comunità': 'Sala della Comunità', 'Sala Della Comunita San Costanzo': 'Sala della Comunità San Costanzo',
    'Cine Teatro "ars"': 'Cine Teatro Ars', 'Cinema "Stella Alpina" Selvino': 'Cinema Stella Alpina',
}
# not cinemas, or a second copy of one (checked by name and place)
DROP = {('Comunicare In Teatro S. R. L.', 'Milano'), ('CS Cinema', 'Milano'), ('Dedalo Teatro', 'Milano'), ('Cinema San Giorgio Bisuschio', 'Cuasso al Monte'),
        ('Cinema Teatro Sala Argentia', 'Gorgonzola'), ('Cineteatro Gavazzeni', 'Bergamo'), ('Cinema Stella Alpina', 'Oltressenda Alta')}
# chains and common names: add the town so they can be told apart in lists
WITH_CITY = re.compile(r'^(UCI Cinemas|The Space Cinema|Notorious Cinemas?|Starplex|Multisala Starplex|Cinelandia|Cinema Sotto Le Stelle|Cinema sotto le stelle|Cinema Mignon|Cinema Aurora|Cinema Teatro Aurora|Cine teatro Aurora|Cinema Politeama|Cinema Teatro Nuovo|Cinema Teatro San Giovanni Bosco|Sala della Comunità|Cinema Garden|Cinema Oratorio|Cinema Teatro Parrocchiale|Teatro Comunale|Cinema Nuovo|Cinema Auditorium|Cinema Teatro Gloria|Cinema Sociale|Cinema Teatro San Luigi|Cinema Teatro S. Luigi|Cineteatro San Giuseppe|Cinema Teatro San Giuseppe|Cine Teatro San Giuseppe|Cinema Teatro Excelsior|Cinema Teatro Manzoni|Cinema Centrale|Cinema Moderno|Cinema Capitol|Politeama|Cinema Teatro Agora|CineTeatro Agora|Cinema Agorà|Cine Teatro Agorà|Cineteatro Don Bosco|CineTeatro Don Bosco|Multisala)$')
SMALL = {'di', 'del', 'della', 'delle', 'dei', 'da', 'al', 'alla', 'e', 'in', 'sul', 'sull', "d'", 'la', 'le', 'il', 'lo', 'gli', 'dal', 'dalla', 'sotto', 'sulla', 'ai', 'a'}


def nice(s):
    """'VIA GIUSEPPE MAZZINI 7' → 'Via Giuseppe Mazzini 7'; leaves mixed-case text alone."""
    if not s or s != s.upper():
        return s
    words = s.lower().split(' ')
    return ' '.join(w if (i and w in SMALL) else w[:1].upper() + w[1:] for i, w in enumerate(words))


def slug(s):
    return re.sub(r'[^a-z0-9]+', '-', unicodedata.normalize('NFD', s.lower()).encode('ascii', 'ignore').decode()).strip('-')


def dist(a, b):
    return math.hypot((a[0] - b[0]) * 111000, (a[1] - b[1]) * 78000)


def main():
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2')
    d = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme=places/type=place/', filesystem=s3, format='parquet')
    f = (pc.field('bbox', 'xmin') > 8.4) & (pc.field('bbox', 'xmax') < 11.5) & (pc.field('bbox', 'ymin') > 44.6) & (pc.field('bbox', 'ymax') < 46.7)
    rows = d.to_table(filter=f, columns=['names', 'confidence', 'operating_status', 'addresses', 'bbox', 'basic_category', 'taxonomy']).to_pylist()
    cands = []
    for r in rows:
        tx = r['taxonomy'] or {}
        cats = [r['basic_category'], tx.get('primary')] + (tx.get('alternates') or [])
        a = (r['addresses'] or [{}])[0]
        name = (r['names'] or {}).get('primary')
        if 'movie_theater' not in cats or (a.get('region') or '') not in LOM or r['operating_status'] == 'permanently_closed':
            continue
        if name in RESCUE:
            pass
        elif not name or not KW.search(name) or BAD.search(name) or DUP.search(name) or r['confidence'] < 0.5:
            continue
        b = r['bbox']
        p = ((b['ymin'] + b['ymax']) / 2, (b['xmin'] + b['xmax']) / 2)
        if any(dist(p, k) < 250 for k in KNOWN):
            continue
        city = a.get('locality') or ''
        city = CITY_FIX.get(city.lower(), nice(city))
        if not city or not a.get('freeform'):
            continue
        name = RENAME.get(nice(name), nice(name))
        if (name, city) in DROP:
            continue
        if WITH_CITY.match(name) and city.lower() not in name.lower():
            name = f'{name} {city}'
        cands.append(dict(name=name, city=city, address=nice(a['freeform']).split(',  ')[0], lat=round(p[0], 5), lon=round(p[1], 5), conf=r['confidence']))
    cands.sort(key=lambda c: -c['conf'])
    keep, seen = [], set()
    for c in cands:
        k = (slug(c['name']), slug(c['city']))
        if k in seen or any(dist((c['lat'], c['lon']), (o['lat'], o['lon'])) < 150 for o in keep):
            continue
        seen.add(k)
        keep.append(c)
    out, ids = [], set()
    for c in sorted(keep, key=lambda c: (c['city'], c['name'])):
        i = 'lo-' + slug(f"{c['name']}-{c['city']}")[:48].strip('-')
        while i in ids:
            i += '-2'
        ids.add(i)
        out.append({'id': i, 'name': c['name'], 'city': c['city'], 'area': c['city'], 'address': c['address'], 'lat': c['lat'], 'lon': c['lon']})
    json.dump(out, open('src/data/lombardia.json', 'w'), ensure_ascii=False, indent=1)
    print(len(out), 'cinemas', file=sys.stderr)


if __name__ == '__main__':
    main()
