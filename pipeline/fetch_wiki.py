#!/usr/bin/env python3
"""Add short descriptions from the Polish Wikipedia (CC BY-SA 4.0) and photographs from Wikimedia Commons to places.json."""
import html, json, os, re, time, urllib.error, urllib.parse, urllib.request
from config import OUT, RAW

UA = {'User-Agent': 'tatrarian-pipeline/0.1 (educational map project)'}


def api(host, **q):
    url = f'https://{host}/w/api.php?' + urllib.parse.urlencode({**q, 'format': 'json'})
    for attempt in range(8):
        time.sleep(1)                                    # stay well under the rate limit
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            print(host, e.code, flush=True)
            time.sleep(int(e.headers.get('Retry-After') or 10 * (attempt + 1)))
        except OSError as e:
            print(host, e, flush=True)
            time.sleep(10 * (attempt + 1))
    raise SystemExit('Wikimedia API unreachable')


def chunks(seq, n):
    for i in range(0, len(seq), n):
        yield seq[i:i + n]


ABBREVIATION = re.compile(r'(?:\b(?:słow|niem|węg|pol|ang|łac|gw|wym|zw|tzw|tj|np|m|in|ok|ur|zm|im|św|ul|dr|prof|hab|inż|mjr|gen|ks|p|n|r|w|s|mies|godz|tys|mln|wg|por|zob|cz|al|os|pw|dł|szer|wys|pow|woj|ob|nr|st|ww|pn|pd|wsch|zach|poł|płn|daw|właśc|czyt|ros|fr|czes|lit|ukr)|\d|\b[A-ZŁŚŻ])\.$')


def shorten(text, most=330):
    """The first sentences of an article, without the names in other languages (they stand first, in brackets)."""
    text = re.sub(r'\s+', ' ', text).strip()
    at = text.find('(')
    if 0 <= at < 90:
        depth = 0
        for k in range(at, len(text)):
            depth += (text[k] == '(') - (text[k] == ')')
            if not depth:
                if re.search(r'słow|niem|węg|ang|łac', text[at:k]):
                    text = text[:at].rstrip() + text[k + 1:]
                break
    parts, start = [], 0
    for m in re.finditer(r'[.!?](?=\s+[„"(]?[A-ZŁŚŻŹĆÓ0-9])', text):
        if not ABBREVIATION.search(text[start:m.end()]):
            parts.append(text[start:m.end()].strip())
            start = m.end()
    parts.append(text[start:].strip())
    out = parts[0]
    for p in parts[1:3]:
        if len(out) + len(p) < most:
            out += ' ' + p
        else:
            break
    return out


# Coats of arms, maps and diagrams are not what a place looks like.
DRAWN = re.compile(r'\.(svg|gif|tiff?|pdf|webm|ogv)$|\b(herb|coat|erb|flag|vlajka|mapa?|map|location|locator|plan|schemat|logo)\b', re.I)


def photographs(places, title, chosen={}):
    """{file name: [width, height, author, licence]} and the file for each place: chosen, from the article or from Wikidata."""
    links, facts = (os.path.join(RAW, n + '.json') for n in ('wiki_images', 'commons'))
    found = json.load(open(links)) if os.path.exists(links) else {}
    save = lambda: json.dump(found, open(links, 'w'), ensure_ascii=False)
    foreign = {i: p['wp'].split('#')[0] for i, p in enumerate(places) if ':' in p.get('wp', '') and not p['wp'].startswith('pl:')}
    asked = {f'pl:{t}' for t in title.values()} | set(foreign.values())
    for lang in sorted({a.split(':')[0] for a in asked}):
        names = sorted(a.split(':', 1)[1] for a in asked if a.startswith(lang + ':') and a not in found)
        if not re.fullmatch(r'[a-z]{2,3}', lang):
            continue
        for some in chunks(names, 50):
            data = api(f'{lang}.wikipedia.org', action='query', prop='pageimages', piprop='name', pilimit=50, pilicense='free', redirects=1, titles='|'.join(some)).get('query', {})
            alias = {r['from']: r['to'] for step in ('normalized', 'redirects') for r in data.get(step, [])}
            image = {p['title']: p.get('pageimage', '') for p in data.get('pages', {}).values()}
            for n in some:
                t = n
                while t in alias:
                    t = alias[t]
                found[f'{lang}:{n}'] = image.get(t, '')
            save()
    ids = sorted({p['wd'] for p in places if p.get('wd')} - set(found))
    for some in chunks(ids, 50):
        data = api('www.wikidata.org', action='wbgetentities', ids='|'.join(some), props='claims').get('entities', {})
        for q in some:
            claims = data.get(q, {}).get('claims', {}).get('P18', [])
            found[q] = next((c['mainsnak']['datavalue']['value'] for c in claims if 'datavalue' in c['mainsnak']), '')
        save()
    of = dict(chosen)
    for i, p in enumerate(places):
        if i in of:
            continue
        for key in (p.get('wd'), f'pl:{title[i]}' if i in title else None, foreign.get(i)):
            name = (found.get(key) or '').replace('_', ' ')
            if name and not DRAWN.search(name):
                of[i] = name
                break
    known = json.load(open(facts)) if os.path.exists(facts) else {}
    for some in chunks(sorted(set(of.values()) - set(known)), 50):
        data = api('commons.wikimedia.org', action='query', prop='imageinfo', iiprop='size|extmetadata', iiextmetadatafilter='Artist|LicenseShortName|Credit',
                   titles='|'.join('File:' + n for n in some)).get('query', {})
        alias = {r['to']: r['from'] for r in data.get('normalized', [])}
        for page in data.get('pages', {}).values():
            info = page.get('imageinfo')
            if info:
                meta = info[0].get('extmetadata', {})
                plain = lambda k: re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', meta.get(k, {}).get('value', '')))).strip()
                known[alias.get(page['title'], page['title'])[5:]] = [info[0]['width'], info[0]['height'], plain('Artist')[:200], plain('LicenseShortName')]
        for n in some:
            known.setdefault(n, None)                    # not on Commons
        json.dump(known, open(facts, 'w'), ensure_ascii=False)
    free = re.compile(r'^(CC|Public domain|PD|No restrictions|GFDL|FAL|Attribution|Copyrighted free)', re.I)
    # 'No machine-readable author provided. X assumed (based on copyright claims).'
    author = lambda a: re.sub(r'^No machine-readable author provided\. (.+?) assumed.*', r'\1', a)
    return {i: [n, w, h, author(a), c] for i, n in of.items() if known.get(n) for w, h, a, c in [known[n]] if free.match(c)}


