"""Download optimized album cover sizes and retain a high-resolution original.
Usage: python get_covers.py. Requires internet access."""
import json, pathlib, re, urllib.parse, urllib.request

ALBUMS = ['Hurry Up Tomorrow', 'Dawn FM', 'After Hours', 'After Hours (Deluxe)', 'After Hours (Remixes)',
          'My Dear Melancholy,', 'Starboy', 'Beauty Behind the Madness', 'Kiss Land',
          'Echoes of Silence', 'Thursday', 'House of Balloons']

def norm(s): return re.sub(r'[^a-z0-9]+', ' ', s.lower()).strip()
def slug(s): return norm(s).replace(' ', '-')

def find(album):
    query = urllib.parse.urlencode({'term': 'The Weeknd ' + album, 'entity': 'album', 'limit': 50})
    with urllib.request.urlopen('https://itunes.apple.com/search?' + query, timeout=20) as r:
        results = json.load(r)['results']
    for item in results:   # exact name only, so a wrong cover is never saved
        name = re.sub(r' - (EP|Single)$', '', item.get('collectionName', ''))
        if item.get('artistName') == 'The Weeknd' and norm(name) == norm(album):
            return item['artworkUrl100']

def at_size(url, size):
    return re.sub(r'\d+x\d+bb(?=\.)', f'{size}x{size}bb', url)

def download(url, target):
    with urllib.request.urlopen(url, timeout=20) as r:
        target.write_bytes(r.read())

if __name__ == '__main__':
    out = pathlib.Path(__file__).parent / 'covers'
    out.mkdir(exist_ok=True)
    for album in ALBUMS:
        base = slug(album)
        original = out / (base + '.jpg')
        small = out / (base + '-100.jpg')
        medium = out / (base + '-300.jpg')
        if original.exists() and small.exists() and medium.exists():
            continue
        try:
            url = find(album)
            if not url:
                print('not found:', album, '-> save it yourself as covers/' + original.name)
                continue
            for size, target in ((600, original), (100, small), (300, medium)):
                if not target.exists():
                    download(at_size(url, size), target)
            print('saved', small.name, medium.name, 'and', original.name)
        except Exception as e:
            print('failed:', album, e)
    manifest = {
        album: {
            'small': slug(album) + '-100.jpg',
            'large': slug(album) + '-300.jpg',
            'original': slug(album) + '.jpg',
        }
        for album in ALBUMS
        if (out / (slug(album) + '-100.jpg')).is_file() and
           (out / (slug(album) + '-300.jpg')).is_file()
    }
    (out / 'manifest.json').write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )
