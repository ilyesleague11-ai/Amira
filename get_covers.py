"""Downloads one cover per album into covers/ (needs internet once).  Usage:  python get_covers.py
Only needed for songs whose files have no embedded picture."""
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
            return item['artworkUrl100'].replace('100x100', '600x600')

if __name__ == '__main__':
    out = pathlib.Path(__file__).parent / 'covers'
    out.mkdir(exist_ok=True)
    for album in ALBUMS:
        target = out / (slug(album) + '.jpg')
        if target.exists():
            continue
        try:
            url = find(album)
            if not url:
                print('not found:', album, '-> save it yourself as covers/' + target.name)
                continue
            with urllib.request.urlopen(url, timeout=20) as r:
                target.write_bytes(r.read())
            print('saved', target.name)
        except Exception as e:
            print('failed:', album, e)
    manifest = {
        album: slug(album) + '.jpg'
        for album in ALBUMS
        if (out / (slug(album) + '.jpg')).is_file()
    }
    (out / 'manifest.json').write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + '\n',
        encoding='utf-8',
    )