# Photographs for plants whose article opens with an old drawing or a small picture.
CHOSEN = {'Chamaenerion angustifolium': 'Chamerion angustifolium Wierzbówka kiprzyca 2023-08-22 Dolina Kościeliska 04.jpg',
          'Gentiana asclepiadea': 'Gentiana asclepiadea Goryczka trojeściowa 2023-08-25 Dolina Roztoki 02.jpg',
          'Carlina acaulis': 'Dziewięćsił bezłodygowy w Tatrach, 20210906 1248 2411.jpg',
          'Picea abies': '2019 Dolina Gąsienicowa, świerk.jpg',
          'Larix decidua': '2022 Modrzew europejski w Górach Bystrzyckich, w Sudetach 1.jpg',
          'Pinus cembra': 'Tatry – limba (Pinus cembra) nad Morskim Okiem.jpg',
          'Abies alba': 'Abies alba Silesian Beskids.jpg',
          'Fagus sylvatica': 'Fagus sylvatica Buk zwyczajny 2024-05-01 Wleń 09.jpg',
          'Acer pseudoplatanus': 'Atlas roslin pl Klon jawor 1264 6199.jpg',
          'Sorbus aucuparia': '20130921Sorbus aucuparia1.jpg'}


def plants():
    """plants.json: a photograph for every flower and tree that the app describes, by its Latin name."""
    src = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src')
    latin = [n for f in ('flowers.js', 'trees.js', 'lakelife.js') for n in re.findall(r"latin: '([^']+)'", open(os.path.join(src, f)).read())]
    photo = photographs([{} for _ in latin], dict(enumerate(latin)), {i: CHOSEN[n] for i, n in enumerate(latin) if n in CHOSEN})
    with open(os.path.join(OUT, 'plants.json'), 'w') as f:
        json.dump({n: photo[i] for i, n in enumerate(latin) if i in photo}, f, ensure_ascii=False, separators=(',', ':'))
    print('plants with a photograph', len(photo), 'of', len(latin))


def main():
    places = json.load(open(os.path.join(OUT, 'places.json')))
    title = {}                                           # place index -> Polish article
    by_wd = {}
    for i, p in enumerate(places):
        wp = p.get('wp', '')
        if wp.startswith('pl:'):
            title[i] = wp[3:].split('#')[0]
        elif p.get('wd'):
            by_wd.setdefault(p['wd'], []).append(i)
    links = os.path.join(RAW, 'wikidata.json')            # both caches survive rebuilds
    article = json.load(open(links)) if os.path.exists(links) else {}
    for ids in chunks(sorted(set(by_wd) - set(article)), 50):
        data = api('www.wikidata.org', action='wbgetentities', ids='|'.join(ids),
                   props='sitelinks', sitefilter='plwiki')
        found = data.get('entities', {})
        article.update({q: found.get(q, {}).get('sitelinks', {}).get('plwiki', {}).get('title', '') for q in ids})
        json.dump(article, open(links, 'w'), ensure_ascii=False)
    for q, where in by_wd.items():
        if article.get(q):
            title.update(dict.fromkeys(where, article[q]))
    cache = os.path.join(RAW, 'wiki_intros.json')
    text = json.load(open(cache)) if os.path.exists(cache) else {}
    for names in chunks(sorted(set(title.values()) - set(text)), 20):
        data = api('pl.wikipedia.org', action='query', prop='extracts', exintro=1, explaintext=1,
                   exlimit=20, redirects=1, titles='|'.join(names))['query']
        alias = {r['from']: r['to'] for step in ('normalized', 'redirects') for r in data.get(step, [])}
        pages = {p['title']: p.get('extract', '') for p in data['pages'].values()}
        for n in names:
            t = n
            while t in alias:
                t = alias[t]
            if pages.get(t):
                text[n] = (t, pages[t].strip()[:3000])
        json.dump(text, open(cache, 'w'), ensure_ascii=False)
    photo = photographs(places, title)
    for i, p in enumerate(places):
        p.pop('wp', None)
        p.pop('wd', None)
        if title.get(i) in text:
            p['wiki'], p['d'] = text[title[i]][0], shorten(text[title[i]][1])
        if i in photo:
            p['i'] = photo[i]
    with open(os.path.join(OUT, 'places.json'), 'w') as f:
        json.dump(places, f, ensure_ascii=False, separators=(',', ':'))
    plants()
    print('described', sum('d' in p for p in places), 'with a photograph', len(photo), 'of', len(places))


if __name__ == '__main__':
    main()
