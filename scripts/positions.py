"""
Checks the cinemas' positions against the official house numbers (Overture Maps addresses, open data)
and corrects the ones that are off, in the JSON files given.

  python3 -m pip install pyarrow duckdb && python3 scripts/positions.py src/data/lombardia.json

The house numbers of all Italy (about 27 million, 270 MB) are downloaded once to /tmp/it-addresses.parquet.
"""
import json, math, os, re, sys, unicodedata
import duckdb

RELEASE = '2026-12-16.0'
CACHE = '/tmp/it-addresses.parquet'
# words that don't identify a street
COMMON = set('via viale piazza piazzale corso largo vicolo strada str v p za le c so contrada localita loc traversa san santo santa s don dei degli '
             'delle della del di da d e la il lo l dell de snc sn galleria provinciale statale padre monsignor cardinale ss a b bis fratelli f lli'.split())
KINDS = {'via': 'via', 'viale': 'via', 'piazza': 'piazza', 'pza': 'piazza', 'piazzale': 'piazzale', 'corso': 'corso', 'vicolo': 'vicolo', 'largo': 'largo', 'strada': 'via'}
# a multiplex is so big that its house number, on the road, can be 400 m from the building: the listing's own point is better
BIG = re.compile(r'multiplex|multisala|cinelandia|uci|the space|arcadia|notorious|movie planet|starplex|cinecity|anteo|skyline|porte franche', re.I)


def download():
    import pyarrow as pa, pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2')
    d = ds.dataset(f'overturemaps-us-west-2/release/{RELEASE}/theme=addresses/type=address/', filesystem=s3, format='parquet')
    box = lambda k: pc.field('bbox', k)
    f = (pc.field('country') == 'IT') & (box('xmin') > 6) & (box('xmax') < 19) & (box('ymin') > 35) & (box('ymax') < 47.5)
    out = None
    for b in d.scanner(filter=f, columns=['street', 'number', 'bbox', 'address_levels'], batch_readahead=4, fragment_readahead=4).to_batches():
        if not b.num_rows:
            continue
        town = [(x[-1]['value'] if x else None) for x in b['address_levels'].to_pylist()]
        t = pa.table({'s': b['street'], 'n': b['number'], 'la': pc.struct_field(b['bbox'], 'ymin'), 'lo': pc.struct_field(b['bbox'], 'xmin'), 'c': pa.array(town, pa.string())})
        out = out or pq.ParquetWriter(CACHE + '.part', t.schema)
        out.write_table(t)
    out.close()
    os.rename(CACHE + '.part', CACHE)


def norm(s):
    return re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFD', (s or '').lower()).encode('ascii', 'ignore').decode()).strip()


def split(address):
    """'Via Roma, 12/b' → ('Via Roma', '12')"""
    m = re.search(r'[,\s]+(\d+)\s*(?:[/\- ]?\s*[a-zA-Z]?)?\s*(?:[/\-,].*)?$', address)
    return (address[:m.start()], m.group(1)) if m else (address, None)


def metres(la, lo, a):
    return math.hypot((a[2] - la) * 111200, (a[3] - lo) * 111200 * math.cos(math.radians(la)))


class Addresses:
    def __init__(self):
        if not os.path.exists(CACHE):
            download()
        self.db, self.towns = duckdb.connect(), {}

    def town(self, name):
        k = norm(name)
        if k not in self.towns:
            q = f"select s, n, la, lo from '{CACHE}' where trim(regexp_replace(strip_accents(lower(c)), '[^a-z0-9]+', ' ', 'g')) = ?"
            self.towns[k] = self.db.execute(q, [k]).fetchall()
        return self.towns[k]

    def find(self, city, address, lat, lon):
        """The nearest point with this street and house number in this town, or None."""
        street, number = split(address)
        words = norm(street).split()
        core = [w for w in words if w not in COMMON and len(w) > 2]
        if not core or not number:
            return None
        kind = KINDS.get(words[0])
        hits = []
        for a in self.town(city):
            w = norm(a[0]).split()
            same = kind is None or KINDS.get(w[0] if w else '') in (None, kind)
            if same and all(c in w for c in core) and re.match(number + r'(\D|$)', a[1] or ''):
                hits.append(a)
        return min(hits, key=lambda a: metres(lat, lon, a), default=None)


def main():
    book = Addresses()
    for path in sys.argv[1:]:
        cinemas = json.load(open(path))
        for c in cinemas:
            a = book.find(c['city'].split(' (')[0], c['address'], c['lat'], c['lon'])
            off = metres(c['lat'], c['lon'], a) if a else 0
            if off < 60 or (off < 400 and BIG.search(c['name'])):
                continue
            print(f"{c['name']} ({c['city']}), {c['address']}: moved {off:.0f} m", file=sys.stderr)
            c['lat'], c['lon'] = round(a[2], 5), round(a[3], 5)
        json.dump(cinemas, open(path, 'w'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    main()
